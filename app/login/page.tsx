"use client";

import { useState } from "react";

export default function LoginPage() {
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clave }),
    });
    if (res.ok) {
      window.location.href = "/";
      return;
    }
    setEnviando(false);
    setError("Clave incorrecta");
    setClave("");
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <form onSubmit={entrar} className="w-full max-w-xs space-y-5 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="ACORDE" className="mx-auto h-28 w-auto" />
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          placeholder="Clave"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-center text-lg outline-none focus:border-zinc-400"
        />
        <button
          disabled={enviando || !clave}
          className="w-full rounded-lg bg-white py-3 font-semibold text-black disabled:opacity-40"
        >
          {enviando ? "Verificando…" : "Ingresar"}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </form>
    </main>
  );
}
