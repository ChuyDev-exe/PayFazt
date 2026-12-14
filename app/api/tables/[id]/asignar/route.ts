import { staffRoute } from "@/Libs/Api";
import { assignTable } from "@/Libs/Pos";

/** Despierta la pantalla de la mesa. */
export const POST = staffRoute(async (_, { params }) => assignTable(Number((await params).id)));
