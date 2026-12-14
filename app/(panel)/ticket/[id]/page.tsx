import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PrintButton } from "@/app/client";
import { IconChef } from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { money } from "@/Libs/Money";
import { getOrder, PosError, restaurant, type Order } from "@/Libs/Pos";
import { DiscountRow, ItemLines, Row } from "../../lines";

export const metadata = { title: "Ticket" };

const paymentName = { codi: "CoDi", caja: "Caja", efectivo: "Efectivo" } as const;

async function Ticket({ params }: PageProps<"/ticket/[id]">) {
  await requireStaff();
  let order: Order;
  try {
    order = await getOrder(Number((await params).id));
  } catch (error) {
    if (error instanceof PosError) notFound();
    throw error;
  }
  const info = await restaurant();
  return (
    <article className="mx-auto flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-6 text-sm shadow-soft print:w-[72mm] print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="text-center">
        <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-rose-500 text-white shadow-md shadow-brand-500/25 print:hidden">
          <IconChef className="size-6" />
        </span>
        <h1 className="mt-2 text-lg font-bold tracking-tight text-stone-900">{info.name}</h1>
        {info.address && <p className="text-[11px] text-stone-500">{info.address}</p>}
        {info.phone && <p className="text-[11px] text-stone-500">Tel. {info.phone}</p>}
        {info.rfc && <p className="text-[11px] text-stone-500">RFC {info.rfc}</p>}
        <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-stone-400">
          Ticket de cuenta
        </p>
      </header>

      <section className="border-y border-dashed border-stone-300 py-3 text-center">
        <h2 className="text-base font-semibold text-stone-900">{order.table}</h2>
        <p className="text-xs text-stone-500">Cuenta {order.id}</p>
        <p className="text-xs text-stone-500">
          {order.paidAt ? new Date(order.paidAt).toLocaleString("es-MX") : "Cuenta sin pagar"}
        </p>
        <span
          className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            order.status === "cancelled"
              ? "bg-rose-50 text-rose-700"
              : order.paidAt
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
          } print:border print:border-stone-300 print:bg-white print:text-stone-700`}
        >
          {order.status === "cancelled" ? "Cancelada" : order.paidAt ? "Pagada" : "Sin pagar"}
        </span>
      </section>

      <section className="border-b border-dashed border-stone-300 pb-3">
        {order.items.map((item) => (
          <ItemLines key={item.id} item={{ ...item, delivered: false }} />
        ))}
      </section>

      <section className="space-y-1 border-b border-dashed border-stone-300 pb-3">
        <Row label="Consumo" cents={order.subtotalCents} />
        <DiscountRow order={order} />
        <Row label="Propina" cents={order.tipCents} />
        <div className="mt-1 flex justify-between gap-2 border-t border-dashed border-stone-200 pt-1.5 text-base font-bold text-stone-900">
          <span>Total</span>
          <span className="tabular-nums">{money(order.totalCents + order.tipCents)}</span>
        </div>
      </section>

      <section className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">Pagos</p>
        {order.paid.map((payment, i) => (
          <Row
            key={payment.id}
            label={`Pago ${i + 1} (${paymentName[payment.method]})`}
            cents={payment.baseCents + payment.tipCents}
          />
        ))}
      </section>

      <p className="border-t border-dashed border-stone-300 pt-3 text-center text-[11px] text-stone-500">
        {info.ticketFooter || "¡Gracias por su visita!"}
      </p>

      <div className="flex justify-center print:hidden">
        <PrintButton />
      </div>
    </article>
  );
}

export default function Page(props: PageProps<"/ticket/[id]">) {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
      <Ticket {...props} />
    </Suspense>
  );
}
