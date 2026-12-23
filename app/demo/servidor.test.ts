// El servidor de la demo debe responder igual que el real: cada paso corre en los dos y se comparan.
import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { DemoServer, MENU } from "./servidor.ts";

process.env.DATABASE_URL = "pglite:";
process.env.PEY_API_KEY = "prueba";
const pos = await import("../../Libs/Pos.ts");

// pey simulado para el servidor real; `paid` guarda los cobros ya pagados.
let count = 0;
const paid = new Set<string>();
mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
  if (init.method === "POST" && url.endsWith("/codi/pn")) return Response.json({ transactionId: `pn${++count}`, codiId: `${count}` });
  if (init.method === "POST") return Response.json({ id: `qr${++count}`, qrString: `contenido${count}` }, { status: 201 });
  const id = url.split("/").at(-1)!;
  if (url.includes("/codi/qr/")) return Response.json({ items: paid.has(id) ? [{ status: "PAID", amount: 1e9 }] : [], nextToken: null });
  return Response.json({ status: paid.has(id) ? "PAID" : "PENDING" });
});

for (const p of MENU) {
  await pos.saveProduct(null, { name: p.name, description: p.description, priceCents: p.priceCents, options: p.options });
  if (p.stock !== undefined) await pos.setStock((await pos.products()).find((x) => x.name === p.name)!.id, p.stock);
}

type Result = { status: number; body: unknown };

/** Quita lo que cambia entre corridas (ids, horas, el texto del QR) y deja lo que la pantalla usa. */
function clean(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clean);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !["id", "productId", "tableId", "itemId", "createdAt", "photo"].includes(key))
      .map(([key, v]) => [key, ["paidAt", "qrString", "track"].includes(key) ? v !== null : clean(v)]),
  );
}

async function real(fn: () => Promise<unknown>): Promise<Result> {
  try {
    return { status: 200, body: JSON.parse(JSON.stringify(await fn())) };
  } catch (error) {
    if (error instanceof pos.PosError) return { status: error.status, body: { error: error.message } };
    throw error;
  }
}

/** Corre el paso en los dos servidores, revisa que coincidan y devuelve lo de cada uno. */
async function both(server: DemoServer, step: string, method: string, path: string, body: unknown, fn: () => Promise<unknown>) {
  const reply = await server.request(method, path, body === undefined ? null : JSON.stringify(body));
  const demo = { status: reply.status, body: JSON.parse(reply.body) };
  const expected = await real(fn);
  assert.deepEqual(clean(demo), clean(expected), step);
  return { demo: demo.body as Order, real: expected.body as Order };
}
type Order = { id: number; items: { id: number; name: string }[]; pending?: { id: number } };
const itemId = (o: Order, name: string) => o.items.find((i) => i.name === name)!.id;
const productId = async (name: string) => ({
  real: (await pos.products()).find((p) => p.name === name)!.id,
  demo: new DemoServer("mesa").menu().find((p) => p.name === name)!.id,
});

test("el menú de la demo es el mismo que daría el servidor", async () => {
  assert.deepEqual(clean(new DemoServer("mesa").menu()), clean(JSON.parse(JSON.stringify(await pos.products()))));
});

test("mesa: pedir, ordenar, dividir con propina, cancelar el QR y pagar en efectivo", async () => {
  const server = new DemoServer("mesa");
  const mesa = (await pos.createTable("Mesa 1")).id;
  const taco = await productId("Tacos al pastor");
  const agua = await productId("Agua de jamaica");

  let o = await both(server, "agregar", "POST", "/api/device/items", { productId: taco.demo, quantity: 2, options: ["Queso"] },
    () => pos.addItem(mesa, taco.real, 2, ["Queso"]));
  o = await both(server, "agregar otro", "POST", "/api/device/items", { productId: agua.demo }, () => pos.addItem(mesa, agua.real));
  await both(server, "opción que no existe", "POST", "/api/device/items", { productId: agua.demo, options: ["Hielo"] },
    () => pos.addItem(mesa, agua.real, 1, ["Hielo"]));
  o = await both(server, "cambiar cantidad", "PATCH", `/api/device/items/${itemId(o.demo, "Tacos al pastor")}`, { quantity: 3 },
    () => pos.updateItem(mesa, itemId(o.real, "Tacos al pastor"), 3, undefined));
  await both(server, "pagar sin ordenar", "POST", "/api/device/payments", { tipPercent: 10 }, () => pos.createPayment(mesa, 10));
  o = await both(server, "ordenar", "POST", "/api/device/order", undefined, () => pos.placeOrder(mesa));
  await both(server, "ya no se cambia", "PATCH", `/api/device/items/${itemId(o.demo, "Agua de jamaica")}`, { quantity: 0 },
    () => pos.updateItem(mesa, itemId(o.real, "Agua de jamaica"), 0, undefined));
  o = await both(server, "QR de un comensal", "POST", "/api/device/payments",
    { tipPercent: 10, items: [{ itemId: itemId(o.demo, "Tacos al pastor"), quantity: 1 }] },
    () => pos.createPayment(mesa, 10, [{ itemId: itemId(o.real, "Tacos al pastor"), quantity: 1 }]));
  assert.equal((await server.request("GET", "/api/device/qr")).body.split("\n")[0].length, (await server.request("GET", "/api/device/qr")).body.split("\n").length);
  await both(server, "otro QR a la vez", "POST", "/api/device/payments", { tipPercent: 0 }, () => pos.createPayment(mesa, 0));
  await both(server, "cancelar el QR", "DELETE", "/api/device/payments", undefined, () => pos.cancelPayment(mesa));
  o = await both(server, "efectivo", "POST", "/api/device/payments", { tipPercent: 15, method: "efectivo" }, () => pos.requestCash(mesa, 15));
  server.payPending();
  await pos.confirmCash(o.real.pending!.id);
  assert.deepEqual(clean(JSON.parse(JSON.stringify(server.lastOrder()))), clean(JSON.parse(JSON.stringify(await pos.lastOrder(mesa)))), "pagado");
  assert.equal(server.lastOrder()?.status, "paid");
  assert.equal((await server.request("GET", "/api/device/qr")).status, 404);
});

test("para llevar: cobro al celular, listo, agregar un extra, terminar y volver al pedido", async () => {
  const server = new DemoServer("llevar");
  const station = (await pos.createTable("Para llevar", {}, "llevar")).id;
  const pozole = await productId("Pozole rojo");
  const esquites = await productId("Esquites");

  await both(server, "agregar", "POST", "/api/device/items", { productId: pozole.demo, quantity: 2 }, () => pos.addItem(station, pozole.real, 2));
  await both(server, "pagar sin celular", "POST", "/api/device/payments", {}, () => pos.createPayment(station, 0));
  let o = await both(server, "cobro al celular", "POST", "/api/device/payments", { phone: "55 1234 5678", method: "celular" },
    () => pos.createPayment(station, 0, undefined, "5512345678", true));
  server.payPending();
  paid.add(`pn${count}`);
  await pos.syncPayments(o.real.id, 0);
  const view = async () => clean(JSON.parse(JSON.stringify(await pos.lastOrder(station))));
  assert.deepEqual(clean(JSON.parse(JSON.stringify(server.lastOrder()))), await view(), "pagado: en preparación");
  server.markReady();
  await pos.markReady(o.real.id);
  assert.deepEqual(clean(JSON.parse(JSON.stringify(server.lastOrder()))), await view(), "listo");

  await both(server, "extra", "POST", "/api/device/items", { productId: esquites.demo }, () => pos.addItem(station, esquites.real));
  await both(server, "terminar", "DELETE", "/api/device/takeout", undefined, () => pos.leaveTakeout(station));
  assert.equal(server.lastOrder(), null);
  const number = { demo: o.demo.id, real: o.real.id };
  await both(server, "celular equivocado", "POST", "/api/device/takeout", { number: number.demo, phone: "5500000000" },
    () => pos.resumeTakeout(station, number.real, "5500000000"));
  o = await both(server, "volver al pedido", "POST", "/api/device/takeout", { number: number.demo, phone: "5512345678" },
    () => pos.resumeTakeout(station, number.real, "5512345678"));
  server.pickUp();
  await pos.pickUp(o.real.id);
  assert.deepEqual(clean(JSON.parse(JSON.stringify(server.lastOrder()))), await view(), "recogido");
  assert.equal(server.lastOrder()?.status, "delivered");
});

test("el pedido espera cambios y avisa en cuanto hay uno", async () => {
  const server = new DemoServer("mesa", 2_000);
  const first = await server.request("GET", "/api/device/order");
  assert.equal(first.body, "null");
  assert.equal(first.headers["x-kind"], "mesa");
  const waiting = server.request("GET", `/api/device/order?v=${first.headers["x-version"]}`);
  await server.request("POST", "/api/device/items", JSON.stringify({ productId: 1 }));
  const next = await waiting;
  assert.notEqual(next.headers["x-version"], first.headers["x-version"]);
  assert.equal(JSON.parse(next.body).items.length, 1);
  assert.equal((await server.request("GET", "/nada")).status, 404);
  assert.equal((await server.request("POST", "/api/device/items", "{")).status, 400);
});
