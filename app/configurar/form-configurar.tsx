"use client";

import { useState } from "react";

const CAMPO =
  "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 outline-none focus:border-zinc-400";

export default function FormConfigurar() {
  const [f, setF] = useState({ claveInstalacion: "", nombre: "", usuario: "", clave: "", repetir: "" });
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const campo = (nombre: keyof typeof f) => ({
    value: f[nombre],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [nombre]: e.target.value }),
    className: CAMPO,
    required: true,
  });

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (f.clave !== f.repetir) return setError("Las claves nuevas no coinciden.");
    setEnviando(true);
    setError("");
    try {
      const res = await fetch("/api/configurar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(f),
      });
      const datos = await res.json().catch(() => ({}));
      if (res.ok) {
        window.location.href = "/usuarios";
        return;
      }
      setError(datos.error || "No se pudo crear el administrador");
    } catch {
      setError("Sin conexión");
    }
    setEnviando(false);
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <form onSubmit={crear} className="w-full max-w-sm space-y-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="ACORDE" className="mx-auto h-24 w-auto" />
        <div className="text-center">
          <h1 className="text-xl font-semibold">Crear el administrador</h1>
          <p className="mt-1 text-sm text-zinc-400">
            A partir de ahora cada persona entra con su propio usuario. Este paso se hace una sola vez.
          </p>
        </div>

        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Clave actual del sistema</span>
          <input type="password" autoComplete="off" {...campo("claveInstalacion")} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Nombre y apellido</span>
          <input autoComplete="name" {...campo("nombre")} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Usuario (para iniciar sesión)</span>
          <input autoCapitalize="none" autoCorrect="off" autoComplete="username" {...campo("usuario")} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Clave nueva (mínimo 8 caracteres)</span>
          <input type="password" autoComplete="new-password" minLength={8} {...campo("clave")} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Repetir la clave nueva</span>
          <input type="password" autoComplete="new-password" minLength={8} {...campo("repetir")} />
        </label>

        <button disabled={enviando} className="w-full rounded-lg bg-white py-3 font-semibold text-black disabled:opacity-40">
          {enviando ? "Creando…" : "Crear administrador"}
        </button>
        {error && <p className="text-center text-sm text-red-400">{error}</p>}
      </form>
    </main>
  );
}
