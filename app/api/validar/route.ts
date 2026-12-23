import { exigirApi } from "@/lib/auth-servidor";
import { validarEntrada } from "@/lib/repo";

export async function POST(request: Request) {
  const sesion = await exigirApi("leer.ver");
  if (sesion instanceof Response) return sesion;

  const body = await request.json().catch(() => ({}));
  try {
    return Response.json(await validarEntrada(String(body?.token ?? "")));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Error al validar." }, { status: 500 });
  }
}
