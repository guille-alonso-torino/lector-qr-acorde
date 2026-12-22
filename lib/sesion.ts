// Cookie de sesión firmada (sin estado). La usan el proxy y el servidor.
import { createHmac, timingSafeEqual } from "node:crypto";
import { DURACION_SESION_SEG, SECRETO_SESION } from "./config";
import { esRol, type Rol } from "./permisos";

/** `version` cambia cuando se cambia la clave del usuario: invalida las sesiones anteriores. */
export type DatosToken = { uid: number; rol: Rol; version: number };

function firmar(datos: string): string {
  return createHmac("sha256", SECRETO_SESION).update(datos).digest("base64url");
}

export function crearToken(d: DatosToken): string {
  const vence = Math.floor(Date.now() / 1000) + DURACION_SESION_SEG;
  const payload = Buffer.from(JSON.stringify({ u: d.uid, r: d.rol, v: d.version, e: vence })).toString("base64url");
  return `${payload}.${firmar(payload)}`;
}

/** Devuelve los datos si la firma es válida y no venció. No consulta la base. */
export function leerToken(valor: string | undefined): DatosToken | null {
  if (!valor) return null;
  const [payload, firma, ...resto] = valor.split(".");
  if (!payload || !firma || resto.length) return null;

  const esperada = Buffer.from(firmar(payload));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;

  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!Number.isInteger(d.u) || !Number.isInteger(d.v) || !esRol(d.r)) return null;
    if (typeof d.e !== "number" || d.e < Date.now() / 1000) return null;
    return { uid: d.u, rol: d.r, version: d.v };
  } catch {
    return null;
  }
}

export const OPCIONES_COOKIE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: DURACION_SESION_SEG,
} as const;
