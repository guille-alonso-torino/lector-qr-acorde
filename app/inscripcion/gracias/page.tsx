import Link from "next/link";

export default function GraciasPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center text-[#2c3e50]">
      <h1 className="text-4xl font-bold">¡GRACIAS!</h1>
      <p className="text-2xl font-bold leading-snug">
        Nosotros nos comunicaremos con vos,
        <br />
        después de ver los cupos disponibles!
      </p>
      <Link href="/inscripcion/formulario" className="mt-6 text-lg text-[#266798] underline underline-offset-4">
        Anotar a otro alumno
      </Link>
    </main>
  );
}
