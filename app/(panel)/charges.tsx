import { cancelShare, chargeShare, confirmCash, payShareInCash } from "@/app/actions";
import { ActionForm } from "@/app/client";
import { IconPhone, IconQr, IconWallet } from "@/app/icons";
import { money } from "@/Libs/Money";
import type { Order } from "@/Libs/Pos";
import { Qr, Row } from "./lines";
import { badge, button, buttonPrimary, buttonSuccess, card, input } from "./ui";

const TIPS = [0, 10, 15, 20];

/** El personal elige los platillos y la propina de un comensal y genera su cobro. */
export function ChargeForm({ order }: { order: Order }) {
  const left = order.items.filter((item) => item.unpaid > 0);
  if (!left.length) return null;
  return (
    <section className={card}>
      <div className="border-b border-stone-100 pb-3">
        <h2 className="text-lg font-semibold tracking-tight text-stone-900">Cobrar a un comensal</h2>
        <p className="text-sm text-stone-500">
          Elige lo que consumió. Repite con cada comensal: todos los cobros quedan en pantalla.
        </p>
      </div>
      {/* La llave lo vacía después de cada cobro. */}
      <ActionForm
        key={`${order.charges.length}-${order.paid.length}`}
        action={chargeShare}
        success="Cobro generado"
        keepValues
        className="mt-4 flex flex-col gap-4"
      >
        <input type="hidden" name="id" value={order.id} />
        <ul className="flex flex-col gap-2">
          {left.map((item) => (
            <li key={item.id} className="flex items-center gap-3 text-sm">
              <label htmlFor={`qty-${item.id}`} className="min-w-0 grow">
                <span className="block truncate font-medium text-stone-800">{item.name}</span>
                <span className="text-xs text-stone-500">
                  {money(item.priceCents)} c/u · faltan {item.unpaid}
                  {item.options.length > 0 && ` · ${item.options.join(", ")}`}
                </span>
              </label>
              <input
                id={`qty-${item.id}`}
                className={`${input} w-20 text-center`}
                name={`qty-${item.id}`}
                type="number"
                min="0"
                max={item.unpaid}
                defaultValue={0}
              />
            </li>
          ))}
        </ul>
        <label>
          <span className="mb-1.5 block text-sm font-medium text-stone-600">Propina</span>
          <select className={input} name="tipPercent" defaultValue="0">
            {TIPS.map((tip) => (
              <option key={tip} value={tip}>
                {tip} %
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button className={buttonPrimary} name="method" value="codi">
            <IconQr className="size-4" /> Generar QR
          </button>
          <button className={button} name="method" value="efectivo">
            <IconWallet className="size-4" /> Cobro en efectivo
          </button>
        </div>
        <div className="flex flex-col gap-2 border-t border-stone-100 pt-4">
          <label>
            <span className="mb-1.5 block text-sm font-medium text-stone-600">O manda el cobro a su celular</span>
            <input
              className={input}
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="off"
              placeholder="10 dígitos"
            />
          </label>
          <button className={button} name="method" value="celular">
            <IconPhone className="size-4" /> Enviar al celular
          </button>
          <p className="text-xs text-stone-500">Le llega a la app de su banco; solo tiene que aprobarlo.</p>
        </div>
      </ActionForm>
    </section>
  );
}

/** Cada cobro en curso con su QR, lo que consumió, la propina y el total. */
export function ChargeCards({ order }: { order: Order }) {
  if (!order.charges.length) return null;
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold tracking-tight text-stone-900">Cobros en curso</h2>
      <p className="text-sm text-stone-500">Cada comensal paga con su QR, con el cobro que le llegó al celular o en efectivo. Se actualiza solo al pagar.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {order.charges.map((charge, i) => {
          const lines = charge.items.map((line) => ({ ...line, item: order.items.find((item) => item.id === line.itemId)! }));
          const consumed = lines.reduce((sum, line) => sum + line.item.priceCents * line.quantity, 0);
          const cash = charge.method === "efectivo";
          return (
            <article key={charge.id} className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
              <header className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-stone-900">Comensal {i + 1}</h3>
                <span className={`${badge} ${cash ? "bg-violet-50 text-violet-700" : "bg-sky-50 text-sky-700"}`}>
                  {cash ? "Efectivo" : charge.phone ? "CoDi al celular" : "QR CoDi"}
                </span>
              </header>
              {charge.qrString ? (
                <Qr text={charge.qrString} label={`QR de CoDi del comensal ${i + 1}`} size="w-56" />
              ) : charge.phone ? (
                <p className="rounded-xl bg-sky-50 px-3 py-6 text-center text-sm text-sky-900">
                  Cobro enviado al celular terminado en <span className="font-semibold">{charge.phone}</span>.
                  <br />
                  Que lo apruebe en la app de su banco.
                </p>
              ) : (
                <p className="rounded-xl bg-violet-50 px-3 py-6 text-center text-sm text-violet-800">
                  Recibe el efectivo y confírmalo.
                </p>
              )}
              <div className="space-y-1 text-sm text-stone-600">
                {lines.map((line) => (
                  <Row key={line.itemId} label={`${line.quantity} × ${line.item.name}`} cents={line.item.priceCents * line.quantity} />
                ))}
                <div className="space-y-1 border-t border-dashed border-stone-200 pt-1">
                  <Row label="Consumo" cents={consumed} />
                  {charge.discountCents > 0 && <Row label="Descuento" cents={-charge.discountCents} />}
                  <Row label="Propina" cents={charge.tipCents} />
                </div>
                <div className="flex justify-between gap-2 border-t border-stone-200 pt-1.5 text-lg font-bold text-stone-900">
                  <span>Total a pagar</span>
                  <span className="tabular-nums">{money(charge.amountCents)}</span>
                </div>
              </div>
              <div className="mt-auto flex flex-col gap-2">
                <ActionForm
                  action={cash ? confirmCash : payShareInCash}
                  success="Pago en efectivo registrado"
                  confirm={`¿Ya recibiste ${money(charge.amountCents)} en efectivo del comensal ${i + 1}?${cash ? "" : " Su QR se cancela."}`}
                >
                  <input type="hidden" name="id" value={charge.id} />
                  <button className={`${buttonSuccess} w-full`}>
                    <IconWallet className="size-4" /> {cash ? `Ya pagó ${money(charge.amountCents)}` : "Pagar con efectivo"}
                  </button>
                </ActionForm>
                <ActionForm action={cancelShare} success="Cobro cancelado" confirm={`¿Cancelar el cobro del comensal ${i + 1}?`}>
                  <input type="hidden" name="id" value={charge.id} />
                  <button className={`${button} w-full`}>Cancelar</button>
                </ActionForm>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
