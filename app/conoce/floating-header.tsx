"use client";

import { type ReactNode, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  addEventListener("scroll", onChange, { passive: true });
  return () => removeEventListener("scroll", onChange);
}

/** Encabezado de la landing: barra completa hasta arriba; al bajar, `data-floating` lo vuelve flotante (estilos en `Header`). */
export function FloatingHeader({ className, children }: { className: string; children: ReactNode }) {
  const floating = useSyncExternalStore(subscribe, () => scrollY > 8, () => false);
  return (
    <header data-floating={floating || undefined} className={className}>
      {children}
    </header>
  );
}
