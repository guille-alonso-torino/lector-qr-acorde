import "server-only";
import { randomBytes } from "node:crypto";
import { query } from "./db";
import { MAX_POR_LOTE } from "./config";
import { ErrorValidacion } from "./errores";
import { patronesBusqueda, SIN_TILDES_SQL, ZONA_HORARIA } from "./sql";

export { ErrorValidacion };

// Entradas QR. Cada lote es de un cliente, que puede ser:
//   - una familia de ACORDE: clientes.responsable_id apunta al responsable cargado, y el
//     nombre que se muestra es siempre el actual del responsable;
//   - un invitado: alguien que no está en la base, con el nombre que se escribió.

export type TipoCliente = "acorde" | "invitado";
export type Entrada = { id: number; token: string };
export type LoteConEntradas = {
  id: number;
  cliente: string;
  tipo: TipoCliente;
  creadoEn: string;
  entradas: Entrada[];
};

/** A nombre de quién se generan las entradas. */
export type Destino = { responsableId: number } | { invitado: string };

/** Nombre a mostrar de un cliente `c` unido (LEFT JOIN) con su responsable `r`. */
const NOMBRE_CLIENTE = `COALESCE(NULLIF(btrim(r.nombre || ' ' || r.apellido), ''), c.nombre)`;
const CON_RESPONSABLE = `LEFT JOIN responsables r ON r.id = c.responsable_id`;
const tipoDe = (acorde: boolean): TipoCliente => (acorde ? "acorde" : "invitado");

function normalizar(nombre: string) {
  return nombre.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Token aleatorio de 128 bits: imposible de adivinar o fabricar. */
function nuevoToken() {
  return randomBytes(16).toString("base64url");
}

/** Devuelve el id del cliente al que se le cargan las entradas, creándolo si hace falta. */
async function clienteDe(destino: Destino): Promise<number> {
  if ("responsableId" in destino) {
    if (!Number.isInteger(destino.responsableId) || destino.responsableId < 1) {
      throw new ErrorValidacion("Elegí la familia de la lista.");
    }
    // nombre_norm empieza con un espacio: ningún invitado puede tener esa forma (sus nombres se recortan).
    const [cliente] = await query<{ id: number }>(
      `INSERT INTO clientes (nombre, nombre_norm, responsable_id)
       SELECT btrim(r.nombre || ' ' || r.apellido), ' responsable ' || r.id, r.id
         FROM responsables r WHERE r.id = $1
       ON CONFLICT (nombre_norm) DO UPDATE SET nombre = EXCLUDED.nombre
       RETURNING id`,
      [destino.responsableId],
    );
    if (!cliente) throw new ErrorValidacion("Esa familia ya no está en la base. Buscala de nuevo.");
    return cliente.id;
  }

  const nombre = String(destino.invitado ?? "").trim().replace(/\s+/g, " ");
  if (!nombre) throw new ErrorValidacion("Indicá el nombre del invitado.");
  if (nombre.length > 80) throw new ErrorValidacion("El nombre puede tener hasta 80 caracteres.");
  const [cliente] = await query<{ id: number }>(
    `INSERT INTO clientes (nombre, nombre_norm) VALUES ($1, $2)
     ON CONFLICT (nombre_norm) DO UPDATE SET nombre = clientes.nombre
     RETURNING id`,
    [nombre, normalizar(nombre)],
  );
  return cliente.id;
}

export async function crearLote(destino: Destino, cantidad: number): Promise<LoteConEntradas> {
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_POR_LOTE) {
    throw new ErrorValidacion(`La cantidad debe ser entre 1 y ${MAX_POR_LOTE}.`);
  }
  const clienteId = await clienteDe(destino);

  const tokens = Array.from({ length: cantidad }, nuevoToken);
  // Una sola sentencia: el lote y sus entradas se crean juntos o no se crea nada.
  const filas = await query<{ lote_id: number }>(
    `WITH lote AS (
       INSERT INTO lotes (cliente_id, cantidad) VALUES ($1, $2) RETURNING id
     )
     INSERT INTO entradas (token, lote_id)
     SELECT t, lote.id FROM lote, unnest($3::text[]) AS t
     RETURNING lote_id`,
    [clienteId, cantidad, tokens],
  );

  const lote = await obtenerLote(filas[0].lote_id);
  if (!lote) throw new Error("No se pudo crear el lote.");
  return lote;
}

export async function obtenerLote(id: number): Promise<LoteConEntradas | null> {
  const [lote] = await query<{ id: number; cliente: string; acorde: boolean; creado_en: Date | string }>(
    `SELECT l.id, ${NOMBRE_CLIENTE} AS cliente, (c.responsable_id IS NOT NULL) AS acorde, l.creado_en
       FROM lotes l JOIN clientes c ON c.id = l.cliente_id ${CON_RESPONSABLE}
      WHERE l.id = $1`,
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
    tipo: tipoDe(lote.acorde),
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
    `WITH marcada AS (
       UPDATE entradas SET usada_en = now() WHERE token = $1 AND usada_en IS NULL RETURNING id, lote_id
     )
     SELECT m.id, ${NOMBRE_CLIENTE} AS cliente
       FROM marcada m JOIN lotes l ON l.id = m.lote_id JOIN clientes c ON c.id = l.cliente_id ${CON_RESPONSABLE}`,
    [limpio],
  );
  if (ok) return { estado: "valida", numero: ok.id, cliente: ok.cliente };

  const [usada] = await query<{ id: number; cliente: string; usada_en: Date | string }>(
    `SELECT e.id, ${NOMBRE_CLIENTE} AS cliente, e.usada_en
     FROM entradas e JOIN lotes l ON l.id = e.lote_id JOIN clientes c ON c.id = l.cliente_id ${CON_RESPONSABLE}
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

// ------------------------------------------------------------ elegir cliente

export type Familia = { id: number; nombre: string; alumnos: string[] };
const MAX_FAMILIAS = 12;

/**
 * Familias de ACORDE cuyo responsable o alguno de sus alumnos coincide con lo escrito.
 * Devuelve solo nombres: quien genera entradas no necesita teléfonos ni emails.
 */
export async function buscarFamilias(busqueda: string): Promise<{ familias: Familia[]; hayMas: boolean }> {
  const patrones = patronesBusqueda(busqueda);
  if (!patrones.length || busqueda.trim().length < 2) return { familias: [], hayMas: false };
  const alumnos = `(SELECT string_agg(a.nombre || ' ' || a.apellido, ' ') FROM alumnos a WHERE a.responsable_id = r.id)`;
  const texto = SIN_TILDES_SQL(`r.nombre || ' ' || r.apellido || ' ' || COALESCE(${alumnos}, '')`);
  const filas = await query<{ id: number; nombre: string; alumnos: string[] }>(
    `SELECT r.id, btrim(r.nombre || ' ' || r.apellido) AS nombre,
            COALESCE((SELECT json_agg(a.nombre || ' ' || a.apellido ORDER BY a.nombre, a.id)
                        FROM alumnos a WHERE a.responsable_id = r.id), '[]'::json) AS alumnos
       FROM responsables r
      WHERE NOT EXISTS (SELECT 1 FROM unnest($1::text[]) AS p WHERE ${texto} NOT LIKE p)
      ORDER BY ${SIN_TILDES_SQL("r.apellido")}, ${SIN_TILDES_SQL("r.nombre")}, r.id
      LIMIT $2::int`,
    [patrones, MAX_FAMILIAS + 1],
  );
  return { familias: filas.slice(0, MAX_FAMILIAS), hayMas: filas.length > MAX_FAMILIAS };
}

/** Nombres de invitados ya usados, para sugerirlos al escribir. */
export async function listarInvitados(): Promise<string[]> {
  const filas = await query<{ nombre: string }>(
    `SELECT nombre FROM clientes WHERE responsable_id IS NULL ORDER BY nombre`,
  );
  return filas.map((f) => f.nombre);
}

// ------------------------------------------------------------------- resumen

export type FiltroEntradas = {
  /** Texto en el nombre del cliente o de los alumnos de la familia. */
  busqueda?: string;
  tipo?: TipoCliente | null;
  /** Fecha de generación del lote, AAAA-MM-DD, inclusive. */
  desde?: string | null;
  hasta?: string | null;
};

export type ResumenCliente = { nombre: string; tipo: TipoCliente; alumnos: string[]; emitidas: number; usadas: number; lotes: number };
export type ResumenLote = { id: number; cliente: string; tipo: TipoCliente; creadoEn: string; cantidad: number; usadas: number };
export type Resumen = {
  totales: { emitidas: number; usadas: number };
  clientes: ResumenCliente[];
  lotes: ResumenLote[];
  /** Cuántos lotes cumplen el filtro (en `lotes` puede venir solo una parte). */
  totalLotes: number;
};
export type EntradaDetalle = {
  numero: number;
  lote: number;
  cliente: string;
  tipo: TipoCliente;
  generadaEn: string;
  usadaEn: string | null;
};

const fecha = (v: string | null | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/**
 * Arma el filtro a partir de los parámetros de la URL (?q=&tipo=&desde=&hasta=).
 * Lo usan el resumen y la descarga, así lo que se baja es lo mismo que se ve.
 */
export function leerFiltroEntradas(parametro: (nombre: string) => string): Required<FiltroEntradas> {
  const tipo = parametro("tipo");
  return {
    busqueda: parametro("q").trim().slice(0, 80),
    tipo: tipo === "acorde" || tipo === "invitado" ? tipo : null,
    desde: fecha(parametro("desde")),
    hasta: fecha(parametro("hasta")),
  };
}

/** El filtro como parámetros de URL, para armar enlaces. */
export function parametrosDeFiltro(filtro: FiltroEntradas): URLSearchParams {
  const q = new URLSearchParams();
  if (filtro.busqueda) q.set("q", filtro.busqueda);
  if (filtro.tipo) q.set("tipo", filtro.tipo);
  if (filtro.desde) q.set("desde", filtro.desde);
  if (filtro.hasta) q.set("hasta", filtro.hasta);
  return q;
}

/** Lotes que cumplen el filtro, como CTE `base` con parámetros $1 a $4. */
function lotesFiltrados(filtro: FiltroEntradas) {
  const alumnos = `(SELECT string_agg(a.nombre || ' ' || a.apellido, ' ') FROM alumnos a WHERE a.responsable_id = c.responsable_id)`;
  const texto = SIN_TILDES_SQL(`${NOMBRE_CLIENTE} || ' ' || COALESCE(${alumnos}, '')`);
  const dia = `(l.creado_en AT TIME ZONE '${ZONA_HORARIA}')::date`;
  return {
    cte: `WITH base AS (
       SELECT l.id, l.creado_en, l.cantidad, c.id AS cliente_id, c.responsable_id,
              ${NOMBRE_CLIENTE} AS cliente, (c.responsable_id IS NOT NULL) AS acorde
         FROM lotes l JOIN clientes c ON c.id = l.cliente_id ${CON_RESPONSABLE}
        WHERE NOT EXISTS (SELECT 1 FROM unnest($1::text[]) AS p WHERE ${texto} NOT LIKE p)
          AND ($2::text IS NULL OR (c.responsable_id IS NOT NULL) = ($2::text = 'acorde'))
          AND ($3::date IS NULL OR ${dia} >= $3::date)
          AND ($4::date IS NULL OR ${dia} <= $4::date)
     )`,
    params: [patronesBusqueda(filtro.busqueda), filtro.tipo ?? null, fecha(filtro.desde), fecha(filtro.hasta)] as unknown[],
  };
}

/** Solo los totales, para la pantalla de inicio. */
export async function totalesEntradas(): Promise<Resumen["totales"]> {
  const [t] = await query<{ emitidas: string; usadas: string }>(
    `SELECT count(*) AS emitidas, count(usada_en) AS usadas FROM entradas`,
  );
  return { emitidas: Number(t.emitidas), usadas: Number(t.usadas) };
}

/** Resumen de las entradas que cumplen el filtro. `maxLotes` limita la lista de lotes (null = todos). */
export async function obtenerResumen(filtro: FiltroEntradas = {}, maxLotes: number | null = 200): Promise<Resumen> {
  const { cte, params } = lotesFiltrados(filtro);
  const [[totales], clientes, lotes] = await Promise.all([
    query<{ emitidas: number; usadas: number; lotes: number }>(
      `${cte}
       SELECT count(e.id)::int AS emitidas, count(e.usada_en)::int AS usadas, count(DISTINCT b.id)::int AS lotes
         FROM base b LEFT JOIN entradas e ON e.lote_id = b.id`,
      params,
    ),
    query<{ nombre: string; acorde: boolean; alumnos: string[]; emitidas: number; usadas: number; lotes: number }>(
      `${cte}
       SELECT b.cliente AS nombre, b.acorde,
              COALESCE((SELECT json_agg(a.nombre || ' ' || a.apellido ORDER BY a.nombre, a.id)
                          FROM alumnos a WHERE a.responsable_id = b.responsable_id), '[]'::json) AS alumnos,
              count(e.id)::int AS emitidas, count(e.usada_en)::int AS usadas, count(DISTINCT b.id)::int AS lotes
         FROM base b LEFT JOIN entradas e ON e.lote_id = b.id
        GROUP BY b.cliente_id, b.responsable_id, b.cliente, b.acorde
        ORDER BY ${SIN_TILDES_SQL("b.cliente")}, b.cliente_id`,
      params,
    ),
    query<{ id: number; cliente: string; acorde: boolean; creado_en: Date | string; cantidad: number; usadas: number }>(
      `${cte}
       SELECT b.id, b.cliente, b.acorde, b.creado_en, b.cantidad, count(e.usada_en)::int AS usadas
         FROM base b LEFT JOIN entradas e ON e.lote_id = b.id
        GROUP BY b.id, b.cliente, b.acorde, b.creado_en, b.cantidad
        ORDER BY b.id DESC
        LIMIT $5::int`,
      [...params, maxLotes],
    ),
  ]);
  return {
    totales: { emitidas: totales.emitidas, usadas: totales.usadas },
    totalLotes: totales.lotes,
    clientes: clientes.map((c) => ({
      nombre: c.nombre,
      tipo: tipoDe(c.acorde),
      alumnos: c.alumnos,
      emitidas: c.emitidas,
      usadas: c.usadas,
      lotes: c.lotes,
    })),
    lotes: lotes.map((l) => ({
      id: l.id,
      cliente: l.cliente,
      tipo: tipoDe(l.acorde),
      creadoEn: new Date(l.creado_en).toISOString(),
      cantidad: Number(l.cantidad),
      usadas: l.usadas,
    })),
  };
}

/** Una fila por entrada de los lotes que cumplen el filtro: para la descarga. */
export async function listarEntradas(filtro: FiltroEntradas = {}): Promise<EntradaDetalle[]> {
  const { cte, params } = lotesFiltrados(filtro);
  const filas = await query<{ id: number; lote: number; cliente: string; acorde: boolean; creado_en: Date | string; usada_en: Date | string | null }>(
    `${cte}
     SELECT e.id, b.id AS lote, b.cliente, b.acorde, e.creado_en, e.usada_en
       FROM base b JOIN entradas e ON e.lote_id = b.id
      ORDER BY e.id`,
    params,
  );
  return filas.map((f) => ({
    numero: f.id,
    lote: f.lote,
    cliente: f.cliente,
    tipo: tipoDe(f.acorde),
    generadaEn: new Date(f.creado_en).toISOString(),
    usadaEn: f.usada_en ? new Date(f.usada_en).toISOString() : null,
  }));
}
