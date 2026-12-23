"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { notify } from "@/app/components/ui";
import { money } from "@/Libs/Money";
import { DemoServer, type Kind, type Reply } from "./servidor";

// Cada pantalla es su firmware compilado con Emscripten (MODULARIZE): public/demo/mesa.js + mesa.wasm,
// public/demo/llevar.js + llevar.wasm. docs/prompt-esp32-wasm.md tiene el contrato.
const factory = { mesa: "createQRicoMesa", llevar: "createQRicoLlevar" } as const;
type Factory = (module: object) => Promise<unknown>;

function loadFirmware(kind: Kind) {
  return new Promise<Factory | undefined>((resolve) => {
    const script = document.createElement("script");
    script.src = `/demo/${kind}.js`;
    script.onload = () => resolve((window as unknown as Record<string, Factory | undefined>)[factory[kind]]);
    script.onerror = () => resolve(undefined);
    document.head.append(script);
  });
}

const statusText: Record<string, string> = {
  open: "Eligiendo",
  paying: "Pagando",
  preparing: "En preparación",
  ready: "Listo para recoger",
};

const staffButton =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white px-4 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40";

function Screen({ kind, active }: { kind: Kind; active: boolean }) {
  const [server] = useState(() => new DemoServer(kind));
  const canvas = useRef<HTMLCanvasElement>(null);
  const started = useRef(false);
  const [firmware, setFirmware] = useState<"cargando" | "listo" | "falta" | "error">("cargando");
  const [log, setLog] = useState<string[]>([]);
  useSyncExternalStore(server.subscribe, () => server.revision, () => 0);
  const order = server.state();

  useEffect(() => {
    // Se arranca la primera vez que se ve: así el canvas ya tiene tamaño.
    if (!active || started.current) return;
    started.current = true;
    const request = async (method: string, path: string, body: string | null): Promise<Reply> => {
      const reply = await server.request(method, path, body);
      if (!path.startsWith("/api/device/order?v="))
        setLog((lines) => [`${method} ${path.split("?")[0]} → ${reply.status}`, ...lines].slice(0, 6));
      return reply;
    };
    loadFirmware(kind).then(async (create) => {
      if (!create) return setFirmware("falta");
      try {
        await create({
          canvas: canvas.current,
          qrico: { kind, request },
          locateFile: (file: string) => `/demo/${file}`,
          print: (text: string) => console.log(`[${kind}]`, text),
          printErr: (text: string) => console.warn(`[${kind}]`, text),
        });
        setFirmware("listo");
      } catch (error) {
        console.error(error);
        setFirmware("error");
      }
    });
  }, [active, kind, server]);

  const act = (fn: () => void) => () => {
    try {
      fn();
    } catch (error) {
      notify(error instanceof Error ? error.message : "No se pudo", "error");
    }
  };
  const pending = order?.pending;
  const waiting = order?.items.some((i) => i.ordered && !i.delivered);

  return (
    <div hidden={!active} role="tabpanel" className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="rounded-[22px] bg-stone-900 p-3 shadow-2xl shadow-stone-900/30 ring-1 ring-stone-700 sm:p-4">
        <div className="relative aspect-[5/3] overflow-hidden rounded-md bg-stone-950">
          {/* Tamaño real de la pantalla del dispositivo; el CSS lo escala. */}
          <canvas
            ref={canvas}
            id={`pantalla-${kind}`}
            width={800}
            height={480}
            className="block size-full touch-none"
            onContextMenu={(event) => event.preventDefault()}
          />
          {firmware !== "listo" && (
            <p className="absolute inset-0 grid place-items-center p-8 text-center text-stone-300">
              {firmware === "cargando"
                ? "Cargando la pantalla…"
                : firmware === "falta"
                  ? "La pantalla del dispositivo todavía no está compilada a WebAssembly."
                  : "No se pudo iniciar la pantalla. Recarga la página."}
            </p>
          )}
        </div>
      </div>

      <aside className="rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="text-base font-semibold text-stone-900">Lo que hace el personal</h2>
        <p className="mt-1 text-sm text-stone-600" aria-live="polite">
          {order
            ? `${kind === "mesa" ? "Cuenta" : "Orden"} #${order.id} · ${statusText[order.status] ?? order.status} · ${money(order.totalCents)}`
            : "Todavía no hay pedido. Toca la pantalla para empezar."}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button
            className={staffButton}
            disabled={pending?.method !== "codi"}
            onClick={act(() => server.payPending())}
          >
            {order?.charges[0]?.phone ? "Aprobar el cobro en el celular" : "Pagar el QR con el banco"}
          </button>
          <button className={staffButton} disabled={pending?.method !== "efectivo"} onClick={act(() => server.payPending())}>
            {pending?.method === "efectivo" ? `Recibir ${money(pending.amountCents)} en efectivo` : "Recibir el efectivo"}
          </button>
          {kind === "mesa" ? (
            <button className={staffButton} disabled={!waiting} onClick={act(() => server.deliver())}>
              Llevar los platillos a la mesa
            </button>
          ) : (
            <>
              <button className={staffButton} disabled={order?.status !== "preparing"} onClick={act(() => server.markReady())}>
                Listo para recoger
              </button>
              <button
                className={staffButton}
                disabled={order?.status !== "preparing" && order?.status !== "ready"}
                onClick={act(() => server.pickUp())}
              >
                Ya lo recogió
              </button>
            </>
          )}
        </div>
        {log.length > 0 && (
          <>
            <h3 className="mt-6 text-sm font-medium text-stone-700">Lo que pidió la pantalla</h3>
            <ul className="mt-2 space-y-1 font-mono text-xs text-stone-500">
              {log.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </div>
  );
}

const tabs: { kind: Kind; label: string }[] = [
  { kind: "mesa", label: "Pantalla de mesa" },
  { kind: "llevar", label: "Pantalla para llevar" },
];

export function Demo() {
  const [active, setActive] = useState<Kind>("mesa");
  return (
    <div className="mt-10">
      <div role="tablist" className="flex gap-1 shadow-[inset_0_-1px_var(--color-stone-200)]">
        {tabs.map(({ kind, label }) => (
          <button
            key={kind}
            role="tab"
            type="button"
            aria-selected={active === kind}
            onClick={() => setActive(kind)}
            className={`min-h-11 cursor-pointer border-b-2 px-4 text-sm font-medium transition-colors sm:text-base ${
              active === kind ? "border-brand-600 text-stone-900" : "border-transparent text-stone-500 hover:text-stone-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Las dos se quedan montadas: cada pantalla conserva su pedido al cambiar de pestaña. */}
      {tabs.map(({ kind }) => (
        <Screen key={kind} kind={kind} active={active === kind} />
      ))}
    </div>
  );
}
