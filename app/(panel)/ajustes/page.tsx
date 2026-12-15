import { Suspense, type ReactNode } from "react";

import { saveRestaurantSettings } from "@/app/actions";
import { ActionForm } from "@/app/client";
import { Tabs } from "@/app/components/ui";
import { IconChair, IconChef, IconDevices, IconMenuBook, IconReceipt, IconUsers } from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { money } from "@/Libs/Money";
import { chairGroups, products, restaurant, tables, type Restaurant } from "@/Libs/Pos";
import { badge, buttonPrimary, card, eyebrow, input } from "../ui";

export const metadata = { title: "Ajustes" };

function Field({ label, hint, className, children }: {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={className}>
      <span className="mb-1.5 block text-sm font-medium text-stone-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-400">{hint}</span>}
    </label>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

function RestaurantPreview({ info }: { info: Restaurant }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-soft">
      <div className="h-20 bg-gradient-to-br from-brand-500 via-brand-600 to-rose-500" />
      <div className="px-5 pb-5">
        <span className="-mt-7 grid size-14 place-items-center rounded-2xl border-4 border-white bg-stone-900 text-lg font-bold text-white shadow-lg">
          {initials(info.name) || <IconChef className="size-6" />}
        </span>
        <h3 className="mt-2 truncate text-xl font-bold tracking-tight text-stone-900">{info.name}</h3>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">
          Punto de venta
        </p>
        <dl className="mt-4 space-y-2 text-sm">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-400">Dirección</dt>
            <dd className="text-stone-700">{info.address || "Sin dirección"}</dd>
          </div>
          <div className="flex gap-6">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-stone-400">Teléfono</dt>
              <dd className="text-stone-700">{info.phone || "Sin teléfono"}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-stone-400">RFC</dt>
              <dd className="text-stone-700">{info.rfc || "Sin RFC"}</dd>
            </div>
          </div>
        </dl>
      </div>
    </div>
  );
}

function TicketPreview({ info }: { info: Restaurant }) {
  return (
    <div className="mx-auto w-full max-w-xs rounded-2xl border border-stone-200 bg-white p-5 text-sm shadow-soft">
      <div className="text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-xl bg-brand-600 text-white">
          <IconChef className="size-5" />
        </span>
        <h3 className="mt-2 text-base font-bold tracking-tight text-stone-900">{info.name}</h3>
        {info.address && <p className="text-[11px] text-stone-500">{info.address}</p>}
        {info.phone && <p className="text-[11px] text-stone-500">Tel. {info.phone}</p>}
        {info.rfc && <p className="text-[11px] text-stone-500">RFC {info.rfc}</p>}
      </div>
      <div className="mt-3 border-y border-dashed border-stone-300 py-2 text-xs">
        <div className="flex justify-between gap-2">
          <span>2 × Tacos al pastor</span>
          <span className="tabular-nums">{money(5100)}</span>
        </div>
        <div className="flex justify-between gap-2 pl-3 text-stone-500">
          <span>+ Queso</span>
          <span className="tabular-nums">{money(3000)}</span>
        </div>
        <div className="mt-1 flex justify-between gap-2">
          <span>1 × Agua de jamaica</span>
          <span className="tabular-nums">{money(3000)}</span>
        </div>
      </div>
      <div className="mt-2 flex justify-between gap-2 font-semibold text-stone-900">
        <span>Total</span>
        <span className="tabular-nums">{money(11100)}</span>
      </div>
      <p className="mt-4 border-t border-dashed border-stone-300 pt-3 text-center text-xs text-stone-500">
        {info.ticketFooter || "¡Gracias por su visita!"}
      </p>
    </div>
  );
}

async function Settings() {
  await requireStaff();
  const [info, allTables, chairs, menu] = await Promise.all([restaurant(), tables(), chairGroups(), products()]);
  const connected = allTables.filter((table) => table.connected).length;

  const information = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className={card}>
        <div className="border-b border-stone-100 pb-3">
          <h2 className="text-lg font-semibold tracking-tight text-stone-900">
            Información del restaurante
          </h2>
          <p className="text-sm text-stone-500">
            Aparece en el panel y en el encabezado de los tickets.
          </p>
        </div>
        <ActionForm
          action={saveRestaurantSettings}
          success="Información del restaurante actualizada"
          className="mt-4 grid gap-4 sm:grid-cols-2"
        >
          <Field label="Nombre del restaurante" className="sm:col-span-2">
            <input className={input} name="name" maxLength={60} required defaultValue={info.name} />
          </Field>
          <Field label="Teléfono">
            <input className={input} name="phone" maxLength={30} defaultValue={info.phone} placeholder="55 1234 5678" />
          </Field>
          <Field label="RFC" hint="Opcional, para el ticket.">
            <input className={input} name="rfc" maxLength={20} defaultValue={info.rfc} placeholder="XAXX010101000" />
          </Field>
          <Field label="Dirección" className="sm:col-span-2">
            <textarea
              className={`${input} min-h-24 resize-y`}
              name="address"
              maxLength={160}
              defaultValue={info.address}
              placeholder="Calle, número, colonia, ciudad"
            />
          </Field>
          <div className="flex items-center justify-between gap-3 sm:col-span-2">
            <p className="text-xs text-stone-400">
              Los cambios se aplican a todos los tickets nuevos.
            </p>
            <button className={buttonPrimary}>Guardar información</button>
          </div>
        </ActionForm>
      </section>
      <RestaurantPreview info={info} />
    </div>
  );

  const ticket = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className={card}>
        <div className="border-b border-stone-100 pb-3">
          <h2 className="text-lg font-semibold tracking-tight text-stone-900">Mensaje del ticket</h2>
          <p className="text-sm text-stone-500">
            Despedida o aviso que se imprime al final de cada cuenta.
          </p>
        </div>
        <ActionForm
          action={saveRestaurantSettings}
          success="Mensaje del ticket actualizado"
          className="mt-4 flex flex-col gap-4"
        >
          <Field label="Mensaje" hint="Máximo 160 caracteres.">
            <textarea
              className={`${input} min-h-28 resize-y`}
              name="ticketFooter"
              maxLength={160}
              defaultValue={info.ticketFooter}
              placeholder="¡Gracias por su visita!"
            />
          </Field>
          <div className="rounded-xl bg-stone-50 px-3 py-2 text-xs leading-relaxed text-stone-500">
            También puedes usarlo para avisar algo, por ejemplo: “Conserva tu ticket para
            cualquier aclaración”.
          </div>
          <button className={`${buttonPrimary} self-start`}>Guardar mensaje</button>
        </ActionForm>
      </section>
      <div>
        <p className="mb-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-stone-400">
          Vista previa
        </p>
        <TicketPreview info={info} />
      </div>
    </div>
  );

  const system = (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className={`${card} flex items-center gap-3`}>
        <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <IconUsers className="size-5" />
        </span>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Mesas</p>
          <p className="text-lg font-bold tabular-nums text-stone-900">
            {allTables.filter((table) => table.kind === "mesa").length}
          </p>
        </div>
      </div>
      <div className={`${card} flex items-center gap-3`}>
        <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-600">
          <IconChair className="size-5" />
        </span>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Sillas sueltas</p>
          <p className="text-lg font-bold tabular-nums text-stone-900">
            {chairs.reduce((sum, group) => sum + group.seats, 0)}
          </p>
        </div>
      </div>
      <div className={`${card} flex items-center gap-3`}>
        <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
          <IconMenuBook className="size-5" />
        </span>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Platillos</p>
          <p className="text-lg font-bold tabular-nums text-stone-900">{menu.length}</p>
        </div>
      </div>
      <div className={`${card} flex items-center gap-3`}>
        <span className="grid size-10 place-items-center rounded-xl bg-sky-50 text-sky-600">
          <IconDevices className="size-5" />
        </span>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Pantallas</p>
          <p className="text-lg font-bold tabular-nums text-stone-900">
            {connected}/{allTables.length}
          </p>
        </div>
      </div>
      <section className={`${card} sm:col-span-2 xl:col-span-4`}>
        <h2 className="text-lg font-semibold tracking-tight text-stone-900">Sistema</h2>
        <p className="mt-1 text-sm text-stone-500">
          EatFast para restaurantes. Los datos se guardan en Postgres (Supabase) y la información del
          restaurante se comparte con el panel y los tickets.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className={`${badge} bg-emerald-50 text-emerald-700`}>Base de datos activa</span>
          <span className={`${badge} bg-stone-100 text-stone-500`}>Moneda: MXN</span>
          <span className={`${badge} bg-brand-50 text-brand-700`}>
            <IconReceipt className="size-3.5" /> Ticket imprimible
          </span>
        </div>
      </section>
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={eyebrow}>Configuración</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-stone-900">Ajustes</h1>
          <p className="mt-1 text-stone-500">
            Personaliza los datos del restaurante, el ticket y revisa el estado del sistema.
          </p>
        </div>
      </div>

      <Tabs
        className="mt-6"
        tabs={[
          { id: "info", label: "Información", content: information },
          { id: "ticket", label: "Ticket", content: ticket },
          { id: "system", label: "Sistema", content: system },
        ]}
      />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
      <Settings />
    </Suspense>
  );
}
