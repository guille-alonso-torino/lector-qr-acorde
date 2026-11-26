// Clave única de acceso. Se puede sobrescribir con la variable de entorno APP_PASSWORD
// (recomendado si el repositorio es público).
export const CLAVE_ACCESO = process.env.APP_PASSWORD || "Acordeyb2025*";

// Secreto para firmar la cookie de sesión. Si no se define, se deriva de la clave.
export const SECRETO_SESION = process.env.SESSION_SECRET || `sesion|${CLAVE_ACCESO}`;

export const COOKIE_SESION = "acorde_sesion";
export const DURACION_SESION_SEG = 60 * 60 * 24 * 7; // 7 días

export const MAX_POR_LOTE = 70;
