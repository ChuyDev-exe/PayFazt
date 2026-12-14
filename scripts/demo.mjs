// Arranca el POS con un pey simulado y una base de datos desechable, para correr los escenarios de Postman.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { rmSync } from "node:fs";
import http from "node:http";

const PORT = 4010;
const qrs = [];
let down = false;

const server = http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const reply = (status, data) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  const [, resource, id] = req.url.match(/^(.+)\/(.+)$/) ?? [];

  // Controles de la simulación.
  if (resource === "/caido") {
    down = id === "si";
    return reply(200, { down });
  }
  if (resource === "/pagar") {
    const qr = qrs[id];
    if (qr) qr.paid = true;
    return reply(qr ? 200 : 404, {});
  }

  // API de pey.
  if (down) return reply(503, { error: { type: "SERVICE_UNAVAILABLE" } });
  if (req.url === "/codi/pn") {
    const IDC = String(qrs.push({ amount: JSON.parse(body).amount }) - 1);
    return reply(200, { transactionId: `pn${IDC}`, codiId: IDC });
  }
  const push = resource === "/transaction" && id.startsWith("pn") && qrs[id.slice(2)];
  if (push) return reply(200, { status: push.paid ? "PAID" : "PENDING" });
  if (req.url === "/codi/qr") {
    const IDC = String(qrs.push({ amount: JSON.parse(body).amount }) - 1);
    return reply(201, { id: IDC, qrString: JSON.stringify({ TYP: 1, IDC }) });
  }
  const qr = resource === "/transaction/codi/qr" && qrs[id];
  if (!qr) return reply(404, { error: { type: "NOT_FOUND" } });
  reply(200, { items: qr.paid ? [{ status: "PAID", amount: qr.amount }] : [], nextToken: null });
});
server.listen(PORT, "127.0.0.1");
await once(server, "listening");

Object.assign(process.env, {
  // Postgres dentro de Node, en una carpeta que se borra en cada arranque.
  DATABASE_URL: "pglite:demo-db",
  PEY_API_KEY: "simulada",
  PEY_API_URL: `http://127.0.0.1:${PORT}`,
});
rmSync("demo-db", { recursive: true, force: true });
const { products, saveProduct, setStock } = await import("../Libs/Pos.ts");
const { closeDatabase } = await import("../Libs/Db.ts");
await saveProduct(null, { name: "Tacos al pastor", description: "Tortilla de maíz, carne al pastor, piña, cebolla", priceCents: 2550, options: [
  { name: "cebolla", priceCents: 0, included: true },
  { name: "piña", priceCents: 0, included: true },
  { name: "Queso", priceCents: 1500, included: false },
] });
await saveProduct(null, { name: "Agua de jamaica", description: "Flor de jamaica y azúcar", priceCents: 3000, options: [] });
await saveProduct(null, { name: "Flan", description: "Huevo, leche y caramelo", priceCents: 4500, options: [] });
await setStock((await products()).find((p) => p.name === "Flan").id, 1);
// Una carpeta de PGlite solo la puede abrir un proceso a la vez.
await closeDatabase();

spawn("next", ["dev"], { stdio: "inherit" }).on("exit", (code) => process.exit(code ?? 0));
