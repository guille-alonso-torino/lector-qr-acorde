import { redirect } from "next/navigation";
import { hayUsuarios } from "@/lib/usuarios";
import FormConfigurar from "./form-configurar";

export const dynamic = "force-dynamic";

export default async function ConfigurarPage() {
  // Sólo existe mientras no haya ningún usuario.
  if (await hayUsuarios()) redirect("/login");
  return <FormConfigurar />;
}
