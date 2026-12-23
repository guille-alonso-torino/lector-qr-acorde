"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { dentroDe, type EnlaceMenu } from "@/lib/permisos";

/** `enlaces` ya viene filtrado por lo que el rol del usuario puede abrir. */
export default function Nav({ nombre, rol, enlaces }: { nombre: string; rol: string; enlaces: EnlaceMenu[] }) {
  const path = usePathname();

  async function salir() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const estilo = (activo: boolean) =>
    `rounded-md px-3 py-2 text-sm font-medium ${activo ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"}`;

  return (
    <header className="border-b border-zinc-800 bg-zinc-950/80">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-1 gap-y-1 px-4 py-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="ACORDE" className="mr-3 h-11 w-auto" />
        {enlaces.map((l) => (
          <Link key={l.href} href={l.href} className={estilo(path === l.href || dentroDe(path, l.rutas))}>
            {l.texto}
          </Link>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <Link href="/cuenta" className={`${estilo(path === "/cuenta")} text-right leading-tight`} title="Mi cuenta">
            <span className="block max-w-40 truncate">{nombre}</span>
            <span className="block text-xs font-normal text-zinc-500">{rol}</span>
          </Link>
          <button onClick={salir} className="px-2 py-2 text-sm text-zinc-500 hover:text-white">
            Salir
          </button>
        </div>
      </nav>
    </header>
  );
}
