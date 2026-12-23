"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { descargarImagenes, descargarPdf, dibujarEntrada, type DatosLote } from "@/lib/entradas-cliente";
import type { Familia } from "@/lib/repo";
import BotonesDescarga from "../botones-descarga";

type Formato = "png" | "pdf";
type Tipo = "acorde" | "invitado";

const CAMPO = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 outline-none focus:border-zinc-400";
const PESTANA = (activa: boolean) =>
  `rounded-md px-3 py-1.5 text-sm font-medium ${activa ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"}`;

/** Buscador de familias de ACORDE: por nombre del responsable o de cualquiera de sus alumnos. */
function ElegirFamilia({ elegida, onElegir }: { elegida: Familia | null; onElegir: (f: Familia | null) => void }) {
  const [consulta, setConsulta] = useState("");
  const [resultado, setResultado] = useState<{ consulta: string; familias: Familia[]; hayMas: boolean; error?: boolean } | null>(null);
  const texto = consulta.trim();

  useEffect(() => {
    if (texto.length < 2) return;
    const cancelar = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const res = await fetch(`/api/familias?q=${encodeURIComponent(texto)}`, { signal: cancelar.signal });
        const datos = await res.json();
        if (!res.ok) throw new Error();
        setResultado({ consulta: texto, familias: datos.familias ?? [], hayMas: !!datos.hayMas });
      } catch {
        if (!cancelar.signal.aborted) setResultado({ consulta: texto, familias: [], hayMas: false, error: true });
      }
    }, 300);
    return () => {
      clearTimeout(espera);
      cancelar.abort();
    };
  }, [texto]);

  if (elegida) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-lg border border-zinc-600 bg-zinc-900 px-3 py-2.5">
        <div className="min-w-0">
          <p className="font-medium">{elegida.nombre}</p>
          {elegida.alumnos.length > 0 && (
            <p className="text-sm text-zinc-400">
              {elegida.alumnos.length === 1 ? "Alumno" : "Alumnos"}: {elegida.alumnos.join(", ")}
            </p>
          )}
        </div>
        <button type="button" className="shrink-0 text-sm text-zinc-400 underline underline-offset-2 hover:text-white" onClick={() => onElegir(null)}>
          Cambiar
        </button>
      </div>
    );
  }

  // Solo vale el resultado de lo que está escrito ahora.
  const actual = texto.length >= 2 && resultado?.consulta === texto ? resultado : null;
  return (
    <div className="space-y-2">
      <input
        autoFocus
        value={consulta}
        onChange={(e) => setConsulta(e.target.value)}
        placeholder="Nombre del alumno o del padre o madre"
        aria-label="Buscar familia"
        className={CAMPO}
      />
      {texto.length >= 2 && !actual && <p className="text-sm text-zinc-500">Buscando…</p>}
      {actual?.error && <p className="text-sm text-red-400">No se pudo buscar. Probá de nuevo.</p>}
      {actual && !actual.error && actual.familias.length === 0 && (
        <p className="text-sm text-zinc-400">
          No hay ninguna familia con ese nombre. Si no está en la base, generá las entradas como <b>Invitado</b>.
        </p>
      )}
      {actual && actual.familias.length > 0 && (
        <ul className="divide-y divide-zinc-800 overflow-hidden rounded-lg border border-zinc-700">
          {actual.familias.map((f) => (
            <li key={f.id}>
              <button type="button" className="block w-full px-3 py-2 text-left hover:bg-zinc-800" onClick={() => onElegir(f)}>
                <span className="block font-medium">{f.nombre}</span>
                <span className="block text-sm text-zinc-400">
                  {f.alumnos.length ? f.alumnos.join(", ") : "Sin alumnos cargados"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {actual?.hayMas && <p className="text-xs text-zinc-500">Hay más resultados: escribí algo más para acotar.</p>}
    </div>
  );
}

export default function FormGenerar({ invitados, max }: { invitados: string[]; max: number }) {
  const router = useRouter();
  const [tipo, setTipo] = useState<Tipo>("acorde");
  const [familia, setFamilia] = useState<Familia | null>(null);
  const [invitado, setInvitado] = useState("");
  const [cantidad, setCantidad] = useState(1);
  const [formato, setFormato] = useState<Formato>("png");
  const [estado, setEstado] = useState<"" | "creando" | "descargando">("");
  const [error, setError] = useState("");
  const [lote, setLote] = useState<DatosLote | null>(null);

  const listo = tipo === "acorde" ? familia !== null : invitado.trim() !== "";

  async function generar(e: React.FormEvent) {
    e.preventDefault();
    if (!listo) return;
    setError("");
    setLote(null);
    setEstado("creando");
    try {
      const res = await fetch("/api/lotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tipo === "acorde" ? { responsableId: familia!.id, cantidad } : { invitado, cantidad }),
      });
      const datos = await res.json();
      if (!res.ok) throw new Error(datos.error || "Error al generar");
      setLote(datos);
      setEstado("descargando");
      await (formato === "png" ? descargarImagenes(datos) : descargarPdf(datos));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al generar");
    } finally {
      setEstado("");
    }
  }

  const etiquetaPng = cantidad === 1 ? "Imagen PNG" : "ZIP de imágenes PNG";

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <form onSubmit={generar} className="space-y-5">
        <h2 className="text-lg font-semibold">Generar entradas</h2>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-2 text-sm text-zinc-400">¿Para quién?</span>
            <button type="button" aria-pressed={tipo === "acorde"} className={PESTANA(tipo === "acorde")} onClick={() => setTipo("acorde")}>
              Familia de ACORDE
            </button>
            <button type="button" aria-pressed={tipo === "invitado"} className={PESTANA(tipo === "invitado")} onClick={() => setTipo("invitado")}>
              Invitado
            </button>
          </div>
          {tipo === "acorde" ? (
            <ElegirFamilia elegida={familia} onElegir={setFamilia} />
          ) : (
            <>
              <input
                list="invitados"
                value={invitado}
                onChange={(e) => setInvitado(e.target.value)}
                maxLength={80}
                placeholder="Nombre y apellido"
                aria-label="Nombre del invitado"
                className={CAMPO}
              />
              <datalist id="invitados">
                {invitados.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <p className="text-xs text-zinc-500">Para alguien que no está cargado en ACORDE. Las entradas salen a este nombre.</p>
            </>
          )}
        </div>

        <label className="block space-y-1.5">
          <span className="block text-sm text-zinc-400">Cantidad (máximo {max})</span>
          <input
            type="number"
            required
            min={1}
            max={max}
            value={cantidad}
            onChange={(e) => setCantidad(Math.max(1, Math.min(max, Number(e.target.value) || 1)))}
            className="w-32 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 tabular-nums outline-none focus:border-zinc-400"
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm text-zinc-400">Formato de descarga</legend>
          {(
            [
              ["png", etiquetaPng],
              ["pdf", "PDF (una entrada por página)"],
            ] as const
          ).map(([valor, texto]) => (
            <label key={valor} className="flex items-center gap-2">
              <input
                type="radio"
                name="formato"
                checked={formato === valor}
                onChange={() => setFormato(valor)}
                className="accent-white"
              />
              {texto}
            </label>
          ))}
        </fieldset>

        <button
          disabled={!!estado || !listo}
          className="rounded-lg bg-white px-5 py-2.5 font-semibold text-black disabled:opacity-40"
        >
          {estado === "creando" ? "Creando…" : estado === "descargando" ? "Preparando descarga…" : "Generar y descargar"}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </form>

      {lote && (
        <div className="space-y-4">
          <div>
            <h2 className="font-semibold">
              Lote #{lote.id} · {lote.cliente}
            </h2>
            <p className="text-sm text-zinc-400">
              {lote.entradas.length} {lote.entradas.length === 1 ? "entrada generada" : "entradas generadas"}.
              Si la descarga no arrancó, usá los botones:
            </p>
          </div>
          <BotonesDescarga lote={lote} cantidad={lote.entradas.length} />
          <VistaPrevia lote={lote} />
        </div>
      )}
    </div>
  );
}

function VistaPrevia({ lote }: { lote: DatosLote }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelado = false;
    dibujarEntrada(lote.entradas[0], lote.cliente).then((canvas) => {
      if (cancelado || !ref.current) return;
      canvas.className = "w-full max-w-xs rounded-xl border border-zinc-800";
      ref.current.replaceChildren(canvas);
    });
    return () => {
      cancelado = true;
    };
  }, [lote]);
  return <div ref={ref} aria-label="Vista previa de la primera entrada" />;
}
