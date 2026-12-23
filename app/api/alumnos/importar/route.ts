import { exigirApi } from "@/lib/auth-servidor";
import { ErrorValidacion } from "@/lib/errores";
import { importarAlumnos, plantillaAlumnos } from "@/lib/importar-alumnos";
import { MAX_BYTES_ARCHIVO, TIPO_XLSX } from "@/lib/planillas";

/** Descarga la plantilla vacía para completar. */
export async function GET() {
  const sesion = await exigirApi("alumnos.importar");
  if (sesion instanceof Response) return sesion;
  return new Response(await plantillaAlumnos(), {
    headers: {
      "Content-Type": TIPO_XLSX,
      "Content-Disposition": 'attachment; filename="plantilla-alumnos.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Recibe la planilla (campo `archivo`). Sin `aplicar=1` solo la analiza y devuelve qué haría;
 * con `aplicar=1` la importa, siempre que no tenga errores.
 */
export async function POST(request: Request) {
  const sesion = await exigirApi("alumnos.importar");
  if (sesion instanceof Response) return sesion;

  // Se corta antes de leer el cuerpo si ya se sabe que es demasiado grande.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES_ARCHIVO + 100_000) {
    return Response.json({ error: "El archivo es demasiado grande (máximo 2 MB)." }, { status: 413 });
  }
  try {
    const formulario = await request.formData().catch(() => null);
    const archivo = formulario?.get("archivo");
    if (!(archivo instanceof File)) throw new ErrorValidacion("Elegí el archivo a importar.");
    if (archivo.size > MAX_BYTES_ARCHIVO) throw new ErrorValidacion("El archivo es demasiado grande (máximo 2 MB).");
    const datos = new Uint8Array(await archivo.arrayBuffer());
    return Response.json(await importarAlumnos(datos, formulario?.get("aplicar") === "1"));
  } catch (e) {
    if (e instanceof ErrorValidacion) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "No se pudo procesar el archivo." }, { status: 500 });
  }
}
