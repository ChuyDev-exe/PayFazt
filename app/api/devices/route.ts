import { staffRoute } from "@/Libs/Api";
import { linkDevice } from "@/Libs/Pos";

export const POST = staffRoute(async (request) => {
  const body = await request.json();
  return linkDevice(String(body?.code), Number(body?.tableId));
});
