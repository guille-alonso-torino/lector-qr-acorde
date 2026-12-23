import { exigirApi } from "@/lib/auth-servidor";
import { leerFiltroAlumnos, listarAlumnosCompleto, type InscripcionAlumno } from "@/lib/alumnos";
import { hoyArgentina, respuestaXlsx, type Celda } from "@/lib/planillas";

const tipo = (i: InscripcionAlumno) => (i.tipo === "inscripcion" ? "Inscripción" : "Preinscripción");
const condicion = (i: InscripcionAlumno) =>
  i.condicion === "renueva" ? (i.continua ? "Renueva (continúa)" : "Renueva (cambia)") : i.condicion === "nuevo" ? "Nuevo" : "";
const clases = (i: InscripcionAlumno) =>
  i.clases.map((c) => (c.dia ? `${c.disciplina} (${c.dia}${c.horario ? ` ${c.horario}` : ""})` : c.disciplina)).join(", ");

/** Descarga en Excel los alumnos que cumplen la búsqueda y los filtros del listado. */
export async function GET(request: Request) {
  const sesion = await exigirApi("alumnos.descargar");
  if (sesion instanceof Response) return sesion;

  const params = new URL(request.url).searchParams;
  const filtro = leerFiltroAlumnos((nombre) => params.get(nombre) ?? "");
  try {
    const alumnos = await listarAlumnosCompleto(filtro);
    // Con filtro de ciclo o condición, de cada alumno interesan solo las inscripciones que lo cumplen.
    const cumple = (i: InscripcionAlumno) =>
      (filtro.ciclo === null || i.ciclo === filtro.ciclo) && (filtro.condicion === null || i.condicion === filtro.condicion);

    const hojaAlumnos: Celda[][] = [];
    const hojaInscripciones: Celda[][] = [];
    for (const a of alumnos) {
      const propias = a.inscripciones.filter(cumple); // ya vienen de la más reciente a la más vieja
      const ultima = propias[0];
      hojaAlumnos.push([
        a.apellido, a.nombre, a.celular,
        a.responsable.nombre, a.responsable.apellido, a.responsable.telefono, a.responsable.email,
        [...new Set(a.inscripciones.map((i) => i.ciclo))].sort().join(", "),
        ultima?.ciclo, ultima ? tipo(ultima) : "", ultima ? condicion(ultima) : "", ultima?.edad, ultima ? clases(ultima) : "",
        a.revisar,
      ]);
      for (const i of propias) {
        hojaInscripciones.push([
          a.apellido, a.nombre, i.ciclo, tipo(i), condicion(i), i.edad, clases(i), i.comentario, new Date(i.fecha),
          `${a.responsable.nombre} ${a.responsable.apellido}`, a.responsable.telefono, a.responsable.email,
        ]);
      }
    }

    return await respuestaXlsx(`alumnos-${hoyArgentina()}.xlsx`, [
      {
        nombre: "Alumnos",
        columnas: [
          "Apellido", "Nombre", "Celular del alumno",
          "Nombre del responsable", "Apellido del responsable", "Teléfono del responsable", "Email del responsable",
          "Ciclos", "Último ciclo", "Tipo", "Condición", "Edad", "Disciplinas", "Para revisar",
        ],
        filas: hojaAlumnos,
      },
      {
        nombre: "Inscripciones",
        columnas: [
          "Apellido", "Nombre", "Ciclo", "Tipo", "Condición", "Edad", "Disciplinas", "Comentario", "Fecha",
          "Responsable", "Teléfono", "Email",
        ],
        filas: hojaInscripciones,
      },
    ]);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "No se pudo preparar la descarga." }, { status: 500 });
  }
}
