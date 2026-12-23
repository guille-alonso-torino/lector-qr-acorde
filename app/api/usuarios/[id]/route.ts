import { exigirApi } from "@/lib/auth-servidor";
import { ErrorValidacion } from "@/lib/errores";
import { actualizarUsuario } from "@/lib/usuarios";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const sesion = await exigirApi("usuarios.gestionar");
  if (sesion instanceof Response) return sesion;

  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "Usuario inválido" }, { status: 400 });

  const body = await request.json().catch(() => ({}));
  const cambios = {
    nombre: body?.nombre,
    rol: body?.rol,
    activo: body?.activo,
    clave: body?.clave,
  };

  // Sobre uno mismo sólo se puede corregir el nombre: nadie se cambia el rol ni se deja afuera.
  if (id === sesion.id && (cambios.rol !== undefined || cambios.activo !== undefined || cambios.clave !== undefined)) {
    return Response.json(
      { error: "No podés cambiar tu propio rol ni desactivarte. Tu clave se cambia desde Mi cuenta." },
      { status: 400 },
    );
  }

  try {
    await actualizarUsuario(id, cambios, sesion);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorValidacion) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "No se pudo actualizar el usuario." }, { status: 500 });
  }
}
