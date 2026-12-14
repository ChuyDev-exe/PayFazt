import { staffRoute } from "@/Libs/Api";
import { deliver } from "@/Libs/Pos";

export const POST = staffRoute(async (request, { params }) => {
  const body = await request.json();
  return deliver(Number((await params).id), body?.items);
});
