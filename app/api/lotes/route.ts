import { exigirApi } from "@/lib/auth-servidor";
import { crearLote, ErrorValidacion } from "@/lib/repo";

export async function POST(request: Request) {
  const sesion = await exigirApi("qr");
  if (sesion instanceof Response) return sesion;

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
