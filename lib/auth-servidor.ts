import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SESION } from "./config";
import { inicioDeRol, puede, type Modulo, type Rol } from "./permisos";
import { crearToken, leerToken, OPCIONES_COOKIE } from "./sesion";
import { obtenerUsuarioSesion, type UsuarioSesion } from "./usuarios";

export type Sesion = { id: number; usuario: string; nombre: string; rol: Rol };

/**
 * Sesión verificada contra la base: el usuario tiene que existir, estar activo y conservar
 * el rol y la versión con los que se firmó la cookie. Si el administrador lo desactiva, le
 * cambia el rol o la clave, la sesión deja de valer en el acto.
 */
export const sesionActual = cache(async (): Promise<Sesion | null> => {
  const token = leerToken((await cookies()).get(COOKIE_SESION)?.value);
  if (!token) return null;
  const u = await obtenerUsuarioSesion(token.uid);
  if (!u || !u.activo || u.rol !== token.rol || u.version !== token.version) return null;
  return { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol };
});

/** Para páginas: redirige si no hay sesión o si el rol no tiene acceso al módulo. */
export async function exigirPagina(modulo?: Modulo): Promise<Sesion> {
  const sesion = await sesionActual();
  if (!sesion) redirect("/login");
  if (modulo && !puede(sesion.rol, modulo)) redirect(inicioDeRol(sesion.rol));
  return sesion;
}

/** Para Route Handlers: devuelve la sesión, o la respuesta 401/403 que hay que retornar. */
export async function exigirApi(modulo?: Modulo): Promise<Sesion | Response> {
  const sesion = await sesionActual();
  if (!sesion) return Response.json({ error: "No autorizado" }, { status: 401 });
  if (modulo && !puede(sesion.rol, modulo)) {
    return Response.json({ error: "No tenés permiso para esta acción." }, { status: 403 });
  }
  return sesion;
}

/** Deja iniciada la sesión del usuario (sólo en Route Handlers). */
export async function iniciarSesion(u: UsuarioSesion): Promise<void> {
  const token = crearToken({ uid: u.id, rol: u.rol, version: u.version });
  (await cookies()).set(COOKIE_SESION, token, OPCIONES_COOKIE);
}

export async function cerrarSesion(): Promise<void> {
  (await cookies()).delete(COOKIE_SESION);
}
