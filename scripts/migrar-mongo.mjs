// Migra las inscripciones del sistema anterior (MongoDB Atlas) a este sistema.
//
//   npm run migrar:mongo                          simula: muestra qué haría, no escribe nada
//   npm run migrar:mongo -- --aplicar --remoto    escribe en la base remota (producción)
//   npm run migrar:mongo -- --aplicar --local     escribe en la base local de desarrollo
//
// Si hay una base remota configurada, --aplicar exige decir --remoto o --local:
// así nunca se escribe en producción por descuido.
//
// Lee de .env.local:
//   MONGO_URL                 conexión al MongoDB viejo (solo se lee)
//   MIGRACION_DATABASE_URL    Postgres de destino (Neon). Si falta, se usa la
//                             base local de desarrollo (./.data/pglite).
//
// Se puede correr más de una vez: cada formulario se identifica por su _id de
// Mongo, así que solo se agrega lo que todavía no está. Lo ya migrado no se
// modifica ni se borra. Todo se escribe en una única transacción.
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { MongoClient } from "mongodb";
import { ESQUEMA } from "../lib/esquema.mjs";
import { apellidosCompatibles, clave, compararNombres, limpiar, nombrePropio } from "../lib/normalizar.mjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const APLICAR = process.argv.includes("--aplicar");
const REMOTO = process.argv.includes("--remoto");
const LOCAL = process.argv.includes("--local");
if (REMOTO && LOCAL) throw new Error("Elegí uno: --remoto o --local.");
if (REMOTO && !process.env.MIGRACION_DATABASE_URL) throw new Error("Falta MIGRACION_DATABASE_URL en .env.local para usar --remoto.");
if (APLICAR && process.env.MIGRACION_DATABASE_URL && !REMOTO && !LOCAL) {
  throw new Error("Hay una base remota configurada. Para escribir ahí agregá --remoto; para la base local, --local.");
}
const BASE_MONGO = process.env.MONGO_DB || "acordedb";

// ---------------------------------------------------------------- normalización

/** Lleva un teléfono argentino a 10 dígitos (característica + número) cuando se puede. */
function telefono(s) {
  let d = String(s ?? "").replace(/\D/g, "");
  if (d.startsWith("54") && d.length >= 12) d = d.slice(2);
  if (d.startsWith("9") && d.length === 11) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 12 && d.slice(3, 5) === "15") d = d.slice(0, 3) + d.slice(5);
  if (d.length === 12 && d.slice(4, 6) === "15") d = d.slice(0, 4) + d.slice(6);
  if (d.length === 9 && d.startsWith("15")) d = "381" + d.slice(2);
  if (d.length === 7) d = "381" + d;
  return d;
}

const DIAS = { lunes: "Lunes", martes: "Martes", miercoles: "Miércoles", jueves: "Jueves", viernes: "Viernes", sabado: "Sábado" };
const dia = (s) => DIAS[clave(s)] ?? limpiar(s);
const INTRO = "Introducción musical";

function disciplina(s) {
  const t = limpiar(s);
  if (/^introducci[oó]n musical/i.test(t)) return INTRO;
  if (/^u[kq]u?e?lele$/i.test(t)) return "Ukelele";
  return t;
}

// ------------------------------------------------- una función por colección
// Cada una devuelve { ciclo, tipo, clases: [{ disciplina, dia, horario }] }.

const COLECCIONES = {
  preinscripcions: (d) => ({
    ciclo: 2025,
    tipo: "preinscripcion",
    clases: (d.clases ?? [])
      .map((c) => (clave(c) === "otro" && limpiar(d.otroInstrumento) ? d.otroInstrumento : c))
      .map((c) => ({ disciplina: disciplina(c), dia: null, horario: null })),
  }),
  inscripcions: (d) => ({
    ciclo: 2025,
    tipo: "inscripcion",
    clases: [
      ...(d.disciplinas6a9 ?? []).map((x) => [x, "18:30 a 19:30"]),
      ...(d.disciplinas10a15 ?? []).map((x) => [x, "19:45 a 20:45"]),
    ].map(([x, horario]) => {
      const [dd, ...resto] = String(x).split("-");
      return { disciplina: disciplina(resto.join("-")), dia: dia(dd), horario };
    }),
  }),
  inscripcionkids: (d) => {
    // "LUNES de 18.30hs a 19.30hs"
    const m = limpiar(d.dia).match(/^(\S+) de (\d{1,2})[.:](\d{2})hs a (\d{1,2})[.:](\d{2})hs$/i);
    return {
      ciclo: 2025,
      tipo: "inscripcion",
      clases: [{ disciplina: INTRO, dia: m ? dia(m[1]) : limpiar(d.dia) || null, horario: m ? `${m[2]}:${m[3]} a ${m[4]}:${m[5]}` : null }],
    };
  },
  preinscripcion2026: (d) => ({
    ciclo: 2026,
    tipo: "preinscripcion",
    clases: (d.clases ?? []).map((c) => ({ disciplina: disciplina(c), dia: null, horario: null })),
  }),
  preinscripcion2027: (d) => ({
    ciclo: 2027,
    tipo: "preinscripcion",
    clases: (d.clases ?? []).map((c) => ({ disciplina: disciplina(c), dia: null, horario: null })),
  }),
};

const esPrueba = (d) => /^(prueba|test)\b/.test(clave(d.nombre)) || /^(prueba|test)\b/.test(clave(d.apellido));

// ------------------------------------------------------------------- lectura

async function leerMongo() {
  if (!process.env.MONGO_URL) throw new Error("Falta MONGO_URL en .env.local");
  const cliente = new MongoClient(process.env.MONGO_URL, { serverSelectionTimeoutMS: 20000 });
  try {
    await cliente.connect();
    const db = cliente.db(BASE_MONGO);
    const registros = [];
    const leidos = {};
    const descartados = {};
    for (const [coleccion, convertir] of Object.entries(COLECCIONES)) {
      const docs = await db.collection(coleccion).find({}).sort({ _id: 1 }).toArray();
      leidos[coleccion] = docs.length;
      for (const d of docs) {
        if (esPrueba(d)) {
          descartados[coleccion] = (descartados[coleccion] || 0) + 1;
          continue;
        }
        const fecha = d.createdAt instanceof Date ? d.createdAt : d._id.getTimestamp();
        const tel = telefono(d.telefonoPadre);
        const cel = telefono(d.numCel);
        registros.push({
          ...convertir(d),
          origen: coleccion,
          origenId: String(d._id),
          original: JSON.stringify(d),
          fecha,
          edad: Number.isInteger(d.edad) ? d.edad : null,
          anioNac: Number.isInteger(d.edad) ? fecha.getUTCFullYear() - d.edad : null,
          comentario: limpiar(d.comentario) || null,
          nombre: nombrePropio(d.nombre),
          apellido: nombrePropio(d.apellido),
          celular: cel && cel !== tel ? cel : null,
          respNombre: nombrePropio(d.nombrePadre),
          respApellido: nombrePropio(d.apellidoPadre),
          respTelefono: tel,
          respEmail: limpiar(d.emailPadre).toLowerCase(),
        });
      }
    }
    return { registros, leidos, descartados };
  } finally {
    await cliente.close();
  }
}

// --------------------------------------------------------------- unificación

const masReciente = (rs) => rs.reduce((a, b) => (b.fecha > a.fecha ? b : a));
const masCompleto = (rs, campo) =>
  rs.reduce((a, b) => {
    const pa = a[campo].split(" ").length, pb = b[campo].split(" ").length;
    return pb > pa || (pb === pa && b.fecha > a.fecha) ? b : a;
  })[campo];
const anioMin = (rs) => Math.min(...rs.map((r) => r.anioNac ?? Infinity));

/**
 * Agrupa los formularios en familias y alumnos.
 *  - Familia: formularios que comparten el teléfono o el email del responsable.
 *  - Alumno: dentro de una familia, mismo nombre y apellido (sin tildes ni mayúsculas).
 *    También se unen "Juan" y "Juan Pablo" si el apellido y la edad coinciden.
 * Lo que queda dudoso no se une: se marca en `revisar`.
 */
function unificar(registros) {
  const padre = registros.map((_, i) => i);
  const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  const porTel = new Map(), porMail = new Map();
  registros.forEach((r, i) => {
    for (const [mapa, k] of [[porTel, r.respTelefono], [porMail, r.respEmail]]) {
      if (!k) continue;
      if (mapa.has(k)) padre[raiz(i)] = raiz(mapa.get(k));
      else mapa.set(k, i);
    }
  });
  const familias = new Map();
  registros.forEach((r, i) => {
    const k = raiz(i);
    if (!familias.has(k)) familias.set(k, []);
    familias.get(k).push(r);
  });

  const salida = [];
  for (const regsFamilia of familias.values()) {
    const grupos = new Map();
    for (const r of regsFamilia) {
      const k = `${clave(r.nombre)}|${clave(r.apellido)}`;
      if (!grupos.has(k)) grupos.set(k, { regs: [], notas: [] });
      grupos.get(k).regs.push(r);
    }
    // Comparar de a pares dentro de la familia
    let lista = [...grupos.entries()].map(([k, g]) => ({ ...g, n: k.split("|")[0], a: k.split("|")[1] }));
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        const x = lista[i], y = lista[j];
        if (!x || !y) continue;
        const edadOk = Math.abs(anioMin(x.regs) - anioMin(y.regs)) <= 1;
        if (!apellidosCompatibles(x.a, y.a) || !edadOk) continue;
        const parecido = compararNombres(x.n, y.n);
        if (parecido === "igual" || parecido === "prefijo") {
          // Mismo nombre con el apellido escrito distinto, o "Juan" / "Juan Pablo".
          const nx = `${x.regs[0].nombre} ${x.regs[0].apellido}`, ny = `${y.regs[0].nombre} ${y.regs[0].apellido}`;
          x.regs.push(...y.regs);
          x.notas.push(...y.notas, `Se unieron formularios con nombres distintos: «${nx}» y «${ny}».`);
          if (y.n.length > x.n.length) x.n = y.n;
          lista[j] = null;
        } else if (parecido === "parecido") {
          x.notas.push(`Posible duplicado de «${y.regs[0].nombre} ${y.regs[0].apellido}» (misma familia, nombre parecido).`);
          y.notas.push(`Posible duplicado de «${x.regs[0].nombre} ${x.regs[0].apellido}» (misma familia, nombre parecido).`);
        }
      }
    }
    lista = lista.filter(Boolean);
    for (const g of lista) {
      const anios = g.regs.map((r) => r.anioNac).filter((x) => x !== null);
      if (anios.length && Math.max(...anios) - Math.min(...anios) > 1) g.notas.push("Las edades declaradas en sus formularios no coinciden entre sí.");
    }
    salida.push({ regs: regsFamilia, alumnos: lista });
  }

  // Mismo nombre y apellido con otro responsable: puede ser el mismo chico.
  const porNombre = new Map();
  for (const f of salida)
    for (const g of f.alumnos) {
      const k = `${g.n}|${g.a}`;
      if (!porNombre.has(k)) porNombre.set(k, []);
      porNombre.get(k).push(g);
    }
  for (const gs of porNombre.values()) {
    if (gs.length < 2) continue;
    const anios = gs.map((g) => anioMin(g.regs));
    if (Math.max(...anios) - Math.min(...anios) > 1) continue;
    for (const g of gs) g.notas.push("Hay otro alumno con el mismo nombre y apellido, anotado por otro responsable.");
  }
  return salida;
}

// ------------------------------------------------------------------- destino

async function abrirDestino() {
  const url = LOCAL ? null : process.env.MIGRACION_DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    return {
      nombre: `Neon (${new URL(url).host})`,
      consulta: (q, p = []) => sql.query(q, p),
      transaccion: (qs) => sql.transaction(qs.map(([q, p]) => sql.query(q, p))),
      cerrar: async () => {},
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const carpeta = process.env.PGLITE_DIR || "./.data/pglite";
  mkdirSync(dirname(carpeta), { recursive: true });
  const db = new PGlite(carpeta);
  return {
    nombre: `base local de desarrollo (${carpeta})`,
    consulta: async (q, p = []) => (await db.query(q, p)).rows,
    transaccion: (qs) =>
      db.transaction(async (tx) => {
        for (const [q, p] of qs) await tx.query(q, p);
      }),
    cerrar: () => db.close(),
  };
}

async function reservarIds(destino, tabla, cantidad) {
  if (!cantidad) return [];
  const filas = await destino.consulta(
    `SELECT nextval(pg_get_serial_sequence($1, 'id'))::int AS id FROM generate_series(1, $2::int)`,
    [tabla, cantidad],
  );
  return filas.map((f) => f.id);
}

// ---------------------------------------------------------------------- main

const { registros, leidos, descartados } = await leerMongo();
const familias = unificar(registros);
const destino = await abrirDestino();

try {
  console.log(`Origen:  MongoDB, base ${BASE_MONGO}`);
  console.log(`Destino: ${destino.nombre}`);
  console.log(APLICAR ? "Modo:    APLICAR (escribe en el destino)\n" : "Modo:    simulación (no escribe nada)\n");

  if (APLICAR) for (const s of ESQUEMA) await destino.consulta(s);

  // Lo que ya se migró en corridas anteriores
  const yaMigrado = new Map();
  try {
    const filas = await destino.consulta(
      `SELECT i.origen_id, i.alumno_id, a.responsable_id
         FROM inscripciones i JOIN alumnos a ON a.id = i.alumno_id
        WHERE i.origen_id IS NOT NULL`,
    );
    for (const f of filas) yaMigrado.set(f.origen_id, { alumnoId: f.alumno_id, responsableId: f.responsable_id });
  } catch (e) {
    if (APLICAR) throw e; // en simulación las tablas pueden no existir todavía
  }

  const nuevos = { responsables: [], alumnos: [], inscripciones: [] };
  for (const f of familias) {
    const previo = f.regs.map((r) => yaMigrado.get(r.origenId)).find(Boolean);
    f.responsableId = previo?.responsableId ?? null;
    if (!f.responsableId) nuevos.responsables.push(f);
    for (const g of f.alumnos) {
      const prev = g.regs.map((r) => yaMigrado.get(r.origenId)).find(Boolean);
      g.alumnoId = prev?.alumnoId ?? null;
      g.familia = f;
      if (!g.alumnoId) nuevos.alumnos.push(g);
      for (const r of g.regs) {
        r.grupo = g;
        if (!yaMigrado.has(r.origenId)) nuevos.inscripciones.push(r);
      }
    }
  }

  const porColeccion = {};
  for (const r of nuevos.inscripciones) porColeccion[r.origen] = (porColeccion[r.origen] || 0) + 1;
  console.log("Formularios por colección (leídos / de prueba descartados / a migrar ahora):");
  for (const c of Object.keys(COLECCIONES))
    console.log(`  ${c.padEnd(22)} ${String(leidos[c]).padStart(4)} / ${String(descartados[c] || 0).padStart(2)} / ${String(porColeccion[c] || 0).padStart(4)}`);
  const clasesNuevas = nuevos.inscripciones.reduce((n, r) => n + r.clases.length, 0);
  console.log(`\nA crear: ${nuevos.responsables.length} responsables, ${nuevos.alumnos.length} alumnos, ${nuevos.inscripciones.length} inscripciones, ${clasesNuevas} clases elegidas`);
  console.log(`Ya estaban migrados: ${yaMigrado.size} formularios`);
  const motivos = {};
  for (const g of nuevos.alumnos) for (const n of new Set(g.notas.map((x) => x.replace(/«[^»]*»/g, "…")))) motivos[n] = (motivos[n] || 0) + 1;
  console.log(`Alumnos nuevos marcados para revisar: ${nuevos.alumnos.filter((g) => g.notas.length).length}`);
  for (const [m, n] of Object.entries(motivos)) console.log(`  ${String(n).padStart(3)}  ${m}`);

  if (!APLICAR) {
    console.log("\nNo se escribió nada. Para migrar, agregá: -- --aplicar " + (LOCAL || !process.env.MIGRACION_DATABASE_URL ? "--local" : "--remoto"));
  } else if (nuevos.inscripciones.length === 0) {
    console.log("\nNo hay nada nuevo para migrar.");
  } else {
    const idsR = await reservarIds(destino, "responsables", nuevos.responsables.length);
    nuevos.responsables.forEach((f, i) => (f.responsableId = idsR[i]));
    const idsA = await reservarIds(destino, "alumnos", nuevos.alumnos.length);
    nuevos.alumnos.forEach((g, i) => (g.alumnoId = idsA[i]));
    const idsI = await reservarIds(destino, "inscripciones", nuevos.inscripciones.length);
    nuevos.inscripciones.forEach((r, i) => (r.id = idsI[i]));

    const resp = nuevos.responsables.map((f) => ({ id: f.responsableId, ult: masReciente(f.regs), primera: f.regs.reduce((a, b) => (b.fecha < a.fecha ? b : a)).fecha }));
    const alum = nuevos.alumnos.map((g) => ({
      id: g.alumnoId,
      responsableId: g.familia.responsableId,
      nombre: masCompleto(g.regs, "nombre"),
      apellido: masCompleto(g.regs, "apellido"),
      celular: [...g.regs].sort((a, b) => b.fecha - a.fecha).find((r) => r.celular)?.celular ?? null,
      revisar: g.notas.length ? [...new Set(g.notas)].join(" ") : null,
      primera: g.regs.reduce((a, b) => (b.fecha < a.fecha ? b : a)).fecha,
    }));
    const ins = nuevos.inscripciones;
    const clases = ins.flatMap((r) => r.clases.map((c) => ({ inscripcionId: r.id, ...c })));
    const iso = (d) => d.toISOString();

    await destino.transaccion([
      [
        `INSERT INTO responsables (id, nombre, apellido, telefono, email, creado_en)
         SELECT * FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[])`,
        [resp.map((x) => x.id), resp.map((x) => x.ult.respNombre), resp.map((x) => x.ult.respApellido), resp.map((x) => x.ult.respTelefono), resp.map((x) => x.ult.respEmail), resp.map((x) => iso(x.primera))],
      ],
      [
        `INSERT INTO alumnos (id, responsable_id, nombre, apellido, celular, revisar, creado_en)
         SELECT * FROM unnest($1::int[], $2::int[], $3::text[], $4::text[], $5::text[], $6::text[], $7::timestamptz[])`,
        [alum.map((x) => x.id), alum.map((x) => x.responsableId), alum.map((x) => x.nombre), alum.map((x) => x.apellido), alum.map((x) => x.celular), alum.map((x) => x.revisar), alum.map((x) => iso(x.primera))],
      ],
      [
        `INSERT INTO inscripciones (id, alumno_id, ciclo, tipo, edad, comentario, fecha, origen, origen_id, original)
         SELECT t.id, t.alumno_id, t.ciclo, t.tipo, t.edad, t.comentario, t.fecha, t.origen, t.origen_id, t.original::jsonb
           FROM unnest($1::int[], $2::int[], $3::int[], $4::text[], $5::int[], $6::text[], $7::timestamptz[], $8::text[], $9::text[], $10::text[])
             AS t(id, alumno_id, ciclo, tipo, edad, comentario, fecha, origen, origen_id, original)`,
        [ins.map((r) => r.id), ins.map((r) => r.grupo.alumnoId), ins.map((r) => r.ciclo), ins.map((r) => r.tipo), ins.map((r) => r.edad), ins.map((r) => r.comentario), ins.map((r) => iso(r.fecha)), ins.map((r) => r.origen), ins.map((r) => r.origenId), ins.map((r) => r.original)],
      ],
      [
        `INSERT INTO inscripcion_clases (inscripcion_id, disciplina, dia, horario)
         SELECT * FROM unnest($1::int[], $2::text[], $3::text[], $4::text[])`,
        [clases.map((c) => c.inscripcionId), clases.map((c) => c.disciplina), clases.map((c) => c.dia), clases.map((c) => c.horario)],
      ],
    ]);

    const [t] = await destino.consulta(
      `SELECT (SELECT COUNT(*) FROM responsables)::int AS responsables,
              (SELECT COUNT(*) FROM alumnos)::int AS alumnos,
              (SELECT COUNT(*) FROM inscripciones)::int AS inscripciones,
              (SELECT COUNT(*) FROM inscripcion_clases)::int AS clases`,
    );
    console.log(`\nMigración aplicada. En el destino ahora hay: ${t.responsables} responsables, ${t.alumnos} alumnos, ${t.inscripciones} inscripciones, ${t.clases} clases elegidas.`);
  }
} finally {
  await destino.cerrar();
}
