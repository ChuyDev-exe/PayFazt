import { cookies, headers } from "next/headers";
import { isStaff, SESSION_COOKIE } from "./Auth";
import { markSeen, PosError, tableByToken, type Table } from "./Pos.ts";

type Context = { params: Promise<{ id?: string }> };

export async function respond(handler: () => unknown) {
  try {
    const result = await handler();
    return result instanceof Response ? result : Response.json(result);
  } catch (error) {
    if (error instanceof PosError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof SyntaxError) return Response.json({ error: "JSON inválido" }, { status: 400 });
    console.error(error);
    return Response.json({ error: "Error interno" }, { status: 500 });
  }
}

/** Ruta del ESP32: el token identifica a la mesa. */
export function deviceRoute(handler: (table: Table, request: Request, context: Context) => unknown) {
  return async (request: Request, context: Context) => {
    const token = (await headers()).get("authorization")?.replace(/^Bearer /, "") ?? "";
    return respond(async () => {
      const table = await tableByToken(token);
      await markSeen(table.id);
      return handler(table, request, context);
    });
  };
}

/** Ruta del personal: usa la sesión de /api/login. */
export function staffRoute(handler: (request: Request, context: Context) => unknown) {
  return async (request: Request, context: Context) => {
    const session = (await cookies()).get(SESSION_COOKIE)?.value;
    return respond(() => {
      if (!isStaff(session)) throw new PosError(401, "Inicia sesión");
      return handler(request, context);
    });
  };
}
