import "server-only";
import { ESQUEMA } from "./esquema.mjs";

type Fila = Record<string, unknown>;
type Ejecutor = (sql: string, params?: unknown[]) => Promise<Fila[]>;

const g = globalThis as unknown as { __dbListo?: Promise<Ejecutor> };

async function crearEjecutor(): Promise<Ejecutor> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    return (q, p = []) => sql.query(q, p) as Promise<Fila[]>;
  }
  if (process.env.VERCEL) {
    throw new Error("Falta la variable DATABASE_URL (conectá Neon desde Storage en Vercel).");
  }
  // Desarrollo local sin Neon: Postgres embebido persistido en ./.data
  // (PGLITE_DIR permite usar otra carpeta, por ejemplo para pruebas).
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  const { dirname } = await import("node:path");
  const carpeta = process.env.PGLITE_DIR || "./.data/pglite";
  mkdirSync(dirname(carpeta), { recursive: true });
  const db = new PGlite(carpeta);
  return async (q, p = []) => (await db.query<Fila>(q, p)).rows;
}

async function inicializar(): Promise<Ejecutor> {
  const ejecutar = await crearEjecutor();
  for (const stmt of ESQUEMA) {
    try {
      await ejecutar(stmt);
    } catch (e) {
      // Dos arranques en frío simultáneos pueden competir creando tablas: reintentar una vez.
      await new Promise((r) => setTimeout(r, 300));
      try {
        await ejecutar(stmt);
      } catch {
        throw e;
      }
    }
  }
  return ejecutar;
}

export async function query<T = Fila>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (!g.__dbListo) {
    g.__dbListo = inicializar().catch((e) => {
      g.__dbListo = undefined;
      throw e;
    });
  }
  const ejecutar = await g.__dbListo;
  return (await ejecutar(sql, params)) as T[];
}
