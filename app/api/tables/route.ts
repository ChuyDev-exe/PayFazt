import { staffRoute } from "@/Libs/Api";
import { createTable, tables, type TableShape } from "@/Libs/Pos";

export const GET = staffRoute(tables);

export const POST = staffRoute(async (request) => {
  const body = await request.json();
  return createTable(String(body?.name ?? "").trim(), {
    seats: Number.isFinite(Number(body?.seats)) ? Number(body.seats) : undefined,
    shape: body?.shape === "square" ? ("square" as TableShape) : undefined,
  }, body?.kind === "llevar" ? "llevar" : "mesa");
});
