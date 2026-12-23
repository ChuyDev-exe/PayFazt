// Servidor de la demo: responde en el navegador las mismas rutas /api/device/* que el servidor real,
// sin base de datos ni pey. El QR de cobro es un texto falso que no se puede pagar.
// servidor.test.ts compara cada respuesta con la de Libs/Pos.ts para que no se desfasen.
import type { Item, Option, Payment, Product } from "../../Libs/Pos.ts";
import { qrRows } from "../../Libs/Qr.ts";

export type Kind = "mesa" | "llevar";
export type Reply = { status: number; headers: Record<string, string>; body: string };

type Line = Omit<Item, "options" | "unpaid">;
type Pay = Payment & { lines: Map<number, number> };
type Ord = {
  id: number;
  items: Line[];
  payments: Pay[];
  paidAt: number | null;
  cancelled: boolean;
  readyAt: number | null;
  track: string | null;
  takeout: boolean;
  /** Para llevar: últimos 4 dígitos del celular con que pagó; con ellos vuelve a abrir su pedido. */
  phone: string | null;
};

/** Menú de la demo; servidor.test.ts da de alta los mismos platillos en el servidor real. */
export const MENU: { name: string; description: string; priceCents: number; options: Option[]; stock?: number }[] = [
  { name: "Tacos al pastor", description: "Tortilla de maíz, carne al pastor, piña y cebolla", priceCents: 9800, options: [
    { name: "cebolla", priceCents: 0, included: true },
    { name: "piña", priceCents: 0, included: true },
    { name: "Queso", priceCents: 1500, included: false },
  ] },
  { name: "Enchiladas verdes", description: "Pollo, salsa verde, crema y queso fresco", priceCents: 12500, options: [
    { name: "crema", priceCents: 0, included: true },
  ] },
  { name: "Pozole rojo", description: "Maíz, cerdo, rábano y lechuga", priceCents: 11000, options: [] },
  { name: "Esquites", description: "Elote, mayonesa, queso y chile", priceCents: 5500, options: [] },
  { name: "Agua de jamaica", description: "Flor de jamaica y azúcar", priceCents: 3500, options: [] },
  { name: "Café de olla", description: "Canela y piloncillo", priceCents: 3800, options: [] },
  { name: "Flan", description: "Huevo, leche y caramelo", priceCents: 4800, options: [], stock: 3 },
];

class DemoError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const text = (o: Option) => (o.included ? `Sin ${o.name}` : o.name);
const extras = (options: Option[]) => options.reduce((sum, o) => sum + o.priceCents, 0);
function checkQuantity(quantity: unknown, min: number, max: number): asserts quantity is number {
  if (!Number.isInteger(quantity) || (quantity as number) < min || (quantity as number) > max)
    throw new DemoError(422, `La cantidad debe estar entre ${min} y ${max}`);
}
// No hace falta que sea criptográfico: solo detecta si el pedido cambió.
function hash(value: unknown) {
  let h = 2166136261;
  for (const c of JSON.stringify(value)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0");
}

export class DemoServer {
  readonly table: string;
  private orders: Ord[] = [];
  private current: number | null = null;
  private nextOrder: number;
  private nextId = 1;
  private stock = new Map<number, number | null>();
  private listeners = new Set<() => void>();
  /** Cambia con cada modificación; sirve para useSyncExternalStore. */
  revision = 0;

  readonly kind: Kind;
  private holdMs: number;

  constructor(kind: Kind, holdMs = 25_000) {
    this.kind = kind;
    this.holdMs = holdMs;
    this.table = kind === "mesa" ? "Mesa 1" : "Para llevar";
    this.nextOrder = kind === "mesa" ? 12 : 87;
    MENU.forEach((p, i) => this.stock.set(i + 1, p.stock ?? null));
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private changed() {
    this.revision++;
    for (const listener of this.listeners) listener();
  }

  menu(): Product[] {
    return MENU.map((p, i) => ({
      id: i + 1,
      name: p.name,
      description: p.description,
      priceCents: p.priceCents,
      options: p.options.map(text),
      optionDetails: p.options,
      stock: this.stock.get(i + 1)!,
      available: this.stock.get(i + 1) !== 0,
      photo: null,
    })).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** El pedido con la misma forma que `getOrder` del servidor real. */
  view(o: Ord) {
    const charging = o.payments.filter((p) => p.status === "pending");
    const paid = o.payments.filter((p) => p.status === "paid");
    const covered = (id: number) =>
      o.payments.reduce((sum, p) => sum + (p.status === "void" ? 0 : (p.lines.get(id) ?? 0)), 0);
    const items: Item[] = o.items
      .filter((i) => i.quantity > 0)
      .map((i) => {
        const unpaid = Math.max(0, i.quantity - covered(i.id));
        return { ...i, options: i.optionDetails.map(text), ordered: o.takeout ? !unpaid : i.ordered, unpaid };
      });
    const subtotalCents = items.reduce((sum, i) => sum + i.priceCents * i.quantity, 0);
    const totalCents = o.cancelled ? 0 : subtotalCents;
    const paidCents = paid.reduce((sum, p) => sum + p.baseCents, 0);
    const ready = !!o.readyAt && paid.every((p) => p.createdAt < o.readyAt!);
    const takeoutStatus = charging.length
      ? "paying"
      : paid.length && !items.some((i) => i.unpaid) ? (ready ? "ready" : "preparing") : "open";
    const pending = charging[0];
    const plain = ({ id, method, status, baseCents, tipCents, discountCents, createdAt, qrString, phone }: Pay): Payment =>
      ({ id, method, status, baseCents, tipCents, discountCents, createdAt, qrString, phone });
    return {
      id: o.id,
      tableId: 1,
      table: this.table,
      paidAt: o.paidAt,
      discountPercent: 0,
      track: o.track,
      status: o.cancelled
        ? "cancelled"
        : o.paidAt ? (o.takeout ? "delivered" : "paid") : o.takeout ? takeoutStatus : charging.length + paid.length ? "paying" : "open",
      takeout: o.takeout,
      ready,
      items,
      paid: paid.map(plain),
      subtotalCents,
      discountCents: 0,
      discountLeftCents: 0,
      totalCents,
      paidCents,
      tipCents: paid.reduce((sum, p) => sum + p.tipCents, 0),
      overpaidCents: Math.max(0, paidCents - totalCents),
      pending: pending && {
        id: pending.id,
        method: pending.method,
        amountCents: pending.baseCents + pending.tipCents,
        qrString: pending.qrString,
      },
      charges: charging.map((p) => ({
        id: p.id,
        method: p.method,
        baseCents: p.baseCents,
        tipCents: p.tipCents,
        discountCents: p.discountCents,
        amountCents: p.baseCents + p.tipCents,
        qrString: p.qrString,
        phone: p.phone,
        items: [...p.lines].map(([itemId, quantity]) => ({ itemId, quantity })),
      })),
    };
  }

  /** Lo que ve la pantalla: en la mesa el último pedido; para llevar, el del cliente actual. */
  lastOrder() {
    const o = this.kind === "mesa" ? this.orders.at(-1) : this.orders.find((x) => x.id === this.current);
    return o && !o.cancelled ? this.view(o) : null;
  }

  private open() {
    const o = this.kind === "mesa" ? this.orders.find((x) => !x.paidAt) : this.orders.find((x) => x.id === this.current && !x.paidAt);
    if (!o) throw new DemoError(409, "La mesa no tiene un pedido abierto");
    return o;
  }

  private ensureOrder() {
    if (this.orders.some((x) => !x.paidAt && (this.kind === "mesa" || x.id === this.current))) return;
    const o: Ord = {
      id: this.nextOrder++, items: [], payments: [], paidAt: null, cancelled: false, readyAt: null, phone: null,
      takeout: this.kind === "llevar", track: this.kind === "llevar" ? crypto.randomUUID() : null,
    };
    this.orders.push(o);
    if (o.takeout) this.current = o.id;
  }

  private closeIfPaid(o: Ord) {
    const v = this.view(o);
    if (!v.pending && v.items.length && v.items.every((i) => !i.unpaid) && !o.takeout) o.paidAt = Date.now();
  }

  private takeStock(productId: number, name: string, units: number) {
    const left = this.stock.get(productId);
    if (left == null) return;
    if (left < units) throw new DemoError(409, `Ya no hay suficiente ${name}`);
    this.stock.set(productId, left - units);
  }

  private editable() {
    const o = this.open();
    const v = this.view(o);
    if (o.takeout ? v.charges.length : v.status !== "open") throw new DemoError(409, "La cuenta ya se está pagando");
    return o;
  }

  private chosen(product: Product, options: unknown) {
    if (!Array.isArray(options) || options.some((o) => !product.options.includes(o)))
      throw new DemoError(422, "Opción no disponible");
    return product.optionDetails.filter((o) => options.includes(text(o)));
  }

  addItem(productId: unknown, quantity: unknown = 1, options: unknown = []) {
    checkQuantity(quantity, 1, 99);
    const product = this.menu().find((p) => p.id === productId);
    if (!product) throw new DemoError(404, "El platillo no existe");
    const chosen = this.chosen(product, options);
    const priceCents = product.priceCents + extras(chosen);
    this.ensureOrder();
    const o = this.editable();
    this.takeStock(product.id, product.name, quantity);
    const v = this.view(o);
    const same = v.items.find(
      (i) => !i.ordered && !i.delivered && i.productId === product.id && i.priceCents === priceCents && JSON.stringify(i.optionDetails) === JSON.stringify(chosen),
    );
    if (same) {
      checkQuantity(same.quantity + quantity, 1, 99);
      o.items.find((i) => i.id === same.id)!.quantity += quantity;
    } else {
      o.items.push({ id: this.nextId++, productId: product.id, name: product.name, priceCents, optionDetails: chosen, quantity, ordered: false, delivered: false });
    }
    return this.view(o);
  }

  updateItem(itemId: number, quantity: unknown, options: unknown) {
    checkQuantity(quantity, 0, 99);
    const o = this.editable();
    const item = this.view(o).items.find((i) => i.id === itemId);
    if (!item) throw new DemoError(404, "El platillo no está en el pedido");
    if (item.ordered) throw new DemoError(409, `${item.name} ya se ordenó. Pide al personal que lo cambie`);
    const covered = item.quantity - item.unpaid;
    if (quantity < covered) throw new DemoError(409, `Ya se pagaron ${covered} de ${item.name}`);
    const chosen = options === undefined ? item.optionDetails : this.chosen(this.menu().find((p) => p.id === item.productId)!, options);
    this.takeStock(item.productId, item.name, quantity - item.quantity);
    Object.assign(o.items.find((i) => i.id === itemId)!, {
      quantity, priceCents: item.priceCents - extras(item.optionDetails) + extras(chosen), optionDetails: chosen,
    });
    this.closeIfPaid(o);
    return this.view(o);
  }

  placeOrder() {
    const o = this.open();
    for (const item of o.items) item.ordered = true;
    return this.view(o);
  }

  /** QR de CoDi (falso), CoDi al celular o efectivo, como `createPayment` y `requestCash`. */
  pay(tipPercent: unknown, selection: unknown, method: "codi" | "efectivo", phone?: string, push = false) {
    checkQuantity(tipPercent, 0, 100);
    if (phone !== undefined && !/^[0-9]{10}$/.test(phone)) throw new DemoError(422, "El celular debe tener 10 dígitos");
    const o = this.open();
    const v = this.view(o);
    if (o.takeout && !phone) throw new DemoError(422, "Escribe tu celular de 10 dígitos para identificar tu pedido");
    if (v.pending) throw new DemoError(409, "Ya hay un QR esperando pago");
    if (!o.takeout && v.items.some((i) => !i.ordered)) throw new DemoError(409, "Hay platillos sin ordenar. Ordénalos o quítalos");
    const lines = new Map<number, number>();
    if (selection === undefined) {
      for (const item of v.items) if (item.unpaid) lines.set(item.id, item.unpaid);
    } else {
      if (!Array.isArray(selection)) throw new DemoError(422, "La selección no es válida");
      for (const line of selection) {
        const item = v.items.find((i) => i.id === line?.itemId);
        if (!item || lines.has(item.id)) throw new DemoError(422, "La selección no es válida");
        checkQuantity(line.quantity, 1, item.unpaid);
        lines.set(item.id, line.quantity);
      }
    }
    if (!lines.size) throw new DemoError(422, "No hay platillos por pagar");
    const baseCents = v.items.reduce((sum, i) => sum + i.priceCents * (lines.get(i.id) ?? 0), 0);
    if (!baseCents) throw new DemoError(409, "No hay nada por cobrar. Pide al personal que cierre la cuenta");
    const tipCents = Math.round((baseCents * tipPercent) / 100);
    const id = this.nextId++;
    o.payments.push({
      id, method, status: "pending", baseCents, tipCents, discountCents: 0, createdAt: Date.now(), lines,
      qrString: method === "codi" && !push ? `QRICO-DEMO|${o.id}|${baseCents + tipCents}|${id}` : null,
      phone: push ? phone!.slice(-4) : null,
    });
    if (o.takeout) o.phone = phone!.slice(-4);
    return this.view(o);
  }

  cancelPayment() {
    const o = this.open();
    for (const p of o.payments) if (p.status === "pending") p.status = "void";
    this.closeIfPaid(o);
    return this.view(o);
  }

  leaveTakeout() {
    if (this.kind !== "llevar") throw new DemoError(409, "Esta pantalla no es para llevar");
    const o = this.orders.find((x) => x.id === this.current);
    if (o && !o.paidAt && !this.view(o).charges.length) {
      for (const item of this.view(o).items) {
        if (!item.unpaid) continue;
        this.takeStock(item.productId, item.name, -item.unpaid);
        o.items.find((i) => i.id === item.id)!.quantity -= item.unpaid;
      }
      if (!o.payments.some((p) => p.status === "paid")) Object.assign(o, { paidAt: Date.now(), cancelled: true });
    }
    this.current = null;
    return null;
  }

  resumeTakeout(number: unknown, phone: unknown) {
    const digits = String(phone ?? "").replace(/\D/g, "");
    const o = Number.isInteger(number) && digits.length >= 4
      ? this.orders.find((x) => x.id === number && x.takeout && !x.paidAt && x.phone === digits.slice(-4))
      : undefined;
    if (!o) throw new DemoError(404, "No encontramos un pedido en curso con ese número y celular");
    this.leaveTakeout();
    this.current = o.id;
    return this.view(o);
  }

  qr(tracking: boolean, origin: string) {
    const o = this.lastOrder();
    const value = tracking ? o?.track && `${origin}/demo#orden-${o.id}` : o?.pending?.qrString;
    if (!value) throw new DemoError(404, "No hay un QR por mostrar");
    return qrRows(value).join("\n");
  }

  // --- Lo que hace el personal desde su panel ---

  /** Como si el comensal pagara el QR con su banco, o el personal recibiera el efectivo. */
  payPending() {
    const o = this.open();
    for (const p of o.payments) if (p.status === "pending") p.status = "paid";
    this.closeIfPaid(o);
    this.changed();
  }

  deliver() {
    for (const item of this.open().items) if (item.ordered) item.delivered = true;
    this.changed();
  }

  markReady() {
    const o = this.open();
    if (!o.payments.some((p) => p.status === "paid")) throw new DemoError(409, "Ese pedido todavía no se paga");
    o.readyAt = Date.now();
    this.changed();
  }

  pickUp() {
    const o = this.open();
    const v = this.view(o);
    if (!v.items.length || v.charges.length || v.items.some((i) => i.unpaid))
      throw new DemoError(409, "Falta pagar parte del pedido. Espera el pago o cóbralo en caja");
    o.paidAt = Date.now();
    this.changed();
  }

  /** Lo que la página necesita para habilitar los botones del personal. */
  state() {
    const o = this.lastOrder();
    return o && !o.paidAt ? o : null;
  }

  // --- Rutas del dispositivo ---

  private async watch(known: string | null) {
    const until = Date.now() + (known ? this.holdMs : 0);
    for (;;) {
      const order = this.lastOrder();
      const menu = hash(this.menu());
      const version = hash([order, menu]);
      const left = until - Date.now();
      if (version !== known || left <= 0) return { order, menu, version };
      await new Promise<void>((resolve) => {
        const stop = this.subscribe(() => done());
        const timer = setTimeout(() => done(), left);
        const done = () => {
          stop();
          clearTimeout(timer);
          resolve();
        };
      });
    }
  }

  private async route(method: string, url: URL, body: string | null) {
    const json = () => (body ? JSON.parse(body) : null);
    const path = url.pathname.replace(/\/+$/, "");
    if (method === "POST" && path === "/api/device/pair")
      return { code: String(1000 + Math.floor(Math.random() * 9000)), token: crypto.randomUUID(), expiresIn: 600 };
    if (method === "GET" && path === "/api/device/menu") return this.menu();
    if (method === "GET" && path === "/api/device/order") {
      const { order, menu, version } = await this.watch(url.searchParams.get("v"));
      return new Response(JSON.stringify(order), {
        headers: { "Content-Type": "application/json", "X-Version": version, "X-Menu": menu, "X-Kind": this.kind },
      });
    }
    if (method === "POST" && path === "/api/device/order") return this.placeOrder();
    if (method === "POST" && path === "/api/device/items") {
      const b = json();
      return this.addItem(b?.productId, b?.quantity, b?.options);
    }
    const item = path.match(/^\/api\/device\/items\/(\d+)$/);
    if (method === "PATCH" && item) {
      const b = json();
      return this.updateItem(Number(item[1]), b?.quantity, b?.options);
    }
    if (path === "/api/device/payments") {
      if (method === "DELETE") return this.cancelPayment();
      if (method === "POST") {
        const b = json();
        const phone = typeof b?.phone === "string" ? b.phone.replace(/[\s-]/g, "") : undefined;
        return b?.method === "efectivo"
          ? this.pay(b?.tipPercent ?? 0, b?.items, "efectivo", phone)
          : this.pay(b?.tipPercent ?? 0, b?.items, "codi", phone, b?.method === "celular");
      }
    }
    if (method === "GET" && path === "/api/device/qr")
      return new Response(this.qr(url.searchParams.has("seguimiento"), url.origin), { headers: { "Content-Type": "text/plain" } });
    if (path === "/api/device/takeout") {
      if (method === "DELETE") return this.leaveTakeout();
      if (method === "POST") {
        const b = json();
        return this.resumeTakeout(Number(b?.number), b?.phone);
      }
    }
    throw new DemoError(404, "Esa ruta no existe en la demo");
  }

  /**
   * Lo que llama el firmware compilado a WebAssembly en lugar de hacer la petición HTTP.
   * `path` es la ruta con su consulta, como `/api/device/order?v=ab12`; `body` es el JSON en texto o `null`.
   */
  request = async (method: string, path: string, body: string | null = null): Promise<Reply> => {
    const origin = typeof location === "undefined" ? "http://demo" : location.origin;
    let result: unknown;
    let status = 200;
    try {
      result = await this.route(method.toUpperCase(), new URL(path, origin), body);
      if (method.toUpperCase() !== "GET") this.changed();
    } catch (error) {
      status = error instanceof DemoError ? error.status : error instanceof SyntaxError ? 400 : 500;
      result = { error: error instanceof DemoError ? error.message : status === 400 ? "JSON inválido" : "Error interno" };
      if (status === 500) console.error(error);
    }
    if (result instanceof Response)
      return { status, headers: Object.fromEntries(result.headers), body: await result.text() };
    return { status, headers: { "content-type": "application/json" }, body: JSON.stringify(result) };
  };
}
