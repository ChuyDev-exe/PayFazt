"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

import {
  IconAlert,
  IconCheckCircle,
  IconEye,
  IconEyeOff,
  IconInfo,
  IconX,
  IconXCircle,
} from "@/app/icons";
import { button, buttonIcon, input } from "@/app/(panel)/ui";

// --- Notificaciones -------------------------------------------------------

export type ToastKind = "success" | "error" | "info" | "warning";
type ToastItem = { id: number; message: string; kind: ToastKind };

const TOAST_EVENT = "codi:toast";
let toastSeq = 0;

/** Muestra una notificación flotante desde cualquier componente cliente. */
export function notify(message: string, kind: ToastKind = "success") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<{ message: string; kind: ToastKind }>(TOAST_EVENT, {
    detail: { message, kind },
  }));
}

const toastStyle: Record<ToastKind, { ring: string; icon: string; Icon: typeof IconInfo }> = {
  success: { ring: "border-emerald-200 bg-emerald-50/95", icon: "text-emerald-600", Icon: IconCheckCircle },
  error: { ring: "border-rose-200 bg-rose-50/95", icon: "text-rose-600", Icon: IconXCircle },
  warning: { ring: "border-amber-200 bg-amber-50/95", icon: "text-amber-600", Icon: IconAlert },
  info: { ring: "border-sky-200 bg-sky-50/95", icon: "text-sky-600", Icon: IconInfo },
};

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timersAtMount = timers.current;
    const show = (event: Event) => {
      const { message, kind } = (event as CustomEvent<{ message: string; kind: ToastKind }>).detail;
      const id = ++toastSeq;
      setItems((current) => [...current.slice(-3), { id, message, kind }]);
      timersAtMount.set(id, setTimeout(() => {
        setItems((current) => current.filter((toast) => toast.id !== id));
        timersAtMount.delete(id);
      }, 4200));
    };
    window.addEventListener(TOAST_EVENT, show);
    return () => {
      window.removeEventListener(TOAST_EVENT, show);
      for (const timer of timersAtMount.values()) clearTimeout(timer);
      timersAtMount.clear();
    };
  }, []);

  const dismiss = (id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setItems((current) => current.filter((toast) => toast.id !== id));
  };

  if (!items.length) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-3 bottom-4 z-[70] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96">
      {items.map(({ id, message, kind }) => {
        const { ring, icon, Icon } = toastStyle[kind];
        return (
          <div
            key={id}
            role="status"
            className={`pointer-events-auto flex w-full items-start gap-3 rounded-2xl border ${ring} p-3.5 shadow-lift backdrop-blur animate-toast-in`}
          >
            <Icon className={`mt-0.5 size-5 shrink-0 ${icon}`} />
            <p className="min-w-0 grow text-sm font-medium text-stone-800">{message}</p>
            <button
              type="button"
              onClick={() => dismiss(id)}
              className="shrink-0 rounded-lg p-1 text-stone-400 transition hover:bg-white/70 hover:text-stone-700"
              aria-label="Cerrar notificación"
            >
              <IconX className="size-4" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

// --- Modal ----------------------------------------------------------------

const modalSizes = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

const subscribeNothing = () => () => {};
const clientTrue = () => true;
const serverFalse = () => false;

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof modalSizes;
}) {
  const mounted = useSyncExternalStore(subscribeNothing, clientTrue, serverFalse);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", close);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", close);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-stone-950/45 backdrop-blur-[3px] animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        className={`relative flex max-h-[92dvh] w-full ${modalSizes[size]} flex-col overflow-hidden rounded-t-3xl border border-stone-200 bg-white shadow-lift animate-scale-in sm:rounded-3xl`}
      >
        <header className="flex items-start gap-4 border-b border-stone-100 px-5 py-4 sm:px-6">
          <div className="min-w-0 grow">
            <h2 className="text-lg font-semibold tracking-tight text-stone-900">{title}</h2>
            {description && <p className="mt-1 text-sm text-stone-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`${buttonIcon} size-9 shrink-0`}
            aria-label="Cerrar"
          >
            <IconX className="size-4" />
          </button>
        </header>
        <div className="scrollbar-thin overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-100 bg-stone-50/80 px-5 py-3.5 sm:px-6">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Abre un modal con el contenido que le pasa el servidor. */
export function DialogButton({
  label,
  title,
  description,
  children,
  className = button,
  icon,
  size = "lg",
  closeOnSuccess = true,
  disabled,
}: {
  label: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
  size?: keyof typeof modalSizes;
  closeOnSuccess?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!closeOnSuccess) return;
    const close = () => setOpen(false);
    window.addEventListener("action-success", close);
    return () => window.removeEventListener("action-success", close);
  }, [closeOnSuccess]);

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} disabled={disabled}>
        {icon}
        {label}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description={description}
        size={size}
      >
        {children}
      </Modal>
    </>
  );
}

// --- Pestañas -------------------------------------------------------------

export type TabItem = {
  id: string;
  label: string;
  count?: number;
  content: ReactNode;
};

export function Tabs({
  tabs,
  defaultTab,
  className = "",
}: {
  tabs: TabItem[];
  defaultTab?: string;
  className?: string;
}) {
  const [active, setActive] = useState(defaultTab ?? tabs[0]?.id);

  return (
    <div className={className}>
      <div
        role="tablist"
        className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-stone-200/80 bg-white p-1.5 shadow-soft"
      >
        {tabs.map((tab) => {
          const selected = active === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => setActive(tab.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                selected
                  ? "bg-brand-600 text-white shadow-sm shadow-brand-600/25"
                  : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                    selected ? "bg-white/20 text-white" : "bg-stone-100 text-stone-500"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {tabs.map(
        (tab) =>
          active === tab.id && (
            <div key={tab.id} role="tabpanel" className="mt-4 animate-fade-in">
              {tab.content}
            </div>
          ),
      )}
    </div>
  );
}

/** Pestañas que filtran con CSS una lista ya dibujada (menú). */
export function MenuTabs({
  counts,
  children,
}: {
  counts: { all: number; available: number; soldout: number };
  children: ReactNode;
}) {
  const [status, setStatus] = useState<"all" | "available" | "soldout">("all");
  const tabs = [
    { id: "all" as const, label: "Todos", count: counts.all },
    { id: "available" as const, label: "Disponibles", count: counts.available },
    { id: "soldout" as const, label: "Agotados", count: counts.soldout },
  ];

  return (
    <div>
      <div
        role="tablist"
        className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-stone-200/80 bg-white p-1.5 shadow-soft"
      >
        {tabs.map((tab) => {
          const selected = status === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => setStatus(tab.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                selected
                  ? "bg-brand-600 text-white shadow-sm shadow-brand-600/25"
                  : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              {tab.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  selected ? "bg-white/20 text-white" : "bg-stone-100 text-stone-500"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>
      <ul data-status={status} className="menu-grid mt-4 grid gap-4 xl:grid-cols-2">
        {children}
      </ul>
    </div>
  );
}

// --- Otros ----------------------------------------------------------------

export function PasswordField({ defaultValue }: { defaultValue?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id="password"
        name="password"
        type={visible ? "text" : "password"}
        autoComplete="current-password"
        autoFocus
        required
        defaultValue={defaultValue}
        className={`${input} pr-12`}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
      >
        {visible ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
      </button>
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
    />
  );
}
