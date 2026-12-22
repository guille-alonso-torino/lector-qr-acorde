"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ETIQUETA_ROL, ROLES, type Rol } from "@/lib/permisos";
import type { Usuario } from "@/lib/usuarios";

const CAMPO = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 outline-none focus:border-zinc-400";
const BOTON_CHICO = "rounded-md border border-zinc-700 px-2.5 py-1 text-xs hover:bg-zinc-800 disabled:opacity-40";

const ACCESO_ROL: Record<Rol, string> = {
  administrador: "Ve todo y gestiona usuarios",
  secretario: "Sólo gestión de alumnos",
  asistente: "Sólo entradas QR",
};

async function enviar(url: string, method: "POST" | "PATCH", body: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return null;
    return (await res.json().catch(() => ({}))).error || "No se pudo guardar";
  } catch {
    return "Sin conexión";
  }
}

export default function GestionUsuarios({ usuarios, miId }: { usuarios: Usuario[]; miId: number }) {
  return (
    <div className="space-y-8">
      <section>
        <h1 className="mb-3 text-xl font-semibold">Usuarios</h1>
        <div className="overflow-x-auto rounded-xl border border-zinc-800">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-left text-zinc-400">
              <tr>
                <th className="px-3 py-2 font-medium">Nombre</th>
                <th className="px-3 py-2 font-medium">Usuario</th>
                <th className="px-3 py-2 font-medium">Rol</th>
                <th className="px-3 py-2 font-medium">Estado</th>
                <th className="px-3 py-2 font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {usuarios.map((u) => (
                <FilaUsuario key={u.id} u={u} soyYo={u.id === miId} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <NuevoUsuario />
    </div>
  );
}

function FilaUsuario({ u, soyYo }: { u: Usuario; soyYo: boolean }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [nuevaClave, setNuevaClave] = useState<string | null>(null);

  async function cambiar(cambios: Partial<{ rol: Rol; activo: boolean; clave: string }>, mensaje = "") {
    setOcupado(true);
    setError("");
    setAviso("");
    const fallo = await enviar(`/api/usuarios/${u.id}`, "PATCH", cambios);
    setOcupado(false);
    if (fallo) return setError(fallo);
    setNuevaClave(null);
    setAviso(mensaje);
    router.refresh();
  }

  return (
    <tr className={u.activo ? "" : "text-zinc-500"}>
      <td className="px-3 py-2">
        {u.nombre}
        {soyYo && <span className="ml-2 text-xs text-zinc-500">(vos)</span>}
      </td>
      <td className="px-3 py-2 font-mono text-xs">{u.usuario}</td>
      <td className="px-3 py-2">
        {soyYo ? (
          ETIQUETA_ROL[u.rol]
        ) : (
          <select
            aria-label={`Rol de ${u.nombre}`}
            value={u.rol}
            disabled={ocupado}
            onChange={(e) => cambiar({ rol: e.target.value as Rol }, "Rol actualizado")}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ETIQUETA_ROL[r]}
              </option>
            ))}
          </select>
        )}
      </td>
      <td className="px-3 py-2">
        <span className={u.activo ? "text-green-400" : "text-zinc-500"}>{u.activo ? "Activo" : "Inactivo"}</span>
      </td>
      <td className="px-3 py-2">
        {soyYo ? (
          <span className="text-xs text-zinc-500">Tu clave se cambia desde Mi cuenta</span>
        ) : nuevaClave === null ? (
          <div className="flex flex-wrap items-center gap-2">
            <button className={BOTON_CHICO} disabled={ocupado} onClick={() => setNuevaClave("")}>
              Cambiar clave
            </button>
            <button
              className={BOTON_CHICO}
              disabled={ocupado}
              onClick={() => cambiar({ activo: !u.activo }, u.activo ? "Desactivado" : "Activado")}
            >
              {u.activo ? "Desactivar" : "Activar"}
            </button>
            {aviso && <span className="text-xs text-green-400">{aviso}</span>}
          </div>
        ) : (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              cambiar({ clave: nuevaClave }, "Clave cambiada");
            }}
          >
            <input
              type="password"
              autoFocus
              autoComplete="new-password"
              minLength={8}
              required
              placeholder="Clave nueva (mín. 8)"
              aria-label={`Clave nueva de ${u.nombre}`}
              value={nuevaClave}
              onChange={(e) => setNuevaClave(e.target.value)}
              className="w-44 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs outline-none focus:border-zinc-400"
            />
            <button className={BOTON_CHICO} disabled={ocupado}>
              Guardar
            </button>
            <button type="button" className={BOTON_CHICO} onClick={() => setNuevaClave(null)}>
              Cancelar
            </button>
          </form>
        )}
        {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
      </td>
    </tr>
  );
}

function NuevoUsuario() {
  const router = useRouter();
  const vacio = { nombre: "", usuario: "", clave: "", rol: "asistente" as Rol };
  const [f, setF] = useState(vacio);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    setAviso("");
    const fallo = await enviar("/api/usuarios", "POST", f);
    setOcupado(false);
    if (fallo) return setError(fallo);
    setAviso(`Usuario "${f.usuario.trim().toLowerCase()}" creado.`);
    setF(vacio);
    router.refresh();
  }

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Nuevo usuario</h2>
      <form onSubmit={crear} className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Nombre y apellido</span>
          <input required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} className={CAMPO} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Usuario (para iniciar sesión)</span>
          <input
            required
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            value={f.usuario}
            onChange={(e) => setF({ ...f, usuario: e.target.value })}
            className={CAMPO}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Clave inicial (mínimo 8 caracteres)</span>
          <input
            required
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={f.clave}
            onChange={(e) => setF({ ...f, clave: e.target.value })}
            className={CAMPO}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-zinc-400">Rol</span>
          <select value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value as Rol })} className={CAMPO}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ETIQUETA_ROL[r]} — {ACCESO_ROL[r]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={ocupado} className="rounded-lg bg-white px-5 py-2.5 font-semibold text-black disabled:opacity-40">
            {ocupado ? "Creando…" : "Crear usuario"}
          </button>
          {error && <span className="text-sm text-red-400">{error}</span>}
          {aviso && <span className="text-sm text-green-400">{aviso}</span>}
        </div>
      </form>
    </section>
  );
}
