"use client";

import { useState } from "react";
import { descargarImagenes, descargarPdf, type DatosLote } from "@/lib/entradas-cliente";

type Props = {
  /** Lote ya cargado, o el id para pedirlo al servidor al hacer clic. */
  lote: DatosLote | number;
  cantidad: number;
  compacto?: boolean;
};

export default function BotonesDescarga({ lote, cantidad, compacto }: Props) {
  const [ocupado, setOcupado] = useState<"" | "png" | "pdf">("");
  const [error, setError] = useState("");

  async function obtener(): Promise<DatosLote> {
    if (typeof lote !== "number") return lote;
    const res = await fetch(`/api/lotes/${lote}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "No se pudo obtener el lote");
    return res.json();
  }

  async function bajar(tipo: "png" | "pdf") {
    setOcupado(tipo);
    setError("");
    try {
      const datos = await obtener();
      await (tipo === "png" ? descargarImagenes(datos) : descargarPdf(datos));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al descargar");
    } finally {
      setOcupado("");
    }
  }

  const base = compacto
    ? "rounded-md border border-zinc-700 px-2.5 py-1 text-xs hover:bg-zinc-800 disabled:opacity-40"
    : "rounded-lg border border-zinc-600 px-4 py-2.5 text-sm font-medium hover:bg-zinc-800 disabled:opacity-40";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className={base} disabled={!!ocupado} onClick={() => bajar("png")}>
        {ocupado === "png" ? "Generando…" : cantidad === 1 ? "PNG" : "ZIP (PNG)"}
      </button>
      <button className={base} disabled={!!ocupado} onClick={() => bajar("pdf")}>
        {ocupado === "pdf" ? "Generando…" : "PDF"}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </div>
  );
}
