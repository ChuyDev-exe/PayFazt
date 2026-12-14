import { staffRoute } from "@/Libs/Api";
import { setDiscount } from "@/Libs/Pos";

/** `{"percent": 10}` o `{"cents": 5000}`; con 0 se quita. */
export const POST = staffRoute(async (request, { params }) => {
  const body = await request.json();
  return setDiscount(Number((await params).id), body?.percent, body?.cents);
});
