import { deviceRoute } from "@/Libs/Api";
import { cancelPayment, createPayment, requestCash } from "@/Libs/Pos";

export const POST = deviceRoute(async (table, request) => {
  const body = await request.json();
  // Para llevar el celular es obligatorio; con method "celular" el cobro llega ahí en vez de mostrar el QR.
  const phone = typeof body?.phone === "string" ? body.phone.replace(/[\s-]/g, "") : undefined;
  const tip = body?.tipPercent ?? 0;
  return body?.method === "efectivo"
    ? requestCash(table.id, tip, body?.items, phone)
    : createPayment(table.id, tip, body?.items, phone, body?.method === "celular");
});

export const DELETE = deviceRoute((table) => cancelPayment(table.id));
