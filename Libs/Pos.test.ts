import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL = "pglite:";
process.env.PEY_API_KEY = "prueba";
const pos = await import("./Pos.ts");

// pey simulado: cada QR cuesta `amount` y `paid` guarda los que ya se pagaron.
const qrs: number[] = [];
const paid = new Set<string>();
let peyDown = false;
let offline: "no" | "falla" | "cuelga" = "no";
mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
  if (offline === "falla") throw new TypeError("fetch failed");
  if (offline === "cuelga") return new Promise<Response>(() => {});
  if (peyDown) return new Response("caído", { status: 503 });
  if (init.method === "POST" && url.endsWith("/codi/pn")) {
    qrs.push(JSON.parse(init.body as string).amount);
    return Response.json({ transactionId: `qr${qrs.length}`, codiId: String(qrs.length) });
  }
  if (url.includes("/transaction/qr")) return Response.json({ status: paid.has(url.split("/").at(-1)!) ? "PAID" : "PENDING" });
  if (init.method === "POST") {
    qrs.push(JSON.parse(init.body as string).amount);
    return Response.json({ id: `qr${qrs.length}`, qrString: `contenido${qrs.length}` }, { status: 201 });
  }
  const id = url.split("/").at(-1)!;
  const items = paid.has(id) ? [{ status: "PAID", amount: qrs[Number(id.slice(2)) - 1] }] : [];
  return Response.json({ items, nextToken: null });
});

const status = (code: number) => (e: unknown) => e instanceof pos.PosError && e.status === code;

await pos.saveProduct(null, { name: "Taco", description: "", priceCents: 2550, options: [
  { name: "cebolla", priceCents: 0, included: true },
  { name: "Queso", priceCents: 1500, included: false },
] });
await pos.saveProduct(null, { name: "Agua", description: "", priceCents: 3000, options: [] });
const [agua, taco] = await pos.products();
let tableCount = 0;
async function newTable() {
  await pos.createTable(`Mesa ${++tableCount}`);
  return (await pos.tables()).at(-1)!.id;
}

/** El comensal agrega un platillo y toca Ordenar. */
async function pide(mesa: number, ...item: [number, number?, string[]?]) {
  await pos.addItem(mesa, ...item);
  return await pos.placeOrder(mesa);
}

test("editar el pedido", async () => {
  const mesa = await newTable();
  await pos.addItem(mesa, taco.id);
  let order = await pos.addItem(mesa, taco.id);
  assert.equal(order.items.length, 1);
  assert.equal(order.items[0].quantity, 2);

  order = await pos.updateItem(mesa, order.items[0].id, 3, ["Sin cebolla"]);
  assert.deepEqual(order.items[0].options, ["Sin cebolla"]);
  order = await pos.updateItem(mesa, order.items[0].id, 4, undefined);
  assert.deepEqual(order.items[0].options, ["Sin cebolla"]);
  assert.equal((await pos.addItem(mesa, taco.id)).items.length, 2);
  await assert.rejects(async () => await pos.updateItem(mesa, order.items[0].id, 1, ["Extra oro"]), status(422));
  await assert.rejects(async () => await pos.updateItem(mesa, order.items[0].id, -1, []), status(422));
  await assert.rejects(async () => await pos.updateItem(await newTable(), order.items[0].id, 1, []), status(409));
  order = await pos.updateItem(mesa, order.items[0].id, 0, []);
  assert.equal(order.items.length, 1);
});

test("cuenta todo junto con propina", async () => {
  const mesa = await newTable();
  await pide(mesa, taco.id);
  await pide(mesa, agua.id);
  let order = await pos.createPayment(mesa, 15);
  assert.equal(order.pending!.amountCents, 5550 + 833);
  assert.equal(qrs.at(-1), 63.83);
  assert.equal(order.status, "paying");
  await assert.rejects(async () => await pos.addItem(mesa, taco.id), status(409));
  await assert.rejects(pos.createPayment(mesa, 0), status(409));

  await pos.syncPayments(order.id, 0);
  assert.equal((await pos.getOrder(order.id)).status, "paying");
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(order.id, 0);
  order = await pos.getOrder(order.id);
  assert.equal(order.status, "paid");
  assert.equal(order.tipCents, 833);
  // La mesa queda libre para el siguiente pedido.
  assert.notEqual((await pide(mesa, taco.id)).id, order.id);
});

test("cuenta dividida", async () => {
  const mesa = await newTable();
  await pide(mesa, taco.id, 3);
  const { items } = await pide(mesa, agua.id);
  const [tacos, aguas] = items;

  for (const bad of [[], [{ itemId: tacos.id, quantity: 4 }], [{ itemId: 999, quantity: 1 }], "todo",
    [{ itemId: tacos.id, quantity: 1 }, { itemId: tacos.id, quantity: 1 }]])
    await assert.rejects(pos.createPayment(mesa, 10, bad), status(422));

  let order = await pos.createPayment(mesa, 10, [{ itemId: tacos.id, quantity: 2 }]);
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(order.id, 0);
  order = await pos.getOrder(order.id);
  assert.equal(order.status, "paying");
  assert.deepEqual(order.items.map((i) => i.unpaid), [1, 1]);
  await assert.rejects(pos.createPayment(mesa, 0, [{ itemId: tacos.id, quantity: 2 }]), status(422));

  order = await pos.createPayment(mesa, 0, [{ itemId: tacos.id, quantity: 1 }, { itemId: aguas.id, quantity: 1 }]);
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(order.id, 0);
  order = await pos.getOrder(order.id);
  assert.equal(order.status, "paid");
  assert.equal(order.totalCents, 10650);
  assert.equal(order.paidCents, 10650);
  assert.equal(order.tipCents, 510);
});

test("cancelar el QR libera la cuenta, pero un pago tardío no se pierde", async () => {
  const mesa = await newTable();
  const { items } = await pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  const cancelled = `qr${qrs.length}`;
  let order = await pos.cancelPayment(mesa);
  assert.equal(order.status, "open");
  await pos.updateItem(mesa, items[0].id, 2, [], true);

  paid.add(cancelled);
  await pos.syncPayments(order.id, 0);
  order = await pos.getOrder(order.id);
  assert.equal(order.status, "paying");
  assert.equal(order.items[0].unpaid, 1);
});

test("no cancela un QR que ya se pagó", async () => {
  const mesa = await newTable();
  await pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  paid.add(`qr${qrs.length}`);
  assert.equal((await pos.cancelPayment(mesa)).status, "paid");
});

test("un QR vencido se libera, salvo que pey no responda", async (t) => {
  const mesa = await newTable();
  const { id } = await pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 700_000 });
  peyDown = true;
  await pos.syncPayments(id, 0);
  assert.equal((await pos.getOrder(id)).status, "paying");
  peyDown = false;
  await pos.syncPayments(id, 0);
  assert.equal((await pos.getOrder(id)).status, "open");
});

test("si pey falla no queda ningún pago a medias", async () => {
  const mesa = await newTable();
  const { id } = await pide(mesa, taco.id);
  peyDown = true;
  await assert.rejects(pos.createPayment(mesa, 0));
  peyDown = false;
  assert.equal((await pos.getOrder(id)).status, "open");
});

test("cobrar el resto en caja", async () => {
  const mesa = await newTable();
  const { id } = await pide(mesa, taco.id);
  await pos.createPayment(mesa, 10);
  await pos.payAtCounter(id);
  const order = await pos.getOrder(id);
  assert.equal(order.status, "paid");
  assert.equal(order.tipCents, 0);
  await assert.rejects(pos.payAtCounter(id), status(422));
});

test("un platillo agotado se deshabilita", async () => {
  const mesa = await newTable();
  const agotable = async () => (await pos.products()).find((p) => p.name === "Flan")!;
  await pos.saveProduct(null, { name: "Flan", description: "Huevo, leche y caramelo", priceCents: 4500, options: [] });
  const { id } = (await agotable());
  assert.equal((await agotable()).available, true);
  await pos.setStock(id, 2);

  const item = (await pos.addItem(mesa, id)).items[0];
  await assert.rejects(async () => await pos.updateItem(mesa, item.id, 3, undefined), status(409));
  await pos.addItem(mesa, id);
  assert.equal((await agotable()).available, false);
  await assert.rejects(async () => await pos.addItem(await newTable(), id), status(409));

  // Quitarlo del pedido lo regresa al menú.
  await pos.updateItem(mesa, item.id, 0, undefined);
  assert.equal((await agotable()).stock, 2);
  // Editar el platillo no cambia lo que queda.
  await pos.saveProduct(id, { name: "Flan", description: "", priceCents: 5000, options: [] });
  assert.equal((await agotable()).stock, 2);
  await pos.setStock(id, null);
  assert.equal((await pos.addItem(mesa, id)).items.length, 1);
  await assert.rejects(async () => await pos.setStock(id, -1), status(422));
});

test("foto del platillo", async () => {
  // Encabezado de un JPG: un segmento cualquiera y luego el de dimensiones.
  const foto = (alto: number, ancho: number, tipo = 0xc0, relleno = 0) =>
    new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 3, 0, 0xff, tipo, 0, 11, 8, 0, alto, 0, ancho, ...Array(relleno).fill(0)]);
  const jpg = foto(240, 240);
  const datos = { name: "Sope", description: "", priceCents: 3500, options: [] };
  const malas = [new Uint8Array([1, 2]), new Uint8Array([0xff, 0xd8, 0xff]), foto(200, 240), foto(240, 200), foto(240, 240, 0xc2), foto(240, 240, 0xc0, 100_000)];
  for (const mala of malas) await assert.rejects(async () => await pos.saveProduct(null, datos, mala), status(422));
  await pos.saveProduct(null, datos, jpg);
  const sope = async () => (await pos.products()).find((p) => p.name === "Sope")!;
  assert.match((await sope()).photo!, /^\/api\/photos\/\d+\?v=\d+$/);
  await pos.saveProduct((await sope()).id, datos);
  assert.deepEqual([...(await pos.productPhoto((await (await sope())).id))!], [...jpg]);
  assert.equal(agua.photo, null);
});

test("foto del platillo desde un link", async () => {
  const datos = { name: "Tostada", description: "", priceCents: 6500, options: [] };
  for (const url of ["javascript:alert(1)", "data:image/png;base64,AAAA", "no-es-un-link", "ftp://example.com/foto.jpg"])
    await assert.rejects(async () => await pos.saveProduct(null, datos, undefined, url), status(422));

  await pos.saveProduct(null, datos, undefined, "https://example.com/tostada.jpg");
  const tostada = async () => (await pos.products()).find((p) => p.name === "Tostada")!;
  assert.equal((await tostada()).photo, "https://example.com/tostada.jpg");
  await pos.saveProduct((await tostada()).id, { ...datos, priceCents: 7000 });
  assert.equal((await tostada()).photo, "https://example.com/tostada.jpg");
  await pos.saveProduct((await tostada()).id, datos, undefined, null);
  assert.equal((await tostada()).photo, null);
});

test("importar menú agrega fotos externas y es atómico", async () => {
  const before = (await pos.products()).length;
  // Una fila mala cancela todo, aunque las demás estén bien.
  await assert.rejects(pos.importProducts([
    { name: "Importado temporal", description: "", priceCents: 1000, photoUrl: null, options: [] },
    { name: "Agua", description: "", priceCents: 0, photoUrl: null, options: [] },
  ]), status(422));
  assert.equal((await pos.products()).length, before);
  assert.equal((await pos.products()).some((p) => p.name === "Importado temporal"), false);

  assert.deepEqual(await pos.importProducts([
    { name: "Importado uno", description: "Primero", priceCents: 1250, photoUrl: "https://example.com/uno.webp",
      options: [{ name: "cebolla", priceCents: 0, included: true }, { name: "Queso", priceCents: 1500, included: false }] },
    { name: "Importado dos", description: "", priceCents: 2500, photoUrl: null, options: [] },
  ]), { added: 2, updated: 0 });
  const menu = await pos.products();
  assert.equal(menu.length, before + 2);
  assert.equal(menu.find((p) => p.name === "Importado uno")!.photo, "https://example.com/uno.webp");
  assert.deepEqual(menu.find((p) => p.name === "Importado uno")!.options, ["Sin cebolla", "Queso"]);
  // Subir el archivo otra vez actualiza; sin imagen conserva la que tenía.
  assert.deepEqual(await pos.importProducts([
    { name: "importado uno", description: "Nuevo", priceCents: 999, photoUrl: null, options: [] },
    { name: "Importado cuatro", description: "", priceCents: 100, photoUrl: null, options: [] },
  ]), { added: 1, updated: 1 });
  const uno = (await pos.products()).find((p) => p.name === "Importado uno")!;
  assert.deepEqual([uno.description, uno.priceCents, uno.options, uno.photo], ["Nuevo", 999, [], "https://example.com/uno.webp"]);
  // Opciones repetidas: no se importa nada.
  await assert.rejects(pos.importProducts([
    { name: "Importado tres", description: "", priceCents: 100, photoUrl: null,
      options: [{ name: "Queso", priceCents: 0, included: false }, { name: "Queso", priceCents: 500, included: false }] },
  ]), status(422));
});

test("vincular un ESP32 con el código de su pantalla", async (t) => {
  const mesa = await newTable();
  const anterior = (await pos.tables()).at(-1)!.token;
  const esp32 = await pos.startPairing();
  assert.match(esp32.code, /^\d{4}$/);
  await assert.rejects(async () => await pos.tableByToken(esp32.token), status(401));
  await assert.rejects(async () => await pos.linkDevice("0000", mesa), status(404));
  await assert.rejects(async () => await pos.linkDevice(esp32.code, 999), status(404));

  await pos.linkDevice(esp32.code, mesa);
  assert.equal((await pos.tableByToken(esp32.token)).id, mesa);
  await assert.rejects(async () => await pos.tableByToken(anterior), status(401));
  // El código solo sirve una vez y vence.
  await assert.rejects(async () => await pos.linkDevice(esp32.code, mesa), status(404));
  const otro = await pos.startPairing();
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 601_000 });
  await assert.rejects(async () => await pos.linkDevice(otro.code, mesa), status(404));
  assert.equal((await pos.pairings()).length, 0);
});

test("vincular una pantalla para llevar no usa ninguna mesa", async () => {
  const mesas = (await pos.tables()).length;
  const first = await pos.linkDevice((await pos.startPairing()).code, "llevar");
  assert.equal(first.kind, "llevar");
  const second = await pos.linkDevice((await pos.startPairing()).code, "llevar");
  assert.notEqual(second.id, first.id);
  // Al desvincularla, la siguiente ocupa su lugar en vez de crear otra.
  await pos.unlinkDevice(first.id);
  assert.equal((await pos.linkDevice((await pos.startPairing()).code, "llevar")).id, first.id);
  await assert.rejects(pos.linkDevice("0000", "llevar"), status(404));
  assert.equal((await pos.tables()).length, mesas + 2);
});

test("agregar un platillo modificado no toca a los que van sin cambios", async () => {
  const mesa = await newTable();
  await pos.addItem(mesa, taco.id, 2);
  await pos.addItem(mesa, taco.id, 3, ["Sin cebolla"]);
  const { items } = await pos.addItem(mesa, taco.id, 1, ["Sin cebolla"]);
  assert.deepEqual(items.map((i) => [i.quantity, i.options]), [[2, []], [4, ["Sin cebolla"]]]);
  await assert.rejects(async () => await pos.addItem(mesa, taco.id, 0), status(422));
  await assert.rejects(async () => await pos.addItem(mesa, taco.id, 1, ["Extra oro"]), status(422));
});

test("opciones con precio", async () => {
  const mesa = await newTable();
  assert.deepEqual(taco.options, ["Sin cebolla", "Queso"]);
  let order = await pos.addItem(mesa, taco.id, 2, ["Queso", "Sin cebolla"]);
  const [item] = order.items;
  assert.equal(item.priceCents, 4050);
  assert.deepEqual(item.options, ["Sin cebolla", "Queso"]);
  assert.equal((await pos.addItem(mesa, taco.id, 1, ["Sin cebolla", "Queso"])).items.length, 1);

  // Cambiar el menú no cambia lo ya pedido.
  const { name, description, priceCents, optionDetails } = taco;
  const datos = { name, description, priceCents };
  await pos.saveProduct(taco.id, { ...datos, priceCents: 9900, options: [] });
  order = await pos.updateItem(mesa, item.id, 1, undefined);
  assert.equal(order.totalCents, 4050);
  order = await pos.updateItem(mesa, item.id, 1, []);
  assert.equal(order.totalCents, 2550);
  await pos.saveProduct(taco.id, { ...datos, options: optionDetails });

  // Un QR cancelado no cubre los extras que se agregaron después.
  await pos.placeOrder(mesa);
  await pos.createPayment(mesa, 0);
  const cancelled = `qr${qrs.length}`;
  await pos.cancelPayment(mesa);
  await pos.updateItem(mesa, item.id, 1, ["Queso"], true);
  paid.add(cancelled);
  await pos.syncPayments(order.id, 0);
  order = await pos.getOrder(order.id);
  assert.equal(order.status, "paying");
  assert.equal(order.items[0].unpaid, 1);

  const queso = { name: "Queso", priceCents: 0, included: false };
  for (const bad of [[queso, queso], [{ ...queso, name: "" }], [{ ...queso, priceCents: -1 }], [{ ...queso, priceCents: NaN }]])
    await assert.rejects(async () => await pos.saveProduct(taco.id, { ...datos, options: bad }), status(422));
});

test("sin internet se paga en efectivo", async () => {
  const mesa = await newTable();
  await pide(mesa, taco.id, 2);
  offline = "falla";
  await assert.rejects(pos.createPayment(mesa, 10), { status: 502, message: /No hay internet.*efectivo/ });
  offline = "no";

  // Cada comensal paga lo suyo y solo cuenta cuando el personal confirma.
  const { items } = (await pos.lastOrder(mesa))!;
  const uno = [{ itemId: items[0].id, quantity: 1 }];
  let order = await pos.requestCash(mesa, 10, uno);
  assert.deepEqual(order.pending, { id: order.pending!.id, method: "efectivo", amountCents: 2805, qrString: null });
  await assert.rejects(async () => await pos.requestCash(mesa, 0), status(409));
  assert.equal((await pos.cancelPayment(mesa)).status, "open");
  await assert.rejects(async () => await pos.confirmCash(order.pending!.id), status(409));

  order = await pos.confirmCash((await pos.requestCash(mesa, 10, uno)).pending!.id);
  assert.equal(order.status, "paying");
  const { pending } = await pos.requestCash(mesa, 0);
  order = await pos.confirmCash(pending!.id);
  assert.equal(order.status, "paid");
  assert.deepEqual([order.paidCents, order.tipCents], [5100, 255]);
  await assert.rejects(async () => await pos.confirmCash(pending!.id), status(409));
  await assert.rejects(async () => await pos.requestCash(mesa, 0), status(409));
});

test("un QR cancelado que pagan durante el cobro en efectivo no traba la mesa", async () => {
  const mesa = await newTable();
  const { id } = await pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  paid.add(`qr${qrs.length}`);
  offline = "falla";
  await pos.cancelPayment(mesa);
  await pos.requestCash(mesa, 0);
  offline = "no";
  await pos.syncPayments(id, 0);
  assert.equal((await pos.getOrder(id)).status, "paying");
  assert.equal((await pos.cancelPayment(mesa)).status, "paid");
});

test("si pey se queda sin responder, las pantallas no esperan", async () => {
  const mesa = await newTable();
  const { id } = await pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  offline = "cuelga";
  const alive = setInterval(() => {}, 1000);
  const start = Date.now();
  await pos.syncPayments(id, 0);
  assert.ok(Date.now() - start < 4000);
  assert.equal((await pos.cancelPayment(mesa)).status, "open");
  clearInterval(alive);
  offline = "no";
});

test("lo ordenado se bloquea para el comensal", async () => {
  const mesa = await newTable();
  await pos.addItem(mesa, taco.id, 2);
  let order = (await pos.lastOrder(mesa))!;
  // Sin ordenar no se entrega ni se paga.
  await assert.rejects(async () => await pos.deliver(order.id, order.items), status(409));
  await assert.rejects(async () => await pos.requestCash(mesa, 0), status(409));
  await assert.rejects(pos.payAtCounter(order.id), status(409));

  order = await pos.placeOrder(mesa);
  const [item] = order.items;
  assert.equal(item.ordered, true);
  assert.deepEqual(await pos.placeOrder(mesa), order);
  for (const quantity of [0, 1, 5]) await assert.rejects(async () => await pos.updateItem(mesa, item.id, quantity, undefined), status(409));
  await assert.rejects(async () => await pos.updateItem(mesa, item.id, 2, ["Queso"]), status(409));
  // Pedir más de lo mismo abre otro renglón, que sí se edita hasta ordenarlo.
  order = await pos.addItem(mesa, taco.id);
  assert.deepEqual(order.items.map((i) => [i.quantity, i.ordered]), [[2, true], [1, false]]);
  order = await pos.updateItem(mesa, order.items[1].id, 4, undefined);
  assert.deepEqual(order.items.map((i) => i.quantity), [2, 4]);
  // Lo que agrega el personal no se mezcla con lo que el comensal está eligiendo.
  order = await pos.addItem(mesa, taco.id, 1, [], true);
  assert.deepEqual(order.items.map((i) => [i.quantity, i.ordered]), [[3, true], [4, false]]);
  order = await pos.updateItem(mesa, order.items[1].id, 0, undefined);

  // El personal sí corrige; si lo hace mientras otro entrega, no se marca.
  const seen = order.items;
  await pos.updateItem(mesa, item.id, 1, undefined, true);
  await assert.rejects(async () => await pos.deliver(order.id, seen), status(409));
  await assert.rejects(async () => await pos.deliver(order.id, undefined), status(422));
  order = await pos.deliver(order.id, (await pos.getOrder(order.id)).items);
  assert.equal(order.items[0].delivered, true);
  await assert.rejects(async () => await pos.placeOrder(await newTable()), status(409));
});

test("asignar la mesa despierta su pantalla y al pagar se duerme", async () => {
  const mesa = await newTable();
  const despierta = async () => ![undefined, "paid"].includes((await pos.lastOrder(mesa))?.status);
  assert.equal((await despierta()), false);
  const { id } = await pos.assignTable(mesa);
  assert.equal((await despierta()), true);
  assert.equal((await pos.assignTable(mesa)).id, id);

  // Se van sin pedir.
  await pos.releaseTable(mesa);
  assert.equal((await despierta()), false);
  assert.ok(!(await pos.closedOrders()).some((o) => o.id === id));
  await assert.rejects(async () => await pos.releaseTable(mesa), status(409));

  await pos.assignTable(mesa);
  const order = await pide(mesa, taco.id);
  await assert.rejects(async () => await pos.releaseTable(mesa), status(409));
  const uno = await pos.requestCash(mesa, 0);
  assert.equal((await despierta()), true);
  await pos.confirmCash(uno.pending!.id);
  assert.equal((await despierta()), false);
  assert.equal((await pos.closedOrders()).filter((o) => o.id === order.id).length, 1);
  await assert.rejects(async () => await pos.assignTable(999), status(404));
});

test("el personal corrige la cuenta, pero no lo que ya se pagó", async () => {
  const mesa = await newTable();
  let order = await pide(mesa, taco.id, 3);
  const [item] = order.items;
  const { pending } = await pos.requestCash(mesa, 0, [{ itemId: item.id, quantity: 2 }]);
  await assert.rejects(async () => await pos.updateItem(mesa, item.id, 1, undefined, true), status(409));
  await assert.rejects(async () => await pos.addItem(mesa, agua.id, 1, [], true), status(409));
  await pos.confirmCash(pending!.id);
  await assert.rejects(async () => await pos.addItem(mesa, agua.id), status(409));
  assert.equal((await pos.addItem(mesa, agua.id, 1, [], true)).items.length, 2);
  await assert.rejects(async () => await pos.updateItem(mesa, item.id, 1, undefined, true), status(409));
  await pos.updateItem(mesa, item.id, 2, undefined, true);
  order = (await pos.lastOrder(mesa))!;
  assert.equal(order.status, "paying");
  // Al quitar lo único sin pagar, la cuenta se cierra.
  order = await pos.updateItem(mesa, order.items[1].id, 0, undefined, true);
  assert.equal(order.status, "paid");
});

test("estado, reinicio y desvinculación del dispositivo", async (t) => {
  const mesa = await newTable();
  const device = async () => (await pos.tables()).find((m) => m.id === mesa)!;
  assert.equal((await device()).connected, false);
  await pos.markSeen(mesa);
  assert.equal((await device()).connected, true);
  await pos.restartDevice(mesa);
  assert.deepEqual([await pos.takeRestart(mesa), await pos.takeRestart(mesa)], [true, false]);

  const { id } = await pos.addItem(mesa, taco.id);
  const { token } = (await device());
  await pos.unlinkDevice(mesa);
  await assert.rejects(async () => await pos.tableByToken(token), status(401));
  assert.equal((await device()).connected, false);
  assert.equal((await pos.lastOrder(mesa))!.id, id);
  await pos.markSeen(mesa);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 61_000 });
  assert.equal((await device()).connected, false);
});

test("el dispositivo espera hasta que algo cambia", async () => {
  const mesa = await newTable();
  const { token } = (await pos.tables()).find((m) => m.id === mesa)!;
  const { signal } = new AbortController();
  const watch = (v: string | null, ms = 5_000) => pos.watchOrder(token, v, signal, ms);
  const pendingAfter = async (p: Promise<unknown>) =>
    Promise.race([p.then(() => "respondió"), new Promise((r) => setTimeout(r, 30, "espera"))]);

  // Sin versión o con una vieja responde de inmediato; sin cambios, al terminar la espera.
  const first = await watch(null);
  assert.equal(first.order, null);
  assert.equal((await watch("vieja")).version, first.version);
  assert.equal((await watch(first.version, 20)).version, first.version);

  // Que otro dispositivo consulte no es un cambio.
  let waiting = watch(first.version);
  await pos.markSeen(mesa);
  await pos.markSeen(mesa);
  assert.equal(await pendingAfter(waiting), "espera");
  await pos.assignTable(mesa);
  const assigned = await waiting;
  assert.equal(assigned.order!.status, "open");
  assert.equal(assigned.menu, first.menu);

  // El menú.
  waiting = watch(assigned.version);
  await pos.setStock(agua.id, 0);
  const soldOut = await waiting;
  assert.notEqual(soldOut.menu, first.menu);
  await pos.setStock(agua.id, null);

  // El efectivo que confirma el personal, aunque no cierre la cuenta.
  await pide(mesa, taco.id, 2);
  const item = (await pos.lastOrder(mesa))!.items[0];
  const cash = (await pos.requestCash(mesa, 0, [{ itemId: item.id, quantity: 1 }])).pending!;
  waiting = watch((await watch(null)).version);
  await pos.confirmCash(cash.id);
  assert.equal((await waiting).order!.paid.length, 1);

  // Reiniciar y desvincular.
  waiting = watch((await watch(null)).version);
  await pos.restartDevice(mesa);
  assert.equal((await waiting).restart, true);
  waiting = watch((await watch(null)).version);
  await pos.unlinkDevice(mesa);
  await assert.rejects(waiting, status(401));
});

test("si el dispositivo se va a media espera, conserva su reinicio", async () => {
  const mesa = await newTable();
  const { token } = (await pos.tables()).find((m) => m.id === mesa)!;
  const gone = new AbortController();
  const { version } = await pos.watchOrder(token, null, gone.signal);
  const waiting = pos.watchOrder(token, version, gone.signal, 5_000);
  gone.abort();
  await pos.restartDevice(mesa);
  assert.equal((await waiting).restart, false);
  assert.equal(await pos.takeRestart(mesa), true);
});

test("descuento: se reparte al dividir y cuadra al centavo", async () => {
  const mesa = await newTable();
  await pide(mesa, taco.id, 3);
  const { id, items: [tacos, aguas] } = await pide(mesa, agua.id); // 3 × 25.50 + 30.00 = 106.50
  for (const [percent, cents] of [[101, null], [-1, null], [1.5, null], ["10", null], [null, 10651], [undefined, undefined]])
    await assert.rejects(async () => await pos.setDiscount(id, percent, cents), status(422));
  assert.equal((await pos.setDiscount(id, 10, null)).totalCents, 10650 - 1065);
  let order = await pos.setDiscount(id, null, 1000);
  assert.deepEqual([order.subtotalCents, order.discountCents, order.discountPercent, order.totalCents], [10650, 1000, 0, 9650]);

  // Primer comensal: un taco. 1000 × 2550 / 10650 = 239.
  order = await pos.requestCash(mesa, 10, [{ itemId: tacos.id, quantity: 1 }]);
  assert.equal(order.pending!.amountCents, 2311 + 231);
  await assert.rejects(async () => await pos.setDiscount(id, 50, null), status(409));
  order = await pos.confirmCash(order.pending!.id);
  assert.deepEqual([order.discountCents, order.discountLeftCents, order.totalCents], [1000, 761, 9650]);

  order = await pos.createPayment(mesa, 0, [{ itemId: aguas.id, quantity: 1 }]);
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(id, 0);
  order = await pos.payAtCounter(id);
  assert.equal(order.status, "paid");
  assert.deepEqual([order.paidCents, order.totalCents, order.overpaidCents], [9650, 9650, 0]);
});

test("descuento que cambia a media cuenta", async () => {
  const mesa = await newTable();
  const { id, items: [aguas] } = await pide(mesa, agua.id, 2);
  await pos.setDiscount(id, 50, null);
  await pos.confirmCash((await pos.requestCash(mesa, 0, [{ itemId: aguas.id, quantity: 1 }])).pending!.id);
  // Al quitarlo, quien ya pagó con descuento lo conserva.
  assert.equal((await pos.setDiscount(id, 0, null)).totalCents, 4500);
  const order = await pos.payAtCounter(id);
  assert.deepEqual([order.status, order.paidCents, order.totalCents], ["paid", 4500, 4500]);
  await assert.rejects(async () => await pos.setDiscount(id, 10, null), status(409));
});

test("cortesía: con 100 % de descuento el personal la cierra en caja", async () => {
  const mesa = await newTable();
  const { id } = await pide(mesa, taco.id);
  assert.equal((await pos.setDiscount(id, 100, null)).totalCents, 0);
  await assert.rejects(pos.createPayment(mesa, 10), status(409));
  await assert.rejects(async () => await pos.requestCash(mesa, 0), status(409));
  assert.equal((await pos.payAtCounter(id)).status, "paid");
});

test("un QR cancelado que pagan con la cuenta cerrada no duplica el descuento", async () => {
  const mesa = await newTable();
  const { id } = await pide(mesa, agua.id);
  await pos.setDiscount(id, 10, null);
  await pos.createPayment(mesa, 0);
  const late = `qr${qrs.length}`;
  await pos.payAtCounter(id);
  paid.add(late);
  await pos.syncPayments(id, 0);
  const order = await pos.getOrder(id);
  assert.deepEqual([order.totalCents, order.overpaidCents], [2700, 2700]);
});

test("cancelar la cuenta", async () => {
  const mesa = await newTable();
  await pos.setStock(agua.id, 10);
  const { id, items } = await pide(mesa, agua.id, 3);
  const seen = items.map((i) => ({ id: i.id, quantity: i.quantity, options: i.options }));
  await pos.deliver(id, seen);
  await pide(mesa, agua.id, 2);
  await pos.createPayment(mesa, 0);
  const late = `qr${qrs.length}`;

  const before = (await pos.salesReport()).today.orders;
  assert.equal((await pos.cancelOrder(id)).status, "cancelled");
  assert.equal(await pos.lastOrder(mesa), null);
  assert.equal((await pos.salesReport()).today.orders, before);
  // Regresan al inventario los 2 que no se entregaron.
  assert.equal((await pos.products()).find((p) => p.id === agua.id)!.stock, 7);
  await pos.setStock(agua.id, null);
  await assert.rejects(pos.cancelOrder(id), status(409));
  assert.equal((await pos.closedOrders())[0].id, id);

  // Si aun así pagan el QR, se nota.
  paid.add(late);
  await pos.syncPayments(id, 0);
  assert.equal((await pos.getOrder(id)).overpaidCents, 15000);
  assert.notEqual((await pide(mesa, taco.id)).id, id);
});

test("no se cancela una cuenta con dinero recibido", async () => {
  const mesa = await newTable();
  const { id, items: [tacos] } = await pide(mesa, taco.id, 2);
  await pos.confirmCash((await pos.requestCash(mesa, 0, [{ itemId: tacos.id, quantity: 1 }])).pending!.id);
  const pending = (await pos.requestCash(mesa, 0)).pending!;
  await assert.rejects(pos.cancelOrder(id), status(409));
  // El cobro en curso sigue igual.
  assert.equal((await pos.getOrder(id)).pending!.id, pending.id);

  // Pagan el QR justo cuando el personal cancela.
  const otra = await newTable();
  const order = await pide(otra, taco.id);
  await pos.createPayment(otra, 0);
  paid.add(`qr${qrs.length}`);
  await assert.rejects(pos.cancelOrder(order.id), status(409));
  assert.equal((await pos.getOrder(order.id)).status, "paid");
});

test("el personal cobra a tres comensales a la vez, uno en efectivo", async () => {
  const mesa = await newTable();
  await pos.addItem(mesa, taco.id, 3);
  await pos.addItem(mesa, agua.id, 2);
  const { id, items: [tacos, aguas] } = await pos.placeOrder(mesa); // 3 × 25.50 + 2 × 30.00 = 136.50
  await pos.setDiscount(id, null, 1000);
  await assert.rejects(pos.chargeShare(id, 10, [], "codi"), status(422));

  // Tres QR en pantalla al mismo tiempo, cada uno con lo suyo.
  let order = await pos.chargeShare(id, 10, [{ itemId: tacos.id, quantity: 2 }], "codi");
  order = await pos.chargeShare(id, 0, [{ itemId: tacos.id, quantity: 1 }, { itemId: aguas.id, quantity: 1 }], "codi");
  await assert.rejects(pos.chargeShare(id, 0, [{ itemId: tacos.id, quantity: 1 }], "codi"), status(422));
  order = await pos.chargeShare(id, 15, [{ itemId: aguas.id, quantity: 1 }], "codi");
  assert.equal(order.charges.length, 3);
  assert.deepEqual(order.charges[0].items, [{ itemId: tacos.id, quantity: 2 }]);
  // El descuento se reparte completo entre los tres.
  assert.equal(order.charges.reduce((sum, c) => sum + c.discountCents, 0), 1000);
  assert.equal(order.charges.reduce((sum, c) => sum + c.baseCents, 0), 13650 - 1000);
  assert.equal(order.charges[0].tipCents, Math.round(order.charges[0].baseCents / 10));
  // Mientras tanto, la pantalla de la mesa no puede cobrar otra vez.
  await assert.rejects(pos.createPayment(mesa, 0), status(409));

  // Paga el primero con su QR; el segundo no tiene banco y paga en efectivo.
  const [primero, segundo, tercero] = order.charges;
  paid.add(`qr${qrs.length - 2}`);
  await pos.syncPayments(id, 0);
  order = await pos.payShareInCash(segundo.id);
  assert.equal(order.paid.length, 2);
  assert.equal(order.paid[1].method, "efectivo");
  assert.equal(order.paid[1].baseCents + order.paid[1].tipCents, segundo.amountCents);
  await assert.rejects(pos.payShareInCash(primero.id), status(409));
  assert.equal(order.status, "paying");

  // El tercero se arrepiente y vuelve a cobrarse.
  order = await pos.cancelShare(tercero.id);
  assert.equal(order.charges.length, 0);
  await assert.rejects(pos.cancelShare(tercero.id), status(409));
  order = await pos.chargeShare(id, 0, [{ itemId: aguas.id, quantity: 1 }], "efectivo");
  order = await pos.confirmCash(order.charges[0].id);
  assert.equal(order.status, "paid");
  assert.deepEqual([order.paidCents, order.totalCents, order.overpaidCents], [12650, 12650, 0]);
});

test("cobro de CoDi mandado al celular", async () => {
  const mesa = await newTable();
  const { id, items: [tacos] } = await pide(mesa, taco.id, 2);
  const line = [{ itemId: tacos.id, quantity: 1 }];
  for (const malo of ["123", "55 1234 567", "abcdefghij"])
    await assert.rejects(pos.chargeShare(id, 0, line, "codi", malo), status(422));
  let order = await pos.chargeShare(id, 10, line, "codi", "5512345678");
  const [push] = order.charges;
  assert.deepEqual([push.phone, push.qrString], ["5678", null]);
  assert.equal(qrs.at(-1), 28.05);
  order = await pos.chargeShare(id, 0, line, "codi");
  assert.equal(order.charges.length, 2);

  // Aprueba en su banco: el POS lo ve en la siguiente consulta a pey.
  await pos.syncPayments(id, 0);
  assert.equal((await pos.getOrder(id)).paid.length, 0);
  paid.add(`qr${qrs.length - 1}`);
  await pos.syncPayments(id, 0);
  order = await pos.getOrder(id);
  assert.deepEqual([order.paid.length, order.paid[0].phone, order.status], [1, "5678", "paying"]);
});

test("diseño del salón: posición, forma, sillas y borrado", async () => {
  const mesa = await pos.createTable("Terraza 1", { seats: 6, shape: "square" });
  assert.equal(mesa.seats, 6);
  assert.equal(mesa.shape, "square");

  await pos.saveLayout([{ id: mesa.id, x: 240, y: 120, w: 140, h: 90 }]);
  let saved = (await pos.tables()).find((m) => m.id === mesa.id)!;
  assert.deepEqual([saved.x, saved.y, saved.w, saved.h], [240, 120, 140, 90]);

  await pos.updateTable(mesa.id, { name: "Terraza 2", seats: 8, shape: "round" });
  saved = (await pos.tables()).find((m) => m.id === mesa.id)!;
  assert.equal(saved.name, "Terraza 2");
  assert.equal(saved.seats, 8);
  assert.equal(saved.shape, "round");

  const ocupada = await newTable();
  await pos.addItem(ocupada, taco.id);
  await assert.rejects(async () => await pos.deleteTable(ocupada), status(409));

  await pos.deleteTable(mesa.id);
  assert.equal((await pos.tables()).find((m) => m.id === mesa.id), undefined);
});

test("solo sillas: crear, mover, editar y quitar", async () => {
  const grupo = await pos.createChairGroup("Barra", 3);
  assert.equal(grupo.label, "Barra");
  assert.equal(grupo.seats, 3);

  await pos.saveChairLayout([{ id: grupo.id, x: 300, y: 200, w: 150, h: 70 }]);
  let guardado = (await pos.chairGroups()).find((g) => g.id === grupo.id)!;
  assert.deepEqual([guardado.x, guardado.y, guardado.w, guardado.h], [300, 200, 150, 70]);

  await pos.updateChairGroup(grupo.id, { label: "Barra 2", seats: 5, w: 200, h: 90 });
  guardado = (await pos.chairGroups()).find((g) => g.id === grupo.id)!;
  assert.equal(guardado.label, "Barra 2");
  assert.equal(guardado.seats, 5);
  assert.deepEqual([guardado.w, guardado.h], [200, 90]);

  await pos.deleteChairGroup(grupo.id);
  assert.equal((await pos.chairGroups()).find((g) => g.id === grupo.id), undefined);
});

test("información del restaurante y reporte de ventas", async () => {
  const inicial = await pos.restaurant();
  assert.ok(inicial.name);
  await pos.saveRestaurant({
    name: "Taquería Codi",
    address: "Av. Reforma 123",
    phone: "55 1234 5678",
    rfc: "xaax010101000",
    ticketFooter: "Vuelve pronto",
  });
  const guardada = await pos.restaurant();
  assert.equal(guardada.name, "Taquería Codi");
  assert.equal(guardada.rfc, "XAAX010101000");
  assert.equal(guardada.ticketFooter, "Vuelve pronto");

  const reporte = await pos.salesReport();
  assert.equal(reporte.last7.length, 7);
  assert.equal(reporte.last7.at(-1)!.isToday, true);
  assert.ok(reporte.today.totalCents >= 0);
  assert.ok(Array.isArray(reporte.topProducts));
});

test("pantalla para llevar: paga, la cocina prepara, agrega más y lo recoge", async () => {
  const station = (await pos.createTable("Llevar barra", {}, "llevar")).id;
  const cel = "5512345678";
  assert.equal(await pos.lastOrder(station), null);

  // Sin celular no se cobra; el pedido no se ordena: se paga.
  let order = await pos.addItem(station, taco.id, 2);
  assert.equal(order.takeout, true);
  assert.ok(order.track);
  await assert.rejects(pos.createPayment(station, 0), status(422));
  order = await pos.createPayment(station, 0, undefined, cel, true);
  assert.equal(order.status, "paying");
  assert.equal(qrs.at(-1), 51);
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(order.id, 0);
  order = await pos.getOrder(order.id);
  assert.equal(order.status, "preparing");
  assert.equal(order.paidAt, null);
  assert.ok(order.items.every((i) => i.ordered));

  // Mientras lo preparan agrega un agua: solo se cobra el extra y lo pagado ya no se cambia.
  order = await pos.addItem(station, agua.id);
  assert.equal(order.status, "open");
  await assert.rejects(pos.updateItem(station, order.items[0].id, 1, undefined), status(409));
  order = await pos.createPayment(station, 0, undefined, cel);
  assert.equal(order.pending!.amountCents, 3000);
  assert.ok(order.pending!.qrString);
  await assert.rejects(pos.pickUp(order.id), status(409));
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(order.id, 0);

  // Termina en la pantalla; el siguiente cliente empieza otro pedido y lo abandona.
  await pos.leaveTakeout(station);
  assert.equal(await pos.lastOrder(station), null);
  const other = await pos.addItem(station, taco.id);
  assert.notEqual(other.id, order.id);
  await pos.leaveTakeout(station);
  assert.equal((await pos.getOrder(other.id)).status, "cancelled");

  // Vuelve con su número y celular, agrega algo y se arrepiente: lo pagado se queda.
  await assert.rejects(pos.resumeTakeout(station, order.id, "0000"), status(404));
  assert.equal((await pos.resumeTakeout(station, order.id, cel)).id, order.id);
  await pos.addItem(station, taco.id);
  await pos.leaveTakeout(station);
  order = await pos.getOrder(order.id);
  assert.deepEqual(order.items.map((i) => i.quantity), [2, 1]);

  order = await pos.markReady(order.id);
  assert.equal(order.status, "ready");
  assert.equal((await pos.trackedOrder(order.track!))!.id, order.id);
  order = await pos.pickUp(order.id);
  assert.equal(order.status, "delivered");
  // La mesa normal no cambia: una cuenta abierta por mesa.
  const mesa = await newTable();
  assert.equal((await pos.addItem(mesa, taco.id)).id, (await pos.addItem(mesa, agua.id)).id);
});
