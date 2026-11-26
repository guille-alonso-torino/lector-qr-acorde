"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { descargarImagenes, descargarPdf, dibujarEntrada, type DatosLote } from "@/lib/entradas-cliente";
import BotonesDescarga from "../botones-descarga";

type Formato = "png" | "pdf";

export default function FormGenerar({ clientes, max }: { clientes: string[]; max: number }) {
  const router = useRouter();
  const [cliente, setCliente] = useState("");
  const [cantidad, setCantidad] = useState(1);
  const [formato, setFormato] = useState<Formato>("png");
  const [estado, setEstado] = useState<"" | "creando" | "descargando">("");
  const [error, setError] = useState("");
  const [lote, setLote] = useState<DatosLote | null>(null);

  async function generar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLote(null);
    setEstado("creando");
    try {
      const res = await fetch("/api/lotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cliente, cantidad }),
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
        <h1 className="text-xl font-semibold">Generar entradas</h1>

        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Cliente</span>
          <input
            required
            list="clientes"
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
            placeholder="Nombre y apellido"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 outline-none focus:border-zinc-400"
          />
          <datalist id="clientes">
            {clientes.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Cantidad (máximo {max})</span>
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
          disabled={!!estado || !cliente.trim()}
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
