import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { logout } from "@/app/actions";
import { NavLinks } from "@/app/components/nav";
import { IconLogout } from "@/app/icons";
import { BrandText } from "./brand";

function Brand() {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-3 rounded-xl">
      <Image src="/brand/qrico-isotipo.svg" alt="" width={43} height={43} className="size-9 shrink-0" />
      <span className="truncate text-base font-semibold tracking-tight text-stone-900">
        <Suspense fallback="QRico">
          <BrandText />
        </Suspense>
      </span>
    </Link>
  );
}

function Logout() {
  return (
    <form action={logout}>
      <button className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900">
        <IconLogout className="size-5 text-stone-400" />
        Salir
      </button>
    </form>
  );
}

export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-stone-50 lg:flex print:bg-white">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-stone-200 bg-white p-4 lg:flex print:hidden">
        <div className="px-2 py-1">
          <Brand />
        </div>
        <nav aria-label="Panel" className="mt-6">
          <Suspense fallback={<div className="h-72" />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className="mt-auto border-t border-stone-200 pt-2">
          <Logout />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-stone-200 bg-white py-1.5 pl-4 pr-1 lg:hidden print:hidden">
          <Brand />
          <Logout />
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:py-8 print:p-0">
          {children}
        </main>

        <nav aria-label="Panel" className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white px-1 lg:hidden print:hidden">
          <Suspense fallback={<div className="h-14" />}>
            <NavLinks compact />
          </Suspense>
        </nav>
      </div>
    </div>
  );
}
