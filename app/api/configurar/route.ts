import { timingSafeEqual } from "node:crypto";
import { iniciarSesion } from "@/lib/auth-servidor";
import { CLAVE_INSTALACION } from "@/lib/config";
import { ErrorValidacion } from "@/lib/errores";
import { crearPrimerAdministrador, hayUsuarios } from "@/lib/usuarios";

function claveInstalacionCorrecta(valor: unknown): boolean {
  if (typeof valor !== "string") return false;
  const a = Buffer.from(valor);
  const b = Buffer.from(CLAVE_INSTALACION);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Ruta pública, pero sólo funciona mientras no exista ningún usuario.
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  try {
    if (await hayUsuarios()) {
      return Response.json({ error: "La instalación ya fue completada." }, { status: 409 });
    }
    if (!claveInstalacionCorrecta(body?.claveInstalacion)) {
      await new Promise((r) => setTimeout(r, 800));
      return Response.json({ error: "La clave actual no es correcta." }, { status: 401 });
    }
    const admin = await crearPrimerAdministrador({
      usuario: body?.usuario,
      nombre: body?.nombre,
      clave: body?.clave,
    });
    if (!admin) return Response.json({ error: "La instalación ya fue completada." }, { status: 409 });
    await iniciarSesion(admin);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorValidacion) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "No se pudo crear el administrador." }, { status: 500 });
  }
}
