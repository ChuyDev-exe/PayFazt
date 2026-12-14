import { deviceRoute } from "@/Libs/Api";
import { addItem } from "@/Libs/Pos";

export const POST = deviceRoute(async (table, request) => {
  const body = await request.json();
  return addItem(table.id, body?.productId, body?.quantity, body?.options);
});
