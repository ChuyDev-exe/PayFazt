import Link from "next/link";
import { Suspense } from "react";

import { restartDevice, unlinkDevice } from "@/app/actions";
import { ActionForm, Refresh } from "@/app/client";
import { DialogButton, Tabs } from "@/app/components/ui";
import {
  IconDevices,
  IconLink,
  IconPlus,
  IconPower,
  IconReceipt,
  IconUnlink,
  IconUsers,
} from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { pairings, tables } from "@/Libs/Pos";
import { CreateTableForm, LinkDeviceForm } from "../forms";
import { DeviceStatus } from "../lines";
import { Stats } from "../stats";
import { badge, button, buttonDanger, buttonPrimary, card } from "../ui";

export const metadata = { title: "Dispositivos" };

type DiningTable = Awaited<ReturnType<typeof tables>>[number];

function deviceState(table: DiningTable) {
  if (table.connected) return { label: "Conectado", className: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" };
  if (table.seenAt) return { label: "Sin conexión", className: "bg-rose-50 text-rose-700", dot: "bg-rose-500" };
  return { label: "Sin conectar", className: "bg-stone-100 text-stone-500", dot: "bg-stone-400" };
}

function DeviceRow({ table }: { table: DiningTable }) {
  const state = deviceState(table);
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4">
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-xl ${
          table.connected ? "bg-emerald-50 text-emerald-600" : "bg-stone-100 text-stone-400"
        }`}
      >
        <IconDevices className="size-5" />
      </span>
      <div className="mr-auto min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-stone-900">{table.name}</p>
          <span className={`${badge} ${state.className}`}>
            <span className={`size-1.5 rounded-full ${state.dot}`} />
            {state.label}
          </span>
          {table.kind === "llevar" ? (
            <span className={`${badge} bg-brand-50 text-brand-700`}>Para llevar</span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-stone-400">
              <IconUsers className="size-3.5" /> {table.seats}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-stone-500">
          <DeviceStatus table={table} />
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {table.kind === "mesa" && (
          <Link className={button} href={`/mesa/${table.id}`}>
            <IconReceipt className="size-4" /> Cuenta
          </Link>
        )}
        <ActionForm
          action={restartDevice}
          success={`Reinicio enviado a ${table.name}`}
          confirm={`¿Reiniciar la pantalla de ${table.name}? El pedido se conserva.`}
        >
          <input type="hidden" name="id" value={table.id} />
          <button className={`${button} disabled:opacity-50`} disabled={!!table.restart}>
            <IconPower className="size-4" />
            {table.restart ? "Esperando reinicio" : "Reiniciar"}
          </button>
        </ActionForm>
        <ActionForm
          action={unlinkDevice}
          success={`Pantalla de ${table.name} desvinculada`}
          confirm={`¿Desvincular la pantalla de ${table.name}? Mostrará un código para vincularla otra vez. El pedido se conserva.`}
        >
          <input type="hidden" name="id" value={table.id} />
          <button className={buttonDanger}>
            <IconUnlink className="size-4" /> Desvincular
          </button>
        </ActionForm>
      </div>
    </li>
  );
}

async function Devices() {
  await requireStaff();
  const [allTables, waiting] = await Promise.all([tables(), pairings()]);
  const devices = allTables.filter((table) => table.linkedAt || table.seenAt);
  const free = allTables.filter((table) => !devices.includes(table));
  const connected = devices.filter((table) => table.connected).length;

  const deviceList = devices.length ? (
    <ul className="grid gap-3">
      {devices.map((table) => (
        <DeviceRow key={table.id} table={table} />
      ))}
    </ul>
  ) : (
    <div className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
      <span className="grid size-14 place-items-center rounded-2xl bg-stone-100 text-stone-400">
        <IconDevices className="size-6" />
      </span>
      <div>
        <p className="text-base font-semibold text-stone-800">Todavía no hay pantallas vinculadas</p>
        <p className="mt-1 max-w-sm text-sm text-stone-500">
          Enciende un ESP32, anota el código que muestra y vincúlalo con una mesa o para llevar.
        </p>
      </div>
    </div>
  );

  const freeList = free.length ? (
    <ul className="grid gap-3 sm:grid-cols-2">
      {free.map((table) => (
        <li
          key={table.id}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-white/70 p-4"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-stone-100 text-stone-400">
            <IconDevices className="size-5" />
          </span>
          <div className="mr-auto min-w-0">
            <p className="font-semibold text-stone-900">{table.name}</p>
            <p className="text-xs text-stone-500">
              {table.kind === "llevar"
                ? "Pantalla para llevar"
                : `${table.seats} personas · ${table.shape === "round" ? "Redonda" : "Cuadrada"}`}
            </p>
          </div>
          {table.kind === "mesa" && (
            <Link className={button} href={`/mesa/${table.id}`}>
              Editar cuenta
            </Link>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <div className={`${card} flex flex-col items-center gap-2 py-10 text-center`}>
      <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
        <IconDevices className="size-6" />
      </span>
      <p className="font-semibold text-stone-800">Todas las mesas tienen pantalla</p>
      <p className="text-sm text-stone-500">Agrega otra mesa si necesitas más lugares.</p>
    </div>
  );

  return (
    <>
      <Refresh />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">Dispositivos</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <DialogButton
            label="Agregar mesa"
            title="Nueva mesa"
            description="Crea una mesa para asignarle una pantalla."
            className={button}
            icon={<IconPlus className="size-4" />}
          >
            <CreateTableForm />
          </DialogButton>
          <DialogButton
            label="Vincular pantalla"
            title="Vincular pantalla"
            description="Escribe el código que muestra el ESP32 y elige su mesa, o «Para llevar»."
            className={buttonPrimary}
            icon={<IconLink className="size-4" />}
          >
            <LinkDeviceForm
              tables={allTables.filter((table) => table.kind === "mesa").map((table) => ({ id: table.id, name: table.name }))}
              waiting={waiting.map((pairing) => pairing.code)}
            />
          </DialogButton>
        </div>
      </div>

      <Stats
        items={[
          { label: "Conectadas", value: connected },
          { label: "Vinculadas", value: devices.length },
          { label: "Sin pantalla", value: free.length },
          { label: "Esperando código", value: waiting.length },
        ]}
      />

      <Tabs
        className="mt-6"
        tabs={[
          { id: "devices", label: "Con pantalla", count: devices.length, content: deviceList },
          { id: "free", label: "Sin dispositivo", count: free.length, content: freeList },
        ]}
      />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
      <Devices />
    </Suspense>
  );
}
