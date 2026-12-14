import { connection } from "next/server";

import { restaurant } from "@/Libs/Pos";

/** Nombre del restaurante configurado; se lee dentro de Suspense para no bloquear la página. */
export async function BrandText({ compact = false }: { compact?: boolean }) {
  await connection();
  const info = await restaurant();
  if (compact)
    return (
      <span className="max-w-52 truncate text-base font-bold tracking-tight text-stone-900">
        {info.name}
      </span>
    );
  return (
    <span className="min-w-0">
      <span className="block truncate text-lg font-bold tracking-tight text-stone-900">
        {info.name}
      </span>
      <span className="block text-xs font-medium text-stone-500">Punto de venta</span>
    </span>
  );
}
