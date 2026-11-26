import { exigirSesion } from "@/lib/auth";
import { validarEntrada } from "@/lib/repo";

export async function POST(request: Request) {
  const noAuth = await exigirSesion(request);
  if (noAuth) return noAuth;

  const body = await request.json().catch(() => ({}));
  try {
    return Response.json(await validarEntrada(String(body?.token ?? "")));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Error al validar." }, { status: 500 });
  }
}
