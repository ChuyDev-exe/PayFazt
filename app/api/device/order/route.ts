import { deviceRoute } from "@/Libs/Api";
import { placeOrder, watchOrder } from "@/Libs/Pos";

/** Con `?v=` (el último `X-Version` que recibió) no responde hasta que algo cambie. */
export const GET = deviceRoute(async (table, request) => {
  const known = new URL(request.url).searchParams.get("v");
  const { order, menu, version, restart } = await watchOrder(table.token, known, request.signal);
  return Response.json(order, {
    // X-Kind: "mesa" o "llevar", para que la pantalla sepa qué flujo mostrar.
    headers: { "X-Version": version, "X-Menu": menu, "X-Kind": table.kind, ...(restart && { "X-Restart": "1" }) },
  });
});

/** El comensal toca Ordenar. */
export const POST = deviceRoute((table) => placeOrder(table.id));
