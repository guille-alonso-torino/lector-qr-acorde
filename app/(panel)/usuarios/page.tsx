import { exigirPagina } from "@/lib/auth-servidor";
import { listarUsuarios } from "@/lib/usuarios";
import GestionUsuarios from "./gestion-usuarios";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const sesion = await exigirPagina("usuarios");
  const usuarios = await listarUsuarios();
  return <GestionUsuarios usuarios={usuarios} miId={sesion.id} />;
}
