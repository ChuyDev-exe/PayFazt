import { deviceRoute } from "@/Libs/Api";
import { cancelPayment, createPayment, requestCash } from "@/Libs/Pos";

export const POST = deviceRoute(async (table, request) => {
  const body = await request.json();
  const charge = body?.method === "efectivo" ? requestCash : createPayment;
  return charge(table.id, body?.tipPercent, body?.items);
});

export const DELETE = deviceRoute((table) => cancelPayment(table.id));
