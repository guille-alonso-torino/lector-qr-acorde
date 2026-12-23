import { exigirPagina } from "@/lib/auth-servidor";
import { listarRoles } from "@/lib/roles";
import GestionRoles from "./gestion-roles";

export const dynamic = "force-dynamic";

/** Roles y permisos: qué pantallas ve cada rol y qué puede hacer en ellas. Solo administradores. */
export default async function RolesPage() {
  await exigirPagina("admin");
  return <GestionRoles roles={await listarRoles()} />;
}
