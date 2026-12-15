import { staffRoute } from "@/Libs/Api";
import { markReady } from "@/Libs/Pos";

export const POST = staffRoute(async (_, { params }) => markReady(Number((await params).id)));
