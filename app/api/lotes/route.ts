import { exigirApi } from "@/lib/auth-servidor";
import { crearLote, ErrorValidacion, type Destino } from "@/lib/repo";

/** Genera un lote de entradas para una familia de ACORDE (`responsableId`) o para un invitado (`invitado`). */
export async function POST(request: Request) {
  const sesion = await exigirApi("generar.ver");
  if (sesion instanceof Response) return sesion;

  const body = await request.json().catch(() => ({}));
  const destino: Destino =
    body?.responsableId !== undefined && body?.responsableId !== null
      ? { responsableId: Number(body.responsableId) }
      : { invitado: String(body?.invitado ?? "") };
  try {
    return Response.json(await crearLote(destino, Number(body?.cantidad)));
  } catch (e) {
    if (e instanceof ErrorValidacion) {
      return Response.json({ error: e.message }, { status: 400 });
    }
    console.error(e);
    return Response.json({ error: "Error al generar las entradas." }, { status: 500 });
  }
}
