import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { cancelOrder, confirmCash, deliver, markReady, payAtCounter, pickUp, placeOrder } from "@/app/actions";
import { ActionForm, Refresh } from "@/app/client";
import { FloorPlan, type FloorTable } from "@/app/components/floor-plan";
import { DialogButton, Tabs } from "@/app/components/ui";
import {
  IconCheckCircle,
  IconClock,
  IconChef,
  IconLayout,
  IconPlus,
  IconReceipt,
  IconSparkles,
  IconUsers,
  IconWallet,
} from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { money } from "@/Libs/Money";
import { openOrders, closedOrders, salesReport, syncPayments, tables, chairGroups, restaurant, type Item } from "@/Libs/Pos";
import { DeviceStatus, DiscountRow, ItemLines, Qr } from "./lines";
import { CreateTableForm } from "./forms";
import { badge, button, buttonPrimary, buttonSuccess, card, eyebrow } from "./ui";

export const metadata = { title: "Salón" };

type OpenOrder = Awaited<ReturnType<typeof openOrders>>[number];
type DiningTable = Awaited<ReturnType<typeof tables>>[number];

const statusStyles = {
  assigned: { label: "Asignada", badge: "bg-amber-100 text-amber-800", dot: "bg-amber-500", floor: "open" as const },
  open: { label: "Pidiendo", badge: "bg-amber-100 text-amber-800", dot: "bg-amber-500", floor: "open" as const },
  paying: { label: "Pagando", badge: "bg-sky-100 text-sky-800", dot: "bg-sky-500", floor: "paying" as const },
  cash: { label: "Paga en efectivo", badge: "bg-violet-100 text-violet-800", dot: "bg-violet-500", floor: "cash" as const },
};

function orderStatus(order: OpenOrder) {
  if (order.pending?.method === "efectivo") return statusStyles.cash;
  if (order.pending || order.status === "paying") return statusStyles.paying;
  return order.items.length ? statusStyles.open : statusStyles.assigned;
}

function DeliverButton({ orderId, items, label }: { orderId: number; items: Item[]; label: string }) {
  // Lo que se ve en pantalla: si el comensal lo acaba de cambiar, no se marca.
  const seen = items.map(({ id, quantity, options }) => ({ id, quantity, options }));
  return (
    <ActionForm action={deliver} success="Platillo marcado como entregado">
      <input type="hidden" name="id" value={orderId} />
      <input type="hidden" name="items" value={JSON.stringify(seen)} />
      <button className="cursor-pointer text-xs font-semibold text-brand-700 underline decoration-brand-300 underline-offset-2 transition hover:text-brand-800 hover:decoration-brand-500">
        {label}
      </button>
    </ActionForm>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  hint?: string;
  tone: "brand" | "amber" | "sky" | "emerald";
}) {
  const tones = {
    brand: "bg-brand-50 text-brand-600 ring-brand-100",
    amber: "bg-amber-50 text-amber-600 ring-amber-100",
    sky: "bg-sky-50 text-sky-600 ring-sky-100",
    emerald: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  };
  return (
    <div className={`${card} flex items-center gap-4 p-4`}>
      <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ring-1 ${tones[tone]}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-500">{label}</p>
        <p className="truncate text-xl font-bold tabular-nums tracking-tight text-stone-900">{value}</p>
        {hint && <p className="truncate text-xs text-stone-400">{hint}</p>}
      </div>
    </div>
  );
}

function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
      <span className="grid size-14 place-items-center rounded-2xl bg-stone-100 text-stone-400">{icon}</span>
      <div>
        <p className="text-base font-semibold text-stone-800">{title}</p>
        <p className="mt-1 max-w-sm text-sm text-stone-500">{text}</p>
      </div>
      {action}
    </div>
  );
}

function OrderCard({ order, table }: { order: OpenOrder; table: DiningTable }) {
  const status = orderStatus(order);
  const undelivered = order.items.filter((item) => item.ordered && !item.delivered);
  const unordered = order.items.some((item) => !item.ordered);
  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-soft">
      <header className="flex items-start justify-between gap-3 border-b border-stone-100 px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-stone-900">{order.table}</h3>
          <p className="text-xs text-stone-500">Cuenta #{order.id}</p>
        </div>
        <span className={`${badge} shrink-0 ${status.badge}`}>
          <span className={`size-1.5 rounded-full ${status.dot}`} />
          {status.label}
        </span>
      </header>

      <div className="flex grow flex-col gap-3 p-4">
        {table.seenAt && !table.connected && (
          <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
            Pantalla: <DeviceStatus table={table} />
          </p>
        )}
        <ul className="flex grow flex-col gap-2 text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="rounded-xl border border-stone-100 bg-stone-50/60 p-2.5">
              <ItemLines item={item} />
              {item.ordered && !item.delivered && (
                <div className="mt-1 pl-4">
                  <DeliverButton orderId={order.id} items={[item]} label="Marcar entregado" />
                </div>
              )}
            </li>
          ))}
        </ul>

        {undelivered.length > 1 && (
          <DeliverButton orderId={order.id} items={undelivered} label="Marcar todo entregado" />
        )}

        {order.discountCents > 0 && (
          <div className="text-sm">
            <DiscountRow order={order} />
          </div>
        )}
        <div className="flex items-center justify-between border-t border-stone-100 pt-3 text-sm font-semibold text-stone-900">
          <span>Total</span>
          <span className="tabular-nums">{money(order.totalCents)}</span>
        </div>
        {order.paidCents > 0 && <p className="text-xs text-stone-500">Pagado: {money(order.paidCents)}</p>}

        {order.pending?.qrString && (
          <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-3">
            <Qr text={order.pending.qrString} label={`QR de CoDi de ${order.table}`} />
            <p className="mt-2 text-center text-sm font-semibold text-sky-900">
              Por pagar: {money(order.pending.amountCents)}
            </p>
            {order.charges.length > 1 && (
              <p className="text-center text-xs text-sky-800">Y {order.charges.length - 1} cobros más en Editar cuenta.</p>
            )}
          </div>
        )}
      </div>

      <footer className="flex flex-col gap-2 border-t border-stone-100 bg-stone-50/60 p-3">
        <Link className={`${button} w-full`} href={`/mesa/${order.tableId}`}>
          Editar cuenta
        </Link>
        {order.pending?.method === "efectivo" ? (
          <ActionForm
            action={confirmCash}
            success="Pago en efectivo confirmado"
            confirm={`¿Ya recibiste ${money(order.pending.amountCents)} de ${order.table}?`}
          >
            <input type="hidden" name="id" value={order.pending.id} />
            <button className={`${buttonSuccess} w-full`}>
              Ya pagó {money(order.pending.amountCents)} en efectivo
            </button>
          </ActionForm>
        ) : unordered ? (
          <ActionForm
            action={placeOrder}
            success="Platillos ordenados"
            confirm={`¿Ordenar lo que agregó ${order.table}? Ya no lo podrá cambiar desde su pantalla.`}
          >
            <input type="hidden" name="tableId" value={order.tableId} />
            <button className={`${buttonPrimary} w-full`}>Ordenar por el comensal</button>
          </ActionForm>
        ) : (
          <ActionForm
            action={payAtCounter}
            success="Cuenta cobrada en caja"
            confirm={`¿Ya cobraste en caja lo que falta de ${order.table}?`}
          >
            <input type="hidden" name="id" value={order.id} />
            <button className={`${buttonPrimary} w-full`}>
              <IconWallet className="size-4" /> Cobrar en caja
            </button>
          </ActionForm>
        )}
      </footer>
    </section>
  );
}

/** Pedido para llevar como lo ve la cocina: solo prepara lo que ya se pagó. */
function TakeoutCard({ order }: { order: OpenOrder }) {
  const charging = new Map<number, number>();
  for (const charge of order.charges)
    for (const line of charge.items) charging.set(line.itemId, (charging.get(line.itemId) ?? 0) + line.quantity);
  const lines = order.items.map((item) => {
    const waiting = item.unpaid + (charging.get(item.id) ?? 0);
    return { item, paid: item.quantity - waiting, waiting };
  });
  const waiting = lines.some((line) => line.waiting);
  const status = order.ready
    ? { label: "Listo para recoger", badge: "bg-emerald-100 text-emerald-800" }
    : order.paid.length
      ? { label: "En preparación", badge: "bg-amber-100 text-amber-800" }
      : { label: "Esperando pago", badge: "bg-sky-100 text-sky-800" };
  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-soft">
      <header className="flex items-start justify-between gap-3 border-b border-stone-100 px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-2xl font-bold tabular-nums text-stone-900">Orden #{order.id}</h3>
          <p className="text-xs text-stone-500">{order.table}</p>
        </div>
        <span className={`${badge} shrink-0 ${status.badge}`}>{status.label}</span>
      </header>
      <ul className="flex grow flex-col gap-2 p-4 text-sm">
        {lines.map(({ item, paid, waiting }) => (
          <li key={item.id} className="rounded-xl border border-stone-100 bg-stone-50/60 p-2.5">
            <p className="font-semibold text-stone-900">
              {paid > 0 ? `${paid}× ` : ""}
              {item.name}
            </p>
            {item.options.length > 0 && <p className="text-xs text-stone-500">{item.options.join(", ")}</p>}
            {waiting > 0 && <p className="text-xs font-medium text-sky-700">{waiting} sin pagar todavía: no lo prepares</p>}
          </li>
        ))}
      </ul>
      <footer className="flex flex-col gap-2 border-t border-stone-100 bg-stone-50/60 p-3">
        {order.pending?.method === "efectivo" && (
          <ActionForm
            action={confirmCash}
            success="Pago en efectivo confirmado"
            confirm={`¿Ya recibiste ${money(order.pending.amountCents)} de la orden #${order.id}?`}
          >
            <input type="hidden" name="id" value={order.pending.id} />
            <button className={`${buttonSuccess} w-full`}>Ya pagó {money(order.pending.amountCents)} en efectivo</button>
          </ActionForm>
        )}
        {order.paid.length > 0 && !order.ready && (
          <ActionForm action={markReady} success={`Orden #${order.id} lista`}>
            <input type="hidden" name="id" value={order.id} />
            <button className={`${buttonPrimary} w-full`}>Listo para recoger</button>
          </ActionForm>
        )}
        {order.paid.length > 0 && !waiting && (
          <ActionForm action={pickUp} success={`Orden #${order.id} entregada`} confirm={`¿Ya entregaste la orden #${order.id}?`}>
            <input type="hidden" name="id" value={order.id} />
            <button className={order.ready ? `${buttonSuccess} w-full` : `${button} w-full`}>Ya la recogió</button>
          </ActionForm>
        )}
        {!order.paid.length && !order.pending && (
          <ActionForm action={cancelOrder} success="Pedido cancelado" confirm={`¿Cancelar la orden #${order.id}? No se pagó nada.`}>
            <input type="hidden" name="id" value={order.id} />
            <button className={`${button} w-full`}>Cancelar pedido</button>
          </ActionForm>
        )}
      </footer>
    </section>
  );
}

function Legend() {
  const items = [
    { color: "bg-emerald-500", label: "Libre" },
    { color: "bg-amber-500", label: "Asignada o pidiendo" },
    { color: "bg-sky-500", label: "Pagando" },
    { color: "bg-violet-500", label: "Efectivo" },
    { color: "bg-stone-400", label: "Solo sillas" },
  ];
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2.5 text-sm text-stone-600">
          <span className={`size-2.5 rounded-full ${item.color}`} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

async function Home() {
  await requireStaff();
  await syncPayments();
  const [openNow, closed, everyTable, chairs, info, sales] = await Promise.all([
    openOrders(),
    closedOrders(),
    tables(),
    chairGroups(),
    restaurant(),
    salesReport(),
  ]);
  // Las pantallas para llevar no son mesas: sus pedidos van a su propia pestaña.
  const occupiedOrders = openNow.filter((order) => !order.takeout);
  const allTables = everyTable.filter((table) => table.kind === "mesa");
  const takeout = openNow.filter((order) => order.takeout && order.items.length);
  const open = occupiedOrders.filter((order) => order.items.length);
  const byTable = new Map(occupiedOrders.map((order) => [order.tableId, order]));
  const tableById = new Map(everyTable.map((table) => [table.id, table]));
  const occupied = allTables.filter((table) => byTable.has(table.id));
  const connected = everyTable.filter((table) => table.connected).length;
  const seats = allTables.reduce((sum, table) => sum + table.seats, 0) + chairs.reduce((sum, group) => sum + group.seats, 0);
  const pendingTotal = openNow.reduce((sum, order) => sum + (order.pending?.amountCents ?? 0), 0);
  const salesToday = sales.today.totalCents + sales.today.tipsCents;

  const floor: FloorTable[] = allTables.map((table) => {
    const order = byTable.get(table.id);
    const status = order ? orderStatus(order) : null;
    return {
      id: table.id,
      name: table.name,
      x: table.x,
      y: table.y,
      w: table.w,
      h: table.shape === "round" ? table.w : table.h,
      shape: table.shape,
      seats: table.seats,
      tone: status?.floor ?? "free",
      caption: status?.label ?? "Libre",
      href: `/mesa/${table.id}`,
    };
  });

  const floorPlan = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_250px]">
      <section className={`${card} min-w-0 p-4 sm:p-5`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-stone-900">Plano del salón</h2>
            <p className="text-sm text-stone-500">Toca una mesa para asignarla o abrir su cuenta.</p>
          </div>
          <Link className={button} href="/diseno">
            <IconLayout className="size-4" /> Editar plano
          </Link>
        </div>
        {allTables.length ? (
          <>
            <div className="scrollbar-thin -mx-1 overflow-x-auto px-1 pb-1">
              <div className="min-w-[760px]">
                <FloorPlan tables={floor} chairs={chairs} />
              </div>
            </div>
            <p className="mt-2 text-xs text-stone-400 sm:hidden">
              Desliza el plano para ver todas las mesas.
            </p>
          </>
        ) : (
          <EmptyState
            icon={<IconLayout className="size-6" />}
            title="Todavía no hay mesas"
            text="Agrega tu primera mesa y acomódala a tu gusto en el diseñador."
            action={
              <Link href="/diseno" className={buttonPrimary}>
                <IconPlus className="size-4" /> Ir al diseñador
              </Link>
            }
          />
        )}
      </section>

      <aside className="flex min-w-0 flex-col gap-4">
        <section className={card}>
          <h3 className="text-sm font-semibold text-stone-900">Leyenda</h3>
          <div className="mt-3">
            <Legend />
          </div>
        </section>
        <section className={card}>
          <h3 className="text-sm font-semibold text-stone-900">Resumen</h3>
          <dl className="mt-3 grid gap-2.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-stone-500">Mesas libres</dt>
              <dd className="font-semibold tabular-nums text-emerald-700">{allTables.length - occupied.length}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-stone-500">Mesas ocupadas</dt>
              <dd className="font-semibold tabular-nums text-amber-700">{occupied.length}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-stone-500">Sillas en salón</dt>
              <dd className="font-semibold tabular-nums text-stone-800">{seats}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-stone-500">Grupos de sillas</dt>
              <dd className="font-semibold tabular-nums text-stone-800">{chairs.length}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-stone-500">Pantallas conectadas</dt>
              <dd className="font-semibold tabular-nums text-stone-800">
                {connected}/{everyTable.length}
              </dd>
            </div>
          </dl>
        </section>
        <section className="rounded-2xl border border-brand-200/70 bg-gradient-to-br from-brand-50 to-rose-50 p-4">
          <div className="flex items-center gap-2 text-brand-800">
            <IconSparkles className="size-4" />
            <p className="text-sm font-semibold">Tip</p>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-stone-600">
            Puedes arrastrar cada mesa en <span className="font-semibold">Diseño</span> para copiar la
            distribución real de tu restaurante.
          </p>
        </section>
      </aside>
    </div>
  );

  const openAccounts = open.length ? (
    <div className="grid gap-4 lg:grid-cols-2">
      {open.map((order) => (
        <OrderCard key={order.id} order={order} table={tableById.get(order.tableId)!} />
      ))}
    </div>
  ) : (
    <EmptyState
      icon={<IconReceipt className="size-6" />}
      title="Ninguna cuenta abierta"
      text="Cuando un comensal pida desde su mesa, la cuenta aparecerá aquí."
    />
  );

  const takeoutOrders = takeout.length ? (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {takeout.map((order) => (
        <TakeoutCard key={order.id} order={order} />
      ))}
    </div>
  ) : (
    <EmptyState
      icon={<IconChef className="size-6" />}
      title="Ningún pedido para llevar"
      text="Cuando un cliente pague en la pantalla para llevar, su orden aparecerá aquí para prepararla."
    />
  );

  const closedAccounts = closed.length ? (
    <section className={`${card} p-2`}>
      <ul className="divide-y divide-stone-100">
        {closed.map((order) => (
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
            {order.status === "cancelled" && (
              <span className={`${badge} bg-rose-50 text-rose-700`}>Cancelada</span>
            )}
            {order.overpaidCents > 0 && (
              <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                Pagaron {money(order.overpaidCents)} de más
              </span>
            )}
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
    <EmptyState
      icon={<IconClock className="size-6" />}
      title="Todavía no hay cuentas cerradas"
      text="Aquí verás las cuentas pagadas y canceladas."
    />
  );

  return (
    <>
      <Refresh />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`${eyebrow} max-w-72 truncate`}>{info.name}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-stone-900">Salón</h1>
          <p className="mt-1 text-stone-500">Estado de las mesas y cuentas de tu restaurante.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <DialogButton
            label="Agregar mesa"
            title="Nueva mesa"
            description="Crea una mesa y luego acomódala en el plano del salón."
            className={button}
            icon={<IconPlus className="size-4" />}
          >
            <CreateTableForm />
          </DialogButton>
          <Link href="/diseno" className={buttonPrimary}>
            <IconLayout className="size-4" /> Diseñar salón
          </Link>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<IconUsers className="size-5" />}
          label="Mesas ocupadas"
          value={`${occupied.length} de ${allTables.length}`}
          hint={allTables.length ? `${allTables.length - occupied.length} ${allTables.length - occupied.length === 1 ? "libre" : "libres"}` : "Agrega tu primera mesa"}
          tone="brand"
        />
        <StatCard
          icon={<IconReceipt className="size-5" />}
          label="Cuentas abiertas"
          value={open.length}
          hint={open.length ? "Pedidos en curso" : "Todo al día"}
          tone="amber"
        />
        <StatCard
          icon={<IconClock className="size-5" />}
          label="Por cobrar"
          value={money(pendingTotal)}
          hint={pendingTotal ? "Pagos en espera" : "Nada pendiente"}
          tone="sky"
        />
        <StatCard
          icon={<IconWallet className="size-5" />}
          label="Ventas de hoy"
          value={money(salesToday)}
          hint={`${sales.today.orders} ${sales.today.orders === 1 ? "cuenta cobrada" : "cuentas cobradas"}`}
          tone="emerald"
        />
      </div>

      <Tabs
        className="mt-6"
        tabs={[
          { id: "floor", label: "Plano del salón", content: floorPlan },
          { id: "open", label: "Cuentas abiertas", count: open.length, content: openAccounts },
          { id: "takeout", label: "Para llevar", count: takeout.length, content: takeoutOrders },
          { id: "closed", label: "Cerradas", count: closed.length, content: closedAccounts },
        ]}
      />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
      <Home />
    </Suspense>
  );
}
