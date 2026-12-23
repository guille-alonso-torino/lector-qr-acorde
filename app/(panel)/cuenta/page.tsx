import { exigirPagina } from "@/lib/auth-servidor";
import FormClave from "./form-clave";

export default async function CuentaPage() {
  const sesion = await exigirPagina();
  return (
    <div className="max-w-sm space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Mi cuenta</h1>
        <p className="mt-1 text-zinc-400">
          {sesion.nombre} · <span className="font-mono text-sm">{sesion.usuario}</span> · {sesion.rolNombre}
        </p>
      </div>
      <FormClave />
    </div>
  );
}
