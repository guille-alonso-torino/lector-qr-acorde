"use client";

import { useState } from "react";

const CAMPO = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 outline-none focus:border-zinc-400";

export default function FormClave() {
  const vacio = { actual: "", nueva: "", repetir: "" };
  const [f, setF] = useState(vacio);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setListo(false);
    if (f.nueva !== f.repetir) return setError("Las claves nuevas no coinciden.");
    setOcupado(true);
    setError("");
    try {
      const res = await fetch("/api/cuenta/clave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actual: f.actual, nueva: f.nueva }),
      });
      if (res.ok) {
        setListo(true);
        setF(vacio);
      } else {
        setError((await res.json().catch(() => ({}))).error || "No se pudo cambiar la clave");
      }
    } catch {
      setError("Sin conexión");
    }
    setOcupado(false);
  }

  const campo = (nombre: keyof typeof f, autoComplete: string) => ({
    type: "password",
    required: true,
    autoComplete,
    value: f[nombre],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [nombre]: e.target.value }),
    className: CAMPO,
  });

  return (
    <form onSubmit={guardar} className="space-y-4">
      <h2 className="text-lg font-semibold">Cambiar mi clave</h2>
      <label className="block space-y-1.5">
        <span className="text-sm text-zinc-400">Clave actual</span>
        <input {...campo("actual", "current-password")} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-zinc-400">Clave nueva (mínimo 8 caracteres)</span>
        <input minLength={8} {...campo("nueva", "new-password")} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-zinc-400">Repetir la clave nueva</span>
        <input minLength={8} {...campo("repetir", "new-password")} />
      </label>
      <button disabled={ocupado} className="rounded-lg bg-white px-5 py-2.5 font-semibold text-black disabled:opacity-40">
        {ocupado ? "Guardando…" : "Cambiar clave"}
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {listo && <p className="text-sm text-green-400">Clave cambiada. Las demás sesiones abiertas se cerraron.</p>}
    </form>
  );
}
