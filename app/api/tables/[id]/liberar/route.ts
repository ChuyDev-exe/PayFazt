import { staffRoute } from "@/Libs/Api";
import { releaseTable } from "@/Libs/Pos";

/** Se fueron sin pedir: la pantalla se duerme. */
export const POST = staffRoute(async (_, { params }) => releaseTable(Number((await params).id)));
