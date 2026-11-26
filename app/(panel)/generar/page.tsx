import { listarClientes } from "@/lib/repo";
import { MAX_POR_LOTE } from "@/lib/config";
import FormGenerar from "./form-generar";

export const dynamic = "force-dynamic";

export default async function GenerarPage() {
  const clientes = await listarClientes();
  return <FormGenerar clientes={clientes} max={MAX_POR_LOTE} />;
}
