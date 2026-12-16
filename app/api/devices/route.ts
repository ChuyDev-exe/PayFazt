import { staffRoute } from "@/Libs/Api";
import { linkDevice } from "@/Libs/Pos";

export const POST = staffRoute(async (request) => {
  const body = await request.json();
  return linkDevice(String(body?.code), body?.tableId === "llevar" ? "llevar" : Number(body?.tableId));
});
