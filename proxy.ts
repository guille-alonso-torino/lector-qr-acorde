import { NextResponse, type NextRequest } from "next/server";
import { cookieValida } from "@/lib/auth";
import { COOKIE_SESION } from "@/lib/config";

const RUTAS_PUBLICAS = ["/login", "/api/login"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (RUTAS_PUBLICAS.includes(pathname)) return NextResponse.next();

  const autenticado = await cookieValida(request.cookies.get(COOKIE_SESION)?.value);
  if (autenticado) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const url = new URL("/login", request.url);
  return NextResponse.redirect(url);
}

export const config = {
  // Todo pasa por la verificación excepto los archivos estáticos de Next y los recursos públicos.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png|logo-blanco.png).*)"],
};
