import { NextResponse, type NextRequest } from "next/server";
import { isStaff, SESSION_COOKIE } from "./Libs/Auth";

export function proxy(request: NextRequest) {
  // Solo lecturas: desviar un formulario rompe su respuesta, y cada acción ya valida la sesión.
  if (request.method === "GET" && !isStaff(request.cookies.get(SESSION_COOKIE)?.value))
    return NextResponse.redirect(new URL("/login", request.url), 303);
}

export const config = {
  // Cada ruta de /api valida su propio acceso (Libs/Api.ts).
  matcher: "/((?!login$|api/|_next/static|_next/image|favicon.ico).*)",
};
