import "server-only";

// Búsquedas de texto sin distinguir tildes ni mayúsculas, igual en SQL y en JS.

export const SIN_TILDES_SQL = (expr: string) => `translate(lower(${expr}), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')`;

export const sinTildes = (s: string) =>
  s.toLowerCase().replace(/[áéíóúüñ]/g, (c) => "aeiouun"["áéíóúüñ".indexOf(c)]);

/**
 * Convierte lo que se escribió en el buscador en patrones LIKE, uno por palabra.
 * Se usan con: NOT EXISTS (SELECT 1 FROM unnest($n::text[]) AS p WHERE <texto> NOT LIKE p)
 */
export function patronesBusqueda(busqueda: string | undefined | null): string[] {
  return sinTildes(busqueda ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
    .map((p) => `%${p.replace(/[\\%_]/g, "\\$&")}%`);
}

/** Zona horaria con la que se interpretan las fechas que elige el usuario. */
export const ZONA_HORARIA = "America/Argentina/Buenos_Aires";
