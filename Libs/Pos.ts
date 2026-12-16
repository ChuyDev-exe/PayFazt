import { createHash, randomInt, randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { createQr, NoConnection, paidCents, pushPaid, sendPush } from "./Codi.ts";
import { all, changeVersion, get, nextChange, run, runQuiet, transaction } from "./Db.ts";
import { isDevicePhoto, normalizePhotoUrl, PHOTO_MAX_BYTES, PHOTO_PX, PHOTO_URL_MAX } from "./Photo.ts";
import { MENU_IMPORT_MAX_ROWS, type ImportedProduct } from "./MenuImport.ts";

const QR_SECONDS = 600;
// Margen para que un pago hecho justo al vencer el QR alcance a reflejarse.
const GRACE_MS = 60_000;
const CHECK_EVERY_MS = 4_000;
// Sin internet, pey tarda en fallar: ninguna pantalla espera más que esto.
const CHECK_WAIT_MS = 3_000;
const OFFLINE_RETRY_MS = 15_000;
// Lo que el servidor espera un cambio antes de responderle al dispositivo.
const HOLD_MS = 25_000;
// Más de dos esperas: una consulta perdida no lo da por desconectado.
const CONNECTED_MS = 60_000;

/** Error que se le puede mostrar al usuario. */
export class PosError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Lo que el comensal puede cambiar: quitar algo incluido o agregar un extra. */
export type Option = { name: string; priceCents: number; included: boolean };

/** Texto con que el comensal elige la opción. */
const optionText = (o: Option) => (o.included ? `Sin ${o.name}` : o.name);
export const extrasCents = (options: Option[]) => options.reduce((sum, o) => sum + o.priceCents, 0);

function readOptions(json: string) {
  const optionDetails: Option[] = JSON.parse(json);
  return { options: optionDetails.map(optionText), optionDetails };
}

export type TableShape = "round" | "square";
/** Mesa con su pantalla, o pantalla para llevar: ahí cada cliente hace y paga su propio pedido. */
export type TableKind = "mesa" | "llevar";

export type Table = {
  id: number;
  name: string;
  token: string;
  /** Lugar en el plano del salón, en unidades del diseñador. */
  x: number;
  y: number;
  w: number;
  h: number;
  shape: TableShape;
  seats: number;
  kind: TableKind;
};

/** Lo que se puede cambiar de una mesa en el diseñador. */
export type TableDesign = Pick<Table, "x" | "y" | "w" | "h" | "shape" | "seats">;

/** Sillas sueltas en el plano (barra, sala de espera) que no tienen cuenta. */
export type ChairGroup = {
  id: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  seats: number;
};

export type ChairDesign = Pick<ChairGroup, "x" | "y" | "w" | "h" | "seats">;

type TableRow = Table & { linkedAt: number | null; seenAt: number | null; restart: number };
type TableWithStatus = TableRow & { connected: boolean };
export type Product = {
  id: number;
  name: string;
  /** Qué lleva. */
  description: string;
  priceCents: number;
  options: string[];
  /** El detalle de cada opción, en el mismo orden. */
  optionDetails: Option[];
  /** Cuántos quedan; `null` es sin límite. */
  stock: number | null;
  /** `false` cuando se agotó: se muestra deshabilitado. */
  available: boolean;
  /** URL externa o ruta de la foto JPG guardada. */
  photo: string | null;
};
export type Item = {
  id: number;
  productId: number;
  name: string;
  /** De una unidad, con sus extras. */
  priceCents: number;
  options: string[];
  optionDetails: Option[];
  quantity: number;
  /** Unidades que ningún pago cubre todavía. */
  unpaid: number;
  /** El comensal ya lo ordenó: desde ahí solo el personal lo cambia. */
  ordered: boolean;
  /** Ya está en la mesa. */
  delivered: boolean;
};
export type Payment = {
  id: number;
  method: "codi" | "caja" | "efectivo";
  status: "pending" | "paid" | "void";
  baseCents: number;
  tipCents: number;
  /** Lo que se le descontó; baseCents ya lo tiene restado. */
  discountCents: number;
  createdAt: number;
  qrString: string | null;
  /** Últimos 4 dígitos del celular al que se mandó el cobro. */
  phone: string | null;
};
export type Selection = { itemId: number; quantity: number }[];

function checkQuantity(quantity: unknown, min: number, max: number): asserts quantity is number {
  if (!Number.isInteger(quantity) || (quantity as number) < min || (quantity as number) > max)
    throw new PosError(422, `La cantidad debe estar entre ${min} y ${max}`);
}

// --- Menú y mesas ---

export async function products(): Promise<Product[]> {
  return (await all<Omit<Product, "options" | "optionDetails" | "available" | "photo"> & {
    options: string;
    photoAt: number | null;
    photoUrl: string | null;
  }>(
    `SELECT id, name, description, price_cents AS "priceCents", options, stock, photo_at AS "photoAt", photo_url AS "photoUrl"
     FROM products WHERE active = 1 ORDER BY name`,
  )).map(({ photoAt, photoUrl, ...p }) => ({
    ...p,
    ...readOptions(p.options),
    available: p.stock !== 0,
    photo: photoUrl ?? (photoAt ? `/api/photos/${p.id}?v=${photoAt}` : null),
  })) as Product[];
}

export const productPhoto = async (id: number) =>
  (await get<{ photo: Uint8Array<ArrayBuffer> | null }>("SELECT photo FROM products WHERE id = $1", id))?.photo;

type ProductInput = Pick<Product, "name" | "description" | "priceCents"> & { options: Option[] };

function checkProduct(p: ProductInput) {
  if (!p.name) throw new PosError(422, "Falta el nombre");
  if (!Number.isInteger(p.priceCents) || p.priceCents < 1 || p.priceCents > 10_000_000)
    throw new PosError(422, "El precio no es válido");
  for (const o of p.options) {
    if (!o.name) throw new PosError(422, "Falta el nombre de una opción");
    if (!Number.isInteger(o.priceCents) || o.priceCents < 0 || o.priceCents > 10_000_000)
      throw new PosError(422, `El precio de ${o.name} no es válido`);
  }
  if (new Set(p.options.map(optionText)).size < p.options.length) throw new PosError(422, "Hay opciones repetidas");
}

function checkPhotoUrl(photoUrl?: string | null) {
  if (photoUrl === undefined) return undefined;
  const clean = photoUrl?.trim() ? normalizePhotoUrl(photoUrl.trim()) : null;
  if (photoUrl && !clean)
    throw new PosError(422, `La foto debe ser un link http:// o https:// válido de hasta ${PHOTO_URL_MAX} caracteres`);
  return clean;
}

/** Crea o edita un platillo. Sin `photo` ni `photoUrl` conserva la imagen que tenía. */
export async function saveProduct(
  id: number | null,
  p: ProductInput,
  photo?: Uint8Array,
  photoUrl?: string | null,
) {
  checkProduct(p);
  if (photo && !isDevicePhoto(photo))
    throw new PosError(422, `La foto debe ser JPG de ${PHOTO_PX}×${PHOTO_PX} y pesar hasta ${PHOTO_MAX_BYTES / 1000} KB`);
  const cleanUrl = checkPhotoUrl(photoUrl);
  const values = [p.name, p.description, p.priceCents, JSON.stringify(p.options)];
  await transaction(async () => {
    if (id === null)
      id = (
        await run<{ id: number }>(
          "INSERT INTO products (name, description, price_cents, options) VALUES ($1, $2, $3, $4) RETURNING id",
          ...values,
        )
      ).rows[0].id;
    else await run("UPDATE products SET name = $1, description = $2, price_cents = $3, options = $4 WHERE id = $5", ...values, id);
    if (photo)
      await run(
        "UPDATE products SET photo = $1, photo_at = $2, photo_url = NULL WHERE id = $3",
        Buffer.from(photo), Date.now(), id,
      );
    else if (cleanUrl !== undefined)
      await run(
        "UPDATE products SET photo_url = $1, photo = NULL, photo_at = NULL WHERE id = $2",
        cleanUrl, id,
      );
  });
}

/**
 * Importa un menú completo o nada. Un platillo que ya está en el menú (mismo nombre) se actualiza:
 * así, subir el mismo archivo otra vez sirve para cambiar precios. Sin imagen en el archivo, conserva la suya.
 */
export async function importProducts(entries: ImportedProduct[]) {
  if (!entries.length) throw new PosError(422, "El archivo no tiene platillos");
  if (entries.length > MENU_IMPORT_MAX_ROWS)
    throw new PosError(422, `No se pueden importar más de ${MENU_IMPORT_MAX_ROWS} platillos a la vez`);
  return transaction(async () => {
    const existing = new Map(
      (await all<{ id: number; name: string }>("SELECT id, name FROM products WHERE active = 1")).map((p) => [
        p.name.toLocaleLowerCase("es"),
        p.id,
      ]),
    );
    const imported = new Set<string>();
    let updated = 0;
    const values: unknown[] = [];
    const rows: string[] = [];
    for (const entry of entries) {
      const key = entry.name.toLocaleLowerCase("es");
      if (imported.has(key)) throw new PosError(409, `${entry.name} está repetido en el archivo`);
      imported.add(key);
      checkProduct(entry);
      const photoUrl = checkPhotoUrl(entry.photoUrl);
      const id = existing.get(key);
      if (id !== undefined) {
        await run(
          "UPDATE products SET description = $1, price_cents = $2, options = $3 WHERE id = $4",
          entry.description, entry.priceCents, JSON.stringify(entry.options), id,
        );
        if (photoUrl) await run("UPDATE products SET photo_url = $1, photo = NULL, photo_at = NULL WHERE id = $2", photoUrl, id);
        updated++;
        continue;
      }
      const first = values.length;
      values.push(entry.name, entry.description, entry.priceCents, JSON.stringify(entry.options), photoUrl);
      rows.push(`(${Array.from({ length: 5 }, (_, i) => `$${first + i + 1}`).join(", ")})`);
    }
    if (rows.length)
      await run(
        `INSERT INTO products (name, description, price_cents, options, photo_url) VALUES ${rows.join(", ")}`,
        ...values,
      );
    return { added: rows.length, updated };
  });
}

/** Cuántos quedan de un platillo; `null` es sin límite. */
export async function setStock(id: number, stock: number | null) {
  if (stock !== null) checkQuantity(stock, 0, 9999);
  await run("UPDATE products SET stock = $1 WHERE id = $2", stock, id);
}

/** Aparta unidades del platillo; con un número negativo las devuelve. */
async function takeStock(productId: number, name: string, units: number) {
  const { changes } = await run(
    "UPDATE products SET stock = stock - $1 WHERE id = $2 AND (stock IS NULL OR stock >= $1)",
    units,
    productId,
  );
  if (!changes) throw new PosError(409, `Ya no hay suficiente ${name}`);
}

/** Solo lo oculta: los pedidos anteriores lo siguen usando. */
export async function removeProduct(id: number) {
  await run("UPDATE products SET active = 0 WHERE id = $1", id);
}

export const tables = async () =>
  (await all<TableRow>(
    `SELECT id, name, token, x, y, w, h, shape, seats, kind,
            linked_at AS "linkedAt", seen_at AS "seenAt", restart
     FROM dining_tables ORDER BY id`,
  )).map((t): TableWithStatus => ({ ...t, connected: t.seenAt !== null && t.seenAt > Date.now() - CONNECTED_MS }));

/** Anota que el dispositivo de la mesa sigue vivo. */
export async function markSeen(tableId: number) {
  const now = Date.now();
  // Solo avisa al panel si acaba de conectarse.
  const back = await run(
    "UPDATE dining_tables SET seen_at = $1 WHERE id = $2 AND (seen_at IS NULL OR seen_at <= $3)",
    now,
    tableId,
    now - CONNECTED_MS,
  );
  if (!back.changes) await runQuiet("UPDATE dining_tables SET seen_at = $1 WHERE id = $2", now, tableId);
}

/** Pide al dispositivo que se reinicie la próxima vez que consulte su pedido. */
export async function restartDevice(tableId: number) {
  await run("UPDATE dining_tables SET restart = 1 WHERE id = $1", tableId);
}

/** Si hay un reinicio pendiente; solo lo entrega una vez. */
export const takeRestart = async (tableId: number) =>
  (await run("UPDATE dining_tables SET restart = 0 WHERE id = $1 AND restart = 1", tableId)).changes > 0;

/** Cambia el token: el dispositivo deja de funcionar y vuelve a mostrar su código. El pedido se conserva. */
export async function unlinkDevice(tableId: number) {
  await run(
    "UPDATE dining_tables SET token = $1, linked_at = NULL, seen_at = NULL, restart = 0 WHERE id = $2",
    randomUUID(),
    tableId,
  );
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Normaliza el diseño para que nada se salga del plano ni del tamaño permitido. */
function cleanDesign(input: Partial<TableDesign>, fallback: TableDesign): TableDesign {
  const number = (value: unknown, base: number) => (typeof value === "number" && Number.isFinite(value) ? value : base);
  const shape = input.shape === "square" ? "square" : input.shape === "round" ? "round" : fallback.shape;
  const w = Math.round(clamp(number(input.w, fallback.w), 60, 320));
  const h = shape === "round" ? w : Math.round(clamp(number(input.h, fallback.h), 60, 320));
  return {
    x: Math.round(clamp(number(input.x, fallback.x), 0, 4000)),
    y: Math.round(clamp(number(input.y, fallback.y), 0, 4000)),
    w,
    h,
    shape,
    seats: Math.round(clamp(number(input.seats, fallback.seats), 1, 20)),
  };
}

/** Primer lugar libre de una cuadrícula, para que un elemento nuevo no caiga encima de otro. */
async function nextSpot() {
  const placed = await all<{ x: number; y: number }>(
    "SELECT x, y FROM dining_tables UNION ALL SELECT x, y FROM chair_groups",
  );
  for (let i = 0; i < 200; i++) {
    const x = 48 + (i % 4) * 176;
    const y = 48 + Math.floor(i / 4) * 168;
    if (!placed.some((p) => Math.abs(p.x - x) < 24 && Math.abs(p.y - y) < 24)) return { x, y };
  }
  return { x: 48, y: 48 };
}

const defaultDesign = async (): Promise<TableDesign> => ({ ...(await nextSpot()), w: 104, h: 104, shape: "round", seats: 4 });

export async function createTable(name: string, design: Partial<TableDesign> = {}, kind: TableKind = "mesa") {
  if (!name) throw new PosError(422, "Falta el nombre");
  const token = randomUUID();
  const d = cleanDesign(design, await defaultDesign());
  const added = await run(
    `INSERT INTO dining_tables (name, token, x, y, w, h, shape, seats, kind)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT DO NOTHING`,
    name, token, d.x, d.y, d.w, d.h, d.shape, d.seats, kind === "llevar" ? "llevar" : "mesa",
  );
  if (!added.changes) throw new PosError(409, "Ya existe una mesa con ese nombre");
  return tableByToken(token);
}

/** Guarda los lugares del plano de una sola vez. */
export async function saveLayout(entries: unknown) {
  if (!Array.isArray(entries)) throw new PosError(422, "Faltan las posiciones");
  const current = new Map((await tables()).map((table) => [table.id, table]));
  await transaction(async () => {
    for (const entry of entries) {
      const id = Number((entry as { id?: unknown })?.id);
      if (!Number.isInteger(id)) continue;
      const table = current.get(id);
      if (!table) continue;
      const d = cleanDesign(entry as Partial<TableDesign>, table);
      await run("UPDATE dining_tables SET x = $1, y = $2, w = $3, h = $4 WHERE id = $5", d.x, d.y, d.w, d.h, id);
    }
  });
}

/** Cambia el nombre, la forma o el lugar de una mesa desde el diseñador. */
export async function updateTable(id: number, patch: Partial<TableDesign> & { name?: string }) {
  const current = (await tables()).find((t) => t.id === id);
  if (!current) throw new PosError(404, "La mesa no existe");
  const name = patch.name === undefined ? current.name : patch.name.trim();
  if (!name) throw new PosError(422, "Falta el nombre");
  if (name !== current.name && (await get("SELECT 1 FROM dining_tables WHERE name = $1 AND id <> $2", name, id)))
    throw new PosError(409, "Ya existe una mesa con ese nombre");
  const d = cleanDesign(patch, current);
  await run(
    "UPDATE dining_tables SET name = $1, x = $2, y = $3, w = $4, h = $5, shape = $6, seats = $7 WHERE id = $8",
    name, d.x, d.y, d.w, d.h, d.shape, d.seats, id,
  );
  return (await tables()).find((t) => t.id === id)!;
}

/** Quita una mesa del salón; solo si nunca tuvo cuentas. */
export async function deleteTable(id: number) {
  const used = (await get<{ total: number }>("SELECT COUNT(*) AS total FROM orders WHERE table_id = $1", id))!.total;
  if (used) throw new PosError(409, "No se puede quitar: la mesa ya tiene cuentas registradas");
  const removed = await run("DELETE FROM dining_tables WHERE id = $1", id);
  if (!removed.changes) throw new PosError(404, "La mesa no existe");
}

// --- Sillas sueltas del plano ---

export const chairGroups = () =>
  all<ChairGroup>("SELECT id, label, x, y, w, h, seats FROM chair_groups ORDER BY id");

function cleanChairDesign(input: Partial<ChairDesign>, fallback: ChairDesign): ChairDesign {
  const number = (value: unknown, base: number) => (typeof value === "number" && Number.isFinite(value) ? value : base);
  return {
    x: Math.round(clamp(number(input.x, fallback.x), 0, 4000)),
    y: Math.round(clamp(number(input.y, fallback.y), 0, 4000)),
    w: Math.round(clamp(number(input.w, fallback.w), 80, 320)),
    h: Math.round(clamp(number(input.h, fallback.h), 60, 240)),
    seats: Math.round(clamp(number(input.seats, fallback.seats), 1, 20)),
  };
}

/** Un grupo de sillas sin mesa; no tiene cuenta ni pantalla. */
export async function createChairGroup(label: string, seats = 2) {
  const d = cleanChairDesign({ seats }, { ...(await nextSpot()), w: 132, h: 84, seats: 2 });
  const name = label.trim() || "Sillas";
  const { rows } = await run<{ id: number }>(
    "INSERT INTO chair_groups (label, x, y, w, h, seats) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    name, d.x, d.y, d.w, d.h, d.seats,
  );
  return (await chairGroups()).find((group) => group.id === rows[0].id)!;
}

/** Guarda los lugares de todos los grupos de sillas. */
export async function saveChairLayout(entries: unknown) {
  if (!Array.isArray(entries)) throw new PosError(422, "Faltan las posiciones");
  const current = new Map((await chairGroups()).map((group) => [group.id, group]));
  await transaction(async () => {
    for (const entry of entries) {
      const id = Number((entry as { id?: unknown })?.id);
      if (!Number.isInteger(id)) continue;
      const group = current.get(id);
      if (!group) continue;
      const d = cleanChairDesign(entry as Partial<ChairDesign>, group);
      await run("UPDATE chair_groups SET x = $1, y = $2, w = $3, h = $4 WHERE id = $5", d.x, d.y, d.w, d.h, id);
    }
  });
}

export async function updateChairGroup(id: number, patch: Partial<ChairDesign> & { label?: string }) {
  const current = (await chairGroups()).find((group) => group.id === id);
  if (!current) throw new PosError(404, "El grupo de sillas no existe");
  const label = patch.label === undefined ? current.label : patch.label.trim() || "Sillas";
  const d = cleanChairDesign(patch, current);
  await run(
    "UPDATE chair_groups SET label = $1, x = $2, y = $3, w = $4, h = $5, seats = $6 WHERE id = $7",
    label, d.x, d.y, d.w, d.h, d.seats, id,
  );
  return (await chairGroups()).find((group) => group.id === id)!;
}

export async function deleteChairGroup(id: number) {
  const removed = await run("DELETE FROM chair_groups WHERE id = $1", id);
  if (!removed.changes) throw new PosError(404, "El grupo de sillas no existe");
}

// --- Información del restaurante ---

export type Restaurant = {
  name: string;
  address: string;
  phone: string;
  rfc: string;
  ticketFooter: string;
  updatedAt: number;
};

const defaultRestaurant: Restaurant = {
  name: "EatFast",
  address: "",
  phone: "",
  rfc: "",
  ticketFooter: "¡Gracias por su visita!",
  updatedAt: 0,
};

export async function restaurant(): Promise<Restaurant> {
  return (
    (await get<Restaurant>(
      `SELECT name, address, phone, rfc, ticket_footer AS "ticketFooter", updated_at AS "updatedAt"
       FROM restaurant WHERE id = 1`,
    )) ?? defaultRestaurant
  );
}

export async function saveRestaurant(input: {
  name: string;
  address: string;
  phone: string;
  rfc: string;
  ticketFooter: string;
}) {
  const name = input.name.trim();
  if (!name) throw new PosError(422, "Falta el nombre del restaurante");
  const address = input.address.trim();
  const phone = input.phone.trim();
  const rfc = input.rfc.trim().toUpperCase();
  const ticketFooter = input.ticketFooter.trim();
  if (name.length > 60) throw new PosError(422, "El nombre es demasiado largo");
  if (address.length > 160) throw new PosError(422, "La dirección es demasiado larga");
  if (phone.length > 30) throw new PosError(422, "El teléfono es demasiado largo");
  if (rfc.length > 20) throw new PosError(422, "El RFC es demasiado largo");
  if (ticketFooter.length > 160) throw new PosError(422, "El mensaje del ticket es demasiado largo");
  await run(
    `UPDATE restaurant
     SET name = $1, address = $2, phone = $3, rfc = $4, ticket_footer = $5, updated_at = $6
     WHERE id = 1`,
    name, address, phone, rfc, ticketFooter, Date.now(),
  );
  return restaurant();
}

export async function tableByToken(token: string): Promise<Table> {
  const table = await get<Table>(
    "SELECT id, name, token, x, y, w, h, shape, seats, kind FROM dining_tables WHERE token = $1",
    token,
  );
  if (!table) throw new PosError(401, "Dispositivo no autorizado");
  return table;
}

// --- Vinculación del ESP32 ---

const PAIRING_MS = 10 * 60_000;
const MAX_PAIRINGS = 100;

/** Dispositivos que esperan mesa. */
export const pairings = () =>
  all<{ code: string; token: string }>(
    "SELECT code, token FROM pairings WHERE created_at > $1 ORDER BY created_at",
    Date.now() - PAIRING_MS,
  );

/** Da un token a un ESP32 nuevo. No sirve hasta que el personal vincula su código con una mesa. */
export async function startPairing() {
  await run("DELETE FROM pairings WHERE created_at <= $1", Date.now() - PAIRING_MS);
  if ((await pairings()).length >= MAX_PAIRINGS) throw new PosError(429, "Hay demasiados dispositivos esperando");
  const token = randomUUID();
  for (;;) {
    const code = String(randomInt(1000, 10_000));
    const added = await run(
      "INSERT INTO pairings (code, token, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
      code,
      token,
      Date.now(),
    );
    if (added.changes) return { code, token, expiresIn: PAIRING_MS / 1000 };
  }
}

/** Una pantalla para llevar sin dispositivo; si no hay, la crea. */
async function freeStation() {
  const free = await get<{ id: number }>(
    "SELECT id FROM dining_tables WHERE kind = 'llevar' AND linked_at IS NULL ORDER BY id LIMIT 1",
  );
  if (free) return free.id;
  const names = new Set((await tables()).map((t) => t.name));
  let name = "Para llevar";
  for (let n = 2; names.has(name); n++) name = `Para llevar ${n}`;
  return (await createTable(name, {}, "llevar")).id;
}

/**
 * Asigna a la mesa el dispositivo que muestra `code`; el que tenía antes deja de funcionar.
 * Con `"llevar"` no usa ninguna mesa: queda como pantalla para llevar.
 */
export async function linkDevice(code: string, target: number | "llevar") {
  return transaction(async () => {
    const device = (await pairings()).find((p) => p.code === code);
    if (!device) throw new PosError(404, "Ese código ya no es válido. Usa el que muestra la pantalla ahora");
    const tableId = target === "llevar" ? await freeStation() : target;
    const { changes } = await run(
      "UPDATE dining_tables SET token = $1, linked_at = $2, seen_at = NULL, restart = 0 WHERE id = $3",
      device.token,
      Date.now(),
      tableId,
    );
    if (!changes) throw new PosError(404, "La mesa no existe");
    await run("DELETE FROM pairings WHERE code = $1", code);
    return tableByToken(device.token);
  });
}

// --- Pedidos ---

export type Order = Awaited<ReturnType<typeof getOrder>>;

const unpaidCents = (items: Item[]) => items.reduce((sum, i) => sum + i.priceCents * i.unpaid, 0);

export async function getOrder(id: number) {
  const row = await get<{
    tableId: number; table: string; paidAt: number | null; cancelled: number; discountPercent: number; fixedDiscount: number;
    takeout: number; readyAt: number | null; track: string | null;
  }>(
    `SELECT t.id AS "tableId", t.name AS "table", o.paid_at AS "paidAt", o.cancelled,
       o.discount_percent AS "discountPercent", o.discount_cents AS "fixedDiscount",
       o.takeout, o.ready_at AS "readyAt", o.track
     FROM orders o JOIN dining_tables t ON t.id = o.table_id WHERE o.id = $1`,
    id,
  );
  if (!row) throw new PosError(404, "El pedido no existe");
  const { cancelled, fixedDiscount, takeout, readyAt, ...order } = row;
  const items: Item[] = (await all<Omit<Item, "options" | "optionDetails"> & { options: string }>(
    `SELECT i.id, i.product_id AS "productId", i.name, i.price_cents AS "priceCents", i.options, i.quantity, i.ordered, i.delivered,
       GREATEST(0, i.quantity - COALESCE((SELECT SUM(pi.quantity) FROM payment_items pi
         JOIN payments p ON p.id = pi.payment_id WHERE pi.item_id = i.id AND p.status <> 'void'), 0)) AS unpaid
     FROM order_items i WHERE i.order_id = $1 AND i.quantity > 0 ORDER BY i.id`,
    id,
  // Para llevar no se toca Ordenar: pagarlo es ordenarlo.
  )).map((i) => ({ ...i, ...readOptions(i.options), ordered: takeout ? !i.unpaid : !!i.ordered, delivered: !!i.delivered }));
  const payments = await all<Payment>(
    `SELECT id, method, status, base_cents AS "baseCents", tip_cents AS "tipCents", discount_cents AS "discountCents",
       created_at AS "createdAt", qr_string AS "qrString", phone
     FROM payments WHERE order_id = $1 AND status <> 'void' ORDER BY id`,
    id,
  );
  const paid = payments.filter((p) => p.status === "paid");
  const charging = payments.filter((p) => p.status === "pending");
  const pending = charging[0];
  // Qué platillos cubre cada cobro en curso; solo hace falta mientras haya alguno.
  const lines = charging.length
    ? await all<{ paymentId: number; itemId: number; quantity: number }>(
        `SELECT pi.payment_id AS "paymentId", pi.item_id AS "itemId", pi.quantity
         FROM payment_items pi JOIN payments p ON p.id = pi.payment_id
         WHERE p.order_id = $1 AND p.status = 'pending'`,
        id,
      )
    : [];
  const subtotalCents = items.reduce((sum, i) => sum + i.priceCents * i.quantity, 0);
  const discount = fixedDiscount + Math.round((subtotalCents * order.discountPercent) / 100);
  const granted = payments.reduce((sum, p) => sum + p.discountCents, 0);
  const discountLeftCents = Math.min(unpaidCents(items), Math.max(0, discount - granted));
  const discountCents = granted + discountLeftCents;
  const totalCents = cancelled ? 0 : subtotalCents - discountCents;
  const paidCents = paid.reduce((sum, p) => sum + p.baseCents, 0);
  // Listo, salvo que haya pagado algo más después de que la cocina lo marcó.
  const ready = !!readyAt && paid.every((p) => p.createdAt < readyAt);
  const takeoutStatus = charging.length
    ? "paying"
    : paid.length && !items.some((i) => i.unpaid) ? (ready ? "ready" : "preparing") : "open";
  return {
    id,
    ...order,
    /** Para llevar: open (eligiendo) → paying → preparing → ready → delivered. */
    status: cancelled
      ? "cancelled"
      : order.paidAt ? (takeout ? "delivered" : "paid") : takeout ? takeoutStatus : payments.length ? "paying" : "open",
    takeout: !!takeout,
    /** Para llevar: la cocina ya lo terminó. */
    ready,
    items,
    paid,
    subtotalCents,
    discountCents,
    /** Lo que falta descontar entre los platillos sin pagar. */
    discountLeftCents,
    /** Lo que se cobra, ya con el descuento. */
    totalCents,
    paidCents,
    tipCents: paid.reduce((sum, p) => sum + p.tipCents, 0),
    /** Pasa si pagan un QR cancelado cuyos platillos ya cubrió otro pago. */
    overpaidCents: Math.max(0, paidCents - totalCents),
    /** El primer cobro en curso: el que muestra la pantalla. */
    pending: pending && {
      id: pending.id,
      method: pending.method,
      amountCents: pending.baseCents + pending.tipCents,
      qrString: pending.qrString,
    },
    /** Todos los cobros en curso, con lo que cubre cada uno. Desde el panel puede haber varios. */
    charges: charging.map((p) => ({
      id: p.id,
      method: p.method,
      baseCents: p.baseCents,
      tipCents: p.tipCents,
      discountCents: p.discountCents,
      amountCents: p.baseCents + p.tipCents,
      qrString: p.qrString,
      phone: p.phone,
      items: lines.filter((l) => l.paymentId === p.id).map(({ itemId, quantity }) => ({ itemId, quantity })),
    })),
  };
}

/** Uno por mesa ocupada; sin platillos mientras nadie haya pedido. */
export const openOrders = async () =>
  Promise.all((await all<{ id: number }>("SELECT id FROM orders WHERE paid_at IS NULL ORDER BY id")).map((o) => getOrder(o.id)));

/** Pagadas o canceladas, sin las mesas que se liberaron sin pedir nada. */
export const closedOrders = async () =>
  Promise.all((await all<{ id: number }>(
    `SELECT id FROM orders o WHERE paid_at IS NOT NULL
       AND EXISTS (SELECT 1 FROM order_items WHERE order_id = o.id AND quantity > 0)
     ORDER BY paid_at DESC LIMIT 20`,
  )).map((o) => getOrder(o.id)));

// Los pedidos de una mesa; en la pantalla para llevar, solo el de quien la usa ahora.
const ORDER_OF_TABLE = "(o.id = t.current_order OR (t.kind = 'mesa' AND o.table_id = t.id))";

/** Último pedido de la mesa, aunque ya esté pagado. Uno cancelado es como si no existiera. */
export async function lastOrder(tableId: number) {
  const order = await get<{ id: number; cancelled: number }>(
    `SELECT o.id, o.cancelled FROM dining_tables t JOIN orders o ON ${ORDER_OF_TABLE}
     WHERE t.id = $1 ORDER BY o.id DESC LIMIT 1`,
    tableId,
  );
  return order && !order.cancelled ? getOrder(order.id) : null;
}

const hash = (value: unknown) => createHash("sha1").update(JSON.stringify(value)).digest("hex").slice(0, 12);

/**
 * Pedido para el dispositivo. Si ya lo conoce (`known`), espera a que cambie algo, 25 segundos como máximo:
 * así se entera al instante sin preguntar a cada rato.
 */
export async function watchOrder(token: string, known: string | null, signal: AbortSignal, holdMs = HOLD_MS) {
  const until = Date.now() + (known ? holdMs : 0);
  for (;;) {
    // Antes de leer: lo que cambie a partir de aquí despierta la espera.
    const seen = await changeVersion();
    const last = await lastOrder((await tableByToken(token)).id);
    if (last?.status === "paying") await syncPayments(last.id);
    // Otra vez: pudieron desvincularlo mientras esperaba.
    const { id } = await tableByToken(token);
    const order = await lastOrder(id);
    const menu = hash(await products());
    const version = hash([order, menu]);
    const restart = !signal.aborted && (await takeRestart(id));
    const left = until - Date.now();
    if (restart || signal.aborted || version !== known || left <= 0) return { order, menu, version, restart };
    await nextChange(seen, order?.pending?.method === "codi" ? Math.min(left, CHECK_EVERY_MS) : left, signal);
  }
}

const openOrderId = async (tableId: number) =>
  (await get<{ id: number }>(
    `SELECT o.id FROM dining_tables t JOIN orders o ON ${ORDER_OF_TABLE} WHERE t.id = $1 AND o.paid_at IS NULL`,
    tableId,
  ))?.id;

async function openOrder(tableId: number) {
  const id = await openOrderId(tableId);
  if (!id) throw new PosError(409, "La mesa no tiene un pedido abierto");
  return getOrder(id);
}

/** Abre la cuenta de la mesa si no tiene. En la pantalla para llevar, el cliente que llega empieza un pedido nuevo. */
async function ensureOrder(tableId: number) {
  const station = await get<{ kind: TableKind }>("SELECT kind FROM dining_tables WHERE id = $1", tableId);
  if (station?.kind !== "llevar") {
    await run("INSERT INTO orders (table_id) VALUES ($1) ON CONFLICT DO NOTHING", tableId);
    return;
  }
  if (await openOrderId(tableId)) return;
  const { rows } = await run<{ id: number }>(
    "INSERT INTO orders (table_id, takeout, track) VALUES ($1, 1, $2) RETURNING id",
    tableId,
    randomUUID(),
  );
  await run("UPDATE dining_tables SET current_order = $1 WHERE id = $2", rows[0].id, tableId);
}

/** Llegó alguien a la mesa: su pedido abierto es lo que despierta la pantalla. */
export async function assignTable(tableId: number) {
  if (!(await tables()).some((t) => t.id === tableId)) throw new PosError(404, "La mesa no existe");
  await ensureOrder(tableId);
  return openOrder(tableId);
}

/** Se fueron sin pedir: la pantalla se vuelve a dormir. */
export async function releaseTable(tableId: number) {
  return transaction(async () => {
    const order = await openOrder(tableId);
    if (order.items.length) throw new PosError(409, "La mesa tiene platillos en su cuenta");
    await run("UPDATE orders SET paid_at = $1 WHERE id = $2", Date.now(), order.id);
    return getOrder(order.id);
  });
}

/** Ordena lo que el comensal agregó. Repetirlo no duplica nada. */
export async function placeOrder(tableId: number) {
  return transaction(async () => {
    const { id } = await openOrder(tableId);
    await run("UPDATE order_items SET ordered = 1 WHERE order_id = $1", id);
    return getOrder(id);
  });
}

/** El personal puede corregir una cuenta que ya se empezó a pagar; el comensal no. */
async function editableOrder(tableId: number, staff: boolean) {
  const order = await openOrder(tableId);
  if (staff) {
    if (order.pending) throw new PosError(409, "Primero cancela el cobro que está en la pantalla");
  // Para llevar se puede agregar más mientras lo preparan; el extra se paga aparte.
  } else if (order.takeout ? order.charges.length : order.status !== "open")
    throw new PosError(409, "La cuenta ya se está pagando");
  return order;
}

async function chosenOptions(productId: number, options: unknown) {
  const product = (await products()).find((p) => p.id === productId);
  if (!Array.isArray(options) || options.some((o) => !product?.options.includes(o)))
    throw new PosError(422, "Opción no disponible");
  return product?.optionDetails.filter((o) => options.includes(optionText(o))) ?? [];
}

export async function addItem(tableId: number, productId: number, quantity: unknown = 1, options: unknown = [], staff = false) {
  checkQuantity(quantity, 1, 99);
  return transaction(async () => {
    const product = (await products()).find((p) => p.id === productId);
    if (!product) throw new PosError(404, "El platillo no existe");
    const chosen = await chosenOptions(productId, options);
    const json = JSON.stringify(chosen);
    const priceCents = product.priceCents + extrasCents(chosen);
    await ensureOrder(tableId);
    const order = await editableOrder(tableId, staff);
    await takeStock(productId, product.name, quantity);
    const same = order.items.find(
      (i) => i.ordered === staff && !i.delivered && i.productId === productId && i.priceCents === priceCents && JSON.stringify(i.optionDetails) === json,
    );
    if (same) {
      checkQuantity(same.quantity + quantity, 1, 99);
      await run("UPDATE order_items SET quantity = quantity + $1 WHERE id = $2", quantity, same.id);
    } else {
      await run(
        "INSERT INTO order_items (order_id, product_id, name, price_cents, options, quantity, ordered) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        order.id,
        productId,
        product.name,
        priceCents,
        json,
        quantity,
        Number(staff),
      );
    }
    return getOrder(order.id);
  });
}

/** Cambia cantidad y opciones de un platillo; con cantidad 0 lo quita. */
export async function updateItem(tableId: number, itemId: number, quantity: unknown, options: unknown, staff = false) {
  checkQuantity(quantity, 0, 99);
  return transaction(async () => {
    const order = await editableOrder(tableId, staff);
    const item = order.items.find((i) => i.id === itemId);
    if (!item) throw new PosError(404, "El platillo no está en el pedido");
    if (item.ordered && !staff) throw new PosError(409, `${item.name} ya se ordenó. Pide al personal que lo cambie`);
    const covered = item.quantity - item.unpaid;
    if (quantity < covered) throw new PosError(409, `Ya se pagaron ${covered} de ${item.name}`);
    // Sin opciones nuevas se conservan las que tenía, aunque el menú haya cambiado.
    const chosen = options === undefined ? item.optionDetails : await chosenOptions(item.productId, options);
    const priceCents = item.priceCents - extrasCents(item.optionDetails) + extrasCents(chosen);
    // Si alguien paga un QR cancelado, era por el precio anterior: ya no cubre este platillo.
    if (priceCents !== item.priceCents) await run("DELETE FROM payment_items WHERE item_id = $1", itemId);
    await takeStock(item.productId, item.name, quantity - item.quantity);
    await run(
      "UPDATE order_items SET quantity = $1, price_cents = $2, options = $3 WHERE id = $4",
      quantity, priceCents, JSON.stringify(chosen), itemId,
    );
    // Si el personal quita lo único que faltaba por pagar, la cuenta queda pagada.
    await closeIfPaid(order.id);
    return getOrder(order.id);
  });
}

/** Marca como entregados los platillos que vio el personal; si cambiaron antes o no se han ordenado, no. */
export async function deliver(orderId: number, seen: unknown) {
  if (!Array.isArray(seen)) throw new PosError(422, "Faltan los platillos");
  return transaction(async () => {
    const { items } = await getOrder(orderId);
    for (const line of seen) {
      const item = items.find((i) => i.id === line?.id);
      if (!item?.ordered || item.quantity !== line.quantity || JSON.stringify(item.options) !== JSON.stringify(line.options))
        throw new PosError(409, "El pedido acaba de cambiar. Revísalo antes de marcarlo como entregado");
      await run("UPDATE order_items SET delivered = 1 WHERE id = $1", item.id);
    }
    return getOrder(orderId);
  });
}

/** Descuento a toda la cuenta, en porcentaje o en centavos. Reemplaza al anterior; con 0 se quita. */
export async function setDiscount(orderId: number, percent: unknown, cents: unknown) {
  return transaction(async () => {
    const order = await editableOrder((await getOrder(orderId)).tableId, true);
    if (order.id !== orderId) throw new PosError(409, "La cuenta ya se cerró");
    const amount = percent ?? cents;
    if (!Number.isInteger(amount) || (amount as number) < 0) throw new PosError(422, "El descuento debe ser un número entero");
    if (percent != null && (percent as number) > 100) throw new PosError(422, "El descuento no puede pasar de 100 %");
    if (percent == null && (cents as number) > order.subtotalCents)
      throw new PosError(422, "El descuento no puede ser mayor que la cuenta");
    await run(
      "UPDATE orders SET discount_percent = $1, discount_cents = $2 WHERE id = $3",
      percent == null ? 0 : (amount as number),
      percent == null ? (amount as number) : 0,
      orderId,
    );
    return getOrder(orderId);
  });
}

async function cancellableOrder(orderId: number) {
  const order = await getOrder(orderId);
  if (order.paidAt) throw new PosError(409, "La cuenta ya se cerró");
  if (order.paid.length) throw new PosError(409, "Ya se recibió un pago. Quita los platillos que faltan o cóbralos en caja");
  return order;
}

/** Cancela la cuenta completa: no se cobra y la mesa queda libre. */
export async function cancelOrder(orderId: number) {
  await cancellableOrder(orderId);
  await voidPending(orderId);
  return transaction(async () => {
    // Lo que ya se llevó a la mesa no regresa al inventario.
    for (const item of (await cancellableOrder(orderId)).items)
      if (!item.delivered) await takeStock(item.productId, item.name, -item.quantity);
    await run("UPDATE orders SET paid_at = $1, cancelled = 1 WHERE id = $2", Date.now(), orderId);
    return getOrder(orderId);
  });
}

// --- Pagos ---

/** Qué cubriría un pago: la selección del comensal o, sin ella, todo lo que falta. Con `several`, aunque haya otros cobros en curso. */
function quote(order: Order, selection?: unknown, several = false) {
  if (order.pending && !several) throw new PosError(409, "Ya hay un QR esperando pago");
  if (!order.takeout && order.items.some((i) => !i.ordered))
    throw new PosError(409, "Hay platillos sin ordenar. Ordénalos o quítalos");
  const lines = new Map<number, number>();
  if (selection === undefined) {
    for (const item of order.items) if (item.unpaid) lines.set(item.id, item.unpaid);
  } else {
    if (!Array.isArray(selection)) throw new PosError(422, "La selección no es válida");
    for (const line of selection as Selection) {
      const item = order.items.find((i) => i.id === line?.itemId);
      if (!item || lines.has(item.id)) throw new PosError(422, "La selección no es válida");
      checkQuantity(line.quantity, 1, item.unpaid);
      lines.set(item.id, line.quantity);
    }
  }
  if (!lines.size) throw new PosError(422, "No hay platillos por pagar");
  const grossCents = order.items.reduce((sum, i) => sum + i.priceCents * (lines.get(i.id) ?? 0), 0);
  // A cada quien le toca descuento según lo que paga; el último se lleva lo que quede.
  const discountCents = grossCents && Math.round((order.discountLeftCents * grossCents) / unpaidCents(order.items));
  return { lines, baseCents: grossCents - discountCents, discountCents };
}

async function insertPayment(
  orderId: number,
  lines: Map<number, number>,
  p: Omit<Payment, "id" | "createdAt" | "phone"> & { codiId: string | null; phone?: string | null },
) {
  const now = Date.now();
  const { rows } = await run<{ id: number }>(
    `INSERT INTO payments (order_id, method, status, base_cents, tip_cents, discount_cents, created_at, codi_id, qr_string, expires_at, phone)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    orderId, p.method, p.status, p.baseCents, p.tipCents, p.discountCents, now, p.codiId, p.qrString, now + QR_SECONDS * 1000,
    p.phone ?? null,
  );
  for (const [itemId, quantity] of lines)
    await run("INSERT INTO payment_items (payment_id, item_id, quantity) VALUES ($1, $2, $3)", rows[0].id, itemId, quantity);
}

const tip = (baseCents: number, percent: number) => Math.round((baseCents * percent) / 100);

function checkCharge(baseCents: number) {
  if (!baseCents) throw new PosError(409, "No hay nada por cobrar. Pide al personal que cierre la cuenta");
}

/**
 * Deja en curso el cobro de lo elegido: con QR de CoDi, con CoDi mandado al celular (`push`)
 * o en efectivo, que confirma el personal. Para llevar, `phone` es obligatorio: identifica el pedido.
 */
async function charge(
  tableId: number, tipPercent: unknown, selection: unknown, method: "codi" | "efectivo", several: boolean,
  phone?: string, push = phone !== undefined,
) {
  checkQuantity(tipPercent, 0, 100);
  if (phone !== undefined && !/^[0-9]{10}$/.test(phone)) throw new PosError(422, "El celular debe tener 10 dígitos");
  const order = await openOrder(tableId);
  if (order.takeout && !phone) throw new PosError(422, "Escribe tu celular de 10 dígitos para identificar tu pedido");
  const { baseCents } = quote(order, selection, several);
  checkCharge(baseCents);
  const tipCents = tip(baseCents, tipPercent);
  const concept = order.takeout ? `Orden ${order.id} para llevar` : `${order.table} cuenta ${order.id}`;
  const codi = { amountCents: baseCents + tipCents, concept, numRef: order.id, seconds: QR_SECONDS };
  const sent = method === "efectivo" ? null : await (
    push && phone
      ? sendPush({ ...codi, phone }).then((pn) => ({ id: pn.transactionId, qrString: null }))
      : createQr(codi)
  ).catch((error) => {
    console.error(error);
    const what = push ? "mandar el cobro al celular" : "generar el QR";
    // El motivo ayuda al personal a corregirlo; no trae la llave.
    const reason = error instanceof NoConnection ? `No hay internet para ${what}` : `No se pudo ${what} (${error.message})`;
    throw new PosError(502, `${reason}. Puedes pagar en efectivo`);
  });
  return transaction(async () => {
    // La cuenta pudo cambiar mientras pey creaba el QR.
    const now = quote(await openOrder(tableId), selection, several);
    if (now.baseCents !== baseCents) throw new PosError(409, "La cuenta cambió, intenta de nuevo");
    await insertPayment(order.id, now.lines, {
      method, status: "pending", baseCents, tipCents, discountCents: now.discountCents,
      codiId: sent?.id ?? null, qrString: sent?.qrString ?? null, phone: push ? phone?.slice(-4) : null,
    });
    if (order.takeout) await run("UPDATE orders SET phone = $1 WHERE id = $2", phone!.slice(-4), order.id);
    return getOrder(order.id);
  });
}

/** Genera el QR de toda la cuenta o, con `selection`, el de un comensal. Con `push`, el cobro llega al celular. */
export const createPayment = (tableId: number, tipPercent: unknown, selection?: unknown, phone?: string, push = false) =>
  charge(tableId, tipPercent, selection, "codi", false, phone, push);

/** Deja la cuenta esperando a que el personal reciba el efectivo. Con `selection`, la de un comensal. */
export const requestCash = (tableId: number, tipPercent: unknown, selection?: unknown, phone?: string) =>
  charge(tableId, tipPercent, selection, "efectivo", false, phone, false);

/** El personal cobra a un comensal desde el panel; puede haber varios cobros a la vez. Con `phone`, CoDi llega a su celular. */
export async function chargeShare(
  orderId: number, tipPercent: unknown, selection: unknown, method: "codi" | "efectivo", phone?: string,
) {
  const { tableId, paidAt } = await getOrder(orderId);
  if (paidAt) throw new PosError(409, "La cuenta ya se cerró");
  if (!Array.isArray(selection) || !selection.length) throw new PosError(422, "Elige los platillos de este comensal");
  return charge(tableId, tipPercent, selection, method, true, phone);
}

async function chargeOf(paymentId: number) {
  const payment = await get<{ orderId: number }>('SELECT order_id AS "orderId" FROM payments WHERE id = $1', paymentId);
  if (!payment) throw new PosError(404, "Ese cobro no existe");
  // Por si lo acaban de pagar con el QR.
  await syncPayments(payment.orderId, 0);
  return payment.orderId;
}

/** Quien no puede pagar con el QR le da el efectivo al personal: el QR se cancela y su parte queda pagada. */
export async function payShareInCash(paymentId: number) {
  const orderId = await chargeOf(paymentId);
  return transaction(async () => {
    const { changes } = await run(
      "UPDATE payments SET status = 'void' WHERE id = $1 AND status = 'pending' AND method = 'codi'",
      paymentId,
    );
    if (!changes) throw new PosError(409, "Ese QR ya se pagó o se canceló");
    const { rows } = await run<{ id: number }>(
      `INSERT INTO payments (order_id, method, status, base_cents, tip_cents, discount_cents, created_at)
       SELECT order_id, 'efectivo', 'paid', base_cents, tip_cents, discount_cents, $2 FROM payments WHERE id = $1
       RETURNING id`,
      paymentId,
      Date.now(),
    );
    await run(
      "INSERT INTO payment_items (payment_id, item_id, quantity) SELECT $2, item_id, quantity FROM payment_items WHERE payment_id = $1",
      paymentId,
      rows[0].id,
    );
    await closeIfPaid(orderId);
    return getOrder(orderId);
  });
}

/** Cancela un solo cobro en curso, salvo que ya se haya pagado. */
export async function cancelShare(paymentId: number) {
  const orderId = await chargeOf(paymentId);
  const { changes } = await run("UPDATE payments SET status = 'void' WHERE id = $1 AND status = 'pending'", paymentId);
  if (!changes) throw new PosError(409, "Ese cobro ya se pagó o se canceló");
  await closeIfPaid(orderId);
  return getOrder(orderId);
}

/** El personal ya recibió el efectivo. */
export async function confirmCash(paymentId: number) {
  return transaction(async () => {
    const { changes } = await run(
      "UPDATE payments SET status = 'paid' WHERE id = $1 AND status = 'pending' AND method = 'efectivo'",
      paymentId,
    );
    if (!changes) throw new PosError(409, "Ese cobro ya se confirmó o se canceló");
    const { orderId } = (await get<{ orderId: number }>('SELECT order_id AS "orderId" FROM payments WHERE id = $1', paymentId))!;
    await closeIfPaid(orderId);
    return getOrder(orderId);
  });
}

async function closeIfPaid(orderId: number) {
  const order = await getOrder(orderId);
  if (!order.pending && order.items.length && order.items.every((i) => !i.unpaid))
    await run("UPDATE orders SET paid_at = $1 WHERE id = $2 AND paid_at IS NULL AND takeout = 0", Date.now(), orderId);
}

const checking = new Map<number, Promise<void>>();
let offlineUntil = 0;

/**
 * Pregunta a pey por los QR sin pagar. Incluye los cancelados hasta que vencen:
 * pey no permite anularlos, así que alguien aún podría pagarlos.
 */
export async function syncPayments(orderId: number | null = null, everyMs = CHECK_EVERY_MS) {
  const now = Date.now();
  if (everyMs && now < offlineUntil) return;
  const due = await all<{ id: number; orderId: number; codiId: string; amountCents: number; expiresAt: number; phone: string | null }>(
    `SELECT id, order_id AS "orderId", codi_id AS "codiId", base_cents + tip_cents AS "amountCents", expires_at AS "expiresAt", phone
     FROM payments
     WHERE method = 'codi' AND checked_at <= $1 AND ($2::integer IS NULL OR order_id = $2)
       AND (status = 'pending' OR (status = 'void' AND checked_at < expires_at + ${GRACE_MS}))`,
    now - everyMs,
    orderId,
  );
  const checks = due.map((p) => {
    const check = async () => {
      let cents: number;
      try {
        // Un cobro al celular se paga completo o no se paga.
        cents = p.phone ? ((await pushPaid(p.codiId)) ? p.amountCents : 0) : await paidCents(p.codiId);
      } catch (error) {
        console.error(error);
        if (error instanceof NoConnection) offlineUntil = Date.now() + OFFLINE_RETRY_MS;
        return;
      }
      await transaction(async () => {
        await runQuiet("UPDATE payments SET checked_at = $1 WHERE id = $2", now, p.id);
        if (cents >= p.amountCents) {
          // Si la cuenta ya estaba cerrada es un cobro repetido: su descuento no cuenta otra vez.
          await run(
            `UPDATE payments SET status = 'paid', discount_cents =
               CASE WHEN (SELECT paid_at FROM orders WHERE id = order_id) IS NULL THEN discount_cents ELSE 0 END
             WHERE id = $1`,
            p.id,
          );
        } else if (now > p.expiresAt + GRACE_MS) {
          await run("UPDATE payments SET status = 'void' WHERE id = $1 AND status = 'pending'", p.id);
        }
        await closeIfPaid(p.orderId);
      });
    };
    const running = checking.get(p.id) ?? check().finally(() => checking.delete(p.id));
    checking.set(p.id, running);
    return running;
  });
  // Lo que no alcance a responder termina en segundo plano.
  await Promise.race([Promise.all(checks), setTimeout(CHECK_WAIT_MS, undefined, { ref: false })]);
}

async function voidPending(orderId: number) {
  await syncPayments(orderId, 0);
  await run("UPDATE payments SET status = 'void' WHERE order_id = $1 AND status = 'pending'", orderId);
  // Un QR cancelado antes pudo pagarse después y ya cubrir todo.
  await closeIfPaid(orderId);
}

/** Cancela el QR o el cobro en efectivo, salvo que ya se haya pagado. */
export async function cancelPayment(tableId: number) {
  const { id } = await openOrder(tableId);
  await voidPending(id);
  return getOrder(id);
}

/** Cobra en caja (efectivo o terminal) lo que falte de la cuenta. */
export async function payAtCounter(orderId: number) {
  await voidPending(orderId);
  return transaction(async () => {
    const order = await getOrder(orderId);
    const { lines, baseCents, discountCents } = quote(order);
    await insertPayment(orderId, lines, {
      method: "caja", status: "paid", baseCents, tipCents: 0, discountCents, codiId: null, qrString: null,
    });
    await closeIfPaid(orderId);
    return getOrder(orderId);
  });
}

// --- Para llevar ---

/** Lo ve quien tenga la liga: el cliente sigue su pedido desde su celular. */
export async function trackedOrder(track: string) {
  const order = await get<{ id: number }>("SELECT id FROM orders WHERE track = $1", track);
  return order ? getOrder(order.id) : null;
}

/** El cliente terminó en la pantalla para llevar: lo que no pagó se quita y la pantalla queda para el siguiente. */
export async function leaveTakeout(tableId: number) {
  return transaction(async () => {
    const station = await get<{ current: number | null }>(
      "SELECT current_order AS current FROM dining_tables WHERE id = $1 AND kind = 'llevar'",
      tableId,
    );
    if (!station) throw new PosError(409, "Esta pantalla no es para llevar");
    const order = station.current && (await getOrder(station.current));
    // Un cobro en curso todavía se puede pagar desde el celular: ese pedido se queda como está.
    if (order && !order.paidAt && !order.charges.length) {
      for (const item of order.items) {
        if (!item.unpaid) continue;
        await takeStock(item.productId, item.name, -item.unpaid);
        await run("UPDATE order_items SET quantity = quantity - $1 WHERE id = $2", item.unpaid, item.id);
      }
      if (!order.paid.length) await run("UPDATE orders SET paid_at = $1, cancelled = 1 WHERE id = $2", Date.now(), order.id);
    }
    await run("UPDATE dining_tables SET current_order = NULL WHERE id = $1", tableId);
    return null;
  });
}

/** "Agregar a mi pedido": con su número de orden y su celular, el cliente vuelve a abrirlo para pedir más. */
export async function resumeTakeout(tableId: number, number: unknown, phone: unknown) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  const order =
    Number.isInteger(number) && digits.length >= 4
      ? await get<{ id: number }>(
          "SELECT id FROM orders WHERE id = $1 AND takeout = 1 AND paid_at IS NULL AND phone = $2",
          number,
          digits.slice(-4),
        )
      : undefined;
  if (!order) throw new PosError(404, "No encontramos un pedido en curso con ese número y celular");
  await leaveTakeout(tableId);
  await run("UPDATE dining_tables SET current_order = $1 WHERE id = $2", order.id, tableId);
  // Pudo pagar desde su celular mientras no estaba en la pantalla.
  await syncPayments(order.id, 0);
  return getOrder(order.id);
}

async function takeoutOrder(orderId: number) {
  const order = await getOrder(orderId);
  if (!order.takeout) throw new PosError(409, "Ese pedido no es para llevar");
  if (order.paidAt) throw new PosError(409, "Ese pedido ya se cerró");
  return order;
}

/** La cocina lo terminó: el cliente ve "Listo para recoger". */
export async function markReady(orderId: number) {
  const order = await takeoutOrder(orderId);
  if (!order.paid.length) throw new PosError(409, "Ese pedido todavía no se paga");
  await run("UPDATE orders SET ready_at = $1 WHERE id = $2", Date.now(), orderId);
  return getOrder(orderId);
}

/** El cliente lo recogió: el pedido se cierra. */
export async function pickUp(orderId: number) {
  await syncPayments(orderId, 0);
  return transaction(async () => {
    const order = await takeoutOrder(orderId);
    if (!order.items.length || order.charges.length || order.items.some((i) => i.unpaid))
      throw new PosError(409, "Falta pagar parte del pedido. Espera el pago o cóbralo en caja");
    await run("UPDATE orders SET paid_at = $1 WHERE id = $2", Date.now(), orderId);
    return getOrder(orderId);
  });
}

// --- Reportes ---

export type DaySales = {
  key: string;
  label: string;
  dateLabel: string;
  totalCents: number;
  isToday: boolean;
};

export type SalesReport = {
  today: {
    totalCents: number;
    tipsCents: number;
    orders: number;
    averageCents: number;
  };
  byMethod: { codi: number; caja: number; efectivo: number };
  last7: DaySales[];
  last7Cents: number;
  topProducts: { name: string; quantity: number; totalCents: number }[];
};

const localDayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Ventas de hoy y de los últimos 7 días, con medios de pago y platillos más vendidos. */
export async function salesReport(): Promise<SalesReport> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const first = new Date(today);
  first.setDate(first.getDate() - 6);

  const payments = await all<{ method: string; baseCents: number; tipCents: number; createdAt: number }>(
    `SELECT method, base_cents AS "baseCents", tip_cents AS "tipCents", created_at AS "createdAt"
     FROM payments WHERE status = 'paid' AND created_at >= $1 ORDER BY created_at`,
    first.getTime(),
  );

  const last7: DaySales[] = [];
  const byDay = new Map<string, number>();
  for (let i = 0; i < 7; i++) {
    const date = new Date(first);
    date.setDate(first.getDate() + i);
    const key = localDayKey(date);
    last7.push({
      key,
      label: date.toLocaleDateString("es-MX", { weekday: "short" }).replace(".", ""),
      dateLabel: date.toLocaleDateString("es-MX", { day: "numeric", month: "short" }),
      totalCents: 0,
      isToday: key === localDayKey(today),
    });
    byDay.set(key, i);
  }

  const todayStart = today.getTime();
  let todayTotal = 0;
  let todayTips = 0;
  const byMethod = { codi: 0, caja: 0, efectivo: 0 };

  for (const payment of payments) {
    const date = new Date(payment.createdAt);
    const index = byDay.get(localDayKey(date));
    if (index !== undefined) last7[index].totalCents += payment.baseCents;
    if (payment.createdAt >= todayStart) {
      todayTotal += payment.baseCents;
      todayTips += payment.tipCents;
      if (payment.method === "codi" || payment.method === "caja" || payment.method === "efectivo")
        byMethod[payment.method] += payment.baseCents + payment.tipCents;
    }
  }

  const orders = (await get<{ total: number }>(
    "SELECT COUNT(*) AS total FROM orders WHERE paid_at >= $1 AND cancelled = 0",
    todayStart,
  ))!.total;

  const topProducts = await all<{ name: string; quantity: number; totalCents: number }>(
    `SELECT oi.name, SUM(oi.quantity) AS quantity, SUM(oi.price_cents * oi.quantity) AS "totalCents"
     FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.paid_at >= $1 AND o.cancelled = 0 AND oi.quantity > 0
     GROUP BY oi.name ORDER BY quantity DESC, "totalCents" DESC LIMIT 5`,
    first.getTime(),
  );

  return {
    today: {
      totalCents: todayTotal,
      tipsCents: todayTips,
      orders,
      averageCents: orders ? Math.round(todayTotal / orders) : 0,
    },
    byMethod,
    last7,
    last7Cents: last7.reduce((sum, day) => sum + day.totalCents, 0),
    topProducts,
  };
}
