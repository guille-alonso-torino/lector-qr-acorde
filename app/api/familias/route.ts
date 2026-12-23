import { exigirApi } from "@/lib/auth-servidor";
import { buscarFamilias } from "@/lib/repo";

/** Busca familias de ACORDE (por responsable o alumno) para generarles entradas. */
export async function GET(request: Request) {
  const sesion = await exigirApi("generar.ver");
  if (sesion instanceof Response) return sesion;

  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
  try {
    return Response.json(await buscarFamilias(q));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "No se pudo buscar." }, { status: 500 });
  }
}
