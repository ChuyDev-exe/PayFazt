import Link from "next/link";
import { Suspense } from "react";

import { logout } from "@/app/actions";
import { NavLinks } from "@/app/components/nav";
import { IconChef, IconLogout } from "@/app/icons";
import { BrandText } from "./brand";

export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-stone-200/70 bg-white/70 px-4 py-6 backdrop-blur-xl lg:flex print:hidden">
        <Link href="/" className="flex items-center gap-3 rounded-2xl px-2 py-1">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-rose-500 text-white shadow-lg shadow-brand-500/25">
            <IconChef className="size-6" />
          </span>
          <Suspense
            fallback={
              <span className="min-w-0">
                <span className="block truncate text-lg font-bold tracking-tight text-stone-900">
                  Codi POS
                </span>
                <span className="block text-xs font-medium text-stone-500">Restaurante</span>
              </span>
            }
          >
            <BrandText />
          </Suspense>
        </Link>

        <nav className="mt-8 flex flex-col gap-1">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-400">
            Panel
          </p>
          <Suspense fallback={<div className="h-56" />}>
            <NavLinks />
          </Suspense>
        </nav>

        <div className="mt-auto rounded-2xl border border-stone-200/80 bg-white p-3 shadow-soft">
          <div className="flex items-center gap-2 px-1">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
            </span>
            <p className="text-xs font-semibold text-stone-700">Punto de venta activo</p>
          </div>
          <form action={logout} className="mt-3">
            <button className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900">
              <IconLogout className="size-4" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-stone-200/70 bg-cream-50/85 backdrop-blur-xl lg:hidden print:hidden">
          <div className="flex items-center gap-3 px-4 py-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-rose-500 text-white shadow-md shadow-brand-500/25">
                <IconChef className="size-5" />
              </span>
              <Suspense
                fallback={
                  <span className="max-w-52 truncate text-base font-bold tracking-tight text-stone-900">
                    Codi POS
                  </span>
                }
              >
                <BrandText compact />
              </Suspense>
            </Link>
            <form action={logout} className="ml-auto">
              <button
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
                aria-label="Cerrar sesión"
              >
                <IconLogout className="size-4" />
                Salir
              </button>
            </form>
          </div>
          <div className="no-scrollbar overflow-x-auto px-3 pb-2">
            <Suspense fallback={<div className="h-10" />}>
              <NavLinks compact />
            </Suspense>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}
