import { exigirApi } from "@/lib/auth-servidor";
import { obtenerLote } from "@/lib/repo";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const sesion = await exigirApi("entradas.ver");
  if (sesion instanceof Response) return sesion;

  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "Lote inválido" }, { status: 400 });
  const lote = await obtenerLote(id);
  if (!lote) return Response.json({ error: "Lote no encontrado" }, { status: 404 });
  return Response.json(lote);
}
