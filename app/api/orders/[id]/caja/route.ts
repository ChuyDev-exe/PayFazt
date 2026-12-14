import { staffRoute } from "@/Libs/Api";
import { payAtCounter } from "@/Libs/Pos";

export const POST = staffRoute(async (_, { params }) => payAtCounter(Number((await params).id)));
