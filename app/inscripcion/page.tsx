import Link from "next/link";
import { CICLO_INSCRIPCION } from "@/lib/oferta";

function Flecha({ izquierda }: { izquierda?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-9 w-9 ${izquierda ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M4 12h16M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function PortadaInscripcion() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-4 py-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/publico/portada.jpg" alt="ACORDE, academia de música" width={1100} height={1367} className="h-auto w-full" />
      <div className="my-4 flex items-center gap-6 text-black">
        <Flecha />
        <Link
          href="/inscripcion/formulario"
          className="rounded bg-[#f5eeb7] px-6 py-3 text-lg tracking-wide text-black shadow-sm transition hover:brightness-95"
        >
          INSCRIPCIONES {CICLO_INSCRIPCION}
        </Link>
        <Flecha izquierda />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/publico/portada-pie.jpg" alt="" width={1100} height={304} className="h-auto w-full" />
    </main>
  );
}
