import { exigirApi } from "@/lib/auth-servidor";
import { hoyArgentina, respuestaXlsx } from "@/lib/planillas";
import { listarUsuarios } from "@/lib/usuarios";

/** Descarga en Excel el listado de usuarios (sin claves: no se guardan en forma legible). */
export async function GET() {
  const sesion = await exigirApi("usuarios.descargar");
  if (sesion instanceof Response) return sesion;
  try {
    const usuarios = await listarUsuarios();
    return await respuestaXlsx(`usuarios-${hoyArgentina()}.xlsx`, [
      {
        nombre: "Usuarios",
        columnas: ["Nombre", "Usuario", "Rol", "Estado", "Creado"],
        filas: usuarios.map((u) => [u.nombre, u.usuario, u.rolNombre, u.activo ? "Activo" : "Inactivo", new Date(u.creadoEn)]),
      },
    ]);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "No se pudo preparar la descarga." }, { status: 500 });
  }
}
