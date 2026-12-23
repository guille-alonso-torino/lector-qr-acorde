import "server-only";
import { query } from "./db";
import { ErrorValidacion } from "./errores";
import { apellidosCompatibles, clave, compararNombres, limpiar, nombrePropio } from "./normalizar.mjs";
import { patronesBusqueda, SIN_TILDES_SQL } from "./sql";

export const ALUMNOS_POR_PAGINA = 50;

export type ClaseElegida = { disciplina: string; dia: string | null; horario: string | null };

export type InscripcionAlumno = {
  id: number;
  ciclo: number;
  tipo: "preinscripcion" | "inscripcion";
  edad: number | null;
  fecha: string;
  comentario: string | null;
  /** Nombre del alumno tal como se escribió en ese formulario. */
  nombreFormulario: string | null;
  /** Formulario público: si dijo que ya era miembro (renueva) o no (nuevo). NULL en lo migrado. */
  condicion: Condicion | null;
  /** Si renueva: true = sigue con las mismas disciplinas, false = eligió otras. */
  continua: boolean | null;
  clases: ClaseElegida[];
};

export type AlumnoListado = {
  id: number;
  nombre: string;
  apellido: string;
  celular: string | null;
  revisar: string | null;
  responsable: { id: number; nombre: string; apellido: string; telefono: string; email: string };
  inscripciones: InscripcionAlumno[];
};

/**
 * Por qué otro alumno aparece relacionado:
 *  - mismo_nombre: mismo nombre y apellido (con cualquier responsable)
 *  - nombre_parecido: mismo responsable y nombre casi igual
 *  - hermano: mismo responsable, nombre distinto
 */
export type Relacion = "mismo_nombre" | "nombre_parecido" | "hermano";
export type AlumnoRelacionado = AlumnoListado & { relacion: Relacion };

export type Condicion = "renueva" | "nuevo";
export type FiltroAlumnos = {
  busqueda?: string;
  ciclo?: number | null;
  condicion?: Condicion | null;
  soloRevisar?: boolean;
  pagina?: number;
};

/**
 * Arma el filtro a partir de los parámetros de la URL (?q=&ciclo=&condicion=&revisar=1).
 * Lo usan el listado y la descarga, así lo que se baja es lo mismo que se ve.
 */
export function leerFiltroAlumnos(parametro: (nombre: string) => string): Required<Omit<FiltroAlumnos, "pagina">> {
  const condicion = parametro("condicion");
  return {
    busqueda: parametro("q").trim().slice(0, 80),
    ciclo: /^\d{4}$/.test(parametro("ciclo")) ? Number(parametro("ciclo")) : null,
    condicion: condicion === "renueva" || condicion === "nuevo" ? condicion : null,
    soloRevisar: parametro("revisar") === "1",
  };
}

/** El filtro como parámetros de URL, para armar enlaces. */
export function parametrosDeFiltro(filtro: FiltroAlumnos): URLSearchParams {
  const q = new URLSearchParams();
  if (filtro.busqueda) q.set("q", filtro.busqueda);
  if (filtro.ciclo) q.set("ciclo", String(filtro.ciclo));
  if (filtro.condicion) q.set("condicion", filtro.condicion);
  if (filtro.soloRevisar) q.set("revisar", "1");
  return q;
}

/** Carga alumnos con su responsable e inscripciones, en el orden de los ids pedidos. */
async function cargarAlumnos(ids: number[]): Promise<AlumnoListado[]> {
  if (!ids.length) return [];
  const [filas, detalle] = await Promise.all([
    query<{
      id: number;
      nombre: string;
      apellido: string;
      celular: string | null;
      revisar: string | null;
      responsable_id: number;
      resp_nombre: string;
      resp_apellido: string;
      telefono: string;
      email: string;
    }>(
      `SELECT a.id, a.nombre, a.apellido, a.celular, a.revisar, a.responsable_id,
              r.nombre AS resp_nombre, r.apellido AS resp_apellido, r.telefono, r.email
         FROM alumnos a
         JOIN responsables r ON r.id = a.responsable_id
        WHERE a.id = ANY($1::int[])`,
      [ids],
    ),
    query<{
      alumno_id: number;
      id: number;
      ciclo: number;
      tipo: "preinscripcion" | "inscripcion";
      edad: number | null;
      fecha: Date | string;
      comentario: string | null;
      orig_nombre: string | null;
      orig_apellido: string | null;
      condicion: Condicion | null;
      continua: boolean | null;
      disciplina: string | null;
      dia: string | null;
      horario: string | null;
    }>(
      `SELECT i.alumno_id, i.id, i.ciclo, i.tipo, i.edad, i.fecha, i.comentario,
              i.original->>'nombre' AS orig_nombre, i.original->>'apellido' AS orig_apellido,
              i.condicion, i.continua,
              c.disciplina, c.dia, c.horario
         FROM inscripciones i
         LEFT JOIN inscripcion_clases c ON c.inscripcion_id = i.id
        WHERE i.alumno_id = ANY($1::int[])
        ORDER BY i.fecha DESC, i.id, c.id`,
      [ids],
    ),
  ]);

  const porAlumno = new Map<number, InscripcionAlumno[]>();
  const porId = new Map<number, InscripcionAlumno>();
  for (const d of detalle) {
    let ins = porId.get(d.id);
    if (!ins) {
      const nombreFormulario = limpiar(`${d.orig_nombre ?? ""} ${d.orig_apellido ?? ""}`) || null;
      ins = {
        id: d.id,
        ciclo: d.ciclo,
        tipo: d.tipo,
        edad: d.edad,
        fecha: new Date(d.fecha).toISOString(),
        comentario: d.comentario,
        nombreFormulario,
        condicion: d.condicion,
        continua: d.continua,
        clases: [],
      };
      porId.set(d.id, ins);
      if (!porAlumno.has(d.alumno_id)) porAlumno.set(d.alumno_id, []);
      porAlumno.get(d.alumno_id)!.push(ins);
    }
    if (d.disciplina) ins.clases.push({ disciplina: d.disciplina, dia: d.dia, horario: d.horario });
  }

  const porIdAlumno = new Map(
    filas.map((f) => [
      f.id,
      {
        id: f.id,
        nombre: f.nombre,
        apellido: f.apellido,
        celular: f.celular,
        revisar: f.revisar,
        responsable: { id: f.responsable_id, nombre: f.resp_nombre, apellido: f.resp_apellido, telefono: f.telefono, email: f.email },
        inscripciones: porAlumno.get(f.id) ?? [],
      } satisfies AlumnoListado,
    ]),
  );
  return ids.map((id) => porIdAlumno.get(id)).filter((a) => a !== undefined);
}

/** Ids de los alumnos que cumplen el filtro, ordenados por apellido. Sin `limite`, todos. */
async function buscarIds(filtro: FiltroAlumnos, limite: number | null, desde = 0) {
  const texto = SIN_TILDES_SQL(
    `a.nombre || ' ' || a.apellido || ' ' || r.nombre || ' ' || r.apellido || ' ' || r.email || ' ' || r.telefono || ' ' || COALESCE(a.celular, '')`,
  );
  return query<{ id: number; total: number }>(
    `SELECT a.id, (COUNT(*) OVER ())::int AS total
       FROM alumnos a
       JOIN responsables r ON r.id = a.responsable_id
      WHERE NOT EXISTS (SELECT 1 FROM unnest($1::text[]) AS p WHERE ${texto} NOT LIKE p)
        AND (($2::int IS NULL AND $6::text IS NULL) OR EXISTS (
              SELECT 1 FROM inscripciones i
               WHERE i.alumno_id = a.id
                 AND ($2::int IS NULL OR i.ciclo = $2::int)
                 AND ($6::text IS NULL OR i.condicion = $6::text)))
        AND (NOT $3::boolean OR a.revisar IS NOT NULL)
      ORDER BY ${SIN_TILDES_SQL("a.apellido")}, ${SIN_TILDES_SQL("a.nombre")}, a.id
      LIMIT $4::int OFFSET $5::int`,
    [patronesBusqueda(filtro.busqueda), filtro.ciclo ?? null, !!filtro.soloRevisar, limite, desde, filtro.condicion ?? null],
  );
}

export async function listarAlumnos(filtro: FiltroAlumnos = {}) {
  const pagina = Math.max(1, Math.floor(filtro.pagina ?? 1));
  const filas = await buscarIds(filtro, ALUMNOS_POR_PAGINA, (pagina - 1) * ALUMNOS_POR_PAGINA);
  const alumnos = await cargarAlumnos(filas.map((f) => f.id));
  return { alumnos, total: filas[0]?.total ?? 0, pagina };
}

/** Todos los alumnos que cumplen el filtro, sin paginar: para la descarga. */
export async function listarAlumnosCompleto(filtro: FiltroAlumnos = {}): Promise<AlumnoListado[]> {
  const filas = await buscarIds(filtro, null);
  return cargarAlumnos(filas.map((f) => f.id));
}

export async function resumenAlumnos() {
  const [totales] = await query<{ alumnos: number; responsables: number; revisar: number }>(
    `SELECT (SELECT COUNT(*) FROM alumnos)::int AS alumnos,
            (SELECT COUNT(*) FROM responsables)::int AS responsables,
            (SELECT COUNT(*) FROM alumnos WHERE revisar IS NOT NULL)::int AS revisar`,
  );
  const ciclos = await query<{ ciclo: number }>(`SELECT DISTINCT ciclo FROM inscripciones ORDER BY ciclo DESC`);
  return { ...totales, ciclos: ciclos.map((c) => c.ciclo) };
}

/** Cuántos alumnos y formularios hay en cada ciclo, del más reciente al más viejo. */
export async function inscripcionesPorCiclo() {
  return query<{ ciclo: number; alumnos: number; preinscripciones: number; inscripciones: number; renuevan: number; nuevos: number }>(
    `SELECT ciclo,
            COUNT(DISTINCT alumno_id)::int AS alumnos,
            (COUNT(*) FILTER (WHERE tipo = 'preinscripcion'))::int AS preinscripciones,
            (COUNT(*) FILTER (WHERE tipo = 'inscripcion'))::int AS inscripciones,
            (COUNT(DISTINCT alumno_id) FILTER (WHERE condicion = 'renueva'))::int AS renuevan,
            (COUNT(DISTINCT alumno_id) FILTER (WHERE condicion = 'nuevo'))::int AS nuevos
       FROM inscripciones
      GROUP BY ciclo
      ORDER BY ciclo DESC`,
  );
}

/** Un alumno con los que podrían ser el mismo (duplicados) y el resto de su familia (hermanos). */
export async function obtenerFicha(id: number) {
  const [alumno] = await cargarAlumnos([id]);
  if (!alumno) return null;

  const nombre = SIN_TILDES_SQL("b.nombre") + " = " + SIN_TILDES_SQL("a.nombre");
  const apellido = SIN_TILDES_SQL("b.apellido") + " = " + SIN_TILDES_SQL("a.apellido");
  const filas = await query<{ id: number }>(
    `SELECT b.id
       FROM alumnos a
       JOIN alumnos b ON b.id <> a.id
                     AND (b.responsable_id = a.responsable_id OR (${nombre} AND ${apellido}))
      WHERE a.id = $1
      ORDER BY b.apellido, b.nombre, b.id`,
    [id],
  );
  const relacionados = (await cargarAlumnos(filas.map((f) => f.id))).map((otro): AlumnoRelacionado => {
    const mismoNombre = clave(otro.nombre) === clave(alumno.nombre) && clave(otro.apellido) === clave(alumno.apellido);
    const parecido = apellidosCompatibles(otro.apellido, alumno.apellido) && compararNombres(otro.nombre, alumno.nombre) !== null;
    return { ...otro, relacion: mismoNombre ? "mismo_nombre" : parecido ? "nombre_parecido" : "hermano" };
  });

  return {
    alumno,
    duplicados: relacionados.filter((r) => r.relacion !== "hermano"),
    hermanos: relacionados.filter((r) => r.relacion === "hermano"),
  };
}

// ----------------------------------------------------------------- cambios

function validarTexto(valor: unknown, campo: string) {
  const t = nombrePropio(typeof valor === "string" ? valor : "");
  if (!t) throw new ErrorValidacion(`Falta el ${campo}.`);
  if (t.length > 60) throw new ErrorValidacion(`El ${campo} es demasiado largo.`);
  return t;
}

export async function editarAlumno(id: number, datos: { nombre?: unknown; apellido?: unknown; celular?: unknown }) {
  const nombre = validarTexto(datos.nombre, "nombre");
  const apellido = validarTexto(datos.apellido, "apellido");
  const celular = String(datos.celular ?? "").replace(/\D/g, "");
  if (celular && (celular.length < 7 || celular.length > 15)) throw new ErrorValidacion("El celular no parece válido.");
  const filas = await query(
    `UPDATE alumnos SET nombre = $2, apellido = $3, celular = $4 WHERE id = $1 RETURNING id`,
    [id, nombre, apellido, celular || null],
  );
  if (!filas.length) throw new ErrorValidacion("El alumno no existe.");
}

/**
 * Quita la marca de revisión. Con `incluirDuplicados` la quita también de los
 * posibles duplicados de este alumno: decir "no son el mismo" vale para los dos.
 */
export async function quitarMarca(id: number, incluirDuplicados: boolean) {
  const ficha = await obtenerFicha(id);
  if (!ficha) throw new ErrorValidacion("El alumno no existe.");
  const ids = [id, ...(incluirDuplicados ? ficha.duplicados.filter((d) => d.revisar).map((d) => d.id) : [])];
  await query(`UPDATE alumnos SET revisar = NULL WHERE id = ANY($1::int[])`, [ids]);
}

/**
 * Une `otroId` dentro de `id`: sus inscripciones pasan a `id` y `otroId` se
 * elimina. Queda el nombre y el responsable de `id`. Es una sola sentencia,
 * así que no puede quedar a medias.
 */
export async function unirAlumnos(id: number, otroId: number) {
  if (id === otroId) throw new ErrorValidacion("No se puede unir un alumno consigo mismo.");
  const [res] = await query<{ unido: boolean; responsable_id: number | null }>(
    `WITH otro AS (
       SELECT o.id, o.responsable_id, o.celular
         FROM alumnos o
        WHERE o.id = $2 AND EXISTS (SELECT 1 FROM alumnos WHERE id = $1)
     ), movidas AS (
       UPDATE inscripciones SET alumno_id = $1 WHERE alumno_id IN (SELECT id FROM otro) RETURNING id
     ), destino AS (
       UPDATE alumnos
          SET revisar = NULL, celular = COALESCE(celular, (SELECT celular FROM otro))
        WHERE id = $1 AND EXISTS (SELECT 1 FROM otro)
        RETURNING id
     ), borrado AS (
       DELETE FROM alumnos WHERE id IN (SELECT id FROM otro) RETURNING responsable_id
     )
     SELECT EXISTS (SELECT 1 FROM destino) AS unido,
            (SELECT responsable_id FROM borrado) AS responsable_id,
            (SELECT COUNT(*) FROM movidas) AS movidas`,
    [id, otroId],
  );
  if (!res?.unido) throw new ErrorValidacion("Alguno de los dos alumnos ya no existe.");
  // Si el responsable del alumno eliminado quedó sin alumnos, ya no hace falta
  // (salvo que tenga entradas a su nombre: ahí sigue siendo un cliente).
  if (res.responsable_id !== null) {
    await query(
      `DELETE FROM responsables r
        WHERE r.id = $1
          AND NOT EXISTS (SELECT 1 FROM alumnos a WHERE a.responsable_id = r.id)
          AND NOT EXISTS (SELECT 1 FROM clientes c WHERE c.responsable_id = r.id)`,
      [res.responsable_id],
    );
  }
}

/**
 * Saca una inscripción de un alumno y crea con ella un alumno nuevo (mismo
 * responsable), con el nombre que figuraba en ese formulario. Sirve para
 * deshacer una unión equivocada. Devuelve el id del alumno nuevo.
 */
export async function separarInscripcion(id: number, inscripcionId: number) {
  const [ins] = await query<{ nombre: string; apellido: string; orig_nombre: string | null; orig_apellido: string | null; cantidad: number }>(
    `SELECT a.nombre, a.apellido,
            i.original->>'nombre' AS orig_nombre, i.original->>'apellido' AS orig_apellido,
            (SELECT COUNT(*) FROM inscripciones WHERE alumno_id = a.id)::int AS cantidad
       FROM inscripciones i
       JOIN alumnos a ON a.id = i.alumno_id
      WHERE i.id = $2 AND i.alumno_id = $1`,
    [id, inscripcionId],
  );
  if (!ins) throw new ErrorValidacion("Esa inscripción no es de este alumno.");
  if (ins.cantidad < 2) throw new ErrorValidacion("El alumno tiene una sola inscripción: no hay nada que separar.");

  const nombre = nombrePropio(ins.orig_nombre ?? "") || ins.nombre;
  const apellido = nombrePropio(ins.orig_apellido ?? "") || ins.apellido;
  const [res] = await query<{ id: number | null }>(
    `WITH ins AS (
       SELECT i.id, a.responsable_id
         FROM inscripciones i
         JOIN alumnos a ON a.id = i.alumno_id
        WHERE i.id = $2 AND i.alumno_id = $1
          AND (SELECT COUNT(*) FROM inscripciones WHERE alumno_id = $1) > 1
     ), nuevo AS (
       INSERT INTO alumnos (responsable_id, nombre, apellido)
       SELECT responsable_id, $3, $4 FROM ins
       RETURNING id
     ), movida AS (
       UPDATE inscripciones SET alumno_id = (SELECT id FROM nuevo) WHERE id IN (SELECT id FROM ins) RETURNING id
     )
     SELECT (SELECT id FROM nuevo) AS id, (SELECT COUNT(*) FROM movida) AS movidas`,
    [id, inscripcionId, nombre, apellido],
  );
  if (!res?.id) throw new ErrorValidacion("No se pudo separar la inscripción.");
  return res.id;
}
