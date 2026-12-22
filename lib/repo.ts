import "server-only";
import { randomBytes } from "node:crypto";
import { query } from "./db";
import { MAX_POR_LOTE } from "./config";
import { ErrorValidacion } from "./errores";

export { ErrorValidacion };

export type Entrada = { id: number; token: string };
export type LoteConEntradas = {
  id: number;
  cliente: string;
  creadoEn: string;
  entradas: Entrada[];
};

function normalizar(nombre: string) {
  return nombre.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Token aleatorio de 128 bits: imposible de adivinar o fabricar. */
function nuevoToken() {
  return randomBytes(16).toString("base64url");
}

export async function crearLote(nombreCliente: string, cantidad: number): Promise<LoteConEntradas> {
  const nombre = nombreCliente.trim().replace(/\s+/g, " ");
  if (!nombre) throw new ErrorValidacion("Indicá el cliente.");
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_POR_LOTE) {
    throw new ErrorValidacion(`La cantidad debe ser entre 1 y ${MAX_POR_LOTE}.`);
  }

  const [cliente] = await query<{ id: number }>(
    `INSERT INTO clientes (nombre, nombre_norm) VALUES ($1, $2)
     ON CONFLICT (nombre_norm) DO UPDATE SET nombre = clientes.nombre
     RETURNING id`,
    [nombre, normalizar(nombre)],
  );

  const tokens = Array.from({ length: cantidad }, nuevoToken);
  // Una sola sentencia: el lote y sus entradas se crean juntos o no se crea nada.
  const filas = await query<{ lote_id: number }>(
    `WITH lote AS (
       INSERT INTO lotes (cliente_id, cantidad) VALUES ($1, $2) RETURNING id
     )
     INSERT INTO entradas (token, lote_id)
     SELECT t, lote.id FROM lote, unnest($3::text[]) AS t
     RETURNING lote_id`,
    [cliente.id, cantidad, tokens],
  );

  const lote = await obtenerLote(filas[0].lote_id);
  if (!lote) throw new Error("No se pudo crear el lote.");
  return lote;
}

export async function obtenerLote(id: number): Promise<LoteConEntradas | null> {
  const [lote] = await query<{ id: number; cliente: string; creado_en: Date | string }>(
    `SELECT l.id, c.nombre AS cliente, l.creado_en
     FROM lotes l JOIN clientes c ON c.id = l.cliente_id WHERE l.id = $1`,
    [id],
  );
  if (!lote) return null;
  const entradas = await query<Entrada>(
    `SELECT id, token FROM entradas WHERE lote_id = $1 ORDER BY id`,
    [id],
  );
  return {
    id: lote.id,
    cliente: lote.cliente,
    creadoEn: new Date(lote.creado_en).toISOString(),
    entradas,
  };
}

export type ResultadoValidacion =
  | { estado: "valida"; numero: number; cliente: string }
  | { estado: "usada"; numero: number; cliente: string; usadaEn: string }
  | { estado: "invalida" };

export async function validarEntrada(token: string): Promise<ResultadoValidacion> {
  const limpio = token.trim();
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(limpio)) return { estado: "invalida" };

  // Marca como usada de forma atómica: si dos lectores la escanean a la vez, sólo uno gana.
  const [ok] = await query<{ id: number; cliente: string }>(
    `UPDATE entradas e SET usada_en = now()
     FROM lotes l JOIN clientes c ON c.id = l.cliente_id
     WHERE e.token = $1 AND e.usada_en IS NULL AND l.id = e.lote_id
     RETURNING e.id, c.nombre AS cliente`,
    [limpio],
  );
  if (ok) return { estado: "valida", numero: ok.id, cliente: ok.cliente };

  const [usada] = await query<{ id: number; cliente: string; usada_en: Date | string }>(
    `SELECT e.id, c.nombre AS cliente, e.usada_en
     FROM entradas e JOIN lotes l ON l.id = e.lote_id JOIN clientes c ON c.id = l.cliente_id
     WHERE e.token = $1`,
    [limpio],
  );
  if (usada) {
    return {
      estado: "usada",
      numero: usada.id,
      cliente: usada.cliente,
      usadaEn: new Date(usada.usada_en).toISOString(),
    };
  }
  return { estado: "invalida" };
}

export async function listarClientes(): Promise<string[]> {
  const filas = await query<{ nombre: string }>(`SELECT nombre FROM clientes ORDER BY nombre`);
  return filas.map((f) => f.nombre);
}

export type Resumen = {
  totales: { emitidas: number; usadas: number };
  clientes: { nombre: string; emitidas: number; usadas: number; lotes: number }[];
  lotes: { id: number; cliente: string; creadoEn: string; cantidad: number; usadas: number }[];
};

/** Solo los totales, para la pantalla de inicio. */
export async function totalesEntradas(): Promise<Resumen["totales"]> {
  const [t] = await query<{ emitidas: string; usadas: string }>(
    `SELECT count(*) AS emitidas, count(usada_en) AS usadas FROM entradas`,
  );
  return { emitidas: Number(t.emitidas), usadas: Number(t.usadas) };
}

export async function obtenerResumen(): Promise<Resumen> {
  const [totales] = await query<{ emitidas: string; usadas: string }>(
    `SELECT count(*) AS emitidas, count(usada_en) AS usadas FROM entradas`,
  );
  const clientes = await query<{ nombre: string; emitidas: string; usadas: string; lotes: string }>(
    `SELECT c.nombre, count(e.id) AS emitidas, count(e.usada_en) AS usadas,
            count(DISTINCT l.id) AS lotes
     FROM clientes c
     JOIN lotes l ON l.cliente_id = c.id
     JOIN entradas e ON e.lote_id = l.id
     GROUP BY c.id, c.nombre
     ORDER BY c.nombre`,
  );
  const lotes = await query<{
    id: number;
    cliente: string;
    creado_en: Date | string;
    cantidad: number;
    usadas: string;
  }>(
    `SELECT l.id, c.nombre AS cliente, l.creado_en, l.cantidad, count(e.usada_en) AS usadas
     FROM lotes l
     JOIN clientes c ON c.id = l.cliente_id
     LEFT JOIN entradas e ON e.lote_id = l.id
     GROUP BY l.id, c.nombre
     ORDER BY l.id DESC
     LIMIT 200`,
  );
  return {
    totales: { emitidas: Number(totales.emitidas), usadas: Number(totales.usadas) },
    clientes: clientes.map((c) => ({
      nombre: c.nombre,
      emitidas: Number(c.emitidas),
      usadas: Number(c.usadas),
      lotes: Number(c.lotes),
    })),
    lotes: lotes.map((l) => ({
      id: l.id,
      cliente: l.cliente,
      creadoEn: new Date(l.creado_en).toISOString(),
      cantidad: Number(l.cantidad),
      usadas: Number(l.usadas),
    })),
  };
}
