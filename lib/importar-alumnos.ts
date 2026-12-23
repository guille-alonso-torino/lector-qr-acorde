import "server-only";
import { query } from "./db";
import { ErrorValidacion } from "./errores";
import { apellidosCompatibles, clave, compararNombres, distancia, elegirPorNombre, limpiar, nombrePropio, telefonoCanonico } from "./normalizar.mjs";
import { crearXlsx, leerTabla, type Hoja } from "./planillas";

// Importación masiva de alumnos desde una planilla. Solo AGREGA: familias, alumnos e
// inscripciones que todavía no están. Nunca modifica ni borra lo que ya existe, así que
// subir dos veces el mismo archivo no duplica nada.

export const MAX_FILAS_IMPORTACION = 2000;

type IdColumna =
  | "nombre" | "apellido" | "celular" | "respNombre" | "respApellido" | "telefono" | "email"
  | "ciclo" | "tipo" | "edad" | "disciplinas" | "comentario";

const COLUMNAS: { id: IdColumna; titulo: string; obligatoria?: boolean; ayuda: string; ejemplo: string }[] = [
  { id: "nombre", titulo: "Nombre del alumno", obligatoria: true, ayuda: "Obligatorio.", ejemplo: "Lucía" },
  { id: "apellido", titulo: "Apellido del alumno", obligatoria: true, ayuda: "Obligatorio.", ejemplo: "Pérez" },
  { id: "celular", titulo: "Celular del alumno", ayuda: "Opcional. Solo números.", ejemplo: "" },
  { id: "respNombre", titulo: "Nombre del responsable", obligatoria: true, ayuda: "Obligatorio. Padre, madre o tutor.", ejemplo: "Marta" },
  { id: "respApellido", titulo: "Apellido del responsable", obligatoria: true, ayuda: "Obligatorio.", ejemplo: "Gómez" },
  { id: "telefono", titulo: "Teléfono del responsable", ayuda: "Teléfono o email: al menos uno. Con ellos se reconoce a la familia.", ejemplo: "3815550101" },
  { id: "email", titulo: "Email del responsable", ayuda: "Teléfono o email: al menos uno.", ejemplo: "marta@ejemplo.com" },
  { id: "ciclo", titulo: "Ciclo", ayuda: "Opcional. Año de la inscripción (por ejemplo 2027). Vacío = solo se carga el alumno.", ejemplo: "2027" },
  { id: "tipo", titulo: "Tipo", ayuda: "Opcional. Inscripción o Preinscripción. Vacío = Inscripción.", ejemplo: "Inscripción" },
  { id: "edad", titulo: "Edad", ayuda: "Opcional. Edad del alumno en ese ciclo.", ejemplo: "8" },
  { id: "disciplinas", titulo: "Disciplinas", ayuda: "Opcional. Separadas por coma.", ejemplo: "Piano, Canto" },
  { id: "comentario", titulo: "Comentario", ayuda: "Opcional.", ejemplo: "" },
];

/** Planilla vacía para completar, con una segunda hoja de instrucciones. */
export async function plantillaAlumnos(): Promise<Uint8Array<ArrayBuffer>> {
  const hojas: Hoja[] = [
    { nombre: "Alumnos", columnas: COLUMNAS.map((c) => c.titulo), filas: [], comoTexto: true },
    {
      nombre: "Instrucciones",
      columnas: ["Columna", "Qué va", "Ejemplo"],
      filas: [
        ...COLUMNAS.map((c) => [c.titulo, c.ayuda, c.ejemplo]),
        [],
        ["Cómo se usa", "Completá la hoja «Alumnos», una fila por alumno y por ciclo, sin cambiar los títulos. Guardá el archivo y subilo en Alumnos → Importar."],
        ["Qué hace", "Agrega las familias, alumnos e inscripciones que todavía no están. No modifica ni borra nada de lo ya cargado."],
        ["Hermanos", "Las filas con el mismo teléfono o email del responsable quedan en la misma familia."],
        ["Repetidos", "Si el alumno ya existe (mismo nombre en la misma familia) no se duplica; si ya tiene esa inscripción, tampoco."],
      ],
    },
  ];
  return crearXlsx(hojas);
}

// ----------------------------------------------------------------- análisis

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * ¿Podrían ser el mismo alumno escrito distinto? En nombres cortos alcanza una letra
 * para que sean dos personas ("Nico" y "Nina" son hermanos, no un error de tipeo),
 * así que ahí se exige que difieran en una sola.
 */
function nombresParecidos(a: string, b: string): boolean {
  const tipo = compararNombres(a, b);
  if (tipo !== "parecido") return tipo !== null;
  const x = clave(a), y = clave(b);
  return distancia(x, y) <= (Math.min(x.length, y.length) <= 5 ? 1 : 2);
}

type FilaLimpia = {
  fila: number;
  nombre: string;
  apellido: string;
  celular: string | null;
  respNombre: string;
  respApellido: string;
  telefono: string;
  email: string;
  ciclo: number | null;
  tipo: "inscripcion" | "preinscripcion";
  edad: number | null;
  disciplinas: string[];
  comentario: string | null;
};

export type ErrorFila = { fila: number; mensaje: string };
export type DetalleFila = {
  fila: number;
  alumno: string;
  /** Qué pasa con cada cosa al importar. */
  familia: "nueva" | "existente";
  alumnoEstado: "nuevo" | "existente";
  inscripcion: "nueva" | "ya_existe" | "sin_ciclo";
  aviso: string | null;
};
export type ResultadoImportacion = {
  filas: number;
  errores: ErrorFila[];
  detalle: DetalleFila[];
  totales: { familiasNuevas: number; alumnosNuevos: number; alumnosExistentes: number; inscripcionesNuevas: number; inscripcionesRepetidas: number };
  /** true si ya se guardó; false si es solo la vista previa. */
  aplicado: boolean;
};

/** Ubica las columnas por su título (sin importar orden, mayúsculas ni tildes) y limpia cada fila. */
function leerFilas(tabla: string[][]): { filas: FilaLimpia[]; errores: ErrorFila[] } {
  const indiceTitulos = tabla.findIndex((f) => f.some((c) => limpiar(c) !== ""));
  if (indiceTitulos < 0) throw new ErrorValidacion("El archivo está vacío.");
  const titulos = tabla[indiceTitulos].map((t) => clave(t));
  const posicion = new Map<IdColumna, number>();
  for (const col of COLUMNAS) {
    const i = titulos.indexOf(clave(col.titulo));
    if (i >= 0) posicion.set(col.id, i);
  }
  const faltan = COLUMNAS.filter((c) => c.obligatoria && !posicion.has(c.id)).map((c) => `«${c.titulo}»`);
  if (faltan.length) {
    throw new ErrorValidacion(
      `No se ${faltan.length === 1 ? "encuentra la columna" : "encuentran las columnas"} ${faltan.join(", ")}. ` +
        `Usá la plantilla sin cambiar los títulos de la primera fila.`,
    );
  }
  if (!posicion.has("telefono") && !posicion.has("email")) {
    throw new ErrorValidacion("Falta la columna «Teléfono del responsable» o «Email del responsable»: hace falta al menos una.");
  }

  const filas: FilaLimpia[] = [];
  const errores: ErrorFila[] = [];
  for (let i = indiceTitulos + 1; i < tabla.length; i++) {
    const celdas = tabla[i] ?? [];
    if (!celdas.some((c) => limpiar(c) !== "")) continue; // fila en blanco
    const fila = i + 1; // número de fila como se ve en Excel
    const valor = (id: IdColumna) => limpiar(celdas[posicion.get(id) ?? -1] ?? "");
    const problemas: string[] = [];
    const nombreDe = (id: IdColumna, que: string) => {
      const t = nombrePropio(valor(id));
      if (!t) problemas.push(`falta ${que}`);
      else if (t.length > 60) problemas.push(`${que} es demasiado largo`);
      return t;
    };

    const nombre = nombreDe("nombre", "el nombre del alumno");
    const apellido = nombreDe("apellido", "el apellido del alumno");
    const respNombre = nombreDe("respNombre", "el nombre del responsable");
    const respApellido = nombreDe("respApellido", "el apellido del responsable");

    const telefono = valor("telefono") ? telefonoCanonico(valor("telefono")) : "";
    if (valor("telefono") && (telefono.length < 8 || telefono.length > 13)) problemas.push("el teléfono del responsable no parece válido");
    const email = valor("email").toLowerCase();
    if (email && (!EMAIL.test(email) || email.length > 80)) problemas.push("el email del responsable no parece válido");
    if (!valor("telefono") && !email) problemas.push("falta el teléfono o el email del responsable");

    const celularCrudo = valor("celular");
    const celular = celularCrudo ? telefonoCanonico(celularCrudo) : "";
    if (celularCrudo && (celular.length < 7 || celular.length > 15)) problemas.push("el celular del alumno no parece válido");

    const cicloCrudo = valor("ciclo");
    const ciclo = /^\d{4}$/.test(cicloCrudo) ? Number(cicloCrudo) : null;
    if (cicloCrudo && (ciclo === null || ciclo < 2000 || ciclo > 2100)) problemas.push(`el ciclo «${cicloCrudo}» no es un año válido`);

    const tipoCrudo = clave(valor("tipo"));
    let tipo: FilaLimpia["tipo"] = "inscripcion";
    if (tipoCrudo.startsWith("pre")) tipo = "preinscripcion";
    else if (tipoCrudo && !tipoCrudo.startsWith("ins")) problemas.push(`el tipo «${valor("tipo")}» tiene que ser Inscripción o Preinscripción`);

    const edadCrudo = valor("edad");
    const edad = /^\d{1,2}$/.test(edadCrudo) ? Number(edadCrudo) : null;
    if (edadCrudo && (edad === null || edad < 1)) problemas.push(`la edad «${edadCrudo}» no es válida`);

    const disciplinas = [...new Set(valor("disciplinas").split(/[,;]+/).map((d) => limpiar(d)).filter(Boolean))];
    if (disciplinas.some((d) => d.length > 80)) problemas.push("alguna disciplina es demasiado larga");
    const comentario = valor("comentario");
    if (comentario.length > 300) problemas.push("el comentario tiene más de 300 caracteres");
    if (!cicloCrudo && (disciplinas.length || edadCrudo || valor("tipo"))) {
      problemas.push("para cargar la inscripción falta el ciclo");
    }

    if (problemas.length) {
      const texto = problemas.join("; ");
      errores.push({ fila, mensaje: texto.charAt(0).toUpperCase() + texto.slice(1) + "." });
      continue;
    }
    filas.push({
      fila, nombre, apellido, celular: celular || null, respNombre, respApellido, telefono, email,
      ciclo, tipo, edad, disciplinas, comentario: comentario || null,
    });
  }
  return { filas, errores };
}

// Estado en memoria mientras se arma el plan: lo que hay en la base más lo que va agregando el archivo.
type AlumnoMem = { id: number | null; nombre: string; apellido: string; inscripciones: Set<string>; nuevo?: AlumnoNuevo };
type FamiliaMem = { id: number | null; alumnos: AlumnoMem[]; nueva?: FamiliaNueva };
type FamiliaNueva = { id: number; nombre: string; apellido: string; telefono: string; email: string };
type AlumnoNuevo = { id: number; familia: FamiliaMem; nombre: string; apellido: string; celular: string | null; revisar: string | null };
type InscripcionNueva = { id: number; alumno: AlumnoMem; fila: FilaLimpia };

type Plan = {
  familias: FamiliaNueva[];
  alumnos: AlumnoNuevo[];
  inscripciones: InscripcionNueva[];
  detalle: DetalleFila[];
  totales: ResultadoImportacion["totales"];
};

/** Decide, fila por fila, qué hay que crear, comparando contra lo que ya está en la base. */
async function planificar(filas: FilaLimpia[]): Promise<Plan> {
  const [responsables, alumnos, inscripciones] = await Promise.all([
    query<{ id: number; telefono: string; email: string }>(`SELECT id, telefono, email FROM responsables ORDER BY id`),
    query<{ id: number; responsable_id: number; nombre: string; apellido: string }>(
      `SELECT id, responsable_id, nombre, apellido FROM alumnos ORDER BY id`,
    ),
    query<{ alumno_id: number; ciclo: number; tipo: string; email: string | null; telefono: string | null }>(
      `SELECT alumno_id, ciclo, tipo, original->>'emailPadre' AS email, original->>'telefonoPadre' AS telefono FROM inscripciones`,
    ),
  ]);

  // Una familia se reconoce por el teléfono o el email: los actuales del responsable y los de formularios anteriores.
  const familias = new Map<number, FamiliaMem>();
  const porTelefono = new Map<string, FamiliaMem>();
  const porEmail = new Map<string, FamiliaMem>();
  const recordar = (f: FamiliaMem, telefono: string | null, email: string | null) => {
    const tel = telefono ? telefonoCanonico(telefono) : "";
    if (tel.length >= 8 && !porTelefono.has(tel)) porTelefono.set(tel, f);
    const mail = limpiar(email ?? "").toLowerCase();
    if (mail && !porEmail.has(mail)) porEmail.set(mail, f);
  };
  for (const r of responsables) {
    const f: FamiliaMem = { id: r.id, alumnos: [] };
    familias.set(r.id, f);
    recordar(f, r.telefono, r.email);
  }
  const alumnoPorId = new Map<number, { mem: AlumnoMem; familia: FamiliaMem }>();
  for (const a of alumnos) {
    const familia = familias.get(a.responsable_id);
    if (!familia) continue;
    const mem: AlumnoMem = { id: a.id, nombre: a.nombre, apellido: a.apellido, inscripciones: new Set() };
    familia.alumnos.push(mem);
    alumnoPorId.set(a.id, { mem, familia });
  }
  for (const i of inscripciones) {
    const a = alumnoPorId.get(i.alumno_id);
    if (!a) continue;
    a.mem.inscripciones.add(`${i.ciclo}|${i.tipo}`);
    recordar(a.familia, i.telefono, i.email);
  }

  const plan: Plan = {
    familias: [],
    alumnos: [],
    inscripciones: [],
    detalle: [],
    totales: { familiasNuevas: 0, alumnosNuevos: 0, alumnosExistentes: 0, inscripcionesNuevas: 0, inscripcionesRepetidas: 0 },
  };
  const alumnosVistos = new Set<AlumnoMem>();

  for (const fila of filas) {
    let aviso: string | null = null;
    let familia = (fila.telefono && porTelefono.get(fila.telefono)) || (fila.email && porEmail.get(fila.email)) || null;
    const familiaEstado: DetalleFila["familia"] = familia && familia.id !== null ? "existente" : "nueva";
    if (!familia) {
      // El id definitivo se reserva recién al aplicar: acá alcanza con un número provisorio.
      const nueva: FamiliaNueva = { id: -(plan.familias.length + 1), nombre: fila.respNombre, apellido: fila.respApellido, telefono: fila.telefono, email: fila.email };
      familia = { id: null, alumnos: [], nueva };
      plan.familias.push(nueva);
      plan.totales.familiasNuevas++;
    }
    recordar(familia, fila.telefono, fila.email);

    let alumno = elegirPorNombre(familia.alumnos, fila.nombre, fila.apellido);
    const alumnoEstado: DetalleFila["alumnoEstado"] = alumno && alumno.id !== null ? "existente" : "nuevo";
    if (!alumno) {
      const parecido = familia.alumnos.find(
        (a) => apellidosCompatibles(a.apellido, fila.apellido) && nombresParecidos(a.nombre, fila.nombre),
      );
      const revisar = parecido
        ? `Importado desde una planilla. En la familia hay otro alumno con nombre parecido: «${parecido.nombre} ${parecido.apellido}».`
        : null;
      if (parecido) aviso = `Se carga como alumno nuevo, pero se parece a «${parecido.nombre} ${parecido.apellido}» de la misma familia: queda marcado para revisar.`;
      const nuevo: AlumnoNuevo = { id: -(plan.alumnos.length + 1), familia, nombre: fila.nombre, apellido: fila.apellido, celular: fila.celular, revisar };
      alumno = { id: null, nombre: fila.nombre, apellido: fila.apellido, inscripciones: new Set(), nuevo };
      familia.alumnos.push(alumno);
      plan.alumnos.push(nuevo);
      plan.totales.alumnosNuevos++;
    } else if (alumno.id !== null && !alumnosVistos.has(alumno)) {
      plan.totales.alumnosExistentes++;
    }
    alumnosVistos.add(alumno);

    let inscripcion: DetalleFila["inscripcion"] = "sin_ciclo";
    if (fila.ciclo !== null) {
      const llave = `${fila.ciclo}|${fila.tipo}`;
      if (alumno.inscripciones.has(llave)) {
        inscripcion = "ya_existe";
        plan.totales.inscripcionesRepetidas++;
      } else {
        inscripcion = "nueva";
        alumno.inscripciones.add(llave);
        plan.inscripciones.push({ id: -(plan.inscripciones.length + 1), alumno, fila });
        plan.totales.inscripcionesNuevas++;
      }
    }

    plan.detalle.push({ fila: fila.fila, alumno: `${fila.nombre} ${fila.apellido}`, familia: familiaEstado, alumnoEstado, inscripcion, aviso });
  }
  return plan;
}

/** Reserva `cantidad` ids consecutivos de la tabla, para poder insertar todo junto en una sola sentencia. */
async function reservarIds(tabla: "responsables" | "alumnos" | "inscripciones", cantidad: number): Promise<number[]> {
  if (!cantidad) return [];
  const filas = await query<{ id: string | number }>(
    `SELECT nextval(pg_get_serial_sequence('${tabla}', 'id')) AS id FROM generate_series(1, $1::int)`,
    [cantidad],
  );
  return filas.map((f) => Number(f.id));
}

/** Guarda el plan. Es una sola sentencia: o entra todo o no entra nada. */
async function aplicar(plan: Plan): Promise<void> {
  if (!plan.familias.length && !plan.alumnos.length && !plan.inscripciones.length) return;
  const [idsFamilias, idsAlumnos, idsInscripciones] = await Promise.all([
    reservarIds("responsables", plan.familias.length),
    reservarIds("alumnos", plan.alumnos.length),
    reservarIds("inscripciones", plan.inscripciones.length),
  ]);
  plan.familias.forEach((f, i) => (f.id = idsFamilias[i]));
  plan.alumnos.forEach((a, i) => (a.id = idsAlumnos[i]));
  plan.inscripciones.forEach((x, i) => (x.id = idsInscripciones[i]));

  const idFamilia = (f: FamiliaMem) => f.id ?? f.nueva!.id;
  const idAlumno = (a: AlumnoMem) => a.id ?? a.nuevo!.id;

  const responsables = plan.familias.map((f) => ({ id: f.id, nombre: f.nombre, apellido: f.apellido, telefono: f.telefono, email: f.email }));
  const alumnos = plan.alumnos.map((a) => ({
    id: a.id, responsableId: idFamilia(a.familia), nombre: a.nombre, apellido: a.apellido, celular: a.celular, revisar: a.revisar,
  }));
  const inscripciones = plan.inscripciones.map(({ id, alumno, fila }) => ({
    id,
    alumnoId: idAlumno(alumno),
    ciclo: fila.ciclo,
    tipo: fila.tipo,
    edad: fila.edad,
    comentario: fila.comentario,
    // Lo que decía la planilla, con los mismos nombres que usan los formularios.
    original: {
      nombre: fila.nombre, apellido: fila.apellido, edad: fila.edad, numCel: fila.celular ?? "",
      nombrePadre: fila.respNombre, apellidoPadre: fila.respApellido, telefonoPadre: fila.telefono, emailPadre: fila.email,
      clases: fila.disciplinas, comentario: fila.comentario ?? "",
    },
  }));
  const clases = plan.inscripciones.flatMap(({ id, fila }) => fila.disciplinas.map((disciplina) => ({ inscripcionId: id, disciplina })));

  await query(
    `WITH r AS (
       INSERT INTO responsables (id, nombre, apellido, telefono, email)
       SELECT (x->>'id')::int, x->>'nombre', x->>'apellido', x->>'telefono', x->>'email'
         FROM jsonb_array_elements($1::jsonb) AS x
       RETURNING id
     ), a AS (
       INSERT INTO alumnos (id, responsable_id, nombre, apellido, celular, revisar)
       SELECT (x->>'id')::int, (x->>'responsableId')::int, x->>'nombre', x->>'apellido', x->>'celular', x->>'revisar'
         FROM jsonb_array_elements($2::jsonb) AS x
       RETURNING id
     ), i AS (
       INSERT INTO inscripciones (id, alumno_id, ciclo, tipo, edad, comentario, origen, original)
       SELECT (x->>'id')::int, (x->>'alumnoId')::int, (x->>'ciclo')::int, x->>'tipo', (x->>'edad')::int, x->>'comentario',
              'importacion', x->'original'
         FROM jsonb_array_elements($3::jsonb) AS x
       RETURNING id
     ), c AS (
       INSERT INTO inscripcion_clases (inscripcion_id, disciplina)
       SELECT (x->>'inscripcionId')::int, x->>'disciplina'
         FROM jsonb_array_elements($4::jsonb) WITH ORDINALITY AS t(x, n)
        ORDER BY n
       RETURNING id
     )
     SELECT (SELECT COUNT(*) FROM r) + (SELECT COUNT(*) FROM a) + (SELECT COUNT(*) FROM i) + (SELECT COUNT(*) FROM c) AS filas`,
    [JSON.stringify(responsables), JSON.stringify(alumnos), JSON.stringify(inscripciones), JSON.stringify(clases)],
  );
}

/**
 * Analiza una planilla de alumnos y, si `guardar` es true y no tiene errores, la importa.
 * Con errores no se guarda nada: se corrige el archivo y se vuelve a subir.
 */
export async function importarAlumnos(datos: Uint8Array, guardar: boolean): Promise<ResultadoImportacion> {
  const { filas, errores } = leerFilas(await leerTabla(datos));
  const total = filas.length + errores.length;
  if (total === 0) throw new ErrorValidacion("La planilla no tiene ninguna fila con datos debajo de los títulos.");
  if (total > MAX_FILAS_IMPORTACION) {
    throw new ErrorValidacion(`La planilla tiene ${total} filas. Se pueden importar hasta ${MAX_FILAS_IMPORTACION} por vez: partila en varios archivos.`);
  }
  const plan = await planificar(filas);
  const aplicado = guardar && errores.length === 0;
  if (aplicado) await aplicar(plan);
  return { filas: total, errores, detalle: plan.detalle, totales: plan.totales, aplicado };
}
