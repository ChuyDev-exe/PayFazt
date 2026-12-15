import { deviceRoute } from "@/Libs/Api";
import { lastOrder, PosError } from "@/Libs/Pos";
import { qrRows } from "@/Libs/Qr";

/**
 * El QR por pagar, listo para pintar: una línea de texto por fila, "1" negro y "0" blanco.
 * Con `?seguimiento`, el de la liga para seguir el pedido para llevar desde el celular.
 */
export const GET = deviceRoute(async (table, request) => {
  const order = await lastOrder(table.id);
  const url = new URL(request.url);
  const text = url.searchParams.has("seguimiento")
    ? order?.track && `${url.origin}/pedido/${order.track}`
    : order?.pending?.qrString;
  if (!text) throw new PosError(404, "No hay un QR por mostrar");
  return new Response(qrRows(text).join("\n"));
});
