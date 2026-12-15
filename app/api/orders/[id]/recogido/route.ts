import { staffRoute } from "@/Libs/Api";
import { pickUp } from "@/Libs/Pos";

export const POST = staffRoute(async (_, { params }) => pickUp(Number((await params).id)));
