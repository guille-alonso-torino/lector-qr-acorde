"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { DetalleFila, ResultadoImportacion } from "@/lib/importar-alumnos";

const BOTON = "rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800 disabled:opacity-40";
const BOTON_PRINCIPAL = "rounded-md bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-white disabled:opacity-40";
const TARJETA = "space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4";
const MAX_DETALLE = 300;

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function queHace(d: DetalleFila): string {
  const partes = [
    d.alumnoEstado === "nuevo" ? (d.familia === "nueva" ? "Alumno nuevo, familia nueva" : "Alumno nuevo en una familia ya cargada") : "El alumno ya está cargado",
    d.inscripcion === "nueva" ? "se agrega la inscripción" : d.inscripcion === "ya_existe" ? "ya tiene esa inscripción" : "sin inscripción",
  ];
  return partes.join("; ");
}

export default function FormImportar({ maxFilas }: { maxFilas: number }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [estado, setEstado] = useState<"" | "analizando" | "importando">("");
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);

  async function enviar(f: File, aplicar: boolean) {
    setEstado(aplicar ? "importando" : "analizando");
    setError("");
    if (!aplicar) setResultado(null);
    try {
      const cuerpo = new FormData();
      cuerpo.set("archivo", f);
      if (aplicar) cuerpo.set("aplicar", "1");
      const res = await fetch("/api/alumnos/importar", { method: "POST", body: cuerpo });
      const datos = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(datos.error || "No se pudo procesar el archivo.");
      setResultado(datos);
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Sin conexión. Probá de nuevo.");
    } finally {
      setEstado("");
    }
  }

  function elegir(f: File | null) {
    setArchivo(f);
    setResultado(null);
    setError("");
    if (f) enviar(f, false);
  }

  function reiniciar() {
    if (entrada.current) entrada.current.value = "";
    elegir(null);
  }

  const t = resultado?.totales;
  const hayCambios = !!t && t.familiasNuevas + t.alumnosNuevos + t.inscripcionesNuevas > 0;
  const avisos = resultado?.detalle.filter((d) => d.aviso) ?? [];

  return (
    <div className="space-y-5">
      <section className={TARJETA}>
        <h2 className="font-semibold">1. Completá la plantilla</h2>
        <p className="text-sm text-zinc-400">
          Una fila por alumno y por ciclo. La segunda hoja del archivo explica cada columna. Los títulos de la primera
          fila no se cambian.
        </p>
        <a href="/api/alumnos/importar" download className={`${BOTON} inline-block`}>
          Descargar plantilla
        </a>
      </section>

      <section className={TARJETA}>
        <h2 className="font-semibold">2. Subí el archivo</h2>
        <p className="text-sm text-zinc-400">
          Excel (.xlsx) o CSV, hasta {maxFilas} filas. Primero se revisa y se muestra qué va a pasar: no se guarda nada
          hasta que confirmes.
        </p>
        <input
          ref={entrada}
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          aria-label="Archivo a importar"
          disabled={!!estado}
          onChange={(e) => elegir(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-zinc-300 file:mr-3 file:rounded-md file:border file:border-zinc-700 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-sm file:text-zinc-100 hover:file:bg-zinc-800"
        />
        {estado === "analizando" && <p className="text-sm text-zinc-400">Revisando el archivo…</p>}
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
      </section>

      {resultado && resultado.errores.length > 0 && (
        <section className="space-y-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm" role="alert">
          <h2 className="font-semibold text-red-300">
            {plural(resultado.errores.length, "fila tiene", "filas tienen")} errores: no se importó nada
          </h2>
          <p className="text-zinc-300">Corregilas en el archivo y volvé a subirlo. El número es el de la fila en Excel.</p>
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {resultado.errores.map((e) => (
              <li key={e.fila}>
                <b>Fila {e.fila}:</b> {e.mensaje}
              </li>
            ))}
          </ul>
        </section>
      )}

      {resultado && t && resultado.errores.length === 0 && (
        <section className={TARJETA}>
          <h2 className="font-semibold">{resultado.aplicado ? "Importación terminada" : "3. Revisá y confirmá"}</h2>
          <p className="text-sm text-zinc-400">
            {plural(resultado.filas, "fila leída", "filas leídas")} de «{archivo?.name}».{" "}
            {resultado.aplicado ? "Se agregaron:" : "Al importar se van a agregar:"}
          </p>
          <ul className="grid gap-2 text-sm sm:grid-cols-3">
            {(
              [
                ["Alumnos nuevos", t.alumnosNuevos],
                ["Familias nuevas", t.familiasNuevas],
                ["Inscripciones nuevas", t.inscripcionesNuevas],
              ] as const
            ).map(([titulo, valor]) => (
              <li key={titulo} className="rounded-lg border border-zinc-800 p-3">
                <p className="text-zinc-400">{titulo}</p>
                <p className="text-2xl font-semibold tabular-nums">{valor}</p>
              </li>
            ))}
          </ul>
          {(t.alumnosExistentes > 0 || t.inscripcionesRepetidas > 0) && (
            <p className="text-sm text-zinc-400">
              Sin cambios: {plural(t.alumnosExistentes, "alumno que ya estaba cargado", "alumnos que ya estaban cargados")}
              {t.inscripcionesRepetidas > 0 && ` y ${plural(t.inscripcionesRepetidas, "inscripción que ya existía", "inscripciones que ya existían")}`}.
            </p>
          )}
          {avisos.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              <p className="font-medium text-amber-300">Para tener en cuenta</p>
              <ul className="mt-1 space-y-1">
                {avisos.map((d) => (
                  <li key={d.fila}>
                    <b>Fila {d.fila}</b> ({d.alumno}): {d.aviso}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer text-zinc-400 hover:text-white">Ver fila por fila</summary>
            <div className="mt-2 max-h-80 overflow-auto rounded-lg border border-zinc-800">
              <table className="w-full text-left">
                <thead className="bg-zinc-900 text-zinc-400">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Fila</th>
                    <th className="px-3 py-1.5 font-medium">Alumno</th>
                    <th className="px-3 py-1.5 font-medium">Qué pasa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {resultado.detalle.slice(0, MAX_DETALLE).map((d) => (
                    <tr key={d.fila}>
                      <td className="px-3 py-1.5 tabular-nums">{d.fila}</td>
                      <td className="px-3 py-1.5">{d.alumno}</td>
                      <td className="px-3 py-1.5 text-zinc-300">{queHace(d)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {resultado.detalle.length > MAX_DETALLE && (
              <p className="mt-1 text-xs text-zinc-500">Se muestran las primeras {MAX_DETALLE} filas.</p>
            )}
          </details>

          {resultado.aplicado ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-green-400">Listo: los datos ya están cargados.</p>
              <Link href="/alumnos" className={BOTON}>
                Ver alumnos
              </Link>
              <button type="button" className={BOTON} onClick={reiniciar}>
                Importar otro archivo
              </button>
            </div>
          ) : hayCambios ? (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={BOTON_PRINCIPAL} disabled={!!estado || !archivo} onClick={() => archivo && enviar(archivo, true)}>
                {estado === "importando" ? "Importando…" : "Importar"}
              </button>
              <button type="button" className={BOTON} disabled={!!estado} onClick={reiniciar}>
                Cancelar
              </button>
            </div>
          ) : (
            <p className="text-sm text-zinc-300">No hay nada nuevo para importar: todo lo del archivo ya está cargado.</p>
          )}
        </section>
      )}
    </div>
  );
}
