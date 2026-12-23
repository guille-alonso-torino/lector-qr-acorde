import { exigirPagina } from "@/lib/auth-servidor";
import Pestanas from "../pestanas";

// Usuarios y, solo para administradores, los roles y sus permisos.
export default async function UsuariosLayout({ children }: { children: React.ReactNode }) {
  const sesion = await exigirPagina();
  const enlaces = [{ href: "/usuarios", texto: "Usuarios" }];
  if (sesion.esAdmin) enlaces.push({ href: "/usuarios/roles", texto: "Roles y permisos" });
  return (
    <>
      <Pestanas titulo="Usuarios" enlaces={enlaces} />
      {children}
    </>
  );
}
