"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const CAMPO = "w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-zinc-400";
const BOTON = "rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800 disabled:opacity-40";
const BOTON_PRINCIPAL = "rounded-md bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-white disabled:opacity-40";

async function enviar(url: string, method: "POST" | "PATCH", body: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return null;
    return (await res.json().catch(() => ({}))).error || "No se pudo guardar";
  } catch {
    return "Sin conexión";
  }
}

/** Botón que ejecuta una acción sobre el alumno, con confirmación opcional. */
export function BotonAccion({
  alumnoId,
  cuerpo,
  etiqueta,
  confirmar,
  principal,
}: {
  alumnoId: number;
  cuerpo: Record<string, unknown>;
  etiqueta: string;
  confirmar?: string;
  principal?: boolean;
}) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ejecutar() {
    if (confirmar && !window.confirm(confirmar)) return;
    setOcupado(true);
    setError(null);
    const e = await enviar(`/api/alumnos/${alumnoId}`, "POST", cuerpo);
    setOcupado(false);
    if (e) setError(e);
    else router.refresh();
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={principal ? BOTON_PRINCIPAL : BOTON} disabled={ocupado} onClick={ejecutar}>
        {ocupado ? "Guardando…" : etiqueta}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  );
}

/** Nombre del alumno con un formulario para corregirlo. */
export function EditarAlumno({ id, nombre, apellido, celular }: { id: number; nombre: string; apellido: string; celular: string | null }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setOcupado(true);
    setError(null);
    const err = await enviar(`/api/alumnos/${id}`, "PATCH", {
      nombre: datos.get("nombre"),
      apellido: datos.get("apellido"),
      celular: datos.get("celular"),
    });
    setOcupado(false);
    if (err) return setError(err);
    setAbierto(false);
    router.refresh();
  }

  if (!abierto) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">
          {apellido}, {nombre}
        </h1>
        <button type="button" className={BOTON} onClick={() => setAbierto(true)}>
          Corregir datos
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={guardar} className="max-w-xl space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-zinc-400">Nombre</span>
          <input name="nombre" defaultValue={nombre} required maxLength={60} className={CAMPO} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-zinc-400">Apellido</span>
          <input name="apellido" defaultValue={apellido} required maxLength={60} className={CAMPO} />
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="text-zinc-400">Celular del alumno (opcional)</span>
        <input name="celular" defaultValue={celular ?? ""} inputMode="numeric" maxLength={20} className={CAMPO} />
      </label>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button className={BOTON_PRINCIPAL} disabled={ocupado}>
          {ocupado ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" className={BOTON} onClick={() => setAbierto(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
