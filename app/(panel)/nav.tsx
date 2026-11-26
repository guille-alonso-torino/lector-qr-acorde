"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", texto: "Resumen" },
  { href: "/generar", texto: "Generar" },
  { href: "/leer", texto: "Leer" },
];

export default function Nav() {
  const path = usePathname();

  async function salir() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <header className="border-b border-zinc-800 bg-zinc-950/80">
      <nav className="mx-auto flex max-w-5xl items-center gap-1 px-4 py-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="ACORDE" className="mr-3 h-11 w-auto" />
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-md px-3 py-2 text-sm font-medium ${
              path === l.href ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            {l.texto}
          </Link>
        ))}
        <button onClick={salir} className="ml-auto px-2 py-2 text-sm text-zinc-500 hover:text-white">
          Salir
        </button>
      </nav>
    </header>
  );
}
