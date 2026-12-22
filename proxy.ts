import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION } from "@/lib/config";
import { inicioDeRol, rutaPermitida } from "@/lib/permisos";
import { leerToken } from "@/lib/sesion";

const RUTAS_PUBLICAS = [
  "/login",
  "/api/login",
  "/configurar",
  "/api/configurar",
  // Formulario público de preinscripción
  "/inscripcion",
  "/inscripcion/formulario",
  "/inscripcion/gracias",
  "/api/inscripcion",
  "/api/inscripcion/anterior",
];

// Primer filtro, sin consultar la base: firma de la cookie y permisos del rol.
// Cada página y cada API vuelven a verificar la sesión contra la base.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (RUTAS_PUBLICAS.includes(pathname)) return NextResponse.next();

  const esApi = pathname.startsWith("/api/");
  const token = leerToken(request.cookies.get(COOKIE_SESION)?.value);

  if (!token) {
    return esApi
      ? NextResponse.json({ error: "No autorizado" }, { status: 401 })
      : NextResponse.redirect(new URL("/login", request.url));
  }

  if (!rutaPermitida(token.rol, pathname)) {
    return esApi
      ? NextResponse.json({ error: "No tenés permiso para esta acción." }, { status: 403 })
      : NextResponse.redirect(new URL(inicioDeRol(token.rol), request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Todo pasa por la verificación excepto los archivos estáticos de Next y los recursos públicos.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png|logo-blanco.png|publico/).*)"],
};
