import Link from "next/link";
import { exigirPagina } from "@/lib/auth-servidor";
import { MAX_FILAS_IMPORTACION } from "@/lib/importar-alumnos";
import FormImportar from "./form-importar";

/** Importación masiva de alumnos desde una planilla. */
export default async function ImportarAlumnosPage() {
  await exigirPagina("alumnos.importar");
  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-zinc-400">
          <Link href="/alumnos" className="underline-offset-2 hover:underline">
            ← Alumnos
          </Link>
        </p>
        <h1 className="text-xl font-semibold">Importar alumnos</h1>
        <p className="text-sm text-zinc-400">
          Carga muchos alumnos de una vez desde una planilla de Excel. Solo <b>agrega</b> lo que falta: no modifica ni
          borra alumnos, familias ni inscripciones ya cargados, así que subir dos veces el mismo archivo no duplica nada.
        </p>
      </div>
      <FormImportar maxFilas={MAX_FILAS_IMPORTACION} />
    </div>
  );
}
