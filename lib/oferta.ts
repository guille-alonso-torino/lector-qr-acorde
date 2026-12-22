// Qué se ofrece en el formulario público de preinscripción.
// Se usa en el navegador y en el servidor: no importar nada con secretos.

/** Ciclo lectivo para el que se está preinscribiendo. */
export const CICLO_INSCRIPCION = 2027;

export const EDAD_MIN = 4;
export const EDAD_MAX = 15;

export type Disciplina = { nombre: string; detalle?: string };
export type GrupoEdad = { id: string; titulo: string; min: number; max: number; disciplinas: Disciplina[] };

const INSTRUMENTOS: Disciplina[] = ["Canto", "Piano", "Guitarra", "Ukelele", "Violín", "Percusión"].map((nombre) => ({ nombre }));

/** Disciplinas disponibles según la edad. */
export const GRUPOS: GrupoEdad[] = [
  {
    id: "4a5",
    titulo: "Edad 4 y 5 años",
    min: 4,
    max: 5,
    disciplinas: [
      { nombre: "Introducción musical", detalle: "canto, percusión, juegos y dinámicas rítmicas, entrenamiento del oído musical" },
    ],
  },
  { id: "6a9", titulo: "Edad 6 a 9 años", min: 6, max: 9, disciplinas: INSTRUMENTOS },
  { id: "10a15", titulo: "Edad 10 a 15 años", min: 10, max: 15, disciplinas: INSTRUMENTOS },
];

export function grupoDeEdad(edad: number): GrupoEdad | null {
  return GRUPOS.find((g) => edad >= g.min && edad <= g.max) ?? null;
}

/** Texto informativo que encabeza el formulario. */
export const INFORMACION = {
  saludo: `Hola! Les compartimos algunos datos de interés para las Pre-Inscripciones ${CICLO_INSCRIPCION} en la academia de ACORDE, un espacio en Yerba Buena para aprender y disfrutar de la Música!`,
  lugar: "Las Clases se dictan en Juan XXIII 79 - Yerba Buena (Centro Markay).",
  duracion: "Las Clases son de 1:15 hs. de duración:",
  horarios: [
    ["De 4 a 9 años el horario es de", "18:15hs a 19:30hs"],
    ["De 10 a 15 años el horario es de", "19:45hs a 21:00hs"],
  ],
  modalidad: "Trabajamos con teoría musical, técnica y repertorio. Las clases son de modalidad grupal, con cupos reducidos.",
  cierre: `Una vez llenados sus datos, nosotros vamos a contactarlos y comentarles más detalles respecto a la inscripción ${CICLO_INSCRIPCION}.`,
};

/** "Piano", "Piano y Canto", "Piano, Canto y Guitarra". */
export function enumerar(lista: string[]): string {
  if (lista.length <= 1) return lista[0] ?? "";
  return `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}`;
}
