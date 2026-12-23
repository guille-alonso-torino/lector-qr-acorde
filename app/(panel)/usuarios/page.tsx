import { exigirPagina } from "@/lib/auth-servidor";
import { puede, resumenAcceso } from "@/lib/permisos";
import { listarRoles } from "@/lib/roles";
import { listarUsuarios } from "@/lib/usuarios";
import GestionUsuarios from "./gestion-usuarios";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const sesion = await exigirPagina("usuarios.ver");
  const [usuarios, roles] = await Promise.all([listarUsuarios(), listarRoles()]);
  return (
    <GestionUsuarios
      usuarios={usuarios}
      roles={roles.map((r) => ({ clave: r.clave, nombre: r.nombre, esAdmin: r.esAdmin, acceso: resumenAcceso(r) }))}
      miId={sesion.id}
      esAdmin={sesion.esAdmin}
      puedeGestionar={puede(sesion, "usuarios.gestionar")}
      puedeDescargar={puede(sesion, "usuarios.descargar")}
    />
  );
}
