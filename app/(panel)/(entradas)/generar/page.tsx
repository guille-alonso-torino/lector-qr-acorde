import { exigirPagina } from "@/lib/auth-servidor";
import { listarInvitados } from "@/lib/repo";
import { MAX_POR_LOTE } from "@/lib/config";
import FormGenerar from "./form-generar";

export const dynamic = "force-dynamic";

export default async function GenerarPage() {
  await exigirPagina("generar.ver");
  return <FormGenerar invitados={await listarInvitados()} max={MAX_POR_LOTE} />;
}
