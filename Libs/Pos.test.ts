import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.POS_DB = ":memory:";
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
  if (init.method === "POST") {
    qrs.push(JSON.parse(init.body as string).amount);
    return Response.json({ id: `qr${qrs.length}`, qrString: `contenido${qrs.length}` }, { status: 201 });
  }
  const id = url.split("/").at(-1)!;
  const items = paid.has(id) ? [{ status: "PAID", amount: qrs[Number(id.slice(2)) - 1] }] : [];
  return Response.json({ items, nextToken: null });
});

const status = (code: number) => (e: unknown) => e instanceof pos.PosError && e.status === code;

pos.saveProduct(null, { name: "Taco", description: "", priceCents: 2550, options: [
  { name: "cebolla", priceCents: 0, included: true },
  { name: "Queso", priceCents: 1500, included: false },
] });
pos.saveProduct(null, { name: "Agua", description: "", priceCents: 3000, options: [] });
const [agua, taco] = pos.products();
let tableCount = 0;
function newTable() {
  pos.createTable(`Mesa ${++tableCount}`);
  return pos.tables().at(-1)!.id;
}

/** El comensal agrega un platillo y toca Ordenar. */
function pide(mesa: number, ...item: [number, number?, string[]?]) {
  pos.addItem(mesa, ...item);
  return pos.placeOrder(mesa);
}

test("editar el pedido", () => {
  const mesa = newTable();
  pos.addItem(mesa, taco.id);
  let order = pos.addItem(mesa, taco.id);
  assert.equal(order.items.length, 1);
  assert.equal(order.items[0].quantity, 2);

  order = pos.updateItem(mesa, order.items[0].id, 3, ["Sin cebolla"]);
  assert.deepEqual(order.items[0].options, ["Sin cebolla"]);
  order = pos.updateItem(mesa, order.items[0].id, 4, undefined);
  assert.deepEqual(order.items[0].options, ["Sin cebolla"]);
  assert.equal(pos.addItem(mesa, taco.id).items.length, 2);
  assert.throws(() => pos.updateItem(mesa, order.items[0].id, 1, ["Extra oro"]), status(422));
  assert.throws(() => pos.updateItem(mesa, order.items[0].id, -1, []), status(422));
  assert.throws(() => pos.updateItem(newTable(), order.items[0].id, 1, []), status(409));
  order = pos.updateItem(mesa, order.items[0].id, 0, []);
  assert.equal(order.items.length, 1);
});

test("cuenta todo junto con propina", async () => {
  const mesa = newTable();
  pide(mesa, taco.id);
  pide(mesa, agua.id);
  let order = await pos.createPayment(mesa, 15);
  assert.equal(order.pending!.amountCents, 5550 + 833);
  assert.equal(qrs.at(-1), 63.83);
  assert.equal(order.status, "paying");
  assert.throws(() => pos.addItem(mesa, taco.id), status(409));
  await assert.rejects(pos.createPayment(mesa, 0), status(409));

  await pos.syncPayments(order.id, 0);
  assert.equal(pos.getOrder(order.id).status, "paying");
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(order.id, 0);
  order = pos.getOrder(order.id);
  assert.equal(order.status, "paid");
  assert.equal(order.tipCents, 833);
  // La mesa queda libre para el siguiente pedido.
  assert.notEqual(pide(mesa, taco.id).id, order.id);
});

test("cuenta dividida", async () => {
  const mesa = newTable();
  pide(mesa, taco.id, 3);
  const { items } = pide(mesa, agua.id);
  const [tacos, aguas] = items;

  for (const bad of [[], [{ itemId: tacos.id, quantity: 4 }], [{ itemId: 999, quantity: 1 }], "todo",
    [{ itemId: tacos.id, quantity: 1 }, { itemId: tacos.id, quantity: 1 }]])
    await assert.rejects(pos.createPayment(mesa, 10, bad), status(422));

  let order = await pos.createPayment(mesa, 10, [{ itemId: tacos.id, quantity: 2 }]);
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(order.id, 0);
  order = pos.getOrder(order.id);
  assert.equal(order.status, "paying");
  assert.deepEqual(order.items.map((i) => i.unpaid), [1, 1]);
  await assert.rejects(pos.createPayment(mesa, 0, [{ itemId: tacos.id, quantity: 2 }]), status(422));

  order = await pos.createPayment(mesa, 0, [{ itemId: tacos.id, quantity: 1 }, { itemId: aguas.id, quantity: 1 }]);
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(order.id, 0);
  order = pos.getOrder(order.id);
  assert.equal(order.status, "paid");
  assert.equal(order.totalCents, 10650);
  assert.equal(order.paidCents, 10650);
  assert.equal(order.tipCents, 510);
});

test("cancelar el QR libera la cuenta, pero un pago tardío no se pierde", async () => {
  const mesa = newTable();
  const { items } = pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  const cancelled = `qr${qrs.length}`;
  let order = await pos.cancelPayment(mesa);
  assert.equal(order.status, "open");
  pos.updateItem(mesa, items[0].id, 2, [], true);

  paid.add(cancelled);
  await pos.syncPayments(order.id, 0);
  order = pos.getOrder(order.id);
  assert.equal(order.status, "paying");
  assert.equal(order.items[0].unpaid, 1);
});

test("no cancela un QR que ya se pagó", async () => {
  const mesa = newTable();
  pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  paid.add(`qr${qrs.length}`);
  assert.equal((await pos.cancelPayment(mesa)).status, "paid");
});

test("un QR vencido se libera, salvo que pey no responda", async (t) => {
  const mesa = newTable();
  const { id } = pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 700_000 });
  peyDown = true;
  await pos.syncPayments(id, 0);
  assert.equal(pos.getOrder(id).status, "paying");
  peyDown = false;
  await pos.syncPayments(id, 0);
  assert.equal(pos.getOrder(id).status, "open");
});

test("si pey falla no queda ningún pago a medias", async () => {
  const mesa = newTable();
  const { id } = pide(mesa, taco.id);
  peyDown = true;
  await assert.rejects(pos.createPayment(mesa, 0));
  peyDown = false;
  assert.equal(pos.getOrder(id).status, "open");
});

test("cobrar el resto en caja", async () => {
  const mesa = newTable();
  const { id } = pide(mesa, taco.id);
  await pos.createPayment(mesa, 10);
  await pos.payAtCounter(id);
  const order = pos.getOrder(id);
  assert.equal(order.status, "paid");
  assert.equal(order.tipCents, 0);
  await assert.rejects(pos.payAtCounter(id), status(422));
});

test("un platillo agotado se deshabilita", () => {
  const mesa = newTable();
  const agotable = () => pos.products().find((p) => p.name === "Flan")!;
  pos.saveProduct(null, { name: "Flan", description: "Huevo, leche y caramelo", priceCents: 4500, options: [] });
  const { id } = agotable();
  assert.equal(agotable().available, true);
  pos.setStock(id, 2);

  const item = pos.addItem(mesa, id).items[0];
  assert.throws(() => pos.updateItem(mesa, item.id, 3, undefined), status(409));
  pos.addItem(mesa, id);
  assert.equal(agotable().available, false);
  assert.throws(() => pos.addItem(newTable(), id), status(409));

  // Quitarlo del pedido lo regresa al menú.
  pos.updateItem(mesa, item.id, 0, undefined);
  assert.equal(agotable().stock, 2);
  // Editar el platillo no cambia lo que queda.
  pos.saveProduct(id, { name: "Flan", description: "", priceCents: 5000, options: [] });
  assert.equal(agotable().stock, 2);
  pos.setStock(id, null);
  assert.equal(pos.addItem(mesa, id).items.length, 1);
  assert.throws(() => pos.setStock(id, -1), status(422));
});

test("foto del platillo", () => {
  // Encabezado de un JPG: un segmento cualquiera y luego el de dimensiones.
  const foto = (alto: number, ancho: number, tipo = 0xc0, relleno = 0) =>
    new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 3, 0, 0xff, tipo, 0, 11, 8, 0, alto, 0, ancho, ...Array(relleno).fill(0)]);
  const jpg = foto(240, 240);
  const datos = { name: "Sope", description: "", priceCents: 3500, options: [] };
  const malas = [new Uint8Array([1, 2]), new Uint8Array([0xff, 0xd8, 0xff]), foto(200, 240), foto(240, 200), foto(240, 240, 0xc2), foto(240, 240, 0xc0, 100_000)];
  for (const mala of malas) assert.throws(() => pos.saveProduct(null, datos, mala), status(422));
  pos.saveProduct(null, datos, jpg);
  const sope = () => pos.products().find((p) => p.name === "Sope")!;
  assert.match(sope().photo!, /^\/api\/photos\/\d+\?v=\d+$/);
  pos.saveProduct(sope().id, datos);
  assert.deepEqual([...pos.productPhoto(sope().id)!], [...jpg]);
  assert.equal(agua.photo, null);
});

test("vincular un ESP32 con el código de su pantalla", (t) => {
  const mesa = newTable();
  const anterior = pos.tables().at(-1)!.token;
  const esp32 = pos.startPairing();
  assert.match(esp32.code, /^\d{4}$/);
  assert.throws(() => pos.tableByToken(esp32.token), status(401));
  assert.throws(() => pos.linkDevice("0000", mesa), status(404));
  assert.throws(() => pos.linkDevice(esp32.code, 999), status(404));

  pos.linkDevice(esp32.code, mesa);
  assert.equal(pos.tableByToken(esp32.token).id, mesa);
  assert.throws(() => pos.tableByToken(anterior), status(401));
  // El código solo sirve una vez y vence.
  assert.throws(() => pos.linkDevice(esp32.code, mesa), status(404));
  const otro = pos.startPairing();
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 601_000 });
  assert.throws(() => pos.linkDevice(otro.code, mesa), status(404));
  assert.equal(pos.pairings().length, 0);
});

test("agregar un platillo modificado no toca a los que van sin cambios", () => {
  const mesa = newTable();
  pos.addItem(mesa, taco.id, 2);
  pos.addItem(mesa, taco.id, 3, ["Sin cebolla"]);
  const { items } = pos.addItem(mesa, taco.id, 1, ["Sin cebolla"]);
  assert.deepEqual(items.map((i) => [i.quantity, i.options]), [[2, []], [4, ["Sin cebolla"]]]);
  assert.throws(() => pos.addItem(mesa, taco.id, 0), status(422));
  assert.throws(() => pos.addItem(mesa, taco.id, 1, ["Extra oro"]), status(422));
});

test("opciones con precio", async () => {
  const mesa = newTable();
  assert.deepEqual(taco.options, ["Sin cebolla", "Queso"]);
  let order = pos.addItem(mesa, taco.id, 2, ["Queso", "Sin cebolla"]);
  const [item] = order.items;
  assert.equal(item.priceCents, 4050);
  assert.deepEqual(item.options, ["Sin cebolla", "Queso"]);
  assert.equal(pos.addItem(mesa, taco.id, 1, ["Sin cebolla", "Queso"]).items.length, 1);

  // Cambiar el menú no cambia lo ya pedido.
  const { name, description, priceCents, optionDetails } = taco;
  const datos = { name, description, priceCents };
  pos.saveProduct(taco.id, { ...datos, priceCents: 9900, options: [] });
  order = pos.updateItem(mesa, item.id, 1, undefined);
  assert.equal(order.totalCents, 4050);
  order = pos.updateItem(mesa, item.id, 1, []);
  assert.equal(order.totalCents, 2550);
  pos.saveProduct(taco.id, { ...datos, options: optionDetails });

  // Un QR cancelado no cubre los extras que se agregaron después.
  pos.placeOrder(mesa);
  await pos.createPayment(mesa, 0);
  const cancelled = `qr${qrs.length}`;
  await pos.cancelPayment(mesa);
  pos.updateItem(mesa, item.id, 1, ["Queso"], true);
  paid.add(cancelled);
  await pos.syncPayments(order.id, 0);
  order = pos.getOrder(order.id);
  assert.equal(order.status, "paying");
  assert.equal(order.items[0].unpaid, 1);

  const queso = { name: "Queso", priceCents: 0, included: false };
  for (const bad of [[queso, queso], [{ ...queso, name: "" }], [{ ...queso, priceCents: -1 }], [{ ...queso, priceCents: NaN }]])
    assert.throws(() => pos.saveProduct(taco.id, { ...datos, options: bad }), status(422));
});

test("sin internet se paga en efectivo", async () => {
  const mesa = newTable();
  pide(mesa, taco.id, 2);
  offline = "falla";
  await assert.rejects(pos.createPayment(mesa, 10), { status: 502, message: /No hay internet.*efectivo/ });
  offline = "no";

  // Cada comensal paga lo suyo y solo cuenta cuando el personal confirma.
  const { items } = pos.lastOrder(mesa)!;
  const uno = [{ itemId: items[0].id, quantity: 1 }];
  let order = pos.requestCash(mesa, 10, uno);
  assert.deepEqual(order.pending, { id: order.pending!.id, method: "efectivo", amountCents: 2805, qrString: null });
  assert.throws(() => pos.requestCash(mesa, 0), status(409));
  assert.equal((await pos.cancelPayment(mesa)).status, "open");
  assert.throws(() => pos.confirmCash(order.pending!.id), status(409));

  order = pos.confirmCash(pos.requestCash(mesa, 10, uno).pending!.id);
  assert.equal(order.status, "paying");
  const { pending } = pos.requestCash(mesa, 0);
  order = pos.confirmCash(pending!.id);
  assert.equal(order.status, "paid");
  assert.deepEqual([order.paidCents, order.tipCents], [5100, 255]);
  assert.throws(() => pos.confirmCash(pending!.id), status(409));
  assert.throws(() => pos.requestCash(mesa, 0), status(409));
});

test("un QR cancelado que pagan durante el cobro en efectivo no traba la mesa", async () => {
  const mesa = newTable();
  const { id } = pide(mesa, taco.id);
  await pos.createPayment(mesa, 0);
  paid.add(`qr${qrs.length}`);
  offline = "falla";
  await pos.cancelPayment(mesa);
  pos.requestCash(mesa, 0);
  offline = "no";
  await pos.syncPayments(id, 0);
  assert.equal(pos.getOrder(id).status, "paying");
  assert.equal((await pos.cancelPayment(mesa)).status, "paid");
});

test("si pey se queda sin responder, las pantallas no esperan", async () => {
  const mesa = newTable();
  const { id } = pide(mesa, taco.id);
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
  const mesa = newTable();
  pos.addItem(mesa, taco.id, 2);
  let order = pos.lastOrder(mesa)!;
  // Sin ordenar no se entrega ni se paga.
  assert.throws(() => pos.deliver(order.id, order.items), status(409));
  assert.throws(() => pos.requestCash(mesa, 0), status(409));
  await assert.rejects(pos.payAtCounter(order.id), status(409));

  order = pos.placeOrder(mesa);
  const [item] = order.items;
  assert.equal(item.ordered, true);
  assert.deepEqual(pos.placeOrder(mesa), order);
  for (const quantity of [0, 1, 5]) assert.throws(() => pos.updateItem(mesa, item.id, quantity, undefined), status(409));
  assert.throws(() => pos.updateItem(mesa, item.id, 2, ["Queso"]), status(409));
  // Pedir más de lo mismo abre otro renglón, que sí se edita hasta ordenarlo.
  order = pos.addItem(mesa, taco.id);
  assert.deepEqual(order.items.map((i) => [i.quantity, i.ordered]), [[2, true], [1, false]]);
  order = pos.updateItem(mesa, order.items[1].id, 4, undefined);
  assert.deepEqual(order.items.map((i) => i.quantity), [2, 4]);
  // Lo que agrega el personal no se mezcla con lo que el comensal está eligiendo.
  order = pos.addItem(mesa, taco.id, 1, [], true);
  assert.deepEqual(order.items.map((i) => [i.quantity, i.ordered]), [[3, true], [4, false]]);
  order = pos.updateItem(mesa, order.items[1].id, 0, undefined);

  // El personal sí corrige; si lo hace mientras otro entrega, no se marca.
  const seen = order.items;
  pos.updateItem(mesa, item.id, 1, undefined, true);
  assert.throws(() => pos.deliver(order.id, seen), status(409));
  assert.throws(() => pos.deliver(order.id, undefined), status(422));
  order = pos.deliver(order.id, pos.getOrder(order.id).items);
  assert.equal(order.items[0].delivered, true);
  assert.throws(() => pos.placeOrder(newTable()), status(409));
});

test("asignar la mesa despierta su pantalla y al pagar se duerme", async () => {
  const mesa = newTable();
  const despierta = () => [undefined, "paid"].includes(pos.lastOrder(mesa)?.status) === false;
  assert.equal(despierta(), false);
  const { id } = pos.assignTable(mesa);
  assert.equal(despierta(), true);
  assert.equal(pos.assignTable(mesa).id, id);

  // Se van sin pedir.
  pos.releaseTable(mesa);
  assert.equal(despierta(), false);
  assert.ok(!pos.closedOrders().some((o) => o.id === id));
  assert.throws(() => pos.releaseTable(mesa), status(409));

  pos.assignTable(mesa);
  const order = pide(mesa, taco.id);
  assert.throws(() => pos.releaseTable(mesa), status(409));
  const uno = pos.requestCash(mesa, 0);
  assert.equal(despierta(), true);
  pos.confirmCash(uno.pending!.id);
  assert.equal(despierta(), false);
  assert.equal(pos.closedOrders().filter((o) => o.id === order.id).length, 1);
  assert.throws(() => pos.assignTable(999), status(404));
});

test("el personal corrige la cuenta, pero no lo que ya se pagó", () => {
  const mesa = newTable();
  let order = pide(mesa, taco.id, 3);
  const [item] = order.items;
  const { pending } = pos.requestCash(mesa, 0, [{ itemId: item.id, quantity: 2 }]);
  assert.throws(() => pos.updateItem(mesa, item.id, 1, undefined, true), status(409));
  assert.throws(() => pos.addItem(mesa, agua.id, 1, [], true), status(409));
  pos.confirmCash(pending!.id);
  assert.throws(() => pos.addItem(mesa, agua.id), status(409));
  assert.equal(pos.addItem(mesa, agua.id, 1, [], true).items.length, 2);
  assert.throws(() => pos.updateItem(mesa, item.id, 1, undefined, true), status(409));
  pos.updateItem(mesa, item.id, 2, undefined, true);
  order = pos.lastOrder(mesa)!;
  assert.equal(order.status, "paying");
  // Al quitar lo único sin pagar, la cuenta se cierra.
  order = pos.updateItem(mesa, order.items[1].id, 0, undefined, true);
  assert.equal(order.status, "paid");
});

test("estado, reinicio y desvinculación del dispositivo", (t) => {
  const mesa = newTable();
  const device = () => pos.tables().find((m) => m.id === mesa)!;
  assert.equal(device().connected, false);
  pos.markSeen(mesa);
  assert.equal(device().connected, true);
  pos.restartDevice(mesa);
  assert.deepEqual([pos.takeRestart(mesa), pos.takeRestart(mesa)], [true, false]);

  const { id } = pos.addItem(mesa, taco.id);
  const { token } = device();
  pos.unlinkDevice(mesa);
  assert.throws(() => pos.tableByToken(token), status(401));
  assert.equal(device().connected, false);
  assert.equal(pos.lastOrder(mesa)!.id, id);
  pos.markSeen(mesa);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 61_000 });
  assert.equal(device().connected, false);
});

test("el dispositivo espera hasta que algo cambia", async () => {
  const mesa = newTable();
  const { token } = pos.tables().find((m) => m.id === mesa)!;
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
  pos.markSeen(mesa);
  pos.markSeen(mesa);
  assert.equal(await pendingAfter(waiting), "espera");
  pos.assignTable(mesa);
  const assigned = await waiting;
  assert.equal(assigned.order!.status, "open");
  assert.equal(assigned.menu, first.menu);

  // El menú.
  waiting = watch(assigned.version);
  pos.setStock(agua.id, 0);
  const soldOut = await waiting;
  assert.notEqual(soldOut.menu, first.menu);
  pos.setStock(agua.id, null);

  // El efectivo que confirma el personal, aunque no cierre la cuenta.
  pide(mesa, taco.id, 2);
  const item = pos.lastOrder(mesa)!.items[0];
  const cash = pos.requestCash(mesa, 0, [{ itemId: item.id, quantity: 1 }]).pending!;
  waiting = watch((await watch(null)).version);
  pos.confirmCash(cash.id);
  assert.equal((await waiting).order!.paid.length, 1);

  // Reiniciar y desvincular.
  waiting = watch((await watch(null)).version);
  pos.restartDevice(mesa);
  assert.equal((await waiting).restart, true);
  waiting = watch((await watch(null)).version);
  pos.unlinkDevice(mesa);
  await assert.rejects(waiting, status(401));
});

test("si el dispositivo se va a media espera, conserva su reinicio", async () => {
  const mesa = newTable();
  const { token } = pos.tables().find((m) => m.id === mesa)!;
  const gone = new AbortController();
  const { version } = await pos.watchOrder(token, null, gone.signal);
  const waiting = pos.watchOrder(token, version, gone.signal, 5_000);
  gone.abort();
  pos.restartDevice(mesa);
  assert.equal((await waiting).restart, false);
  assert.equal(pos.takeRestart(mesa), true);
});

test("descuento: se reparte al dividir y cuadra al centavo", async () => {
  const mesa = newTable();
  pide(mesa, taco.id, 3);
  const { id, items: [tacos, aguas] } = pide(mesa, agua.id); // 3 × 25.50 + 30.00 = 106.50
  for (const [percent, cents] of [[101, null], [-1, null], [1.5, null], ["10", null], [null, 10651], [undefined, undefined]])
    assert.throws(() => pos.setDiscount(id, percent, cents), status(422));
  assert.equal(pos.setDiscount(id, 10, null).totalCents, 10650 - 1065);
  let order = pos.setDiscount(id, null, 1000);
  assert.deepEqual([order.subtotalCents, order.discountCents, order.discountPercent, order.totalCents], [10650, 1000, 0, 9650]);

  // Primer comensal: un taco. 1000 × 2550 / 10650 = 239.
  order = pos.requestCash(mesa, 10, [{ itemId: tacos.id, quantity: 1 }]);
  assert.equal(order.pending!.amountCents, 2311 + 231);
  assert.throws(() => pos.setDiscount(id, 50, null), status(409));
  order = pos.confirmCash(order.pending!.id);
  assert.deepEqual([order.discountCents, order.discountLeftCents, order.totalCents], [1000, 761, 9650]);

  order = await pos.createPayment(mesa, 0, [{ itemId: aguas.id, quantity: 1 }]);
  paid.add(`qr${qrs.length}`);
  await pos.syncPayments(id, 0);
  order = await pos.payAtCounter(id);
  assert.equal(order.status, "paid");
  assert.deepEqual([order.paidCents, order.totalCents, order.overpaidCents], [9650, 9650, 0]);
});

test("descuento que cambia a media cuenta", async () => {
  const mesa = newTable();
  const { id, items: [aguas] } = pide(mesa, agua.id, 2);
  pos.setDiscount(id, 50, null);
  pos.confirmCash(pos.requestCash(mesa, 0, [{ itemId: aguas.id, quantity: 1 }]).pending!.id);
  // Al quitarlo, quien ya pagó con descuento lo conserva.
  assert.equal(pos.setDiscount(id, 0, null).totalCents, 4500);
  const order = await pos.payAtCounter(id);
  assert.deepEqual([order.status, order.paidCents, order.totalCents], ["paid", 4500, 4500]);
  assert.throws(() => pos.setDiscount(id, 10, null), status(409));
});

test("cortesía: con 100 % de descuento el personal la cierra en caja", async () => {
  const mesa = newTable();
  const { id } = pide(mesa, taco.id);
  assert.equal(pos.setDiscount(id, 100, null).totalCents, 0);
  await assert.rejects(pos.createPayment(mesa, 10), status(409));
  assert.throws(() => pos.requestCash(mesa, 0), status(409));
  assert.equal((await pos.payAtCounter(id)).status, "paid");
});

test("un QR cancelado que pagan con la cuenta cerrada no duplica el descuento", async () => {
  const mesa = newTable();
  const { id } = pide(mesa, agua.id);
  pos.setDiscount(id, 10, null);
  await pos.createPayment(mesa, 0);
  const late = `qr${qrs.length}`;
  await pos.payAtCounter(id);
  paid.add(late);
  await pos.syncPayments(id, 0);
  const order = pos.getOrder(id);
  assert.deepEqual([order.totalCents, order.overpaidCents], [2700, 2700]);
});

test("cancelar la cuenta", async () => {
  const mesa = newTable();
  pos.setStock(agua.id, 10);
  const { id, items } = pide(mesa, agua.id, 3);
  const seen = items.map((i) => ({ id: i.id, quantity: i.quantity, options: i.options }));
  pos.deliver(id, seen);
  pide(mesa, agua.id, 2);
  await pos.createPayment(mesa, 0);
  const late = `qr${qrs.length}`;

  const before = pos.salesReport().today.orders;
  assert.equal((await pos.cancelOrder(id)).status, "cancelled");
  assert.equal(pos.lastOrder(mesa), null);
  assert.equal(pos.salesReport().today.orders, before);
  // Regresan al inventario los 2 que no se entregaron.
  assert.equal(pos.products().find((p) => p.id === agua.id)!.stock, 7);
  pos.setStock(agua.id, null);
  await assert.rejects(pos.cancelOrder(id), status(409));
  assert.equal(pos.closedOrders()[0].id, id);

  // Si aun así pagan el QR, se nota.
  paid.add(late);
  await pos.syncPayments(id, 0);
  assert.equal(pos.getOrder(id).overpaidCents, 15000);
  assert.notEqual(pide(mesa, taco.id).id, id);
});

test("no se cancela una cuenta con dinero recibido", async () => {
  const mesa = newTable();
  const { id, items: [tacos] } = pide(mesa, taco.id, 2);
  pos.confirmCash(pos.requestCash(mesa, 0, [{ itemId: tacos.id, quantity: 1 }]).pending!.id);
  const pending = pos.requestCash(mesa, 0).pending!;
  await assert.rejects(pos.cancelOrder(id), status(409));
  // El cobro en curso sigue igual.
  assert.equal(pos.getOrder(id).pending!.id, pending.id);

  // Pagan el QR justo cuando el personal cancela.
  const otra = newTable();
  const order = pide(otra, taco.id);
  await pos.createPayment(otra, 0);
  paid.add(`qr${qrs.length}`);
  await assert.rejects(pos.cancelOrder(order.id), status(409));
  assert.equal(pos.getOrder(order.id).status, "paid");
});

test("diseño del salón: posición, forma, sillas y borrado", () => {
  const mesa = pos.createTable("Terraza 1", { seats: 6, shape: "square" });
  assert.equal(mesa.seats, 6);
  assert.equal(mesa.shape, "square");

  pos.saveLayout([{ id: mesa.id, x: 240, y: 120, w: 140, h: 90 }]);
  let saved = pos.tables().find((m) => m.id === mesa.id)!;
  assert.deepEqual([saved.x, saved.y, saved.w, saved.h], [240, 120, 140, 90]);

  pos.updateTable(mesa.id, { name: "Terraza 2", seats: 8, shape: "round" });
  saved = pos.tables().find((m) => m.id === mesa.id)!;
  assert.equal(saved.name, "Terraza 2");
  assert.equal(saved.seats, 8);
  assert.equal(saved.shape, "round");

  const ocupada = newTable();
  pos.addItem(ocupada, taco.id);
  assert.throws(() => pos.deleteTable(ocupada), status(409));

  pos.deleteTable(mesa.id);
  assert.equal(pos.tables().find((m) => m.id === mesa.id), undefined);
});

test("solo sillas: crear, mover, editar y quitar", () => {
  const grupo = pos.createChairGroup("Barra", 3);
  assert.equal(grupo.label, "Barra");
  assert.equal(grupo.seats, 3);

  pos.saveChairLayout([{ id: grupo.id, x: 300, y: 200, w: 150, h: 70 }]);
  let guardado = pos.chairGroups().find((g) => g.id === grupo.id)!;
  assert.deepEqual([guardado.x, guardado.y, guardado.w, guardado.h], [300, 200, 150, 70]);

  pos.updateChairGroup(grupo.id, { label: "Barra 2", seats: 5, w: 200, h: 90 });
  guardado = pos.chairGroups().find((g) => g.id === grupo.id)!;
  assert.equal(guardado.label, "Barra 2");
  assert.equal(guardado.seats, 5);
  assert.deepEqual([guardado.w, guardado.h], [200, 90]);

  pos.deleteChairGroup(grupo.id);
  assert.equal(pos.chairGroups().find((g) => g.id === grupo.id), undefined);
});

test("información del restaurante y reporte de ventas", () => {
  const inicial = pos.restaurant();
  assert.ok(inicial.name);
  pos.saveRestaurant({
    name: "Taquería Codi",
    address: "Av. Reforma 123",
    phone: "55 1234 5678",
    rfc: "xaax010101000",
    ticketFooter: "Vuelve pronto",
  });
  const guardada = pos.restaurant();
  assert.equal(guardada.name, "Taquería Codi");
  assert.equal(guardada.rfc, "XAAX010101000");
  assert.equal(guardada.ticketFooter, "Vuelve pronto");

  const reporte = pos.salesReport();
  assert.equal(reporte.last7.length, 7);
  assert.equal(reporte.last7.at(-1)!.isToday, true);
  assert.ok(reporte.today.totalCents >= 0);
  assert.ok(Array.isArray(reporte.topProducts));
});
