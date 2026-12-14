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
    <ul className={compact ? "flex items-center gap-1" : "flex flex-col gap-1"}>
      {links.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={
                compact
                  ? `inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-brand-100 text-brand-800"
                        : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                    }`
                  : `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-brand-50 text-brand-800 shadow-[inset_0_0_0_1px_var(--color-brand-200)]"
                        : "text-stone-600 hover:bg-stone-100/80 hover:text-stone-900"
                    }`
              }
            >
              <Icon
                className={`size-5 shrink-0 ${
                  active ? "text-brand-600" : "text-stone-400 group-hover:text-stone-600"
                }`}
              />
              {label}
              {active && !compact && (
                <span className="ml-auto size-1.5 rounded-full bg-brand-500" aria-hidden="true" />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
