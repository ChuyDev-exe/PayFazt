import { deviceRoute } from "@/Libs/Api";
import { lastOrder, PosError } from "@/Libs/Pos";
import { qrRows } from "@/Libs/Qr";

/** El QR por pagar, listo para pintar: una línea de texto por fila, "1" negro y "0" blanco. */
export const GET = deviceRoute(async (table) => {
  const qrString = (await lastOrder(table.id))?.pending?.qrString;
  if (!qrString) throw new PosError(404, "No hay un QR por pagar");
  return new Response(qrRows(qrString).join("\n"));
});
