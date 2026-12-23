import "server-only";
import JSZip from "jszip";
import { ErrorValidacion } from "./errores";

// Planillas de Excel (.xlsx) y CSV: lo justo para descargar listados y leer un
// archivo de importación. Un .xlsx es un ZIP con XML adentro.

// ------------------------------------------------------------------ escribir

export type Celda = string | number | Date | null | undefined;
export type Hoja = {
  nombre: string;
  columnas: string[];
  filas: Celda[][];
  /** Deja las columnas con formato de texto, para que al tipear un teléfono Excel no lo convierta en número. */
  comoTexto?: boolean;
};

export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const ESTILO_TITULO = 1;
const ESTILO_FECHA = 2;
const ESTILO_TEXTO = 3;
const MAX_TEXTO = 32000; // Excel admite hasta 32.767 caracteres por celda

const escapar = (s: string) =>
  s
    // Caracteres que XML no admite.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** 0 → A, 25 → Z, 26 → AA… */
function letraColumna(n: number): string {
  let s = "";
  for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// Excel guarda las fechas como días desde 1900, en hora local. Argentina es UTC-3 todo el año.
const DESFASE_ARGENTINA_MS = 3 * 60 * 60 * 1000;
const serieExcel = (d: Date) => (d.getTime() - DESFASE_ARGENTINA_MS) / 86_400_000 + 25_569;

function celdaXml(valor: Celda, ref: string, estilo?: number): string {
  const s = estilo ? ` s="${estilo}"` : "";
  if (valor === null || valor === undefined || valor === "") return "";
  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? "" : `<c r="${ref}" s="${ESTILO_FECHA}"><v>${serieExcel(valor)}</v></c>`;
  }
  if (typeof valor === "number") return Number.isFinite(valor) ? `<c r="${ref}"${s}><v>${valor}</v></c>` : "";
  // Texto en línea: Excel nunca lo interpreta como fórmula.
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapar(String(valor).slice(0, MAX_TEXTO))}</t></is></c>`;
}

function hojaXml(hoja: Hoja): string {
  const columnas = hoja.columnas.length;
  const anchos = hoja.columnas.map((titulo, i) => {
    let largo = titulo.length;
    for (const fila of hoja.filas) {
      const v = fila[i];
      const texto = v instanceof Date ? "00/00/0000 00:00" : v === null || v === undefined ? "" : String(v);
      if (texto.length > largo) largo = texto.length;
    }
    return Math.min(60, Math.max(8, largo + 2));
  });
  const cols = anchos
    .map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"${hoja.comoTexto ? ` style="${ESTILO_TEXTO}"` : ""}/>`)
    .join("");
  const filas = [
    `<row r="1">${hoja.columnas.map((t, i) => celdaXml(t, `${letraColumna(i)}1`, ESTILO_TITULO)).join("")}</row>`,
    ...hoja.filas.map(
      (fila, f) =>
        `<row r="${f + 2}">${fila
          .slice(0, columnas)
          .map((v, i) => celdaXml(v, `${letraColumna(i)}${f + 2}`, hoja.comoTexto ? ESTILO_TEXTO : undefined))
          .join("")}</row>`,
    ),
  ];
  const rango = `A1:${letraColumna(Math.max(0, columnas - 1))}${hoja.filas.length + 1}`;
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${cols}</cols>` +
    `<sheetData>${filas.join("")}</sheetData>` +
    (hoja.filas.length ? `<autoFilter ref="${rango}"/>` : "") +
    `</worksheet>`
  );
}

const ESTILOS =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/></numFmts>` +
  `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="4">` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `</cellXfs>` +
  `</styleSheet>`;

/** Arma un archivo .xlsx con una o más hojas. La primera fila de cada una son los títulos. */
export async function crearXlsx(hojas: Hoja[]): Promise<Uint8Array<ArrayBuffer>> {
  const nombres = hojas.map((h, i) => escapar(h.nombre.replace(/[[\]:*?/\\]/g, " ").slice(0, 31) || `Hoja ${i + 1}`));
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      hojas
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join("") +
      `</Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
  );
  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>${nombres.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
      `</workbook>`,
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      hojas
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join("") +
      `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`,
  );
  zip.file("xl/styles.xml", ESTILOS);
  hojas.forEach((h, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, hojaXml(h)));
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  // Copia a un ArrayBuffer propio: es lo que acepta Response como cuerpo.
  return new Uint8Array(bytes);
}

/** Respuesta HTTP que hace que el navegador descargue la planilla. */
export async function respuestaXlsx(nombreArchivo: string, hojas: Hoja[]): Promise<Response> {
  return new Response(await crearXlsx(hojas), {
    headers: {
      "Content-Type": TIPO_XLSX,
      "Content-Disposition": `attachment; filename="${nombreArchivo.replace(/[^A-Za-z0-9._-]/g, "-")}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Fecha de hoy en Argentina, AAAA-MM-DD, para el nombre de los archivos. */
export function hoyArgentina(): string {
  return new Date(Date.now() - DESFASE_ARGENTINA_MS).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------- leer

/** Tamaño máximo de archivo que se acepta para importar. */
export const MAX_BYTES_ARCHIVO = 2 * 1024 * 1024;
const MAX_XML = 40 * 1024 * 1024;
const MAX_FILAS = 20_000;

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desescapar = (s: string) =>
  s
    .replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (todo, e: string) =>
      e[0] === "#"
        ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
        : (ENTIDADES[e] ?? todo),
    )
    // Excel escribe así los saltos de línea y otros caracteres de control.
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => (parseInt(h, 16) < 32 ? " " : String.fromCharCode(parseInt(h, 16))));

/** Junta el texto de todos los <t> de un fragmento (un texto puede venir partido en varios tramos). */
function textoDe(xml: string): string {
  let s = "";
  // Los <rPh> son guías fonéticas, no parte del texto.
  for (const m of xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) s += desescapar(m[1]);
  return s;
}

const atributo = (attrs: string, nombre: string) => new RegExp(`(?:^|\\s)${nombre}="([^"]*)"`).exec(attrs)?.[1];

function indiceColumna(ref: string): number {
  let n = 0;
  for (const c of ref.toUpperCase()) {
    if (c < "A" || c > "Z") break;
    n = n * 26 + (c.charCodeAt(0) - 64);
  }
  return n - 1;
}

/** Un número tal como lo guarda Excel, como texto legible ("3815550101", no "3.815550101E9"). */
function numeroComoTexto(v: string): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return Number.isInteger(n) ? n.toLocaleString("fullwide", { useGrouping: false }) : String(n);
}

async function leerXml(zip: JSZip, ruta: string): Promise<string | null> {
  const archivo = zip.file(ruta);
  if (!archivo) return null;
  // Tamaño ya descomprimido, según el propio ZIP: evita abrir un archivo armado para agotar la memoria.
  const declarado = (archivo as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  if (typeof declarado === "number" && declarado > MAX_XML) throw new ErrorValidacion("El archivo es demasiado grande.");
  const xml = await archivo.async("string");
  if (xml.length > MAX_XML) throw new ErrorValidacion("El archivo es demasiado grande.");
  return xml;
}

/** Lee la primera hoja de un .xlsx como una tabla de textos. */
async function leerXlsx(datos: Uint8Array): Promise<string[][]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(datos);
  } catch {
    throw new ErrorValidacion("No se pudo abrir el archivo. Tiene que ser un Excel (.xlsx) o un CSV.");
  }

  // La primera hoja según el libro; si no se puede determinar, sheet1.
  let ruta = "xl/worksheets/sheet1.xml";
  const libro = await leerXml(zip, "xl/workbook.xml");
  const relaciones = await leerXml(zip, "xl/_rels/workbook.xml.rels");
  const idHoja = libro && /<sheet\b[^>]*?\br:id="([^"]+)"/.exec(libro)?.[1];
  if (idHoja && relaciones) {
    for (const m of relaciones.matchAll(/<Relationship\b([^>]*)>/g)) {
      if (atributo(m[1], "Id") !== idHoja) continue;
      const destino = atributo(m[1], "Target");
      if (destino) ruta = destino.startsWith("/") ? destino.slice(1) : `xl/${destino}`;
    }
  }
  const hoja = (await leerXml(zip, ruta)) ?? (await leerXml(zip, "xl/worksheets/sheet1.xml"));
  if (!hoja) throw new ErrorValidacion("El archivo no tiene ninguna hoja con datos.");

  const compartidos: string[] = [];
  const textos = await leerXml(zip, "xl/sharedStrings.xml");
  if (textos) for (const m of textos.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)) compartidos.push(textoDe(m[1] ?? ""));

  const tabla: string[][] = [];
  let siguiente = 0;
  for (const fila of hoja.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(atributo(fila[1], "r"));
    const indice = Number.isInteger(r) && r >= 1 ? r - 1 : siguiente;
    siguiente = indice + 1;
    if (indice >= MAX_FILAS) throw new ErrorValidacion("El archivo tiene demasiadas filas.");
    const celdas: string[] = [];
    let columna = 0;
    for (const c of (fila[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = atributo(c[1], "r");
      const i = ref ? indiceColumna(ref) : columna;
      columna = i + 1;
      if (i < 0 || i > 200) continue;
      const tipo = atributo(c[1], "t");
      const interior = c[2] ?? "";
      const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(interior)?.[1];
      let valor = "";
      if (tipo === "inlineStr") valor = textoDe(interior);
      else if (v === undefined) valor = "";
      else if (tipo === "s") valor = compartidos[Number(v)] ?? "";
      else if (tipo === "b") valor = v === "1" ? "Sí" : "No";
      else if (tipo === "str" || tipo === "e") valor = desescapar(v);
      else valor = numeroComoTexto(v);
      celdas[i] = valor;
    }
    while (tabla.length < indice) tabla.push([]);
    tabla[indice] = Array.from(celdas, (x) => x ?? "");
  }
  return tabla;
}

/** Lee un CSV (separado por coma, punto y coma o tabulador; comillas dobles para textos con separadores). */
function leerCsv(datos: Uint8Array): string[][] {
  let texto: string;
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(datos);
  } catch {
    // Excel en Windows suele guardar los CSV en esta codificación.
    texto = new TextDecoder("windows-1252").decode(datos);
  }
  texto = texto.replace(/^\uFEFF/, "");
  const primera = texto.split(/\r?\n/, 1)[0] ?? "";
  const cuenta = (c: string) => primera.split(c).length - 1;
  const sep = [";", "\t", ","].reduce((mejor, c) => (cuenta(c) > cuenta(mejor) ? c : mejor), ",");

  const tabla: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c !== '"') celda += c;
      else if (texto[i + 1] === '"') {
        celda += '"';
        i++;
      } else entreComillas = false;
    } else if (c === '"' && celda === "") entreComillas = true;
    else if (c === sep) {
      fila.push(celda);
      celda = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(celda);
      tabla.push(fila);
      if (tabla.length > MAX_FILAS) throw new ErrorValidacion("El archivo tiene demasiadas filas.");
      fila = [];
      celda = "";
    } else celda += c;
  }
  if (celda !== "" || fila.length) {
    fila.push(celda);
    tabla.push(fila);
  }
  return tabla;
}

/** Lee un archivo subido (.xlsx o .csv) como tabla de textos: una lista de filas, cada una con sus celdas. */
export async function leerTabla(datos: Uint8Array): Promise<string[][]> {
  if (datos.length === 0) throw new ErrorValidacion("El archivo está vacío.");
  if (datos.length > MAX_BYTES_ARCHIVO) throw new ErrorValidacion("El archivo es demasiado grande (máximo 2 MB).");
  // .xlsx es un ZIP: empieza con "PK". El Excel viejo (.xls) empieza con D0 CF 11 E0.
  if (datos[0] === 0x50 && datos[1] === 0x4b) return leerXlsx(datos);
  if (datos[0] === 0xd0 && datos[1] === 0xcf) {
    throw new ErrorValidacion("Ese es el formato viejo de Excel (.xls). Guardalo como .xlsx y volvé a subirlo.");
  }
  return leerCsv(datos);
}
