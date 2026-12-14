import { deviceRoute } from "@/Libs/Api";
import { updateItem } from "@/Libs/Pos";

export const PATCH = deviceRoute(async (table, request, { params }) => {
  const body = await request.json();
  return updateItem(table.id, Number((await params).id), body?.quantity, body?.options);
});
