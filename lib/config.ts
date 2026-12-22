// Clave de instalación: sólo sirve para crear el primer administrador, mientras no exista
// ningún usuario. Después deja de tener efecto. Se puede cambiar con APP_PASSWORD.
export const CLAVE_INSTALACION = process.env.APP_PASSWORD || "Acordeyb2025*";

// Secreto para firmar la cookie de sesión. Si no se define SESSION_SECRET se deriva de la
// conexión a la base (que ya es secreta). Sin ninguna de las dos, sólo desarrollo local.
export const SECRETO_SESION =
  process.env.SESSION_SECRET ||
  (process.env.DATABASE_URL ? `db|${process.env.DATABASE_URL}` : "solo-desarrollo-local");

export const COOKIE_SESION = "acorde_sesion";
export const DURACION_SESION_SEG = 60 * 60 * 24 * 7; // 7 días

export const MAX_POR_LOTE = 70;
