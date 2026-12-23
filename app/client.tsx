"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";

import { PHOTO_PX } from "@/Libs/Photo";
import { money } from "@/Libs/Money";
import type { Option, Product } from "@/Libs/Pos";
import { IconAlert, IconMenuBook, IconMinus, IconPlus, IconTrash } from "@/app/icons";
import { button, buttonIcon, buttonPrimary, input } from "./(panel)/ui";
import { Modal, notify } from "./components/ui";

type State = { error?: string; message?: string };

/** Formulario que muestra el error de su acción y, si hace falta, pide confirmar. */
export function ActionForm({
  action,
  confirm: question,
  className,
  children,
  success,
  silent = false,
  keepValues = false,
}: {
  action: (state: State, form: FormData) => Promise<State>;
  confirm?: string;
  className?: string;
  children: ReactNode;
  /** Texto de la notificación cuando todo sale bien. */
  success?: string;
  /** No muestra la notificación de éxito (para cambios muy seguidos). */
  silent?: boolean;
  /** Si falla, no borra lo que se escribió. Para limpiarlo al terminar bien, cambia su `key`. */
  keepValues?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState(false);
  const confirmed = useRef(false);
  const submitted = useRef(false);
  const wasPending = useRef(false);

  useEffect(() => {
    if (pending) {
      wasPending.current = true;
      return;
    }
    if (!wasPending.current) return;
    wasPending.current = false;
    if (!submitted.current) return;
    submitted.current = false;
    if (state.error) {
      notify(state.error, "error");
    } else {
      if (!silent) {
        notify(state.message ?? success ?? "Listo, cambios guardados", "success");
        window.dispatchEvent(new Event("action-success"));
      }
    }
  }, [pending, state, success, silent]);

  return (
    <>
      <form
        ref={formRef}
        action={formAction}
        className={className}
        onSubmit={(event) => {
          if (question && !confirmed.current) {
            event.preventDefault();
            setAsking(true);
            return;
          }
          confirmed.current = false;
          submitted.current = true;
          // Con `action` React vacía el formulario aunque haya error; así no.
          if (keepValues) {
            event.preventDefault();
            const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
            startTransition(() => formAction(data));
          }
        }}
      >
        <fieldset disabled={pending} className="contents">
          {children}
        </fieldset>
        {state.error && (
          <p role="alert" className="mt-1 text-sm font-medium text-rose-700">
            {state.error}
          </p>
        )}
      </form>

      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title="¿Confirmar?"
        size="sm"
        footer={
          <>
            <button type="button" className={button} onClick={() => setAsking(false)}>
              No, volver
            </button>
            <button
              type="button"
              className={buttonPrimary}
              onClick={() => {
                setAsking(false);
                confirmed.current = true;
                formRef.current?.requestSubmit();
              }}
            >
              Sí, continuar
            </button>
          </>
        }
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-600">
            <IconAlert className="size-5" />
          </span>
          <p className="pt-1.5 text-sm leading-relaxed text-stone-600">{question}</p>
        </div>
      </Modal>
    </>
  );
}

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PHOTO_MAX_MB = 10;

/** Elige una foto y la reduce a un JPG cuadrado, del tamaño que el ESP32 puede mostrar. */
export function PhotoInput({ className }: { className?: string }) {
  const [error, setError] = useState("");

  async function shrink({ currentTarget: input }: ChangeEvent<HTMLInputElement>) {
    const file = input.files?.[0];
    input.setCustomValidity("");
    setError("");
    if (!file) return;
    const reject = (reason: string) => {
      input.value = "";
      input.setCustomValidity("");
      setError(reason);
    };
    if (!PHOTO_TYPES.includes(file.type)) return reject("La foto debe ser JPG, PNG o WebP.");
    if (file.size > PHOTO_MAX_MB * 1_000_000) return reject(`La foto pesa más de ${PHOTO_MAX_MB} MB.`);
    input.setCustomValidity("Preparando la foto, espera un momento");
    try {
      const image = await createImageBitmap(file);
      const side = Math.min(image.width, image.height);
      if (side < PHOTO_PX) return reject(`La foto es muy chica: debe medir al menos ${PHOTO_PX}×${PHOTO_PX} px.`);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = PHOTO_PX;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "white";
      context.fillRect(0, 0, PHOTO_PX, PHOTO_PX);
      context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, PHOTO_PX, PHOTO_PX);
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
      const files = new DataTransfer();
      files.items.add(new File([jpeg!], "foto.jpg", { type: "image/jpeg" }));
      input.files = files.files;
      input.setCustomValidity("");
    } catch {
      reject("No se pudo leer esa foto. Prueba con otra.");
    }
  }
  return (
    <div>
      <input
        className={`${className ?? input} cursor-pointer text-sm file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100`}
        type="file"
        name="photo"
        accept={PHOTO_TYPES.join()}
        onChange={shrink}
      />
      <p className="mt-1.5 text-xs text-stone-500">
        JPG, PNG o WebP. Mínimo {PHOTO_PX}×{PHOTO_PX} px, máximo {PHOTO_MAX_MB} MB. Se recorta en cuadrado.
      </p>
      {error && (
        <p role="alert" className="mt-1 text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}

/** Lista de lo que el comensal puede quitar o agregar a un platillo. */
export function OptionsInput({ options }: { options: Option[] }) {
  const [rows, setRows] = useState(() =>
    options.map((o) => ({ name: o.name, price: String(o.priceCents / 100), included: o.included })),
  );
  const change = (i: number, patch: { name?: string; price?: string }) =>
    setRows(rows.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const add = (included: boolean) => setRows([...rows, { name: "", price: included ? "0" : "", included }]);
  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <div
          key={i}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/70 p-2 sm:flex-nowrap"
        >
          <input type="hidden" name="optionIncluded" value={row.included ? "si" : ""} />
          <input
            className={`${input} sm:min-w-0 sm:grow`}
            name="optionName"
            aria-label={row.included ? "Ingrediente incluido" : "Extra"}
            placeholder={row.included ? "Cebolla" : "Queso"}
            maxLength={40}
            required
            value={row.name}
            onChange={(e) => change(i, { name: e.target.value })}
          />
          {row.included ? (
            <>
              <input type="hidden" name="optionPrice" value="0" />
              <span className="w-40 shrink-0 text-xs font-medium text-stone-500">Incluido, se puede quitar</span>
            </>
          ) : (
            <label className="flex w-36 shrink-0 items-center gap-2 whitespace-nowrap text-sm text-stone-500">
              + $
              <input
                className={input}
                name="optionPrice"
                aria-label="Precio del extra"
                inputMode="decimal"
                pattern="\d{1,6}(\.\d{1,2})?"
                title="Un precio como 15 o 15.50. Pon 0 si no cuesta."
                placeholder="15.00"
                required
                value={row.price}
                onChange={(e) => change(i, { price: e.target.value })}
              />
            </label>
          )}
          <button
            type="button"
            className={`${buttonIcon} size-9 shrink-0 text-rose-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700`}
            aria-label={`Borrar ${row.name || "opción"}`}
            onClick={() => setRows(rows.filter((_, j) => j !== i))}
          >
            <IconTrash className="size-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => add(true)}>
          <IconPlus className="size-4" /> Ingrediente incluido
        </button>
        <button type="button" className={button} onClick={() => add(false)}>
          <IconPlus className="size-4" /> Extra con precio
        </button>
      </div>
    </div>
  );
}

/** Elige un platillo con sus opciones y cantidad. */
export function ProductPicker({ products }: { products: Product[] }) {
  const [id, setId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const product = products.find((p) => String(p.id) === id);

  const setSafeQuantity = (value: number) =>
    setQuantity(Number.isFinite(value) ? Math.min(99, Math.max(1, Math.round(value))) : 1);

  return (
    <div className="flex flex-col gap-4">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-stone-600">Platillo</legend>
        <div className="scrollbar-thin grid max-h-80 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] lg:max-h-[28rem]">
          {products.map((p) => (
            <label key={p.id} className="relative cursor-pointer">
              <input
                type="radio"
                name="productId"
                value={p.id}
                required
                disabled={!p.available}
                className="peer sr-only"
                onChange={() => setId(String(p.id))}
              />
              <div className="flex h-full items-center gap-3 rounded-xl border-2 border-stone-200 bg-white p-2.5 transition hover:border-stone-300 peer-checked:border-brand-500 peer-checked:bg-brand-50 peer-focus-visible:ring-4 peer-focus-visible:ring-brand-500/20 peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
                {p.photo ? (
                  <Image
                    unoptimized
                    src={p.photo}
                    alt=""
                    width={48}
                    height={48}
                    className="size-12 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-stone-100 text-stone-400">
                    <IconMenuBook className="size-5" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm font-semibold leading-snug text-stone-800">{p.name}</span>
                  <span className="block text-xs text-stone-500">
                    {p.available ? money(p.priceCents) : "Agotado"}
                  </span>
                </span>
              </div>
            </label>
          ))}
        </div>
      </fieldset>

      {product && product.options.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-stone-600">Opciones</legend>
          <div className="flex flex-wrap gap-2">
            {product.options.map((option, i) => {
              const extra = product.optionDetails[i].priceCents;
              return (
                <label key={`${product.id}-${option}`} className="cursor-pointer">
                  <input type="checkbox" name="options" value={option} className="peer sr-only" />
                  <span className="inline-flex min-h-10 items-center gap-2 rounded-full border border-stone-200 bg-white px-3.5 text-sm font-medium text-stone-600 transition hover:border-stone-300 peer-checked:border-brand-500 peer-checked:bg-brand-50 peer-checked:text-brand-800 peer-focus-visible:ring-4 peer-focus-visible:ring-brand-500/20">
                    {option}
                    {extra > 0 && <span className="text-xs font-semibold text-stone-400">+{money(extra)}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="flex items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-2 pl-3">
        <span className="text-sm font-medium text-stone-600">Cantidad</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={`${buttonIcon} size-10`}
            onClick={() => setSafeQuantity(quantity - 1)}
            aria-label="Menos"
          >
            <IconMinus className="size-4" />
          </button>
          <input
            className="w-12 border-0 bg-transparent text-center text-sm font-semibold tabular-nums text-stone-800 outline-none"
            name="quantity"
            type="number"
            min="1"
            max="99"
            required
            value={quantity}
            onChange={(e) => setSafeQuantity(Number(e.target.value))}
          />
          <button
            type="button"
            className={`${buttonIcon} size-10`}
            onClick={() => setSafeQuantity(quantity + 1)}
            aria-label="Más"
          >
            <IconPlus className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Vuelve a pedir la página cuando el servidor avisa de un cambio; con la pestaña oculta, no. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    let events: EventSource | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let opened = false;
    // Varios cambios seguidos cuentan como uno.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };
    const connect = () => {
      events?.close();
      if (document.hidden) return;
      events = new EventSource("/api/events");
      events.onmessage = refresh;
      // Al reconectar, lo que cambió mientras tanto.
      events.onopen = () => {
        if (opened) refresh();
        opened = true;
      };
    };
    connect();
    document.addEventListener("visibilitychange", connect);
    // Lo que cambia con el puro tiempo: un dispositivo que se desconectó, un código que venció.
    const slow = setInterval(() => document.hidden || refresh(), 60_000);
    return () => {
      events?.close();
      clearTimeout(timer);
      clearInterval(slow);
      document.removeEventListener("visibilitychange", connect);
    };
  }, [router]);
  return null;
}

export function PrintButton() {
  return (
    <button
      className={`${button} print:hidden`}
      onClick={() => print()}
    >
      Imprimir
    </button>
  );
}

/** Página pública sin sesión: vuelve a cargar los datos cada `seconds` mientras está a la vista. */
export function Poll({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => document.hidden || router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
