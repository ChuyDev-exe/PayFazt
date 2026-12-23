import { connection } from "next/server";

import { restaurant } from "@/Libs/Pos";

/** Nombre del restaurante configurado; se lee dentro de Suspense para no bloquear la página. */
export async function BrandText() {
  await connection();
  return (await restaurant()).name;
}
