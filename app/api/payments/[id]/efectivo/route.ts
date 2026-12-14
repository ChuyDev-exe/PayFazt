import { staffRoute } from "@/Libs/Api";
import { confirmCash } from "@/Libs/Pos";

export const POST = staffRoute(async (_, { params }) => confirmCash(Number((await params).id)));
