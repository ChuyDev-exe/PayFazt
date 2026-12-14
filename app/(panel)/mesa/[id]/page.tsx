import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { addItem, assignTable, cancelCharge, cancelOrder, releaseTable, setDiscount, setQuantity } from "@/app/actions";
import { ActionForm, ProductPicker, Refresh } from "@/app/client";
import {
  IconArrowLeft,
  IconLayout,
  IconMinus,
  IconPlus,
  IconReceipt,
  IconTrash,
  IconUsers,
} from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { money } from "@/Libs/Money";
import { lastOrder, products, syncPayments, tables, type Item } from "@/Libs/Pos";
import { ChargeCards, ChargeForm } from "../../charges";
import { DeviceStatus, DiscountRow, ItemLines, Row } from "../../lines";
import { badge, button, buttonDanger, buttonIcon, buttonPrimary, card, eyebrow, input } from "../../ui";

export const metadata = { title: "Mesa" };

function QuantityButton({
  tableId,
  item,
  quantity,
  label,
  confirm,
  children,
}: {
  tableId: number;
  item: Item;
  quantity: number;
  label: string;
  confirm?: string;
  children: ReactNode;
}) {
  return (
    <ActionForm action={setQuantity} confirm={confirm} silent={!confirm}>
      <input type="hidden" name="tableId" value={tableId} />
      <input type="hidden" name="itemId" value={item.id} />
      <input type="hidden" name="quantity" value={quantity} />
      <button className={`${buttonIcon} size-8`} aria-label={label}>
        {children}
      </button>
    </ActionForm>
  );
}

const paymentName = { codi: "CoDi", caja: "Caja", efectivo: "Efectivo" } as const;

async function TableOrder({ params }: PageProps<"/mesa/[id]">) {
  await requireStaff();
  const id = Number((await params).id);
  const table = (await tables()).find((t) => t.id === id);
  if (!table) notFound();
  await syncPayments();
  const [last, menu] = await Promise.all([lastOrder(id), products()]);
  const order = last?.status === "paid" ? null : last;
  const status = !order
    ? { label: "Libre", className: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" }
    : order.pending?.method === "efectivo"
      ? { label: "Paga en efectivo", className: "bg-violet-50 text-violet-700", dot: "bg-violet-500" }
      : order.pending || order.status === "paying"
        ? { label: "Esperando pago", className: "bg-sky-50 text-sky-700", dot: "bg-sky-500" }
        : { label: order.items.length ? "Pidiendo" : "Asignada", className: "bg-amber-50 text-amber-700", dot: "bg-amber-500" };
  const deviceState = table.connected
    ? { label: "Pantalla conectada", className: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" }
    : table.seenAt
      ? { label: "Pantalla sin conexión", className: "bg-rose-50 text-rose-700", dot: "bg-rose-500" }
      : { label: "Sin pantalla conectada", className: "bg-stone-100 text-stone-500", dot: "bg-stone-400" };

  return (
    <>
      <Refresh />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 transition hover:text-stone-900"
          >
            <IconArrowLeft className="size-4" /> Salón
          </Link>
          <p className={`${eyebrow} mt-3`}>Cuenta de la mesa</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-stone-900">{table.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`${badge} ${status.className}`}>
              <span className={`size-1.5 rounded-full ${status.dot}`} />
              {status.label}
            </span>
            <span className={`${badge} ${deviceState.className}`}>
              <span className={`size-1.5 rounded-full ${deviceState.dot}`} />
              {deviceState.label}
            </span>
            <span className={`${badge} bg-stone-100 text-stone-500`}>
              <IconUsers className="size-3.5" /> {table.seats} personas
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className={button} href="/diseno">
            <IconLayout className="size-4" /> Ver plano
          </Link>
          <Link className={button} href="/">
            <IconReceipt className="size-4" /> Cuentas abiertas
          </Link>
        </div>
      </div>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="flex flex-col gap-4">
          <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-stone-900">Consumo</h2>
                <p className="text-sm text-stone-500">
                  {order ? `Cuenta #${order.id}` : "Todavía no hay platillos"}
                </p>
              </div>
              <p className="text-xs text-stone-400">
                Pantalla: <DeviceStatus table={table} />
              </p>
            </div>

            {!order?.items.length ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-stone-100 text-stone-400">
                  <IconReceipt className="size-6" />
                </span>
                <p className="font-semibold text-stone-700">No hay platillos en la cuenta</p>
                <p className="max-w-xs text-sm text-stone-500">
                  Usa el panel de la derecha para agregar el primer platillo.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-stone-100">
                {order.items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-start gap-3 py-3.5">
                    <div className="min-w-56 grow text-sm">
                      <ItemLines item={item} />
                    </div>
                    {!order.pending && (
                      <div className="flex items-center gap-1.5">
                        <QuantityButton
                          tableId={id}
                          item={item}
                          quantity={item.quantity - 1}
                          label={`Quitar un ${item.name}`}
                          confirm={item.quantity === 1 ? `¿Quitar ${item.name} de la cuenta?` : undefined}
                        >
                          <IconMinus className="size-4" />
                        </QuantityButton>
                        <span className="w-8 text-center text-sm font-semibold tabular-nums text-stone-800">
                          {item.quantity}
                        </span>
                        <QuantityButton
                          tableId={id}
                          item={item}
                          quantity={item.quantity + 1}
                          label={`Agregar un ${item.name}`}
                        >
                          <IconPlus className="size-4" />
                        </QuantityButton>
                        <ActionForm
                          action={setQuantity}
                          success={`${item.name} se quitó de la cuenta`}
                          confirm={`¿Quitar ${item.quantity} × ${item.name} de la cuenta?`}
                        >
                          <input type="hidden" name="tableId" value={id} />
                          <input type="hidden" name="itemId" value={item.id} />
                          <input type="hidden" name="quantity" value={0} />
                          <button
                            className={`${buttonIcon} size-8 text-rose-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700`}
                            aria-label={`Quitar ${item.name}`}
                          >
                            <IconTrash className="size-4" />
                          </button>
                        </ActionForm>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {order && (
              <div className="mt-2 space-y-1.5 border-t border-stone-100 pt-3 text-sm">
                <Row label="Consumo" cents={order.subtotalCents} />
                <DiscountRow order={order} />
                {order.paidCents > 0 && <Row label="Pagado" cents={order.paidCents} />}
                <div className="flex justify-between gap-2 border-t border-dashed border-stone-200 pt-2 text-base font-bold text-stone-900">
                  <span>Total</span>
                  <span className="tabular-nums">{money(order.totalCents)}</span>
                </div>
              </div>
            )}
          </section>

          {order && <ChargeCards order={order} />}

          {order && order.paid.length > 0 && (
            <section className={card}>
              <h2 className="text-base font-semibold text-stone-900">Pagos recibidos</h2>
              <ul className="mt-2 space-y-1.5 text-sm">
                {order.paid.map((payment, i) => (
                  <li key={payment.id} className="flex items-center gap-3 rounded-xl bg-stone-50/70 px-3 py-2">
                    <span className="grid size-7 place-items-center rounded-full bg-emerald-100 text-emerald-600">
                      <IconReceipt className="size-3.5" />
                    </span>
                    <span className="mr-auto font-medium text-stone-600">
                      Pago {i + 1} · {paymentName[payment.method]}
                    </span>
                    <span className="font-semibold tabular-nums text-stone-900">
                      {money(payment.baseCents + payment.tipCents)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          {!order ? (
            <section className={card}>
              <p className="text-sm font-semibold text-stone-900">La mesa está libre</p>
              <p className="mt-1 text-sm text-stone-500">Al asignarla se enciende su pantalla.</p>
              <ActionForm action={assignTable} success="Mesa asignada" className="mt-3">
                <input type="hidden" name="tableId" value={id} />
                <button className={`${buttonPrimary} w-full`}>Asignar mesa</button>
              </ActionForm>
            </section>
          ) : (
            !order.items.length && (
              <section className={card}>
                <p className="text-sm font-semibold text-stone-900">Mesa asignada</p>
                <p className="mt-1 text-sm text-stone-500">Si se fueron sin pedir, libérala para apagar su pantalla.</p>
                <ActionForm
                  action={releaseTable}
                  success="Mesa liberada"
                  confirm={`¿Liberar ${table.name}?`}
                  className="mt-3"
                >
                  <input type="hidden" name="tableId" value={id} />
                  <button className={`${button} w-full`}>Liberar mesa</button>
                </ActionForm>
              </section>
            )
          )}
          {order?.pending ? (
            <section className={`${card} border-sky-200 bg-gradient-to-br from-sky-50 to-white`}>
              <p className="text-sm font-semibold text-sky-900">
                {order.charges.length > 1 ? `${order.charges.length} cobros en curso` : "Cobro en curso"}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-stone-600">
                Por cobrar:{" "}
                <span className="font-semibold text-stone-900">
                  {money(order.charges.reduce((sum, charge) => sum + charge.amountCents, 0))}
                </span>
                . Cancela los cobros para cambiar la cuenta.
              </p>
              <ActionForm
                action={cancelCharge}
                success="Cobro cancelado"
                confirm={`¿Cancelar el cobro de ${table.name}?`}
                className="mt-3"
              >
                <input type="hidden" name="tableId" value={id} />
                <button className={`${button} w-full`}>
                  {order.charges.length > 1 ? "Cancelar todos los cobros" : "Cancelar cobro"}
                </button>
              </ActionForm>
            </section>
          ) : (
            <section className={card}>
              <div className="border-b border-stone-100 pb-3">
                <h2 className="text-lg font-semibold tracking-tight text-stone-900">Agregar platillo</h2>
                <p className="text-sm text-stone-500">Elige del menú y ajusta las opciones.</p>
              </div>
              <ActionForm
                action={addItem}
                success="Platillo agregado a la cuenta"
                className="mt-4 flex flex-col gap-4"
              >
                <input type="hidden" name="tableId" value={id} />
                {/* La llave lo vacía después de agregar. */}
                <ProductPicker key={order?.subtotalCents} products={menu} />
                <button className={`${buttonPrimary} w-full`}>
                  <IconPlus className="size-4" /> Agregar a la cuenta
                </button>
              </ActionForm>
            </section>
          )}

          {order && <ChargeForm order={order} />}

          {order && order.items.length > 0 && (
            <section className={`${card} flex flex-col gap-4`}>
              {!order.pending && (
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-stone-900">Descuento</h2>
                  <p className="text-sm text-stone-500">Se aplica a toda la cuenta.</p>
                  <ActionForm action={setDiscount} success="Descuento aplicado" className="mt-3 flex gap-2">
                    <input type="hidden" name="id" value={order.id} />
                    <input
                      className={input}
                      name="value"
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="10"
                      aria-label="Descuento"
                      required
                    />
                    <select className={`${input} w-auto`} name="kind" aria-label="Tipo de descuento">
                      <option value="percent">%</option>
                      <option value="cents">$</option>
                    </select>
                    <button className={button}>Aplicar</button>
                  </ActionForm>
                  {order.discountCents > 0 && (
                    <ActionForm action={setDiscount} success="Descuento quitado" className="mt-2">
                      <input type="hidden" name="id" value={order.id} />
                      <input type="hidden" name="kind" value="percent" />
                      <input type="hidden" name="value" value={0} />
                      <button className={`${button} w-full`}>Quitar descuento</button>
                    </ActionForm>
                  )}
                </div>
              )}
              {!order.paid.length && (
                <ActionForm
                  action={cancelOrder}
                  success="Cuenta cancelada"
                  confirm={`¿Cancelar la cuenta de ${table.name} por ${money(order.totalCents)}? No se cobrará, la mesa quedará libre y no se puede deshacer.`}
                >
                  <input type="hidden" name="id" value={order.id} />
                  <button className={`${buttonDanger} w-full`}>Cancelar cuenta</button>
                </ActionForm>
              )}
            </section>
          )}

          <section className="rounded-2xl border border-stone-200/80 bg-white/60 p-4 text-xs leading-relaxed text-stone-500">
            <p className="font-semibold text-stone-700">Pedidos del comensal</p>
            <p className="mt-1">
              Lo que pida desde el ESP32 aparece aquí al instante.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}

export default function Page(props: PageProps<"/mesa/[id]">) {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
      <TableOrder {...props} />
    </Suspense>
  );
}
