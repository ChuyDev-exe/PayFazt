"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  IconChart,
  IconDevices,
  IconHome,
  IconLayout,
  IconMenuBook,
  IconSettings,
} from "@/app/icons";

const links = [
  { href: "/", label: "Salón", icon: IconHome },
  { href: "/menu", label: "Menú", icon: IconMenuBook },
  { href: "/dispositivos", label: "Dispositivos", icon: IconDevices },
  { href: "/diseno", label: "Diseño", icon: IconLayout },
  { href: "/reportes", label: "Reportes", icon: IconChart },
  { href: "/ajustes", label: "Ajustes", icon: IconSettings },
];

export function NavLinks({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();

  return (
    <ul className={compact ? "mx-auto flex max-w-lg justify-between" : "flex flex-col gap-1"}>
      {links.map(({ href, label, icon: Icon }) => {
        // La cuenta de una mesa y su ticket son parte del salón.
        const active = pathname === href || (href === "/" && /^\/(mesa|ticket)\//.test(pathname));
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex font-medium transition-colors ${
                compact ? "h-14 flex-col items-center justify-center gap-1 px-1 text-[11px]" : "min-h-11 items-center gap-3 rounded-xl px-3 text-sm"
              } ${
                active
                  ? `text-brand-800 ${compact ? "" : "bg-brand-50"}`
                  : `text-stone-600 hover:text-stone-900 ${compact ? "" : "hover:bg-stone-100"}`
              }`}
            >
              <Icon className={`size-5 shrink-0 ${active ? "text-brand-600" : "text-stone-400"}`} />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
