import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Poll } from "@/app/client";
import { IconChef } from "@/app/icons";
import { money } from "@/Libs/Money";
import { restaurant, syncPayments, trackedOrder } from "@/Libs/Pos";

export const metadata = { title: "Tu pedido" };

/** El cliente para llevar sigue su pedido desde el celular con la liga que le da la pantalla. */
async function Tracking({ params }: PageProps<"/pedido/[track]">) {
  // Sin sesión que leer: esto le dice a Next que la página se arma en cada visita.
  await connection();
  const { track } = await params;
  let order = await trackedOrder(track);
  if (!order?.takeout) notFound();
  if (order.charges.length) {
    // Por si acaba de pagar desde su celular.
    await syncPayments(order.id);
    order = (await trackedOrder(track))!;
  }
  const info = await restaurant();
  const message = {
    cancelled: "Este pedido se canceló.",
    delivered: "Ya recogiste tu pedido. ¡Buen provecho!",
    ready: "¡Tu pedido está listo! Pasa a recogerlo con tu número de orden.",
    preparing: "Ya estamos preparando tu pedido.",
    paying: "Esperando tu pago.",
    open: order.paid.length ? "Agregaste platillos que faltan por pagar." : "Esperando tu pago.",
  }[order.status as string];
  const closed = order.status === "cancelled" || order.status === "delivered";
  const paid = order.paid.length > 0;
  const steps = [
    { label: "Pagado", done: paid },
    { label: "En preparación", done: paid },
    { label: "Listo para recoger", done: order.ready },
  ];
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 p-5">
      {!closed && <Poll seconds={10} />}
      <header className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-rose-500 text-white">
          <IconChef className="size-6" />
        </span>
        <p className="font-semibold text-stone-900">{info.name}</p>
      </header>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 text-center shadow-soft">
        <p className="text-sm text-stone-500">Tu número de orden</p>
        <p className="text-6xl font-bold tabular-nums tracking-tight text-stone-900">{order.id}</p>
        <p className="mt-3 text-base font-semibold text-stone-800" aria-live="polite">
          {message}
        </p>
      </section>

      {!closed && (
        <ol className="grid grid-cols-3 gap-2 text-center text-xs">
          {steps.map((step) => (
            <li
              key={step.label}
              className={`rounded-xl px-2 py-3 font-medium ${
                step.done
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-stone-100 text-stone-500"
              }`}
            >
              {step.label}
            </li>
          ))}
        </ol>
      )}

      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
        <ul className="flex flex-col gap-2 text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3">
              <span>
                {item.quantity}× {item.name}
                {item.options.length > 0 && <span className="block text-xs text-stone-500">{item.options.join(", ")}</span>}
              </span>
              <span className="tabular-nums">{money(item.priceCents * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex justify-between border-t border-stone-100 pt-3 text-sm font-semibold">
          <span>Pagado</span>
          <span className="tabular-nums">{money(order.paidCents + order.tipCents)}</span>
        </p>
      </section>
      <p className="text-center text-xs text-stone-400">Esta página se actualiza sola.</p>
    </main>
  );
}

export default function Page(props: PageProps<"/pedido/[track]">) {
  return (
    <Suspense fallback={<p className="p-5 text-stone-500">Cargando…</p>}>
      <Tracking {...props} />
    </Suspense>
  );
}
