import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { PrintButton } from "@/app/client";
import { Tabs } from "@/app/components/ui";
import {
  IconChart,
  IconCheckCircle,
  IconClock,
  IconQr,
  IconReceipt,
  IconUsers,
  IconWallet,
} from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { money, moneyShort } from "@/Libs/Money";
import { closedOrders, salesReport } from "@/Libs/Pos";
import { badge, button, card, eyebrow } from "../ui";

export const metadata = { title: "Reportes" };

function Stat({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string;
  tone: "brand" | "emerald" | "sky" | "violet";
}) {
  const tones = {
    brand: "bg-brand-50 text-brand-600 ring-brand-100",
    emerald: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    sky: "bg-sky-50 text-sky-600 ring-sky-100",
    violet: "bg-violet-50 text-violet-600 ring-violet-100",
  };
  return (
    <div className={`${card} flex items-center gap-4 p-4`}>
      <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ring-1 ${tones[tone]}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-500">{label}</p>
        <p className="truncate text-xl font-bold tabular-nums tracking-tight text-stone-900">{value}</p>
        {hint && <p className="truncate text-xs text-stone-400">{hint}</p>}
      </div>
    </div>
  );
}

async function Reports() {
  await requireStaff();
  const [report, closed] = await Promise.all([salesReport(), closedOrders()]);
  const recent = closed.filter((order) => order.status === "paid").slice(0, 8);
  const maxDay = Math.max(1, ...report.last7.map((day) => day.totalCents));
  const methodTotal = report.byMethod.codi + report.byMethod.caja + report.byMethod.efectivo;
  const methods = [
    { key: "codi", label: "CoDi", amount: report.byMethod.codi, icon: <IconQr className="size-4" />, bar: "bg-sky-500", chip: "bg-sky-50 text-sky-700" },
    { key: "caja", label: "Caja", amount: report.byMethod.caja, icon: <IconReceipt className="size-4" />, bar: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700" },
    { key: "efectivo", label: "Efectivo", amount: report.byMethod.efectivo, icon: <IconWallet className="size-4" />, bar: "bg-violet-500", chip: "bg-violet-50 text-violet-700" },
  ];
  const maxProduct = Math.max(1, ...report.topProducts.map((product) => product.quantity));

  const summary = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className={`${card} min-w-0`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-stone-900">Últimos 7 días</h2>
            <p className="text-sm text-stone-500">Consumo cobrado, sin propinas.</p>
          </div>
          <span className={`${badge} bg-brand-50 text-brand-700`}>
            <IconChart className="size-3.5" /> {money(report.last7Cents)} en total
          </span>
        </div>
        <div className="mt-6 flex h-64 items-end gap-2 sm:gap-3">
          {report.last7.map((day) => {
            const height = day.totalCents ? Math.max(6, Math.round((day.totalCents / maxDay) * 100)) : 2;
            return (
              <div key={day.key} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <span className={`text-[10px] font-semibold tabular-nums ${day.isToday ? "text-brand-700" : "text-stone-400"}`}>
                  {day.totalCents ? moneyShort(day.totalCents) : "—"}
                </span>
                <div className="flex h-40 w-full items-end overflow-hidden rounded-lg bg-stone-100/80">
                  <div
                    className={`w-full rounded-lg transition-all ${
                      day.isToday
                        ? "bg-gradient-to-t from-brand-600 to-brand-400"
                        : "bg-gradient-to-t from-brand-400 to-brand-300"
                    }`}
                    style={{ height: `${height}%` }}
                  />
                </div>
                <span className={`text-xs font-semibold capitalize ${day.isToday ? "text-brand-700" : "text-stone-600"}`}>
                  {day.label}
                </span>
                <span className="text-[10px] text-stone-400">{day.dateLabel}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-lg font-semibold tracking-tight text-stone-900">Medios de pago</h2>
        <p className="text-sm text-stone-500">Cobrado hoy, incluye propinas.</p>
        <ul className="mt-4 space-y-4">
          {methods.map((method) => {
            const percent = methodTotal ? Math.round((method.amount / methodTotal) * 100) : 0;
            return (
              <li key={method.key}>
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold ${method.chip}`}>
                    {method.icon} {method.label}
                  </span>
                  <span className="ml-auto font-semibold tabular-nums text-stone-900">
                    {money(method.amount)}
                  </span>
                  <span className="w-9 text-right text-xs tabular-nums text-stone-400">{percent}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100">
                  <div className={`h-full rounded-full ${method.bar}`} style={{ width: `${percent}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
        {!methodTotal && (
          <p className="mt-4 rounded-xl bg-stone-50 px-3 py-2 text-center text-xs text-stone-500">
            Todavía no hay pagos hoy.
          </p>
        )}
      </section>
    </div>
  );

  const productsContent = report.topProducts.length ? (
    <section className={`${card} max-w-3xl`}>
      <div className="border-b border-stone-100 pb-3">
        <h2 className="text-lg font-semibold tracking-tight text-stone-900">Platillos más vendidos</h2>
        <p className="text-sm text-stone-500">Últimos 7 días, por unidades vendidas.</p>
      </div>
      <ul className="mt-3 divide-y divide-stone-100">
        {report.topProducts.map((product, index) => (
          <li key={product.name} className="flex items-center gap-3 py-3">
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
                index === 0
                  ? "bg-brand-600 text-white"
                  : index === 1
                    ? "bg-brand-100 text-brand-800"
                    : "bg-stone-100 text-stone-500"
              }`}
            >
              {index + 1}
            </span>
            <div className="min-w-0 grow">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-stone-900">{product.name}</p>
                <p className="shrink-0 text-sm font-semibold tabular-nums text-stone-900">
                  {money(product.totalCents)}
                </p>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1.5 grow overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full bg-brand-400"
                    style={{ width: `${Math.round((product.quantity / maxProduct) * 100)}%` }}
                  />
                </div>
                <span className="w-16 text-right text-xs tabular-nums text-stone-500">
                  {product.quantity} vendidos
                </span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  ) : (
    <div className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
      <span className="grid size-14 place-items-center rounded-2xl bg-stone-100 text-stone-400">
        <IconChart className="size-6" />
      </span>
      <div>
        <p className="text-base font-semibold text-stone-800">Todavía no hay ventas</p>
        <p className="mt-1 max-w-sm text-sm text-stone-500">
          Cuando se paguen cuentas, aquí verás los platillos más vendidos.
        </p>
      </div>
    </div>
  );

  const accounts = recent.length ? (
    <section className={`${card} p-2`}>
      <ul className="divide-y divide-stone-100">
        {recent.map((order) => (
          <li key={order.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
              <IconCheckCircle className="size-5" />
            </span>
            <div className="mr-auto min-w-0">
              <p className="truncate font-semibold text-stone-900">{order.table}</p>
              <p className="text-xs text-stone-500">
                Cuenta #{order.id} ·{" "}
                {order.paidAt
                  ? new Date(order.paidAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })
                  : "Sin pagar"}
              </p>
            </div>
            <span className="font-semibold tabular-nums text-stone-900">
              {money(order.paidCents + order.tipCents)}
            </span>
            <Link className={button} href={`/ticket/${order.id}`}>
              <IconReceipt className="size-4" /> Ticket
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ) : (
    <div className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
      <span className="grid size-14 place-items-center rounded-2xl bg-stone-100 text-stone-400">
        <IconClock className="size-6" />
      </span>
      <div>
        <p className="text-base font-semibold text-stone-800">Todavía no hay cuentas pagadas</p>
        <p className="mt-1 max-w-sm text-sm text-stone-500">
          Las cuentas cerradas aparecerán aquí con su ticket.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={eyebrow}>Corte de caja</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-stone-900">Reportes</h1>
          <p className="mt-1 text-stone-500">
            Ventas, propinas y platillos más vendidos de los últimos días.
          </p>
        </div>
        <PrintButton />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={<IconChart className="size-5" />}
          label="Ventas de hoy"
          value={money(report.today.totalCents)}
          hint={`${report.today.orders} ${report.today.orders === 1 ? "cuenta cobrada" : "cuentas cobradas"}`}
          tone="brand"
        />
        <Stat
          icon={<IconWallet className="size-5" />}
          label="Propinas de hoy"
          value={money(report.today.tipsCents)}
          hint="Acumuladas en pagos"
          tone="violet"
        />
        <Stat
          icon={<IconUsers className="size-5" />}
          label="Ticket promedio"
          value={money(report.today.averageCents)}
          hint="Por cuenta"
          tone="sky"
        />
        <Stat
          icon={<IconReceipt className="size-5" />}
          label="Cobrado en 7 días"
          value={money(report.last7Cents)}
          hint="Sin propinas"
          tone="emerald"
        />
      </div>

      <Tabs
        className="mt-6"
        tabs={[
          { id: "summary", label: "Resumen", content: summary },
          { id: "products", label: "Platillos", count: report.topProducts.length, content: productsContent },
          { id: "accounts", label: "Cuentas recientes", count: recent.length, content: accounts },
        ]}
      />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
      <Reports />
    </Suspense>
  );
}
