import { exigirSesionPagina } from "@/lib/auth-servidor";
import Nav from "./nav";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await exigirSesionPagina();
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
