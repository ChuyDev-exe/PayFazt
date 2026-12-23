import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { cancelOrder, confirmCash, deliver, markReady, pickUp } from "@/app/actions";
import { ActionForm, Refresh } from "@/app/client";
import { FloorPlan, type FloorTable } from "@/app/components/floor-plan";
import { TableShape, type TableTone } from "@/app/components/table-shape";
import { DialogButton, Tabs } from "@/app/components/ui";
import { IconCheck, IconChef, IconClock, IconLayout, IconPlus, IconReceipt } from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { money } from "@/Libs/Money";
import { openOrders, closedOrders, salesReport, syncPayments, tables, chairGroups, type Item } from "@/Libs/Pos";
import { NextStep } from "./charges";
import { CreateTableForm } from "./forms";
import { DeviceStatus, DiscountRow, ItemLines, Qr } from "./lines";
import { Stats } from "./stats";
import { badge, button, buttonPrimary, buttonSuccess, card } from "./ui";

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
      <button className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50">
        <IconCheck className="size-3.5 text-emerald-600" /> {label}
      </button>
    </ActionForm>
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
  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white">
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
        <ul className="divide-y divide-stone-100 text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="py-3 first:pt-0">
              <ItemLines item={item} />
              {item.ordered && !item.delivered && (
                <div className="mt-2">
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
          <details className="rounded-xl bg-sky-50 px-3 py-2.5">
            <summary className="cursor-pointer text-sm font-semibold text-sky-900">
              Ver QR por {money(order.pending.amountCents)}
            </summary>
            <div className="pt-3">
              <Qr text={order.pending.qrString} label={`QR de CoDi de ${order.table}`} />
              {order.charges.length > 1 && (
                <p className="mt-2 text-center text-xs text-sky-800">Y {order.charges.length - 1} cobros más en Editar cuenta.</p>
              )}
            </div>
          </details>
        )}
      </div>

      <footer className="flex flex-wrap gap-2 border-t border-stone-100 p-3">
        <Link className={`${button} grow`} href={`/mesa/${order.tableId}`}>
          Editar cuenta
        </Link>
        <NextStep order={order} />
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
    <section className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white">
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

const legend: { tone: TableTone; label: string; dot: string }[] = [
  { tone: "free", label: "Libres", dot: "bg-emerald-500" },
  { tone: "open", label: "Asignadas o pidiendo", dot: "bg-amber-500" },
  { tone: "paying", label: "Pagando", dot: "bg-sky-500" },
  { tone: "cash", label: "Pagan en efectivo", dot: "bg-violet-500" },
];

/** Lo que el personal tiene que resolver en una mesa ahora; lo más urgente primero. */
function tasks(table: DiningTable, order?: OpenOrder) {
  const cash = order?.charges.reduce((sum, c) => sum + (c.method === "efectivo" ? c.amountCents : 0), 0);
  const waiting = order?.items.reduce((sum, i) => sum + (i.ordered && !i.delivered ? i.quantity : 0), 0);
  return [
    cash && `Recibir ${money(cash)} en efectivo`,
    waiting && `${waiting} por entregar`,
    order?.items.some((i) => !i.ordered) && "Le falta ordenar",
    table.seenAt && !table.connected && "Pantalla sin conexión",
  ].filter((task): task is string => !!task);
}

async function Home() {
  await requireStaff();
  await syncPayments();
  const [openNow, closed, everyTable, chairs, sales] = await Promise.all([
    openOrders(),
    closedOrders(),
    tables(),
    chairGroups(),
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
  const toDo = allTables
    .map((table) => ({ table, todo: tasks(table, byTable.get(table.id)) }))
    .filter(({ todo }) => todo.length)
    .sort((a, b) => Number(b.todo[0].startsWith("Recibir")) - Number(a.todo[0].startsWith("Recibir")));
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
      caption: status === statusStyles.cash ? "Efectivo" : (status?.label ?? "Libre"),
      amount: order?.items.length ? money(order.totalCents) : undefined,
      href: `/mesa/${table.id}`,
    };
  });

  const floorPlan = allTables.length ? (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className={`${card} min-w-0 xl:order-first`}>
        <h2 className="sr-only">Plano del salón</h2>
        <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-stone-600">
          {legend.map(({ tone, label, dot }) => (
            <li key={tone} className="flex items-center gap-2">
              <span className={`size-2.5 rounded-full ${dot}`} />
              {label}
              <span className="font-semibold tabular-nums text-stone-900">
                {floor.filter((table) => table.tone === tone).length}
              </span>
            </li>
          ))}
        </ul>
        <div className="hidden sm:block">
          <FloorPlan tables={floor} chairs={chairs} />
        </div>
        {/* En el celular el plano no cabe: las mismas mesas, en cuadrícula. */}
        <ul className="grid grid-cols-2 gap-3 sm:hidden">
          {floor.map((table) => (
            <li key={table.id}>
              <Link href={table.href!} className="block h-24 rounded-2xl">
                <TableShape {...table} shape="square" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={`${card} order-first`}>
        <h2 className="text-base font-semibold text-stone-900">Por atender</h2>
        {toDo.length ? (
          <ul className="mt-2 divide-y divide-stone-100">
            {toDo.map(({ table, todo }) => (
              <li key={table.id}>
                <Link
                  href={`/mesa/${table.id}`}
                  className="-mx-2 block rounded-lg px-2 py-3 transition-colors hover:bg-stone-50"
                >
                  <span className="block text-sm font-semibold text-stone-900">{table.name}</span>
                  <span className="mt-0.5 block text-sm text-stone-600">{todo.join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-stone-500">Ninguna mesa necesita nada por ahora.</p>
        )}
      </section>
    </div>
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
  );

  const openAccounts = open.length ? (
    <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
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
    <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">Salón</h1>
        <div className="flex gap-2">
          <DialogButton
            label="Agregar mesa"
            title="Nueva mesa"
            description="Crea una mesa y luego acomódala en el plano del salón."
            className={button}
            icon={<IconPlus className="size-4" />}
          >
            <CreateTableForm />
          </DialogButton>
          <Link href="/diseno" className={button}>
            <IconLayout className="size-4" /> Editar plano
          </Link>
        </div>
      </div>

      <Stats
        items={[
          {
            label: "Mesas ocupadas",
            value: `${occupied.length} de ${allTables.length}`,
            hint: `${allTables.length - occupied.length} ${allTables.length - occupied.length === 1 ? "libre" : "libres"}`,
          },
          { label: "Cuentas abiertas", value: open.length, hint: open.length ? "Pedidos en curso" : "Todo al día" },
          { label: "Por cobrar", value: money(pendingTotal), hint: pendingTotal ? "Pagos en espera" : "Nada pendiente" },
          {
            label: "Ventas de hoy",
            value: money(salesToday),
            hint: `${sales.today.orders} ${sales.today.orders === 1 ? "cuenta cobrada" : "cuentas cobradas"}`,
          },
        ]}
      />

      <Tabs
        className="mt-6"
        tabs={[
          { id: "floor", label: "Plano", content: floorPlan },
          { id: "open", label: "Cuentas", count: open.length, content: openAccounts },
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
