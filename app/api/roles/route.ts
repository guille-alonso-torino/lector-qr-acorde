import { exigirApi } from "@/lib/auth-servidor";
import { ErrorValidacion } from "@/lib/errores";
import { crearRol } from "@/lib/roles";

/** Crea un rol. Solo administradores. */
export async function POST(request: Request) {
  const sesion = await exigirApi("admin");
  if (sesion instanceof Response) return sesion;

  const body = await request.json().catch(() => ({}));
  try {
    return Response.json({ clave: await crearRol({ nombre: body?.nombre, permisos: body?.permisos }) });
  } catch (e) {
    if (e instanceof ErrorValidacion) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "No se pudo crear el rol." }, { status: 500 });
  }
}
