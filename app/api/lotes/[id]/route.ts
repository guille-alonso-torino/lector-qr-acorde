import { exigirSesion } from "@/lib/auth";
import { obtenerLote } from "@/lib/repo";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const noAuth = await exigirSesion(request);
  if (noAuth) return noAuth;

  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "Lote inválido" }, { status: 400 });
  const lote = await obtenerLote(id);
  if (!lote) return Response.json({ error: "Lote no encontrado" }, { status: 404 });
  return Response.json(lote);
}
