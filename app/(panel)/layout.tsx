import { exigirPagina } from "@/lib/auth-servidor";
import { menuPara } from "@/lib/permisos";
import Nav from "./nav";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  // El layout sólo necesita saber quién es; cada página exige además su propio permiso.
  const sesion = await exigirPagina();
  return (
    <>
      <Nav nombre={sesion.nombre} rol={sesion.rolNombre} enlaces={menuPara(sesion)} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
