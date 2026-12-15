import Link from "next/link";
import { Suspense } from "react";

import { RestaurantDesigner, type DesignChair, type DesignTable } from "@/app/components/designer";
import { IconArrowLeft, IconChair, IconGrid, IconUsers } from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { chairGroups, openOrders, tables } from "@/Libs/Pos";
import { button, eyebrow } from "../ui";

export const metadata = { title: "Diseño" };

async function Design() {
  await requireStaff();
  const [open, allTables, groups] = await Promise.all([openOrders(), tables(), chairGroups()]);
  const occupied = new Set(open.map((order) => order.tableId));
  const list: DesignTable[] = allTables.filter((table) => table.kind === "mesa").map((table) => ({
    id: table.id,
    name: table.name,
    x: table.x,
    y: table.y,
    w: table.w,
    h: table.shape === "round" ? table.w : table.h,
    shape: table.shape,
    seats: table.seats,
    occupied: occupied.has(table.id),
  }));
  const chairs: DesignChair[] = groups.map((group) => ({
    id: group.id,
    label: group.label,
    x: group.x,
    y: group.y,
    w: group.w,
    h: group.h,
    seats: group.seats,
  }));
  const seats =
    list.reduce((sum, table) => sum + table.seats, 0) +
    chairs.reduce((sum, group) => sum + group.seats, 0);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={eyebrow}>Plano del salón</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-stone-900">
            Diseño del restaurante
          </h1>
          <p className="mt-1 max-w-2xl text-stone-500">
            Arrastra mesas y sillas para copiar la distribución real de tu salón. Los cambios se
            guardan solos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 shadow-sm">
            <IconGrid className="size-3.5 text-brand-500" /> {list.length} mesas
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 shadow-sm">
            <IconUsers className="size-3.5 text-brand-500" /> {seats} sillas
          </span>
          {chairs.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 shadow-sm">
              <IconChair className="size-3.5 text-stone-400" /> {chairs.length} sin mesa
            </span>
          )}
          <Link href="/" className={button}>
            <IconArrowLeft className="size-4" /> Volver al salón
          </Link>
        </div>
      </div>

      <div className="mt-6">
        <RestaurantDesigner initial={list} initialChairs={chairs} />
      </div>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
      <Design />
    </Suspense>
  );
}
