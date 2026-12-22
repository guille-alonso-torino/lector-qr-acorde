import "server-only";
import { createHmac } from "node:crypto";
import { SECRETO_SESION } from "./config";
import { query } from "./db";
import { apellidosCompatibles, clave, compararNombres, limpiar, nombrePropio, telefonoCanonico } from "./normalizar.mjs";
import { CICLO_INSCRIPCION, EDAD_MAX, EDAD_MIN, grupoDeEdad } from "./oferta";

// Formulario público de preinscripción: lo usa gente sin sesión, así que todo
// lo que llega se valida acá y nada de lo que se devuelve expone datos de más.

/** Errores de validación, por campo, para mostrarlos junto a cada uno. */
export class ErrorCampos extends Error {
  constructor(public campos: Record<string, string>) {
    super("Datos inválidos");
  }
}

/** Se superó el máximo de pedidos permitidos desde un mismo origen. */
export class ErrorLimite extends Error {}

// ------------------------------------------------------------------- límites

/** Identifica el origen del pedido sin guardar la IP: se guarda solo su huella. */
export function origenDe(request: Request): string {
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "sin-ip";
  return createHmac("sha256", SECRETO_SESION).update(`origen|${ip}`).digest("base64url").slice(0, 22);
}

/** Cuenta un pedido y falla si el origen ya hizo más de `maximo` en la ventana de `minutos`. */
export async function limitar(accion: string, origen: string, maximo: number, minutos: number) {
  const segundos = minutos * 60;
  const [fila] = await query<{ cantidad: number }>(
    `INSERT INTO limites (clave, ventana, cantidad)
     VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / $2::int) * $2::int), 1)
     ON CONFLICT (clave, ventana) DO UPDATE SET cantidad = limites.cantidad + 1
     RETURNING cantidad`,
    [`${accion}:${origen}`, segundos],
  );
  // Cada tanto se limpian las ventanas viejas, para que la tabla no crezca.
  if (Math.random() < 0.02) await query(`DELETE FROM limites WHERE ventana < now() - interval '2 days'`).catch(() => {});
  if (fila.cantidad > maximo) throw new ErrorLimite();
}

// ------------------------------------------------------- inscripción anterior

type Candidato = { id: number; nombre: string; apellido: string; responsable_id: number };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const emailLimpio = (v: unknown) => limpiar(typeof v === "string" ? v : "").toLowerCase();
const telefonoLimpio = (v: unknown) => telefonoCanonico(typeof v === "string" || typeof v === "number" ? v : "");
const telefonoValido = (t: string) => t.length >= 8 && t.length <= 13;

/**
 * Alumnos ya registrados con ese teléfono o email de contacto: en los datos
 * actuales del responsable o en cualquier formulario anterior.
 */
async function candidatos(telefono: string, email: string): Promise<Candidato[]> {
  const tel = telefonoValido(telefono) ? telefono : "";
  const mail = EMAIL.test(email) ? email : "";
  if (!tel && !mail) return [];
  return query<Candidato>(
    `SELECT a.id, a.nombre, a.apellido, a.responsable_id
       FROM alumnos a
       JOIN responsables r ON r.id = a.responsable_id
      WHERE ($1::text <> '' AND r.telefono = $1::text)
         OR ($2::text <> '' AND lower(r.email) = $2::text)
         OR EXISTS (
              SELECT 1 FROM inscripciones i
               WHERE i.alumno_id = a.id
                 AND (($2::text <> '' AND lower(btrim(i.original->>'emailPadre')) = $2::text)
                   OR ($3::text <> '' AND right(regexp_replace(COALESCE(i.original->>'telefonoPadre', ''), '[^0-9]', '', 'g'), 7) = $3::text)))
      ORDER BY a.id`,
    [tel, mail, tel ? tel.slice(-7) : ""],
  );
}

/** De los candidatos, el que se llama igual (o "Juan" / "Juan Pablo"). Si hay dudas, ninguno. */
function elegirAlumno(lista: Candidato[], nombre: string, apellido: string): Candidato | null {
  const comparados = lista
    .filter((a) => apellidosCompatibles(a.apellido, apellido))
    .map((a) => ({ a, tipo: compararNombres(a.nombre, nombre) }));
  const iguales = comparados.filter((x) => x.tipo === "igual");
  if (iguales.length) return (iguales.find((x) => clave(x.a.apellido) === clave(apellido)) ?? iguales[0]).a;
  const prefijos = comparados.filter((x) => x.tipo === "prefijo");
  return prefijos.length === 1 ? prefijos[0].a : null;
}

/** Lo último que eligió el alumno antes del ciclo que se está inscribiendo. */
async function ultimaEleccion(alumnoId: number): Promise<{ ciclo: number; clases: string[] } | null> {
  const filas = await query<{ id: number; ciclo: number; disciplina: string | null }>(
    `SELECT i.id, i.ciclo, c.disciplina
       FROM inscripciones i
       LEFT JOIN inscripcion_clases c ON c.inscripcion_id = i.id
      WHERE i.alumno_id = $1 AND i.ciclo < $2
      ORDER BY i.ciclo DESC, (i.tipo = 'inscripcion') DESC, i.fecha DESC, i.id DESC, c.id`,
    [alumnoId, CICLO_INSCRIPCION],
  );
  if (!filas.length) return null;
  const clases = [...new Set(filas.filter((f) => f.id === filas[0].id && f.disciplina).map((f) => f.disciplina as string))];
  return clases.length ? { ciclo: filas[0].ciclo, clases } : null;
}

async function buscarAlumno(nombre: string, apellido: string, telefono: string, email: string) {
  if (!nombre || !apellido) return null;
  const alumno = elegirAlumno(await candidatos(telefono, email), nombre, apellido);
  if (!alumno) return null;
  return { alumno, anterior: await ultimaEleccion(alumno.id) };
}

/**
 * Para el formulario: qué eligió antes el alumno. Solo responde si coinciden el
 * nombre del alumno Y el teléfono o email del padre o madre, y devuelve nada más
 * que el ciclo y las disciplinas.
 */
export async function eleccionAnterior(datos: Record<string, unknown>) {
  const encontrado = await buscarAlumno(
    nombrePropio(typeof datos.nombre === "string" ? datos.nombre : ""),
    nombrePropio(typeof datos.apellido === "string" ? datos.apellido : ""),
    telefonoLimpio(datos.telefonoPadre),
    emailLimpio(datos.emailPadre),
  );
  if (!encontrado) return { encontrado: false as const };
  return { encontrado: true as const, anterior: encontrado.anterior };
}

// ------------------------------------------------------------------ registro

function texto(v: unknown, max: number) {
  return nombrePropio(typeof v === "string" ? v : "").slice(0, max + 1);
}

/** Valida lo que llegó del formulario. Devuelve los datos limpios o lanza ErrorCampos. */
function validar(d: Record<string, unknown>) {
  const errores: Record<string, string> = {};
  const obligatorio = (campo: string, max: number, mensaje: string) => {
    const t = texto(d[campo], max);
    if (!t) errores[campo] = mensaje;
    else if (t.length > max) errores[campo] = `Hasta ${max} caracteres`;
    return t;
  };

  if (typeof d.esMiembro !== "boolean") errores.esMiembro = "Indicá si ya sos miembro de ACORDE";
  const nombre = obligatorio("nombre", 40, "El nombre es obligatorio");
  const apellido = obligatorio("apellido", 40, "El apellido es obligatorio");
  const edad = typeof d.edad === "number" ? d.edad : Number(typeof d.edad === "string" && /^\d{1,2}$/.test(d.edad.trim()) ? d.edad : NaN);
  const grupo = Number.isInteger(edad) ? grupoDeEdad(edad) : null;
  if (!grupo) errores.edad = `Debe tener entre ${EDAD_MIN} y ${EDAD_MAX} años`;

  const numCel = telefonoLimpio(d.numCel);
  if (numCel && !telefonoValido(numCel)) errores.numCel = "El número no parece válido";
  const nombrePadre = obligatorio("nombrePadre", 40, "El nombre del padre o madre es obligatorio");
  const apellidoPadre = obligatorio("apellidoPadre", 40, "El apellido del padre o madre es obligatorio");
  const telefonoPadre = telefonoLimpio(d.telefonoPadre);
  if (!telefonoValido(telefonoPadre)) errores.telefonoPadre = "Debe ingresar un teléfono de contacto";
  const emailPadre = emailLimpio(d.emailPadre);
  if (!EMAIL.test(emailPadre) || emailPadre.length > 80) errores.emailPadre = "Debe ingresar un email válido";

  const comentario = limpiar(typeof d.comentario === "string" ? d.comentario : "");
  if (comentario.length > 300) errores.comentario = "Hasta 300 caracteres";

  const permitidas = new Set(grupo?.disciplinas.map((x) => x.nombre));
  const pedidas = Array.isArray(d.clases) ? [...new Set(d.clases.filter((c): c is string => typeof c === "string"))] : [];
  const clases = pedidas.filter((c) => permitidas.has(c));
  if (grupo && clases.length !== pedidas.length) errores.clases = "Alguna disciplina no corresponde a esa edad";

  return {
    errores,
    datos: {
      esMiembro: d.esMiembro === true,
      continua: d.esMiembro === true && d.continua === true,
      nombre, apellido, edad, numCel, nombrePadre, apellidoPadre, telefonoPadre, emailPadre, comentario, clases,
      permitidas,
    },
  };
}

/** Guarda una preinscripción enviada desde el formulario público. */
export async function registrarPreinscripcion(entrada: Record<string, unknown>) {
  const { errores, datos: d } = validar(entrada);
  // Sin los datos básicos no se puede buscar al alumno: se avisa de una vez.
  if (Object.keys(errores).length) throw new ErrorCampos(errores);

  const encontrado = await buscarAlumno(d.nombre, d.apellido, d.telefonoPadre, d.emailPadre);

  // Disciplinas: si renueva y continúa, valen las del registro anterior (las decide el servidor).
  let clases = d.clases;
  let continua: boolean | null = d.esMiembro ? false : null;
  if (d.continua) {
    const previas = encontrado?.anterior?.clases ?? [];
    if (!previas.length || !previas.every((c) => d.permitidas.has(c))) {
      throw new ErrorCampos({ clases: "No se puede continuar con las mismas disciplinas: elegí las de este año." });
    }
    clases = previas;
    continua = true;
  }
  if (!clases.length) throw new ErrorCampos({ clases: "Debe ingresar al menos una clase de los grupos establecidos." });

  // Familia: la del alumno encontrado o, si es un hermano nuevo, la del mismo contacto.
  let responsableId = encontrado?.alumno.responsable_id ?? null;
  if (responsableId === null) {
    const [resp] = await query<{ id: number }>(
      `SELECT id FROM responsables WHERE telefono = $1 OR lower(email) = $2 ORDER BY id LIMIT 1`,
      [d.telefonoPadre, d.emailPadre],
    );
    responsableId = resp?.id ?? null;
  }

  const revisar =
    !encontrado && d.esMiembro
      ? `En la preinscripción ${CICLO_INSCRIPCION} indicó que ya es miembro, pero no se encontró una inscripción anterior con esos datos.`
      : null;
  // Se guarda el formulario tal como se envió, con los mismos nombres que usaba el sistema anterior.
  const original = JSON.stringify({
    nombre: d.nombre, apellido: d.apellido, edad: d.edad, numCel: d.numCel,
    nombrePadre: d.nombrePadre, apellidoPadre: d.apellidoPadre, telefonoPadre: d.telefonoPadre, emailPadre: d.emailPadre,
    clases, comentario: d.comentario, esMiembro: d.esMiembro, continua,
  });

  // Una sola sentencia: o se guarda todo o no se guarda nada.
  const [res] = await query<{ id: number | null }>(
    `WITH resp_nuevo AS (
       INSERT INTO responsables (nombre, apellido, telefono, email)
       SELECT $3::text, $4::text, $5::text, $6::text WHERE $1::int IS NULL
       RETURNING id
     ), resp_actual AS (
       UPDATE responsables SET nombre = $3::text, apellido = $4::text, telefono = $5::text, email = $6::text
        WHERE id = $1::int
       RETURNING id
     ), resp AS (
       SELECT id FROM resp_nuevo UNION ALL SELECT id FROM resp_actual
     ), alu_nuevo AS (
       INSERT INTO alumnos (responsable_id, nombre, apellido, celular, revisar)
       SELECT (SELECT id FROM resp), $7::text, $8::text, $9::text, $10::text WHERE $2::int IS NULL
       RETURNING id
     ), alu_actual AS (
       UPDATE alumnos SET celular = COALESCE($9::text, celular) WHERE id = $2::int
       RETURNING id
     ), alu AS (
       SELECT id FROM alu_nuevo UNION ALL SELECT id FROM alu_actual
     ), ins AS (
       INSERT INTO inscripciones (alumno_id, ciclo, tipo, edad, comentario, condicion, continua, origen, original)
       SELECT (SELECT id FROM alu), $11::int, 'preinscripcion', $12::int, $13::text, $14::text, $15::boolean, 'web', $16::jsonb
       RETURNING id
     ), cla AS (
       INSERT INTO inscripcion_clases (inscripcion_id, disciplina)
       SELECT (SELECT id FROM ins), x FROM unnest($17::text[]) AS x
       RETURNING id
     )
     SELECT (SELECT id FROM ins) AS id, (SELECT COUNT(*) FROM cla) AS clases`,
    [
      responsableId, encontrado?.alumno.id ?? null,
      d.nombrePadre, d.apellidoPadre, d.telefonoPadre, d.emailPadre,
      d.nombre, d.apellido, d.numCel && d.numCel !== d.telefonoPadre ? d.numCel : null, revisar,
      CICLO_INSCRIPCION, d.edad, d.comentario || null, d.esMiembro ? "renueva" : "nuevo", continua,
      original, clases,
    ],
  );
  if (!res?.id) throw new Error("No se pudo guardar la preinscripción");
  return { id: res.id };
}
