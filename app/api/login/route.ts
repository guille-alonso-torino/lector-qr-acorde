import { iniciarSesion } from "@/lib/auth-servidor";
import { inicioDeRol } from "@/lib/permisos";
import { verificarCredenciales } from "@/lib/usuarios";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  try {
    const usuario = await verificarCredenciales(body?.usuario, body?.clave);
    if (!usuario) {
      // Pequeña demora para frenar intentos por fuerza bruta.
      await new Promise((r) => setTimeout(r, 800));
      return Response.json({ error: "Usuario o clave incorrectos" }, { status: 401 });
    }
    await iniciarSesion(usuario);
    return Response.json({ ok: true, inicio: inicioDeRol(usuario.rol) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "No se pudo iniciar sesión." }, { status: 500 });
  }
}
