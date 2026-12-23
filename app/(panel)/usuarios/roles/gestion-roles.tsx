"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PANTALLAS } from "@/lib/permisos";
import type { Rol } from "@/lib/roles";

const CAMPO = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 outline-none focus:border-zinc-400";
const BOTON = "rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800 disabled:opacity-40";
const BOTON_PRINCIPAL = "rounded-md bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-white disabled:opacity-40";
const TARJETA = "space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4";

async function enviar(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok) return null;
    return (await res.json().catch(() => ({}))).error || "No se pudo guardar";
  } catch {
    return "Sin conexión";
  }
}

const cuantos = (n: number) => (n === 0 ? "Sin usuarios" : `${n} ${n === 1 ? "usuario" : "usuarios"}`);
const iguales = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Por cada pantalla: si el rol la ve y qué acciones puede hacer en ella. */
function EditorPermisos({ nombre, valor, onChange }: { nombre: string; valor: string[]; onChange: (v: string[]) => void }) {
  function alternar(permiso: string, pantalla: string) {
    if (valor.includes(permiso)) {
      // Sin "ver" la pantalla, sus acciones no tienen sentido: se quitan juntas.
      onChange(valor.filter((p) => (permiso.endsWith(".ver") ? !p.startsWith(`${pantalla}.`) : p !== permiso)));
    } else {
      onChange([...valor, permiso]);
    }
  }
  return (
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {PANTALLAS.map((p) => {
        const ve = valor.includes(`${p.id}.ver`);
        return (
          <fieldset key={p.id} className="space-y-1.5 text-sm">
            <legend className="mb-1 font-medium">{p.titulo}</legend>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                aria-label={`${nombre}: ${p.titulo}, ${p.ver}`}
                checked={ve}
                onChange={() => alternar(`${p.id}.ver`, p.id)}
              />
              <span>{p.ver}</span>
            </label>
            {p.acciones.map((a) => (
              <label key={a.id} className={`ml-6 flex items-start gap-2 ${ve ? "" : "text-zinc-600"}`}>
                <input
                  type="checkbox"
                  className="mt-0.5"
                  aria-label={`${nombre}: ${p.titulo}, ${a.texto}`}
                  disabled={!ve}
                  checked={valor.includes(`${p.id}.${a.id}`)}
                  onChange={() => alternar(`${p.id}.${a.id}`, p.id)}
                />
                <span>{a.texto}</span>
              </label>
            ))}
          </fieldset>
        );
      })}
    </div>
  );
}

function TarjetaRol({ rol }: { rol: Rol }) {
  const router = useRouter();
  const [nombre, setNombre] = useState(rol.nombre);
  const [permisos, setPermisos] = useState<string[]>(rol.permisos);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const cambiado = nombre.trim() !== rol.nombre || !iguales(permisos, rol.permisos);

  async function ejecutar(accion: () => Promise<string | null>, mensaje: string) {
    setOcupado(true);
    setError("");
    setAviso("");
    const fallo = await accion();
    setOcupado(false);
    if (fallo) return setError(fallo);
    setAviso(mensaje);
    router.refresh();
  }

  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    ejecutar(() => enviar(`/api/roles/${rol.clave}`, "PATCH", { nombre, permisos }), "Guardado");
  };
  const borrar = () => {
    if (!window.confirm(`¿Borrar el rol «${rol.nombre}»?`)) return;
    ejecutar(() => enviar(`/api/roles/${rol.clave}`, "DELETE"), "");
  };

  return (
    <form onSubmit={guardar} className={TARJETA}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block w-full max-w-sm space-y-1.5">
          <span className="text-sm text-zinc-400">Nombre del rol</span>
          <input required maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} className={CAMPO} />
        </label>
        <span className="pb-2 text-sm text-zinc-500">{cuantos(rol.usuarios)}</span>
      </div>
      <EditorPermisos nombre={rol.nombre} valor={permisos} onChange={setPermisos} />
      <div className="flex flex-wrap items-center gap-2">
        <button className={BOTON_PRINCIPAL} disabled={ocupado || !cambiado}>
          {ocupado ? "Guardando…" : "Guardar cambios"}
        </button>
        <button
          type="button"
          className={BOTON}
          disabled={ocupado || rol.usuarios > 0}
          title={rol.usuarios > 0 ? "Para borrarlo, primero pasá sus usuarios a otro rol" : undefined}
          onClick={borrar}
        >
          Borrar rol
        </button>
        {error && <span className="text-sm text-red-400">{error}</span>}
        {aviso && !cambiado && <span className="text-sm text-green-400">{aviso}</span>}
      </div>
    </form>
  );
}

function NuevoRol() {
  const router = useRouter();
  const [nombre, setNombre] = useState("");
  const [permisos, setPermisos] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    setAviso("");
    const fallo = await enviar("/api/roles", "POST", { nombre, permisos });
    setOcupado(false);
    if (fallo) return setError(fallo);
    setAviso(`Rol «${nombre.trim()}» creado. Ya se puede asignar desde Usuarios.`);
    setNombre("");
    setPermisos([]);
    router.refresh();
  }

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Nuevo rol</h2>
      <form onSubmit={crear} className={TARJETA}>
        <label className="block max-w-sm space-y-1.5">
          <span className="text-sm text-zinc-400">Nombre del rol</span>
          <input required maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Por ejemplo: Profesor" className={CAMPO} />
        </label>
        <EditorPermisos nombre="Nuevo rol" valor={permisos} onChange={setPermisos} />
        <div className="flex flex-wrap items-center gap-3">
          <button className={BOTON_PRINCIPAL} disabled={ocupado}>
            {ocupado ? "Creando…" : "Crear rol"}
          </button>
          {error && <span className="text-sm text-red-400">{error}</span>}
          {aviso && <span className="text-sm text-green-400">{aviso}</span>}
        </div>
      </form>
    </section>
  );
}

export default function GestionRoles({ roles }: { roles: Rol[] }) {
  return (
    <div className="space-y-8">
      <p className="max-w-3xl text-sm text-zinc-400">
        Cada usuario tiene un rol, y el rol define qué pantallas ve y qué puede hacer en ellas. Los cambios rigen al
        instante, sin que nadie tenga que volver a entrar.
      </p>
      <section className="space-y-4">
        {roles.map((r) =>
          r.esAdmin ? (
            <div key={r.clave} className={TARJETA}>
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h2 className="font-semibold">{r.nombre}</h2>
                <span className="text-sm text-zinc-500">{cuantos(r.usuarios)}</span>
              </div>
              <p className="text-sm text-zinc-400">
                Ve todas las pantallas y puede hacer todo, incluido gestionar roles y permisos. Este rol es fijo: no se
                modifica ni se borra.
              </p>
            </div>
          ) : (
            <TarjetaRol key={r.clave} rol={r} />
          ),
        )}
      </section>
      <NuevoRol />
    </div>
  );
}
