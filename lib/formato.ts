// Se usa también en el navegador: no importar nada de config.ts (contiene la clave).
const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

export function fechaHora(iso: string) {
  return new Date(iso).toLocaleString("es-AR", {
    timeZone: ZONA_HORARIA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
