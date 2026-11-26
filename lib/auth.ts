import { COOKIE_SESION, CLAVE_ACCESO, SECRETO_SESION } from "./config";

const encoder = new TextEncoder();

function toBase64Url(buf: ArrayBuffer): string {
  return Buffer.from(buf).toString("base64url");
}

/** Valor esperado de la cookie: HMAC del secreto. Cambiar la clave invalida todas las sesiones. */
export async function valorSesion(): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(SECRETO_SESION),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firma = await crypto.subtle.sign("HMAC", key, encoder.encode("acorde-sesion-v1"));
  return toBase64Url(firma);
}

function igualesSeguro(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function cookieValida(valor: string | undefined): Promise<boolean> {
  if (!valor) return false;
  return igualesSeguro(valor, await valorSesion());
}

export function claveCorrecta(clave: unknown): boolean {
  return typeof clave === "string" && igualesSeguro(clave, CLAVE_ACCESO);
}

/** Para Route Handlers: devuelve una respuesta 401 si no hay sesión, o null si está autenticado. */
export async function exigirSesion(request: Request): Promise<Response | null> {
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_SESION}=`))
    ?.slice(COOKIE_SESION.length + 1);
  if (await cookieValida(cookie ? decodeURIComponent(cookie) : undefined)) return null;
  return Response.json({ error: "No autorizado" }, { status: 401 });
}
