import { exigirApi, iniciarSesion } from "@/lib/auth-servidor";
import { ErrorValidacion } from "@/lib/errores";
import { cambiarClavePropia } from "@/lib/usuarios";

export async function POST(request: Request) {
  const sesion = await exigirApi();
  if (sesion instanceof Response) return sesion;

  const body = await request.json().catch(() => ({}));
  try {
    const actualizado = await cambiarClavePropia(sesion.id, body?.actual, body?.nueva);
    // Cambiar la clave invalida las demás sesiones; se renueva la de este dispositivo.
    await iniciarSesion(actualizado);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorValidacion) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "No se pudo cambiar la clave." }, { status: 500 });
  }
}
