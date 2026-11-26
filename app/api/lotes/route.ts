import { exigirSesion } from "@/lib/auth";
import { crearLote, ErrorValidacion } from "@/lib/repo";

export async function POST(request: Request) {
  const noAuth = await exigirSesion(request);
  if (noAuth) return noAuth;

  const body = await request.json().catch(() => ({}));
  try {
    const lote = await crearLote(String(body?.cliente ?? ""), Number(body?.cantidad));
    return Response.json(lote);
  } catch (e) {
    if (e instanceof ErrorValidacion) {
      return Response.json({ error: e.message }, { status: 400 });
    }
    console.error(e);
    return Response.json({ error: "Error al generar las entradas." }, { status: 500 });
  }
}
