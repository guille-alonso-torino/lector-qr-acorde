import "server-only";
import { randomBytes } from "node:crypto";
import { query } from "./db";
import { ErrorValidacion } from "./errores";
import { clave as claveTexto, limpiar } from "./normalizar.mjs";
import { limpiarPermisos, ROL_ADMIN, type Permiso } from "./permisos";

export type Rol = {
  clave: string;
  nombre: string;
  permisos: Permiso[];
  esAdmin: boolean;
  /** Cuántos usuarios tienen este rol (activos o no). */
  usuarios: number;
};

function validarNombre(valor: unknown): string {
  const nombre = limpiar(typeof valor === "string" ? valor : "");
  if (!nombre) throw new ErrorValidacion("Poné un nombre para el rol.");
  if (nombre.length > 40) throw new ErrorValidacion("El nombre del rol puede tener hasta 40 caracteres.");
  return nombre;
}

function esDuplicado(e: unknown): boolean {
  return /roles_nombre_idx|duplicate key|unique/i.test(e instanceof Error ? e.message : String(e));
}

/** Todos los roles: primero el administrador y después el resto por nombre. */
export async function listarRoles(): Promise<Rol[]> {
  const filas = await query<{ clave: string; nombre: string; permisos: unknown; usuarios: number }>(
    `SELECT r.clave, r.nombre, r.permisos,
            (SELECT COUNT(*) FROM usuarios u WHERE u.rol = r.clave)::int AS usuarios
       FROM roles r
      ORDER BY (r.clave = $1) DESC, lower(r.nombre)`,
    [ROL_ADMIN],
  );
  return filas.map((f) => ({
    clave: f.clave,
    nombre: f.nombre,
    permisos: limpiarPermisos(f.permisos),
    esAdmin: f.clave === ROL_ADMIN,
    usuarios: f.usuarios,
  }));
}

export async function crearRol(datos: { nombre?: unknown; permisos?: unknown }): Promise<string> {
  const nombre = validarNombre(datos.nombre);
  const permisos = JSON.stringify(limpiarPermisos(datos.permisos));
  // La clave identifica al rol para siempre (va en la sesión); el nombre se puede cambiar después.
  const base = claveTexto(nombre).replace(/ /g, "-").slice(0, 40) || "rol";
  for (const clave of [base, `${base}-${randomBytes(3).toString("hex")}`]) {
    try {
      const [fila] = await query<{ clave: string }>(
        `INSERT INTO roles (clave, nombre, permisos) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (clave) DO NOTHING RETURNING clave`,
        [clave, nombre, permisos],
      );
      if (fila) return fila.clave;
    } catch (e) {
      if (esDuplicado(e)) throw new ErrorValidacion(`Ya existe un rol llamado "${nombre}".`);
      throw e;
    }
  }
  throw new Error("No se pudo crear el rol.");
}

/** Cambia el nombre o los permisos. Rige al instante para quienes tienen el rol. */
export async function actualizarRol(clave: string, cambios: { nombre?: unknown; permisos?: unknown }): Promise<void> {
  if (clave === ROL_ADMIN) throw new ErrorValidacion("El rol Administrador no se puede modificar: siempre puede todo.");
  const nombre = cambios.nombre === undefined ? null : validarNombre(cambios.nombre);
  const permisos = cambios.permisos === undefined ? null : JSON.stringify(limpiarPermisos(cambios.permisos));
  try {
    const filas = await query(
      `UPDATE roles SET nombre = COALESCE($2::text, nombre), permisos = COALESCE($3::jsonb, permisos)
        WHERE clave = $1 RETURNING clave`,
      [clave, nombre, permisos],
    );
    if (!filas.length) throw new ErrorValidacion("Ese rol ya no existe.");
  } catch (e) {
    if (!(e instanceof ErrorValidacion) && esDuplicado(e)) throw new ErrorValidacion(`Ya existe un rol llamado "${nombre}".`);
    throw e;
  }
}

/** Solo se puede borrar un rol que no tenga usuarios. */
export async function eliminarRol(clave: string): Promise<void> {
  if (clave === ROL_ADMIN) throw new ErrorValidacion("El rol Administrador no se puede borrar.");
  const filas = await query(
    `DELETE FROM roles r
      WHERE r.clave = $1 AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.rol = r.clave)
      RETURNING r.clave`,
    [clave],
  );
  if (filas.length) return;
  const [rol] = await query<{ usuarios: number }>(
    `SELECT (SELECT COUNT(*) FROM usuarios u WHERE u.rol = r.clave)::int AS usuarios FROM roles r WHERE r.clave = $1`,
    [clave],
  );
  if (!rol) throw new ErrorValidacion("Ese rol ya no existe.");
  throw new ErrorValidacion(
    `Hay ${rol.usuarios} ${rol.usuarios === 1 ? "usuario" : "usuarios"} con este rol. Pasalos a otro rol antes de borrarlo.`,
  );
}
