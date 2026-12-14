"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import {
  addChairGroup,
  addTableDesign,
  deleteChairGroup,
  deleteTableDesign,
  saveChairGroup,
  saveChairLayout,
  saveLayout,
  saveTableDesign,
} from "@/app/actions";
import {
  IconAlert,
  IconChair,
  IconCheckCircle,
  IconCopy,
  IconGrid,
  IconMinus,
  IconMove,
  IconPlus,
  IconSave,
  IconTrash,
  IconUsers,
  IconX,
} from "@/app/icons";
import { Modal, Spinner, notify } from "@/app/components/ui";
import { ChairsShape, TableShape } from "@/app/components/table-shape";
import {
  button,
  buttonDanger,
  buttonIcon,
  buttonPrimary,
  card,
  input,
} from "@/app/(panel)/ui";

export type DesignTable = {
  id: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: "round" | "square";
  seats: number;
  occupied: boolean;
};

export type DesignChair = {
  id: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  seats: number;
};

const CANVAS_W = 1000;
const CANVAS_H = 620;
const SNAP = 8;
const MIN_SIZE = 64;
const MAX_SIZE = 220;
const MIN_CHAIR_W = 80;
const MAX_CHAIR_W = 320;
const MIN_CHAIR_H = 60;
const MAX_CHAIR_H = 240;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type Kind = "table" | "chairs";
type Selection = { kind: Kind; id: number } | null;

type Drag = {
  kind: Kind;
  id: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  scale: number;
  moved: boolean;
};

export function RestaurantDesigner({
  initial,
  initialChairs,
}: {
  initial: DesignTable[];
  initialChairs: DesignChair[];
}) {
  const [tables, setTables] = useState(initial);
  const [chairs, setChairs] = useState(initialChairs);
  const [selection, setSelection] = useState<Selection>(
    initial[0]
      ? { kind: "table", id: initial[0].id }
      : initialChairs[0]
        ? { kind: "chairs", id: initialChairs[0].id }
        : null,
  );
  const [metaDirty, setMetaDirty] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState("");
  const [chairOpen, setChairOpen] = useState(false);
  const [chairError, setChairError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [busy, startBusy] = useTransition();

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const tablesRef = useRef(tables);
  const chairsRef = useRef(chairs);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const pendingSaves = useRef(0);
  const nudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
    };
  }, []);

  useEffect(() => {
    tablesRef.current = tables;
  }, [tables]);

  useEffect(() => {
    chairsRef.current = chairs;
  }, [chairs]);

  const selectedTable = selection?.kind === "table" ? tables.find((table) => table.id === selection.id) ?? null : null;
  const selectedChair = selection?.kind === "chairs" ? chairs.find((chair) => chair.id === selection.id) ?? null : null;

  function select(kind: Kind, id: number) {
    setSelection({ kind, id });
    setMetaDirty(false);
  }

  function queueSave(operation: () => Promise<{ error?: string }>) {
    pendingSaves.current += 1;
    setSaving(true);
    saveQueue.current = saveQueue.current
      .catch(() => {})
      .then(async () => {
        const result = await operation();
        if (result?.error) {
          setSavedOnce(false);
          notify(result.error, "error");
        } else {
          setSavedOnce(true);
        }
      })
      .catch(() => {
        setSavedOnce(false);
        notify("No se pudo guardar el plano", "error");
      })
      .finally(() => {
        pendingSaves.current -= 1;
        if (!pendingSaves.current) setSaving(false);
      });
  }

  function persistTables(list: DesignTable[]) {
    const snapshot = list.map(({ id, x, y, w, h }) => ({ id, x, y, w, h }));
    queueSave(() => saveLayout(snapshot));
  }

  function persistChairs(list: DesignChair[]) {
    const snapshot = list.map(({ id, x, y, w, h }) => ({ id, x, y, w, h }));
    queueSave(() => saveChairLayout(snapshot));
  }

  function startDrag(
    event: PointerEvent<HTMLButtonElement>,
    kind: Kind,
    item: { id: number; x: number; y: number },
  ) {
    if (event.button !== 0) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      kind,
      id: item.id,
      startX: event.clientX,
      startY: event.clientY,
      originX: item.x,
      originY: item.y,
      scale: rect.width / CANVAS_W,
      moved: false,
    };
    setSelection({ kind, id: item.id });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const items = drag.kind === "table" ? tablesRef.current : chairsRef.current;
    const item = items.find((candidate) => candidate.id === drag.id);
    if (!item) return;
    const dx = (event.clientX - drag.startX) / drag.scale;
    const dy = (event.clientY - drag.startY) / drag.scale;
    if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
    const step = snapEnabled ? SNAP : 1;
    const snapTo = (value: number) => Math.round(value / step) * step;
    const x = clamp(snapTo(drag.originX + dx), 0, CANVAS_W - item.w);
    const y = clamp(snapTo(drag.originY + dy), 0, CANVAS_H - item.h);
    if (drag.kind === "table") {
      setTables((current) => current.map((table) => (table.id === drag.id ? { ...table, x, y } : table)));
    } else {
      setChairs((current) => current.map((chair) => (chair.id === drag.id ? { ...chair, x, y } : chair)));
    }
  }

  function endDrag() {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag?.moved) return;
    if (drag.kind === "table") persistTables(tablesRef.current);
    else persistChairs(chairsRef.current);
  }

  function updateTableField(patch: Partial<DesignTable>) {
    if (!selectedTable) return;
    setTables((current) =>
      current.map((table) => (table.id === selectedTable.id ? { ...table, ...patch } : table)),
    );
    setMetaDirty(true);
  }

  function updateChairField(patch: Partial<DesignChair>) {
    if (!selectedChair) return;
    setChairs((current) =>
      current.map((chair) => (chair.id === selectedChair.id ? { ...chair, ...patch } : chair)),
    );
    setMetaDirty(true);
  }

  function saveMeta() {
    if (selectedTable) {
      const table = selectedTable;
      startBusy(async () => {
        const result = await saveTableDesign(table.id, {
          name: table.name,
          seats: table.seats,
          shape: table.shape,
          w: table.w,
          h: table.h,
        });
        if (result?.error) {
          notify(result.error, "error");
          return;
        }
        setMetaDirty(false);
        notify("Mesa actualizada", "success");
      });
      return;
    }
    if (selectedChair) {
      const chair = selectedChair;
      startBusy(async () => {
        const result = await saveChairGroup(chair.id, {
          label: chair.label,
          seats: chair.seats,
          w: chair.w,
          h: chair.h,
        });
        if (result?.error) {
          notify(result.error, "error");
          return;
        }
        setMetaDirty(false);
        notify("Sillas actualizadas", "success");
      });
    }
  }

  function removeSelected() {
    if (!selectedTable && !selectedChair) return;
    const table = selectedTable;
    const chair = selectedChair;
    startBusy(async () => {
      const result = table ? await deleteTableDesign(table.id) : await deleteChairGroup(chair!.id);
      if (result?.error) {
        notify(result.error, "error");
        setConfirmDelete(false);
        return;
      }
      if (table) {
        setTables((current) => current.filter((item) => item.id !== table.id));
        setSelection((current) => (current?.kind === "table" && current.id === table.id ? null : current));
        notify("Mesa quitada del plano", "success");
      } else {
        setChairs((current) => current.filter((item) => item.id !== chair!.id));
        setSelection((current) => (current?.kind === "chairs" && current.id === chair!.id ? null : current));
        notify("Sillas quitadas del plano", "success");
      }
      setConfirmDelete(false);
    });
  }

  function submitAddTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (!name) {
      setAddError("Escribe el nombre de la mesa.");
      return;
    }
    const seats = Number(form.get("seats")) || 4;
    const shape = form.get("shape") === "square" ? "square" : "round";
    setAddError("");
    startBusy(async () => {
      const result = await addTableDesign(name, seats, shape);
      if ("error" in result) {
        setAddError(result.error ?? "No se pudo crear la mesa");
        return;
      }
      setTables((current) => [...current, { ...result.table, occupied: false }]);
      setSelection({ kind: "table", id: result.table.id });
      setAddOpen(false);
      notify(`${result.table.name} agregada al plano`, "success");
    });
  }

  function submitAddChairs(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const label = String(form.get("label") ?? "").trim() || "Sillas";
    const seats = Number(form.get("seats")) || 2;
    setChairError("");
    startBusy(async () => {
      const result = await addChairGroup(label, seats);
      if ("error" in result) {
        setChairError(result.error ?? "No se pudieron crear las sillas");
        return;
      }
      setChairs((current) => [...current, result.group]);
      setSelection({ kind: "chairs", id: result.group.id });
      setChairOpen(false);
      notify("Sillas agregadas al plano", "success");
    });
  }

  function copyLabel(base: string, existing: string[]) {
    const clean = base.replace(/\s*\(\d+\)\s*$/, "").slice(0, 19) || "Elemento";
    let number = 2;
    let candidate = `${clean} (${number})`;
    while (existing.includes(candidate)) candidate = `${clean} (${++number})`;
    return candidate.slice(0, 25);
  }

  function duplicateSelected() {
    if (selectedTable) {
      const table = selectedTable;
      const x = clamp(table.x + 24, 0, CANVAS_W - table.w);
      const y = clamp(table.y + 24, 0, CANVAS_H - table.h);
      const name = copyLabel(table.name, tables.map((item) => item.name));
      startBusy(async () => {
        const created = await addTableDesign(name, table.seats, table.shape);
        if ("error" in created) {
          notify(created.error ?? "No se pudo duplicar la mesa", "error");
          return;
        }
        const result = await saveTableDesign(created.table.id, {
          name,
          seats: table.seats,
          shape: table.shape,
          w: table.w,
          h: table.h,
          x,
          y,
        });
        if (result?.error) {
          notify(result.error, "error");
          return;
        }
        setTables((current) => [
          ...current,
          { ...created.table, name, x, y, w: table.w, h: table.h, occupied: false },
        ]);
        setSelection({ kind: "table", id: created.table.id });
        setMetaDirty(false);
        notify("Mesa duplicada", "success");
      });
      return;
    }
    if (selectedChair) {
      const chair = selectedChair;
      const x = clamp(chair.x + 24, 0, CANVAS_W - chair.w);
      const y = clamp(chair.y + 24, 0, CANVAS_H - chair.h);
      const label = copyLabel(chair.label, chairs.map((item) => item.label));
      startBusy(async () => {
        const created = await addChairGroup(label, chair.seats);
        if ("error" in created) {
          notify(created.error ?? "No se pudieron duplicar las sillas", "error");
          return;
        }
        const result = await saveChairGroup(created.group.id, {
          label,
          seats: chair.seats,
          w: chair.w,
          h: chair.h,
          x,
          y,
        });
        if (result?.error) {
          notify(result.error, "error");
          return;
        }
        setChairs((current) => [
          ...current,
          { ...created.group, label, x, y, w: chair.w, h: chair.h },
        ]);
        setSelection({ kind: "chairs", id: created.group.id });
        setMetaDirty(false);
        notify("Sillas duplicadas", "success");
      });
    }
  }

  function handleCanvasKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!selection) return;
    if (event.key === "Escape") {
      setSelection(null);
      setMetaDirty(false);
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
      event.preventDefault();
      duplicateSelected();
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      setConfirmDelete(true);
      return;
    }
    const step = event.shiftKey ? 1 : snapEnabled ? SNAP : 1;
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    if (selection.kind === "table") {
      setTables((current) =>
        current.map((table) =>
          table.id === selection.id
            ? {
                ...table,
                x: clamp(table.x + dx, 0, CANVAS_W - table.w),
                y: clamp(table.y + dy, 0, CANVAS_H - table.h),
              }
            : table,
        ),
      );
    } else {
      setChairs((current) =>
        current.map((chair) =>
          chair.id === selection.id
            ? {
                ...chair,
                x: clamp(chair.x + dx, 0, CANVAS_W - chair.w),
                y: clamp(chair.y + dy, 0, CANVAS_H - chair.h),
              }
            : chair,
        ),
      );
    }
    if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
    nudgeTimer.current = setTimeout(() => {
      if (selection.kind === "table") persistTables(tablesRef.current);
      else persistChairs(chairsRef.current);
    }, 450);
  }

  const saveState = saving
    ? "Guardando cambios…"
    : savedOnce
      ? "Plano guardado"
      : "Arrastra los elementos para acomodarlos";

  const selectedName = selectedTable?.name ?? selectedChair?.label ?? "";

  return (
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
      <section className={`${card} min-w-0 p-3 sm:p-4`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 text-sm text-stone-500">
            {saving ? (
              <Spinner className="size-4 text-brand-500" />
            ) : savedOnce ? (
              <IconCheckCircle className="size-4 text-emerald-500" />
            ) : (
              <IconMove className="size-4 text-stone-400" />
            )}
            <span className="font-medium">{saveState}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSnapEnabled((value) => !value)}
              aria-pressed={snapEnabled}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-sm transition ${
                snapEnabled
                  ? "border-brand-200 bg-brand-50 text-brand-700"
                  : "border-stone-200 bg-white text-stone-500 hover:bg-stone-50"
              }`}
              title="Activar o desactivar el imán a la cuadrícula"
            >
              <IconGrid className="size-3.5" />
              {snapEnabled ? `Imán ${SNAP}px` : "Sin imán"}
            </button>
            <div className="inline-flex items-center gap-0.5 rounded-xl border border-stone-200 bg-white p-1 shadow-sm">
              <button
                type="button"
                className={`${buttonIcon} size-7 border-0 shadow-none`}
                onClick={() => setZoom((value) => Math.max(0.5, Math.round((value - 0.1) * 10) / 10))}
                aria-label="Alejar plano"
              >
                <IconMinus className="size-3.5" />
              </button>
              <span className="w-10 text-center text-[11px] font-semibold tabular-nums text-stone-600">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                className={`${buttonIcon} size-7 border-0 shadow-none`}
                onClick={() => setZoom((value) => Math.min(1.5, Math.round((value + 0.1) * 10) / 10))}
                aria-label="Acercar plano"
              >
                <IconPlus className="size-3.5" />
              </button>
            </div>
            <button type="button" className={button} onClick={() => setChairOpen(true)}>
              <IconChair className="size-4" /> Solo sillas
            </button>
            <button type="button" className={buttonPrimary} onClick={() => setAddOpen(true)}>
              <IconPlus className="size-4" /> Agregar mesa
            </button>
          </div>
        </div>

        <div className="scrollbar-thin -mx-1 overflow-x-auto px-1 pb-1">
          <div
            ref={canvasRef}
            tabIndex={0}
            onKeyDown={handleCanvasKeyDown}
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) {
                setSelection(null);
                setMetaDirty(false);
              }
            }}
            className="relative touch-pan-y overflow-hidden rounded-2xl border border-stone-200 bg-[radial-gradient(circle_at_1px_1px,rgb(120_113_108/0.18)_1px,transparent_0)] [background-size:24px_24px] outline-none select-none focus-visible:ring-4 focus-visible:ring-brand-500/20"
            style={{
              aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
              width: `${zoom * 100}%`,
              minWidth: `${Math.round(720 * zoom)}px`,
            }}
          >
            <span className="pointer-events-none absolute left-4 top-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-stone-300">
              Salón
            </span>

            {chairs.map((chair) => {
              const isSelected = selection?.kind === "chairs" && selection.id === chair.id;
              return (
                <button
                  key={`chair-${chair.id}`}
                  type="button"
                  aria-label={`Mover ${chair.label}`}
                  onPointerDown={(event) => startDrag(event, "chairs", chair)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="absolute cursor-grab touch-none rounded-2xl p-1 active:cursor-grabbing"
                  style={{
                    left: `${(chair.x / CANVAS_W) * 100}%`,
                    top: `${(chair.y / CANVAS_H) * 100}%`,
                    width: `${(chair.w / CANVAS_W) * 100}%`,
                    height: `${(chair.h / CANVAS_H) * 100}%`,
                    zIndex: isSelected ? 20 : 8,
                  }}
                >
                  <ChairsShape label={chair.label} seats={chair.seats} tone={isSelected ? "selected" : "neutral"} />
                </button>
              );
            })}

            {tables.map((table) => {
              const isSelected = selection?.kind === "table" && selection.id === table.id;
              return (
                <button
                  key={`table-${table.id}`}
                  type="button"
                  aria-label={`Mover ${table.name}`}
                  onPointerDown={(event) => startDrag(event, "table", table)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="absolute cursor-grab touch-none rounded-2xl p-1 active:cursor-grabbing"
                  style={{
                    left: `${(table.x / CANVAS_W) * 100}%`,
                    top: `${(table.y / CANVAS_H) * 100}%`,
                    width: `${(table.w / CANVAS_W) * 100}%`,
                    height: `${(table.h / CANVAS_H) * 100}%`,
                    zIndex: isSelected ? 20 : 10,
                  }}
                >
                  <TableShape
                    name={table.name}
                    shape={table.shape}
                    seats={table.seats}
                    tone={isSelected ? "selected" : table.occupied ? "open" : "neutral"}
                    caption={table.occupied ? "Ocupada" : "Libre"}
                  />
                </button>
              );
            })}

            {!tables.length && !chairs.length && (
              <div className="absolute inset-0 grid place-items-center p-6">
                <div className="flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-white/80 p-8 text-center backdrop-blur">
                  <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-500">
                    <IconGrid className="size-6" />
                  </span>
                  <div>
                    <p className="text-base font-semibold text-stone-800">Diseña tu salón</p>
                    <p className="mt-1 text-sm text-stone-500">
                      Agrega mesas, o solo sillas para la barra y la sala de espera.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button type="button" className={buttonPrimary} onClick={() => setAddOpen(true)}>
                      <IconPlus className="size-4" /> Agregar mesa
                    </button>
                    <button type="button" className={button} onClick={() => setChairOpen(true)}>
                      <IconChair className="size-4" /> Solo sillas
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="mt-3 px-1 text-xs text-stone-400">
          Arrastra cualquier elemento para moverlo. Se guarda solo, sin salir de esta página.
          <span className="hidden sm:inline"> Selecciona y usa las flechas; Shift afina 1px y Ctrl+D duplica.</span>
          <span className="sm:hidden"> Desliza el plano para ver todo el salón.</span>
        </p>
      </section>

      <aside className="flex min-w-0 flex-col gap-4">
        {selectedTable ? (
          <section className={card}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-stone-900">Mesa seleccionada</h2>
                <p className="text-xs text-stone-500">
                  {selectedTable.occupied ? "Tiene una cuenta abierta" : "Está libre"}
                </p>
              </div>
              <button
                type="button"
                className={`${buttonIcon} size-8`}
                onClick={() => {
                  setSelection(null);
                  setMetaDirty(false);
                }}
                aria-label="Cerrar edición"
              >
                <IconX className="size-4" />
              </button>
            </div>

            <label className="mt-4 block">
              <span className="mb-1.5 block text-sm font-medium text-stone-600">Nombre</span>
              <input
                className={input}
                value={selectedTable.name}
                maxLength={25}
                onChange={(event) => updateTableField({ name: event.target.value })}
              />
            </label>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <SeatStepper
                value={selectedTable.seats}
                onChange={(seats) => updateTableField({ seats })}
              />
              <div>
                <span className="mb-1.5 block text-sm font-medium text-stone-600">Forma</span>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-stone-200 bg-white p-1">
                  {(["round", "square"] as const).map((shape) => (
                    <button
                      key={shape}
                      type="button"
                      onClick={() =>
                        updateTableField(
                          shape === "round"
                            ? { shape, h: selectedTable.w }
                            : { shape },
                        )
                      }
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                        selectedTable.shape === shape
                          ? "bg-brand-600 text-white shadow-sm"
                          : "text-stone-500 hover:bg-stone-100"
                      }`}
                    >
                      <span
                        className={`size-3.5 border-2 ${
                          shape === "round" ? "rounded-full" : "rounded-[3px]"
                        } ${selectedTable.shape === shape ? "border-white" : "border-stone-400"}`}
                      />
                      {shape === "round" ? "Redonda" : "Cuadrada"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="mb-1 flex items-center justify-between text-xs font-medium text-stone-500">
                  Ancho <span className="tabular-nums">{selectedTable.w} cm</span>
                </span>
                <input
                  type="range"
                  min={MIN_SIZE}
                  max={MAX_SIZE}
                  step={2}
                  value={selectedTable.w}
                  className="w-full accent-brand-600"
                  onChange={(event) => {
                    const w = Number(event.target.value);
                    updateTableField(selectedTable.shape === "round" ? { w, h: w } : { w });
                  }}
                />
              </label>
              {selectedTable.shape === "square" && (
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-xs font-medium text-stone-500">
                    Alto <span className="tabular-nums">{selectedTable.h} cm</span>
                  </span>
                  <input
                    type="range"
                    min={MIN_SIZE}
                    max={MAX_SIZE}
                    step={2}
                    value={selectedTable.h}
                    className="w-full accent-brand-600"
                    onChange={(event) => updateTableField({ h: Number(event.target.value) })}
                  />
                </label>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className={`${buttonPrimary} grow`}
                onClick={saveMeta}
                disabled={!metaDirty || busy || !selectedTable.name.trim()}
              >
                {busy ? <Spinner /> : <IconSave className="size-4" />}
                {metaDirty ? "Guardar cambios" : "Sin cambios"}
              </button>
              <button
                type="button"
                className={button}
                onClick={duplicateSelected}
                disabled={busy}
                aria-label={`Duplicar ${selectedTable.name}`}
                title="Duplicar (Ctrl+D)"
              >
                <IconCopy className="size-4" />
              </button>
              <button
                type="button"
                className={buttonDanger}
                onClick={() => setConfirmDelete(true)}
                aria-label={`Quitar ${selectedTable.name}`}
              >
                <IconTrash className="size-4" />
              </button>
            </div>
          </section>
        ) : selectedChair ? (
          <section className={card}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-stone-900">Sillas seleccionadas</h2>
                <p className="text-xs text-stone-500">Sin mesa ni cuenta</p>
              </div>
              <button
                type="button"
                className={`${buttonIcon} size-8`}
                onClick={() => {
                  setSelection(null);
                  setMetaDirty(false);
                }}
                aria-label="Cerrar edición"
              >
                <IconX className="size-4" />
              </button>
            </div>

            <label className="mt-4 block">
              <span className="mb-1.5 block text-sm font-medium text-stone-600">Etiqueta</span>
              <input
                className={input}
                value={selectedChair.label}
                maxLength={25}
                onChange={(event) => updateChairField({ label: event.target.value })}
              />
            </label>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <SeatStepper
                value={selectedChair.seats}
                onChange={(seats) => updateChairField({ seats })}
              />
              <div className="flex items-end">
                <p className="rounded-xl bg-stone-50 px-3 py-2 text-xs leading-snug text-stone-500">
                  Úsalas en la barra, la espera o como decoración del plano.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <RangeField
                label="Ancho"
                value={selectedChair.w}
                min={MIN_CHAIR_W}
                max={MAX_CHAIR_W}
                onChange={(w) => updateChairField({ w })}
              />
              <RangeField
                label="Alto"
                value={selectedChair.h}
                min={MIN_CHAIR_H}
                max={MAX_CHAIR_H}
                onChange={(h) => updateChairField({ h })}
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className={`${buttonPrimary} grow`}
                onClick={saveMeta}
                disabled={!metaDirty || busy}
              >
                {busy ? <Spinner /> : <IconSave className="size-4" />}
                {metaDirty ? "Guardar cambios" : "Sin cambios"}
              </button>
              <button
                type="button"
                className={button}
                onClick={duplicateSelected}
                disabled={busy}
                aria-label={`Duplicar ${selectedChair.label}`}
                title="Duplicar (Ctrl+D)"
              >
                <IconCopy className="size-4" />
              </button>
              <button
                type="button"
                className={buttonDanger}
                onClick={() => setConfirmDelete(true)}
                aria-label={`Quitar ${selectedChair.label}`}
              >
                <IconTrash className="size-4" />
              </button>
            </div>
          </section>
        ) : (
          <section className={`${card} text-center`}>
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-stone-100 text-stone-400">
              <IconMove className="size-6" />
            </span>
            <p className="mt-3 text-sm font-semibold text-stone-800">Elige un elemento</p>
            <p className="mt-1 text-xs text-stone-500">
              Toca una mesa o un grupo de sillas en el plano para cambiar su forma, tamaño o quitarlo.
            </p>
          </section>
        )}

        <section className={card}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900">Elementos del salón</h2>
            <span className="text-xs font-medium text-stone-400">{tables.length + chairs.length}</span>
          </div>
          <ul className="scrollbar-thin mt-2 max-h-80 space-y-1 overflow-y-auto pr-1">
            {tables.map((table) => (
              <li key={`list-table-${table.id}`}>
                <button
                  type="button"
                  onClick={() => select("table", table.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition ${
                    selection?.kind === "table" && selection.id === table.id
                      ? "bg-brand-50 text-brand-900"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  <span
                    className={`size-2 shrink-0 rounded-full ${
                      table.occupied ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                  />
                  <span className="min-w-0 grow truncate font-medium">{table.name}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-stone-400">
                    <IconUsers className="size-3.5" /> {table.seats}
                  </span>
                </button>
              </li>
            ))}
            {chairs.map((chair) => (
              <li key={`list-chair-${chair.id}`}>
                <button
                  type="button"
                  onClick={() => select("chairs", chair.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition ${
                    selection?.kind === "chairs" && selection.id === chair.id
                      ? "bg-brand-50 text-brand-900"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  <IconChair className="size-3.5 shrink-0 text-stone-400" />
                  <span className="min-w-0 grow truncate font-medium">{chair.label}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-stone-400">
                    <IconUsers className="size-3.5" /> {chair.seats}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!tables.length && !chairs.length && (
            <p className="mt-2 text-xs text-stone-500">Todavía no hay elementos.</p>
          )}
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-400">
            <span className="size-2 rounded-full bg-amber-500" /> Ocupada
            <span className="ml-2 size-2 rounded-full bg-emerald-500" /> Libre
            <span className="ml-2 inline-flex items-center gap-1">
              <IconChair className="size-3" /> Solo sillas
            </span>
          </p>
        </section>
      </aside>

      {/* Agregar mesa */}
      <ModalShell
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          setAddError("");
        }}
        title="Agregar mesa al plano"
        description="Elige el nombre, cuántas personas caben y la forma."
        footer={
          <>
            <button type="button" className={button} onClick={() => setAddOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="designer-add-table" className={buttonPrimary} disabled={busy}>
              {busy ? <Spinner /> : <IconPlus className="size-4" />} Crear mesa
            </button>
          </>
        }
      >
        <form id="designer-add-table" onSubmit={submitAddTable} className="flex flex-col gap-4">
          <label>
            <span className="mb-1.5 block text-sm font-medium text-stone-600">Nombre</span>
            <input className={input} name="name" placeholder="Mesa 7" maxLength={25} autoFocus required />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-medium text-stone-600">Personas</span>
            <input className={input} name="seats" type="number" min="1" max="20" defaultValue="4" required />
          </label>
          <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-stone-600">Forma</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["round", "square"] as const).map((shape) => (
                <label key={shape} className="cursor-pointer">
                  <input
                    type="radio"
                    name="shape"
                    value={shape}
                    defaultChecked={shape === "round"}
                    className="peer sr-only"
                  />
                  <span className="flex items-center justify-center gap-2 rounded-xl border-2 border-stone-200 bg-white px-3 py-2.5 text-sm font-medium text-stone-600 transition peer-checked:border-brand-500 peer-checked:bg-brand-50 peer-checked:text-brand-800 peer-focus-visible:ring-4 peer-focus-visible:ring-brand-500/20">
                    <span
                      className={`size-4 border-2 ${
                        shape === "round" ? "rounded-full" : "rounded-[3px]"
                      } border-current`}
                    />
                    {shape === "round" ? "Redonda" : "Cuadrada"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {addError && (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
              {addError}
            </p>
          )}
        </form>
      </ModalShell>

      {/* Agregar solo sillas */}
      <ModalShell
        open={chairOpen}
        onClose={() => {
          setChairOpen(false);
          setChairError("");
        }}
        title="Agregar solo sillas"
        description="Un grupo de asientos sin mesa: barra, espera o decoración."
        footer={
          <>
            <button type="button" className={button} onClick={() => setChairOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="designer-add-chairs" className={buttonPrimary} disabled={busy}>
              {busy ? <Spinner /> : <IconChair className="size-4" />} Crear sillas
            </button>
          </>
        }
      >
        <form id="designer-add-chairs" onSubmit={submitAddChairs} className="flex flex-col gap-4">
          <label>
            <span className="mb-1.5 block text-sm font-medium text-stone-600">Etiqueta</span>
            <input className={input} name="label" placeholder="Barra" maxLength={25} autoFocus />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-medium text-stone-600">Cantidad de sillas</span>
            <input className={input} name="seats" type="number" min="1" max="20" defaultValue="2" required />
          </label>
          <p className="rounded-xl bg-stone-50 px-3 py-2 text-xs leading-relaxed text-stone-500">
            Las sillas sueltas son decorativas: no tienen cuenta, pantalla ni se pueden vincular.
          </p>
          {chairError && (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
              {chairError}
            </p>
          )}
        </form>
      </ModalShell>

      {/* Quitar elemento */}
      <ModalShell
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={selectedChair ? "¿Quitar las sillas?" : "¿Quitar la mesa?"}
        description="Esta acción no se puede deshacer."
        footer={
          <>
            <button type="button" className={button} onClick={() => setConfirmDelete(false)}>
              Cancelar
            </button>
            <button type="button" className={buttonDanger} onClick={removeSelected} disabled={busy}>
              {busy ? <Spinner /> : <IconTrash className="size-4" />}
              {selectedChair ? "Quitar sillas" : "Quitar mesa"}
            </button>
          </>
        }
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-rose-100 text-rose-600">
            <IconAlert className="size-5" />
          </span>
          <p className="pt-1 text-sm leading-relaxed text-stone-600">
            Se quitará <strong className="text-stone-900">{selectedName}</strong> del plano del salón.{" "}
            {selectedChair
              ? "Estas sillas no tienen cuenta ni pantalla."
              : "Solo funciona si la mesa nunca tuvo cuentas."}
          </p>
        </div>
      </ModalShell>
    </div>
  );
}

function SeatStepper({ value, onChange }: { value: number; onChange: (seats: number) => void }) {
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-stone-600">Personas</span>
      <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-1">
        <button
          type="button"
          className={`${buttonIcon} size-8 border-0 shadow-none`}
          onClick={() => onChange(clamp(value - 1, 1, 20))}
          aria-label="Menos personas"
        >
          <IconMinus className="size-4" />
        </button>
        <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums">
          <IconUsers className="size-3.5 text-stone-400" />
          {value}
        </span>
        <button
          type="button"
          className={`${buttonIcon} size-8 border-0 shadow-none`}
          onClick={() => onChange(clamp(value + 1, 1, 20))}
          aria-label="Más personas"
        >
          <IconPlus className="size-4" />
        </button>
      </div>
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs font-medium text-stone-500">
        {label} <span className="tabular-nums">{value} cm</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={2}
        value={value}
        className="w-full accent-brand-600"
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

/** Envoltorio local para no cargar el modal dos veces en el archivo. */
function ModalShell(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={props.title}
      description={props.description}
      size="sm"
      footer={props.footer}
    >
      {props.children}
    </Modal>
  );
}
