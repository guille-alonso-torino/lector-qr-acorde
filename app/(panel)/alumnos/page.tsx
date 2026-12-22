import { exigirPagina } from "@/lib/auth-servidor";

export default async function AlumnosPage() {
  await exigirPagina("alumnos");
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-semibold">Alumnos</h1>
      <p className="text-zinc-400">La gestión de alumnos va a estar disponible próximamente.</p>
    </div>
  );
}
