import { EventEmitter } from "node:events";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

const db = new DatabaseSync(process.env.POS_DB ?? "pos.db");

db.exec(`
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  options TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS dining_tables (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE
);
-- ESP32 que muestran su código y esperan a que el personal les asigne mesa.
CREATE TABLE IF NOT EXISTS pairings (
  code TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  table_id INTEGER NOT NULL REFERENCES dining_tables(id),
  paid_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_order ON orders(table_id) WHERE paid_at IS NULL;
-- Nombre y precio se copian al pedir. Quitar un platillo deja quantity = 0.
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  options TEXT NOT NULL,
  quantity INTEGER NOT NULL
);
-- status: pending | paid | void. method: codi | caja.
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  method TEXT NOT NULL,
  status TEXT NOT NULL,
  base_cents INTEGER NOT NULL,
  tip_cents INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  codi_id TEXT,
  qr_string TEXT,
  expires_at INTEGER,
  checked_at INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_payment ON payments(order_id) WHERE status = 'pending';
CREATE TABLE IF NOT EXISTS payment_items (
  payment_id INTEGER NOT NULL REFERENCES payments(id),
  item_id INTEGER NOT NULL REFERENCES order_items(id),
  quantity INTEGER NOT NULL,
  PRIMARY KEY (payment_id, item_id)
);
`);

export const all = <T>(sql: string, ...args: SQLInputValue[]) => db.prepare(sql).all(...args) as T[];
export const get = <T>(sql: string, ...args: SQLInputValue[]) => db.prepare(sql).get(...args) as T | undefined;
/** Escribe sin avisar a quienes esperan cambios. */
export const runQuiet = (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).run(...args);

export function run(sql: string, ...args: SQLInputValue[]) {
  const result = runQuiet(sql, ...args);
  if (result.changes) changes.emit("change");
  return result;
}

// Global: Next carga este archivo más de una vez, y todas las copias deben enterarse.
const shared = globalThis as { posChanges?: EventEmitter };
/** Avisa que algo cambió en la base. */
export const changes = (shared.posChanges ??= new EventEmitter().setMaxListeners(0));

/** Espera el siguiente cambio en la base, `ms` como máximo. */
export const nextChange = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      changes.off("change", done);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    changes.on("change", done);
    signal.addEventListener("abort", done);
  });

export function transaction<T>(fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// Cambios a bases ya creadas. Dentro de la transacción, por si dos procesos arrancan a la vez.
transaction(() => {
  const version = get<{ user_version: number }>("PRAGMA user_version")!.user_version;
  if (version < 1)
    db.exec(`
      ALTER TABLE products ADD COLUMN description TEXT NOT NULL DEFAULT '';
      ALTER TABLE products ADD COLUMN stock INTEGER CHECK (stock >= 0);
      ALTER TABLE products ADD COLUMN photo BLOB;
      ALTER TABLE products ADD COLUMN photo_at INTEGER;
    `);
  if (version < 2)
    db.exec(`
      ALTER TABLE dining_tables ADD COLUMN linked_at INTEGER;
    `);
  // Las opciones eran solo textos: ["Sin cebolla", "Arroz"].
  if (version < 3)
    for (const table of ["products", "order_items"])
      db.exec(`
        UPDATE ${table} SET options = (
          SELECT json_group_array(json_object(
            'name', CASE WHEN value GLOB 'Sin ?*' THEN substr(value, 5) ELSE value END,
            'priceCents', 0,
            'included', json(CASE WHEN value GLOB 'Sin ?*' THEN 'true' ELSE 'false' END)
          )) FROM json_each(${table}.options)
        );
      `);
  if (version < 4)
    db.exec(`
      ALTER TABLE order_items ADD COLUMN delivered INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE dining_tables ADD COLUMN seen_at INTEGER;
      ALTER TABLE dining_tables ADD COLUMN restart INTEGER NOT NULL DEFAULT 0;
      PRAGMA user_version = 4;
    `);
  // Diseñador del salón: cada mesa guarda su lugar y su forma en el plano.
  if (version < 5)
    db.exec(`
      ALTER TABLE dining_tables ADD COLUMN x REAL NOT NULL DEFAULT 0;
      ALTER TABLE dining_tables ADD COLUMN y REAL NOT NULL DEFAULT 0;
      ALTER TABLE dining_tables ADD COLUMN w REAL NOT NULL DEFAULT 96;
      ALTER TABLE dining_tables ADD COLUMN h REAL NOT NULL DEFAULT 96;
      ALTER TABLE dining_tables ADD COLUMN shape TEXT NOT NULL DEFAULT 'round';
      ALTER TABLE dining_tables ADD COLUMN seats INTEGER NOT NULL DEFAULT 4;
      UPDATE dining_tables
        SET x = 48 + ((id - 1) % 4) * 176,
            y = 48 + ((id - 1) / 4) * 168;
      PRAGMA user_version = 5;
    `);
  // Grupos de sillas sueltas (barra, espera) que no tienen cuenta.
  if (version < 6)
    db.exec(`
      CREATE TABLE IF NOT EXISTS chair_groups (
        id INTEGER PRIMARY KEY,
        label TEXT NOT NULL DEFAULT 'Sillas',
        x REAL NOT NULL DEFAULT 0,
        y REAL NOT NULL DEFAULT 0,
        w REAL NOT NULL DEFAULT 132,
        h REAL NOT NULL DEFAULT 84,
        seats INTEGER NOT NULL DEFAULT 2
      );
      PRAGMA user_version = 6;
    `);
  // Lo que ya estaba pedido se queda como ordenado.
  if (version < 7)
    db.exec(`
      ALTER TABLE order_items ADD COLUMN ordered INTEGER NOT NULL DEFAULT 0;
      UPDATE order_items SET ordered = 1;
      PRAGMA user_version = 7;
    `);
  // Información del restaurante que aparece en el panel y en el ticket.
  if (version < 8)
    db.exec(`
      CREATE TABLE IF NOT EXISTS restaurant (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT NOT NULL DEFAULT 'Codi POS',
        address TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        rfc TEXT NOT NULL DEFAULT '',
        ticket_footer TEXT NOT NULL DEFAULT '¡Gracias por su visita!',
        updated_at INTEGER NOT NULL DEFAULT 0
      );
      INSERT OR IGNORE INTO restaurant (id) VALUES (1);
      PRAGMA user_version = 8;
    `);
  // discount_cents de un pago: lo que ya se le descontó a quien pagó.
  if (version < 9)
    db.exec(`
      ALTER TABLE orders ADD COLUMN cancelled INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE orders ADD COLUMN discount_percent INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE orders ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE payments ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0;
      PRAGMA user_version = 9;
    `);
});
