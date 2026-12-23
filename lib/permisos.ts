// Pantallas, acciones y permisos. Se usa en servidor y navegador: no importar nada con secretos.
//
// Un permiso es "pantalla.accion". Qué permisos tiene cada rol se guarda en la base
// (tabla roles) y lo edita el administrador desde Usuarios → Roles y permisos.

/** Clave del rol fijo que puede todo. No se edita ni se borra. */
export const ROL_ADMIN = "administrador";

/**
 * Catálogo de lo que se puede habilitar por rol. `ver` es entrar a la pantalla; el resto
 * son acciones dentro de ella. Para sumar una pantalla o una acción, se agrega acá y se
 * exige con `exigirPagina` / `exigirApi` donde corresponda.
 */
export const PANTALLAS = [
  {
    id: "alumnos",
    titulo: "Alumnos",
    ver: "Ver el listado y las fichas",
    acciones: [
      { id: "editar", texto: "Corregir datos y resolver casos a revisar" },
      { id: "descargar", texto: "Descargar el listado" },
      { id: "importar", texto: "Importar alumnos desde un archivo" },
    ],
  },
  {
    id: "entradas",
    titulo: "Entradas QR · Resumen",
    ver: "Ver el resumen y volver a descargar entradas",
    acciones: [{ id: "descargar", texto: "Descargar el listado" }],
  },
  { id: "generar", titulo: "Entradas QR · Generar", ver: "Generar entradas", acciones: [] },
  { id: "leer", titulo: "Entradas QR · Leer", ver: "Leer y validar entradas en la puerta", acciones: [] },
  {
    id: "usuarios",
    titulo: "Usuarios",
    ver: "Ver el listado",
    acciones: [
      { id: "gestionar", texto: "Crear usuarios, cambiar rol y clave, activar y desactivar" },
      { id: "descargar", texto: "Descargar el listado" },
    ],
  },
] as const;

type Pantalla = (typeof PANTALLAS)[number];
export type Permiso = {
  [P in Pantalla as P["id"]]: `${P["id"]}.ver` | `${P["id"]}.${P["acciones"][number]["id"]}`;
}[Pantalla["id"]];

/** Lo que hace falta saber de un usuario para decidir qué puede hacer. */
export type Acceso = { esAdmin: boolean; permisos: readonly string[] };

const TODOS: readonly string[] = PANTALLAS.flatMap((p) => [`${p.id}.ver`, ...p.acciones.map((a) => `${p.id}.${a.id}`)]);

export function puede(acceso: Acceso, permiso: Permiso): boolean {
  return acceso.esAdmin || acceso.permisos.includes(permiso);
}

/**
 * Deja solo permisos que existen, sin repetir. Una acción sin el "ver" de su pantalla
 * no tiene sentido, así que se descarta.
 */
export function limpiarPermisos(valor: unknown): Permiso[] {
  const pedidos = new Set(Array.isArray(valor) ? valor.filter((v): v is string => typeof v === "string") : []);
  return TODOS.filter((p) => pedidos.has(p) && pedidos.has(`${p.split(".")[0]}.ver`)) as Permiso[];
}

/** Pantallas del módulo de entradas QR. */
export const MENU_ENTRADAS: { href: string; texto: string; permiso: Permiso }[] = [
  { href: "/entradas", texto: "Resumen", permiso: "entradas.ver" },
  { href: "/generar", texto: "Generar", permiso: "generar.ver" },
  { href: "/leer", texto: "Leer", permiso: "leer.ver" },
];

export type EnlaceMenu = { href: string; texto: string; rutas: string[] };

/** Menú principal para un usuario: solo lo que puede abrir. `rutas` deja la entrada resaltada. */
export function menuPara(acceso: Acceso): EnlaceMenu[] {
  const menu: EnlaceMenu[] = [{ href: "/", texto: "Inicio", rutas: [] }];
  if (puede(acceso, "alumnos.ver")) menu.push({ href: "/alumnos", texto: "Alumnos", rutas: ["/alumnos"] });
  const entradas = MENU_ENTRADAS.filter((m) => puede(acceso, m.permiso));
  if (entradas.length) menu.push({ href: entradas[0].href, texto: "Entradas QR", rutas: MENU_ENTRADAS.map((m) => m.href) });
  if (puede(acceso, "usuarios.ver")) menu.push({ href: "/usuarios", texto: "Usuarios", rutas: ["/usuarios"] });
  return menu;
}

/** ¿La ruta actual está dentro de alguna de estas secciones? */
export function dentroDe(pathname: string, rutas: string[]): boolean {
  return rutas.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

/** Resumen en una línea de lo que puede hacer un rol, para mostrar junto a su nombre. */
export function resumenAcceso(acceso: Acceso): string {
  if (acceso.esAdmin) return "Ve todo y gestiona usuarios, roles y permisos";
  const pantallas = PANTALLAS.filter((p) => acceso.permisos.includes(`${p.id}.ver`)).map((p) => p.titulo);
  return pantallas.length ? pantallas.join(", ") : "Sin pantallas asignadas";
}
