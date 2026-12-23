import "server-only";
import { query } from "./db";
import { hashClave, verificarClave } from "./claves";
import { ErrorValidacion } from "./errores";
import { limpiarPermisos, ROL_ADMIN, type Permiso } from "./permisos";

export type Usuario = {
  id: number;
  usuario: string;
  nombre: string;
  /** Clave del rol y su nombre para mostrar. */
  rol: string;
  rolNombre: string;
  activo: boolean;
  creadoEn: string;
};

/** Lo mínimo para firmar una sesión. */
export type UsuarioSesion = { id: number; usuario: string; nombre: string; rol: string; activo: boolean; version: number };
/** El usuario con lo que su rol le permite hoy, leído de la base. */
export type UsuarioConAcceso = UsuarioSesion & { rolNombre: string; permisos: Permiso[] };
/** Quién hace el cambio: solo un administrador puede tocar a otro administrador o dar ese rol. */
export type Actor = { esAdmin: boolean };

type FilaUsuario = {
  id: number;
  usuario: string;
  nombre: string;
  rol: string;
  activo: boolean;
  sesion_version: number;
  clave_hash: string;
  creado_en: Date | string;
};

const LARGO_MIN_CLAVE = 8;

function normalizarUsuario(valor: unknown): string {
  const usuario = String(valor ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) {
    throw new ErrorValidacion("El usuario debe tener entre 3 y 30 caracteres: letras, números, punto o guion.");
  }
  return usuario;
}

function validarNombre(valor: unknown): string {
  const nombre = String(valor ?? "").trim().replace(/\s+/g, " ");
  if (!nombre || nombre.length > 80) throw new ErrorValidacion("Indicá el nombre (hasta 80 caracteres).");
  return nombre;
}

function validarClave(valor: unknown): string {
  if (typeof valor !== "string" || valor.length < LARGO_MIN_CLAVE || valor.length > 200) {
    throw new ErrorValidacion(`La clave debe tener al menos ${LARGO_MIN_CLAVE} caracteres.`);
  }
  return valor;
}

async function validarRol(valor: unknown, actor: Actor): Promise<string> {
  if (typeof valor !== "string" || !valor) throw new ErrorValidacion("Elegí un rol.");
  const [rol] = await query<{ clave: string }>(`SELECT clave FROM roles WHERE clave = $1`, [valor]);
  if (!rol) throw new ErrorValidacion("Ese rol ya no existe.");
  if (rol.clave === ROL_ADMIN && !actor.esAdmin) throw new ErrorValidacion("Solo un administrador puede dar el rol de administrador.");
  return rol.clave;
}

function aSesion(f: FilaUsuario): UsuarioSesion {
  return { id: f.id, usuario: f.usuario, nombre: f.nombre, rol: f.rol, activo: f.activo, version: f.sesion_version };
}

export async function hayUsuarios(): Promise<boolean> {
  const [fila] = await query<{ hay: boolean }>(`SELECT EXISTS (SELECT 1 FROM usuarios) AS hay`);
  return Boolean(fila.hay);
}

export async function obtenerUsuarioSesion(id: number): Promise<UsuarioConAcceso | null> {
  const [fila] = await query<FilaUsuario & { rol_nombre: string; permisos: unknown }>(
    `SELECT u.*, r.nombre AS rol_nombre, r.permisos
       FROM usuarios u JOIN roles r ON r.clave = u.rol
      WHERE u.id = $1`,
    [id],
  );
  return fila ? { ...aSesion(fila), rolNombre: fila.rol_nombre, permisos: limpiarPermisos(fila.permisos) } : null;
}

export async function listarUsuarios(): Promise<Usuario[]> {
  const filas = await query<FilaUsuario & { rol_nombre: string }>(
    `SELECT u.*, r.nombre AS rol_nombre
       FROM usuarios u JOIN roles r ON r.clave = u.rol
      ORDER BY u.activo DESC, u.nombre`,
  );
  return filas.map((f) => ({
    id: f.id,
    usuario: f.usuario,
    nombre: f.nombre,
    rol: f.rol,
    rolNombre: f.rol_nombre,
    activo: f.activo,
    creadoEn: new Date(f.creado_en).toISOString(),
  }));
}

type DatosNuevo = { usuario: unknown; nombre: unknown; clave: unknown; rol: unknown };

export async function crearUsuario(datos: DatosNuevo, actor: Actor): Promise<UsuarioSesion> {
  const usuario = normalizarUsuario(datos.usuario);
  const nombre = validarNombre(datos.nombre);
  const rol = await validarRol(datos.rol, actor);
  const hash = await hashClave(validarClave(datos.clave));

  const [fila] = await query<FilaUsuario>(
    `INSERT INTO usuarios (usuario, nombre, clave_hash, rol) VALUES ($1, $2, $3, $4)
     ON CONFLICT (usuario) DO NOTHING RETURNING *`,
    [usuario, nombre, hash, rol],
  );
  if (!fila) throw new ErrorValidacion(`Ya existe el usuario "${usuario}".`);
  return aSesion(fila);
}

/** Crea el administrador inicial sólo si la tabla está vacía (una sola sentencia, sin carreras). */
export async function crearPrimerAdministrador(datos: Omit<DatosNuevo, "rol">): Promise<UsuarioSesion | null> {
  const usuario = normalizarUsuario(datos.usuario);
  const nombre = validarNombre(datos.nombre);
  const hash = await hashClave(validarClave(datos.clave));

  const [fila] = await query<FilaUsuario>(
    `INSERT INTO usuarios (usuario, nombre, clave_hash, rol)
     SELECT $1, $2, $3, '${ROL_ADMIN}' WHERE NOT EXISTS (SELECT 1 FROM usuarios)
     RETURNING *`,
    [usuario, nombre, hash],
  );
  return fila ? aSesion(fila) : null;
}

let hashFalso: Promise<string> | undefined;

/** Devuelve el usuario si las credenciales son correctas y está activo. */
export async function verificarCredenciales(usuario: unknown, clave: unknown): Promise<UsuarioSesion | null> {
  if (typeof usuario !== "string" || typeof clave !== "string" || clave.length > 200) return null;
  const [fila] = await query<FilaUsuario>(`SELECT * FROM usuarios WHERE usuario = $1`, [
    usuario.trim().toLowerCase(),
  ]);
  // Si el usuario no existe igual se calcula un hash, para no delatarlo por el tiempo de respuesta.
  hashFalso ??= hashClave("clave-inexistente");
  const coincide = await verificarClave(clave, fila?.clave_hash ?? (await hashFalso));
  if (!fila || !coincide || !fila.activo) return null;
  return aSesion(fila);
}

type Cambios = { nombre?: unknown; rol?: unknown; activo?: unknown; clave?: unknown };

/** Edición desde la pantalla de usuarios. Cambiar la clave cierra las sesiones abiertas de ese usuario. */
export async function actualizarUsuario(id: number, cambios: Cambios, actor: Actor): Promise<void> {
  const [actual] = await query<{ rol: string }>(`SELECT rol FROM usuarios WHERE id = $1`, [id]);
  if (!actual) throw new ErrorValidacion("El usuario no existe.");
  if (actual.rol === ROL_ADMIN && !actor.esAdmin) {
    throw new ErrorValidacion("Solo un administrador puede modificar a otro administrador.");
  }
  const nombre = cambios.nombre === undefined ? null : validarNombre(cambios.nombre);
  const rol = cambios.rol === undefined ? null : await validarRol(cambios.rol, actor);
  if (cambios.activo !== undefined && typeof cambios.activo !== "boolean") {
    throw new ErrorValidacion("Estado inválido.");
  }
  const activo = cambios.activo === undefined ? null : cambios.activo;
  const hash = cambios.clave === undefined ? null : await hashClave(validarClave(cambios.clave));

  // La última condición impide que el sistema se quede sin ningún administrador activo.
  const filas = await query<{ id: number }>(
    `UPDATE usuarios u SET
       nombre = COALESCE($2::text, nombre),
       rol = COALESCE($3::text, rol),
       activo = COALESCE($4::boolean, activo),
       clave_hash = COALESCE($5::text, clave_hash),
       sesion_version = sesion_version + CASE WHEN $5::text IS NULL THEN 0 ELSE 1 END
     WHERE u.id = $1
       AND (
         NOT (u.rol = 'administrador' AND u.activo)
         OR (COALESCE($3::text, u.rol) = 'administrador' AND COALESCE($4::boolean, u.activo))
         OR EXISTS (SELECT 1 FROM usuarios o WHERE o.id <> u.id AND o.rol = 'administrador' AND o.activo)
       )
     RETURNING u.id`,
    [id, nombre, rol, activo, hash],
  );
  if (filas.length) return;

  const [existe] = await query<{ id: number }>(`SELECT id FROM usuarios WHERE id = $1`, [id]);
  if (!existe) throw new ErrorValidacion("El usuario no existe.");
  throw new ErrorValidacion("Tiene que quedar al menos un administrador activo.");
}

/** Cambio de la propia clave. Devuelve el usuario con la nueva versión de sesión. */
export async function cambiarClavePropia(id: number, actual: unknown, nueva: unknown): Promise<UsuarioSesion> {
  const [fila] = await query<FilaUsuario>(`SELECT * FROM usuarios WHERE id = $1 AND activo`, [id]);
  if (!fila || typeof actual !== "string" || !(await verificarClave(actual, fila.clave_hash))) {
    throw new ErrorValidacion("La clave actual no es correcta.");
  }
  const hash = await hashClave(validarClave(nueva));
  const [actualizada] = await query<FilaUsuario>(
    `UPDATE usuarios SET clave_hash = $2, sesion_version = sesion_version + 1 WHERE id = $1 RETURNING *`,
    [id, hash],
  );
  return aSesion(actualizada);
}
