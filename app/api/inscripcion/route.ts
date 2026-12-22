import { ErrorCampos, ErrorLimite, limitar, origenDe, registrarPreinscripcion } from "@/lib/preinscripcion";

// Ruta pública (sin sesión): recibe el formulario de preinscripción.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "Datos inválidos" }, { status: 400 });

  // Campo trampa: las personas no lo ven; si viene con algo, es un robot. Se le responde como si nada.
  if (typeof body.sitio === "string" && body.sitio.trim() !== "") return Response.json({ ok: true });

  try {
    await limitar("preinscripcion", origenDe(request), 20, 60);
    await registrarPreinscripcion(body);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorCampos) return Response.json({ error: "Revisá los datos marcados.", campos: e.campos }, { status: 400 });
    if (e instanceof ErrorLimite) {
      return Response.json({ error: "Se enviaron demasiados formularios desde esta conexión. Probá de nuevo en un rato." }, { status: 429 });
    }
    console.error(e);
    return Response.json({ error: "No se pudo enviar la preinscripción. Probá de nuevo en unos minutos." }, { status: 500 });
  }
}
