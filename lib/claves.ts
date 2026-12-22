import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const LARGO = 64;

function derivar(clave: string, sal: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(clave, sal, LARGO, (error, resultado) => (error ? reject(error) : resolve(resultado))),
  );
}

/** Nunca se guarda la clave: sólo este hash (scrypt + sal aleatoria por usuario). */
export async function hashClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const derivada = await derivar(clave, sal);
  return `scrypt$${sal.toString("base64url")}$${derivada.toString("base64url")}`;
}

export async function verificarClave(clave: string, hash: string): Promise<boolean> {
  const [algoritmo, sal, esperado] = hash.split("$");
  if (algoritmo !== "scrypt" || !sal || !esperado) return false;
  const derivada = await derivar(clave, Buffer.from(sal, "base64url"));
  const guardada = Buffer.from(esperado, "base64url");
  return guardada.length === derivada.length && timingSafeEqual(guardada, derivada);
}
