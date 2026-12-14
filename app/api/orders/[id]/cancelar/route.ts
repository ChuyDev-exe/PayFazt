import { staffRoute } from "@/Libs/Api";
import { cancelOrder } from "@/Libs/Pos";

export const POST = staffRoute(async (_, { params }) => cancelOrder(Number((await params).id)));
