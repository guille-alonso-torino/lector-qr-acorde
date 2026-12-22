// Roles y permisos. Se usa en servidor, proxy y navegador: no importar nada con secretos.

export const ROLES = ["administrador", "secretario", "asistente"] as const;
export type Rol = (typeof ROLES)[number];

export type Modulo = "qr" | "alumnos" | "usuarios";

/** Qué módulos ve cada rol. Para dar o quitar acceso, alcanza con tocar esta tabla. */
export const MODULOS_POR_ROL: Record<Rol, Modulo[]> = {
  administrador: ["qr", "alumnos", "usuarios"],
  secretario: ["alumnos"],
  asistente: ["qr"],
};

export const ETIQUETA_ROL: Record<Rol, string> = {
  administrador: "Administrador",
  secretario: "Secretario",
  asistente: "Asistente",
};

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === "string" && (ROLES as readonly string[]).includes(valor);
}

export function puede(rol: Rol, modulo: Modulo): boolean {
  return MODULOS_POR_ROL[rol].includes(modulo);
}

/**
 * Menú principal. `modulo: null` = lo ve cualquier usuario con sesión.
 * `rutas` son las secciones que dejan la entrada resaltada.
 */
export const MENU: { href: string; texto: string; modulo: Modulo | null; rutas: string[] }[] = [
  { href: "/", texto: "Inicio", modulo: null, rutas: [] },
  { href: "/alumnos", texto: "Alumnos", modulo: "alumnos", rutas: ["/alumnos"] },
  { href: "/entradas", texto: "Entradas QR", modulo: "qr", rutas: ["/entradas", "/generar", "/leer"] },
  { href: "/usuarios", texto: "Usuarios", modulo: "usuarios", rutas: ["/usuarios"] },
];

/** Pantallas del módulo de entradas QR. */
export const MENU_ENTRADAS: { href: string; texto: string }[] = [
  { href: "/entradas", texto: "Resumen" },
  { href: "/generar", texto: "Generar" },
  { href: "/leer", texto: "Leer" },
];

/** ¿La ruta actual está dentro de alguna de estas secciones? */
export function dentroDe(pathname: string, rutas: string[]): boolean {
  return rutas.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

/** Pantalla a la que va cada usuario al entrar: el inicio muestra solo lo que su rol permite. */
export function inicioDeRol(rol: Rol): string {
  return MODULOS_POR_ROL[rol].length ? "/" : "/cuenta";
}

// Ruta → módulo requerido. "sesion" = cualquier usuario con sesión.
const RUTAS: { ruta: string; exacta?: boolean; requiere: Modulo | "sesion" }[] = [
  { ruta: "/", exacta: true, requiere: "sesion" },
  { ruta: "/entradas", requiere: "qr" },
  { ruta: "/generar", requiere: "qr" },
  { ruta: "/leer", requiere: "qr" },
  { ruta: "/api/lotes", requiere: "qr" },
  { ruta: "/api/validar", requiere: "qr" },
  { ruta: "/alumnos", requiere: "alumnos" },
  { ruta: "/api/alumnos", requiere: "alumnos" },
  { ruta: "/usuarios", requiere: "usuarios" },
  { ruta: "/api/usuarios", requiere: "usuarios" },
  { ruta: "/cuenta", requiere: "sesion" },
  { ruta: "/api/cuenta", requiere: "sesion" },
  { ruta: "/api/logout", requiere: "sesion" },
];

/** Las rutas que no están en la tabla quedan sólo para el administrador (denegar por defecto). */
export function rutaPermitida(rol: Rol, pathname: string): boolean {
  const regla = RUTAS.find((r) =>
    r.exacta ? pathname === r.ruta : pathname === r.ruta || pathname.startsWith(r.ruta + "/"),
  );
  if (!regla) return rol === "administrador";
  return regla.requiere === "sesion" || puede(rol, regla.requiere);
}
