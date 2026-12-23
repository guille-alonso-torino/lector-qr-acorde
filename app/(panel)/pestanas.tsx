"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Encabezado de un módulo con sus pantallas como pestañas. Con una sola pantalla, queda solo el título. */
export default function Pestanas({ titulo, enlaces }: { titulo: string; enlaces: { href: string; texto: string }[] }) {
  const path = usePathname();
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-zinc-800 pb-3">
      <h1 className="text-xl font-semibold">{titulo}</h1>
      {enlaces.length > 1 && (
        <nav className="flex gap-1">
          {enlaces.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                path === m.href ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              {m.texto}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
