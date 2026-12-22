"use client";

import { useState } from "react";

const CAMPO =
  "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-lg outline-none focus:border-zinc-400";

export default function FormLogin() {
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario, clave }),
      });
      const datos = await res.json().catch(() => ({}));
      if (res.ok) {
        // Recarga completa: descarta cualquier resto de una sesión anterior.
        window.location.href = datos.inicio || "/";
        return;
      }
      setError(datos.error || "No se pudo iniciar sesión");
    } catch {
      setError("Sin conexión");
    }
    setEnviando(false);
    setClave("");
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <form onSubmit={entrar} className="w-full max-w-xs space-y-4 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="ACORDE" className="mx-auto mb-2 h-28 w-auto" />
        <input
          autoFocus
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          placeholder="Usuario"
          aria-label="Usuario"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          className={CAMPO}
        />
        <input
          type="password"
          autoComplete="current-password"
          placeholder="Clave"
          aria-label="Clave"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          className={CAMPO}
        />
        <button
          disabled={enviando || !usuario || !clave}
          className="w-full rounded-lg bg-white py-3 font-semibold text-black disabled:opacity-40"
        >
          {enviando ? "Verificando…" : "Ingresar"}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </form>
    </main>
  );
}
