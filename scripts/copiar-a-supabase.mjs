// Copia los datos de pos.db (la versión con SQLite) a la base de DATABASE_URL.
// Uso: node --env-file=.env.local scripts/copiar-a-supabase.mjs [pos.db]
import { DatabaseSync } from "node:sqlite";

const source = new DatabaseSync(process.argv[2] ?? "pos.db", { readOnly: true });
const { all, closeDatabase, get, run, transaction } = await import("../Libs/Db.ts");

// En orden: cada tabla después de las que menciona.
const TABLES = ["products", "dining_tables", "chair_groups", "orders", "order_items", "payments", "payment_items"];

try {
  const used = await get("SELECT (SELECT COUNT(*) FROM products) + (SELECT COUNT(*) FROM dining_tables) AS total");
  if (used.total) throw new Error("La base de destino ya tiene platillos o mesas. Usa una vacía para no mezclar datos.");

  await transaction(async () => {
    for (const table of TABLES) {
      // Solo las columnas que existen en las dos bases.
      const target = new Set(
        (await all("SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1", table)).map((c) => c.column_name),
      );
      const columns = source.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name).filter((c) => target.has(c));
      const rows = source.prepare(`SELECT ${columns.join(", ")} FROM ${table}`).all();
      const insert = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})`;
      for (const row of rows) await run(insert, ...columns.map((c) => (row[c] instanceof Uint8Array ? Buffer.from(row[c]) : row[c])));
      // Que los registros nuevos sigan después de los copiados.
      if (target.has("id"))
        await get(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), GREATEST(1, (SELECT COALESCE(MAX(id), 0) FROM ${table})))`);
      console.log(`${table}: ${rows.length}`);
    }
    const info = source.prepare("SELECT name, address, phone, rfc, ticket_footer FROM restaurant WHERE id = 1").get();
    if (info)
      await run(
        "UPDATE restaurant SET name = $1, address = $2, phone = $3, rfc = $4, ticket_footer = $5, updated_at = $6 WHERE id = 1",
        info.name, info.address, info.phone, info.rfc, info.ticket_footer, Date.now(),
      );
  });
  console.log("Listo.");
} finally {
  await closeDatabase();
}
