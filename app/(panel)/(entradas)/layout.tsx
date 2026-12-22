import SubnavEntradas from "./subnav";

// Módulo de entradas QR: resumen, generar y leer comparten este encabezado.
export default function EntradasLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SubnavEntradas />
      {children}
    </>
  );
}
