import { deviceRoute } from "@/Libs/Api";
import { leaveTakeout, resumeTakeout } from "@/Libs/Pos";

/** Pantalla para llevar, "Agregar a mi pedido": `{ "number": 12, "phone": "5512345678" }`. */
export const POST = deviceRoute(async (table, request) => {
  const body = await request.json();
  return resumeTakeout(table.id, Number(body?.number), body?.phone);
});

/** El cliente terminó: la pantalla queda lista para el siguiente. */
export const DELETE = deviceRoute((table) => leaveTakeout(table.id));
