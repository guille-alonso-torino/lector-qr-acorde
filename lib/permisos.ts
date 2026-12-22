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

export const MENU: { href: string; texto: string; modulo: Modulo }[] = [
  { href: "/", texto: "Resumen", modulo: "qr" },
  { href: "/generar", texto: "Generar", modulo: "qr" },
  { href: "/leer", texto: "Leer", modulo: "qr" },
  { href: "/alumnos", texto: "Alumnos", modulo: "alumnos" },
  { href: "/usuarios", texto: "Usuarios", modulo: "usuarios" },
];

/** Primera pantalla a la que tiene acceso el rol. */
export function inicioDeRol(rol: Rol): string {
  return MENU.find((m) => puede(rol, m.modulo))?.href ?? "/cuenta";
}

// Ruta → módulo requerido. "sesion" = cualquier usuario con sesión.
const RUTAS: { ruta: string; exacta?: boolean; requiere: Modulo | "sesion" }[] = [
  { ruta: "/", exacta: true, requiere: "qr" },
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
