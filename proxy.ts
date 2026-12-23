import { NextResponse, type NextRequest } from "next/server";
import { isStaff, SESSION_COOKIE } from "./Libs/Auth";

export function proxy(request: NextRequest) {
  // Solo lecturas: desviar un formulario rompe su respuesta, y cada acción ya valida la sesión.
  if (request.method !== "GET" || isStaff(request.cookies.get(SESSION_COOKIE)?.value)) return;
  // Quien no ha iniciado sesión ve en la raíz la presentación de QRico.
  if (request.nextUrl.pathname === "/") return NextResponse.rewrite(new URL("/conoce", request.url));
  return NextResponse.redirect(new URL("/login", request.url), 303);
}

export const config = {
  // Cada ruta de /api valida su propio acceso (Libs/Api.ts).
  // Públicos: /pedido/<liga> (el cliente para llevar sigue su pedido), la presentación, sus páginas y sus imágenes, el logo (public/brand/),
  // y /demo con el firmware en WebAssembly (public/demo/).
  matcher: "/((?!login$|conoce$|proceso$|quienes-somos$|demo$|demo/|pedido/|landing/|brand/|icon.svg|api/|_next/static|_next/image).*)",
};
