import type { Metadata } from "next";
import { Cuprum } from "next/font/google";
import { CICLO_INSCRIPCION } from "@/lib/oferta";

const cuprum = Cuprum({ subsets: ["latin"], weight: ["400", "700"] });

export const metadata: Metadata = {
  title: `Inscripciones ${CICLO_INSCRIPCION} · ACORDE`,
  description: `Pre-inscripciones ${CICLO_INSCRIPCION} a la academia de música ACORDE, en Yerba Buena.`,
};

// Pantallas públicas, sin sesión. "tema-publico" activa el tema claro (ver globals.css).
export default function InscripcionLayout({ children }: { children: React.ReactNode }) {
  return <div className={`tema-publico flex flex-1 flex-col ${cuprum.className}`}>{children}</div>;
}
