import "server-only";

type Fila = Record<string, unknown>;
type Ejecutor = (sql: string, params?: unknown[]) => Promise<Fila[]>;

const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS clientes (
     id SERIAL PRIMARY KEY,
     nombre TEXT NOT NULL,
     nombre_norm TEXT NOT NULL UNIQUE,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS lotes (
     id SERIAL PRIMARY KEY,
     cliente_id INTEGER NOT NULL REFERENCES clientes(id),
     cantidad INTEGER NOT NULL,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS entradas (
     id SERIAL PRIMARY KEY,
     token TEXT NOT NULL UNIQUE,
     lote_id INTEGER NOT NULL REFERENCES lotes(id),
     usada_en TIMESTAMPTZ,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS entradas_lote_idx ON entradas(lote_id)`,
  `CREATE TABLE IF NOT EXISTS usuarios (
     id SERIAL PRIMARY KEY,
     usuario TEXT NOT NULL UNIQUE,
     nombre TEXT NOT NULL,
     clave_hash TEXT NOT NULL,
     rol TEXT NOT NULL CHECK (rol IN ('administrador', 'secretario', 'asistente')),
     activo BOOLEAN NOT NULL DEFAULT true,
     sesion_version INTEGER NOT NULL DEFAULT 1,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
];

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
