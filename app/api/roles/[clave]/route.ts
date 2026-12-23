import { exigirApi } from "@/lib/auth-servidor";
import { ErrorValidacion } from "@/lib/errores";
import { actualizarRol, eliminarRol } from "@/lib/roles";

type Contexto = { params: Promise<{ clave: string }> };

function error(e: unknown) {
  if (e instanceof ErrorValidacion) return Response.json({ error: e.message }, { status: 400 });
  console.error(e);
  return Response.json({ error: "No se pudo guardar el cambio." }, { status: 500 });
}

/** Cambia el nombre o los permisos de un rol. Solo administradores. */
export async function PATCH(request: Request, ctx: Contexto) {
  const sesion = await exigirApi("admin");
  if (sesion instanceof Response) return sesion;
  const body = await request.json().catch(() => ({}));
  try {
    await actualizarRol((await ctx.params).clave, { nombre: body?.nombre, permisos: body?.permisos });
    return Response.json({ ok: true });
  } catch (e) {
    return error(e);
  }
}

/** Borra un rol sin usuarios. Solo administradores. */
export async function DELETE(_request: Request, ctx: Contexto) {
  const sesion = await exigirApi("admin");
  if (sesion instanceof Response) return sesion;
  try {
    await eliminarRol((await ctx.params).clave);
    return Response.json({ ok: true });
  } catch (e) {
    return error(e);
  }
}
