import { exigirApi } from "@/lib/auth-servidor";
import { ErrorValidacion } from "@/lib/errores";
import { crearUsuario } from "@/lib/usuarios";

export async function POST(request: Request) {
  const sesion = await exigirApi("usuarios.gestionar");
  if (sesion instanceof Response) return sesion;

  const body = await request.json().catch(() => ({}));
  try {
    const nuevo = await crearUsuario({
      usuario: body?.usuario,
      nombre: body?.nombre,
      clave: body?.clave,
      rol: body?.rol,
    }, sesion);
    return Response.json({ id: nuevo.id });
  } catch (e) {
    if (e instanceof ErrorValidacion) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "No se pudo crear el usuario." }, { status: 500 });
  }
}
