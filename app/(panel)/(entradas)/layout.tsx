import { exigirPagina } from "@/lib/auth-servidor";
import { MENU_ENTRADAS, puede } from "@/lib/permisos";
import Pestanas from "../pestanas";

// Módulo de entradas QR: resumen, generar y leer comparten este encabezado,
// que muestra solo las pantallas que el rol puede abrir.
export default async function EntradasLayout({ children }: { children: React.ReactNode }) {
  const sesion = await exigirPagina();
  const enlaces = MENU_ENTRADAS.filter((m) => puede(sesion, m.permiso)).map(({ href, texto }) => ({ href, texto }));
  return (
    <>
      <Pestanas titulo="Entradas QR" enlaces={enlaces} />
      {children}
    </>
  );
}
