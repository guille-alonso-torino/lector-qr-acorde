import { eleccionAnterior, ErrorLimite, limitar, origenDe } from "@/lib/preinscripcion";

// Ruta pública (sin sesión): dice qué eligió antes un alumno, para ofrecerle continuar.
// Solo responde si coinciden el nombre del alumno y el teléfono o email del padre o madre.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ encontrado: false });
  try {
    await limitar("anterior", origenDe(request), 60, 60);
    return Response.json(await eleccionAnterior(body));
  } catch (e) {
    if (e instanceof ErrorLimite) return Response.json({ encontrado: false, limite: true }, { status: 429 });
    console.error(e);
    return Response.json({ encontrado: false }, { status: 500 });
  }
}
