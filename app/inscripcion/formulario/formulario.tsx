"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CICLO_INSCRIPCION, EDAD_MAX, EDAD_MIN, enumerar, GRUPOS, grupoDeEdad, INFORMACION } from "@/lib/oferta";

type Campos = {
  nombre: string;
  apellido: string;
  edad: string;
  numCel: string;
  nombrePadre: string;
  apellidoPadre: string;
  telefonoPadre: string;
  emailPadre: string;
  comentario: string;
  sitio: string; // campo trampa para robots: las personas no lo ven
};

type Anterior = { ciclo: number; clases: string[] } | null;
/** Resultado de buscar la inscripción anterior de un miembro; `clave` dice para qué datos se buscó. */
type Busqueda = { clave: string; encontrado: boolean; anterior: Anterior };
/** La parte de la clave que identifica al alumno (nombre y apellido), sin los datos de contacto. */
const alumnoDe = (clave: string) => JSON.stringify((JSON.parse(clave) as string[]).slice(0, 2));

const VACIO: Campos = { nombre: "", apellido: "", edad: "", numCel: "", nombrePadre: "", apellidoPadre: "", telefonoPadre: "", emailPadre: "", comentario: "", sitio: "" };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const digitos = (s: string) => s.replace(/\D/g, "");

const CAMPO =
  "w-full rounded border border-[#DFA57C] bg-white px-3.5 py-4 text-base text-zinc-800 outline-none placeholder:text-zinc-600 focus:border-[#c77f4c] focus:ring-1 focus:ring-[#c77f4c]";
const SUBTITULO = "mb-3 mt-6 text-lg text-[#9AB1BC]";
const BOTON_OPCION = (activo: boolean) =>
  `rounded border px-5 py-3 text-base transition ${
    activo ? "border-[#c77f4c] bg-[#DFA57C] text-white" : "border-[#DFA57C] bg-white text-zinc-800 hover:bg-[#fff3e0]"
  }`;

function Campo({
  nombre, etiqueta, valor, error, onChange, ...resto
}: {
  nombre: keyof Campos;
  etiqueta: string;
  valor: string;
  error?: string;
  onChange: (campo: keyof Campos, valor: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return (
    <div>
      <input
        name={nombre}
        aria-label={etiqueta}
        aria-invalid={!!error}
        placeholder={etiqueta}
        value={valor}
        onChange={(e) => onChange(nombre, e.target.value)}
        className={`${CAMPO} ${error ? "border-red-500" : ""}`}
        {...resto}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}

export default function Formulario() {
  const router = useRouter();
  const [esMiembro, setEsMiembro] = useState<boolean | null>(null);
  const [c, setC] = useState<Campos>(VACIO);
  const [clases, setClases] = useState<string[]>([]);
  const [eleccion, setEleccion] = useState<"continua" | "otra" | null>(null);
  const [busqueda, setBusqueda] = useState<Busqueda | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const cache = useRef(new Map<string, { encontrado: boolean; anterior: Anterior }>());
  const formRef = useRef<HTMLFormElement>(null);

  const edad = /^\d{1,2}$/.test(c.edad.trim()) ? Number(c.edad) : NaN;
  const grupo = Number.isNaN(edad) ? null : grupoDeEdad(edad);
  // De lo marcado, solo cuenta lo que existe para la edad actual: así corregir la edad no borra la elección.
  const elegidas = grupo ? clases.filter((x) => grupo.disciplinas.some((d) => d.nombre === x)) : [];

  function cambiar(campo: keyof Campos, valor: string) {
    setC((p) => ({ ...p, [campo]: valor }));
    setErrores((p) => (p[campo] ? { ...p, [campo]: "" } : p));
  }

  // Miembros: con el nombre del alumno y el celular o email del padre o madre se busca qué eligió antes.
  const claveBusqueda = useMemo(() => {
    if (esMiembro !== true) return null;
    const nombre = c.nombre.trim().toLowerCase(), apellido = c.apellido.trim().toLowerCase();
    const tel = digitos(c.telefonoPadre), mail = c.emailPadre.trim().toLowerCase();
    const telOk = tel.length >= 8, mailOk = EMAIL.test(mail);
    if (nombre.length < 2 || apellido.length < 2 || (!telOk && !mailOk)) return null;
    return JSON.stringify([nombre, apellido, telOk ? tel : "", mailOk ? mail : ""]);
  }, [esMiembro, c.nombre, c.apellido, c.telefonoPadre, c.emailPadre]);

  useEffect(() => {
    if (!claveBusqueda) return;
    const guardado = cache.current.get(claveBusqueda);
    const cancelar = new AbortController();
    const espera = setTimeout(async () => {
      if (guardado) return setBusqueda({ clave: claveBusqueda, ...guardado });
      const [nombre, apellido, telefonoPadre, emailPadre] = JSON.parse(claveBusqueda);
      let resultado = { encontrado: false, anterior: null as Anterior };
      try {
        const res = await fetch("/api/inscripcion/anterior", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, apellido, telefonoPadre, emailPadre }),
          signal: cancelar.signal,
        });
        const json = await res.json();
        resultado = { encontrado: json.encontrado === true, anterior: json.anterior ?? null };
        if (res.ok) cache.current.set(claveBusqueda, resultado);
      } catch {
        // Sin conexión: se sigue como si no figurara; el servidor vuelve a comprobarlo al enviar.
      }
      if (cancelar.signal.aborted) return;
      setBusqueda({ clave: claveBusqueda, ...resultado });
    }, guardado ? 0 : 700);
    return () => {
      clearTimeout(espera);
      cancelar.abort();
    };
  }, [claveBusqueda]);

  // Vale el resultado de lo que está escrito ahora. Mientras se vuelve a buscar por un cambio en el celular o el
  // email (mismo alumno), se sigue mostrando el anterior: si no, la pregunta «¿Va a continuar?» parpadea al tipear.
  const buscando = !!claveBusqueda && busqueda?.clave !== claveBusqueda;
  const resultado =
    claveBusqueda && busqueda && (!buscando || alumnoDe(busqueda.clave) === alumnoDe(claveBusqueda)) ? busqueda : null;
  const anterior = resultado?.anterior ?? null;
  const puedeContinuar = !!anterior && !!grupo && anterior.clases.every((x) => grupo.disciplinas.some((d) => d.nombre === x));
  const continua = puedeContinuar && eleccion === "continua";
  const mostrarOpciones = !puedeContinuar || eleccion === "otra";

  function alternar(disciplina: string) {
    setClases((p) => (p.includes(disciplina) ? p.filter((x) => x !== disciplina) : [...p, disciplina]));
    setErrores((p) => (p.clases ? { ...p, clases: "" } : p));
  }

  function validar() {
    const e: Record<string, string> = {};
    if (!c.nombre.trim()) e.nombre = "El nombre es obligatorio";
    if (!c.apellido.trim()) e.apellido = "El apellido es obligatorio";
    if (!grupo) e.edad = `Debe tener entre ${EDAD_MIN} y ${EDAD_MAX} años`;
    if (!c.nombrePadre.trim()) e.nombrePadre = "El nombre del padre o madre es obligatorio";
    if (!c.apellidoPadre.trim()) e.apellidoPadre = "El apellido del padre o madre es obligatorio";
    if (digitos(c.telefonoPadre).length < 8) e.telefonoPadre = "Debe ingresar un teléfono de contacto";
    if (!EMAIL.test(c.emailPadre.trim())) e.emailPadre = "Debe ingresar un email válido";
    if (puedeContinuar && eleccion === null) e.clases = "Indicá si continúa o si elige otra disciplina.";
    else if (!continua && elegidas.length === 0) e.clases = "Debe ingresar al menos una clase de los grupos establecidos.";
    return e;
  }

  function mostrarErrores(e: Record<string, string>) {
    setErrores(e);
    // Llevar la vista al primer campo con error.
    requestAnimationFrame(() => formRef.current?.querySelector("[aria-invalid='true'], [data-error='true']")?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    setAviso(null);
    if (buscando) return setAviso("Estamos buscando su inscripción anterior. Esperá un momento y volvé a enviar.");
    const e = validar();
    if (Object.keys(e).length) return mostrarErrores(e);
    setEnviando(true);
    try {
      const res = await fetch("/api/inscripcion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...c, edad, esMiembro, continua, clases: continua ? [] : elegidas }),
      });
      if (res.ok) return router.push("/inscripcion/gracias");
      const json = await res.json().catch(() => ({}));
      if (json.campos) mostrarErrores(json.campos);
      setAviso(json.error || "No se pudo enviar la preinscripción.");
    } catch {
      setAviso("No hay conexión. Revisá internet y probá de nuevo.");
    }
    setEnviando(false);
  }

  const nombreAlumno = c.nombre.trim() || "el alumno";

  return (
    <form ref={formRef} onSubmit={enviar} noValidate className="rounded-lg bg-white p-2.5 shadow-md sm:p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/publico/piano.jpg" alt="" width={1100} height={693} className="mx-auto h-auto w-full max-w-[520px] rounded-lg" />

      <p className="mt-2 text-justify text-lg leading-relaxed text-[#9AB1BC]">{INFORMACION.saludo}</p>
      <div className="mt-4 space-y-4 text-[15px] text-zinc-800">
        <p>➡{INFORMACION.lugar}</p>
        <p>
          ➡{INFORMACION.duracion}
          {INFORMACION.horarios.map(([texto, hora]) => (
            <span key={hora} className="block">
              ({texto} <b>{hora}</b>)
            </span>
          ))}
        </p>
        <p>➡{INFORMACION.modalidad}</p>
      </div>

      <fieldset className="mt-6" data-error={!!errores.esMiembro}>
        <legend className="mb-3 text-lg text-[#9AB1BC]">¿Ya sos miembro de ACORDE?</legend>
        <div className="flex gap-3">
          <button type="button" aria-pressed={esMiembro === true} className={BOTON_OPCION(esMiembro === true)} onClick={() => setEsMiembro(true)}>
            Sí, ya soy miembro
          </button>
          <button
            type="button"
            aria-pressed={esMiembro === false}
            className={BOTON_OPCION(esMiembro === false)}
            onClick={() => {
              setEsMiembro(false);
              setEleccion(null);
            }}
          >
            No, soy nuevo
          </button>
        </div>
      </fieldset>

      {esMiembro !== null && (
        <>
          <h2 className={SUBTITULO}>Datos del interesado/a</h2>
          <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
            <Campo nombre="nombre" etiqueta="Nombre" valor={c.nombre} error={errores.nombre} onChange={cambiar} maxLength={40} autoComplete="off" />
            <Campo nombre="apellido" etiqueta="Apellido" valor={c.apellido} error={errores.apellido} onChange={cambiar} maxLength={40} autoComplete="off" />
            <Campo nombre="edad" etiqueta="Edad" valor={c.edad} error={errores.edad} onChange={cambiar} maxLength={2} inputMode="numeric" autoComplete="off" />
            <Campo nombre="numCel" etiqueta="Número de celular (opcional)" valor={c.numCel} error={errores.numCel} onChange={cambiar} maxLength={15} inputMode="tel" autoComplete="off" />
          </div>

          <h2 className={SUBTITULO}>Datos de padre/madre</h2>
          {esMiembro && (
            <p className="-mt-1 mb-3 text-[15px] text-zinc-600">
              Usá el mismo celular o email con el que lo anotaste antes: así encontramos su inscripción.
            </p>
          )}
          <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
            <Campo nombre="nombrePadre" etiqueta="Nombre" valor={c.nombrePadre} error={errores.nombrePadre} onChange={cambiar} maxLength={40} autoComplete="given-name" />
            <Campo nombre="apellidoPadre" etiqueta="Apellido" valor={c.apellidoPadre} error={errores.apellidoPadre} onChange={cambiar} maxLength={40} autoComplete="family-name" />
            <Campo nombre="telefonoPadre" etiqueta="Número de celular" valor={c.telefonoPadre} error={errores.telefonoPadre} onChange={cambiar} maxLength={15} inputMode="tel" autoComplete="tel" />
            <Campo nombre="emailPadre" etiqueta="Email" valor={c.emailPadre} error={errores.emailPadre} onChange={cambiar} maxLength={80} inputMode="email" autoComplete="email" />
          </div>
          {/* Campo trampa: oculto para las personas. */}
          <div className="absolute -left-[9999px]" aria-hidden>
            <input name="sitio" tabIndex={-1} autoComplete="off" value={c.sitio} onChange={(e) => cambiar("sitio", e.target.value)} />
          </div>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/publico/canto.jpg" alt="" width={564} height={375} className="mx-auto mt-10 h-auto w-full max-w-[520px]" />
          <h2 className="mt-2 text-center text-2xl text-[#DFA57C]">OPCIONES DE DISCIPLINAS</h2>

          <div data-error={!!errores.clases}>
            {esMiembro && (
              <div className="mt-5 rounded-lg border border-[#DFA57C] bg-[#fff8f0] p-4 text-base text-zinc-800" aria-live="polite">
                {!claveBusqueda && (
                  <p>
                    Completá el nombre y apellido del alumno, y el celular o email del padre o madre, para ver qué eligió antes.
                  </p>
                )}
                {claveBusqueda && !resultado && <p>Buscando su inscripción anterior…</p>}
                {resultado && !resultado.encontrado && (
                  <p>
                    No encontramos una inscripción anterior con esos datos. Revisá que el nombre y el celular o email sean los
                    mismos de antes. Si no aparece, elegí las disciplinas acá abajo y nosotros lo revisamos.
                  </p>
                )}
                {resultado?.encontrado && !anterior && (
                  <p>Ya tenemos a {nombreAlumno} en nuestros registros. Elegí las disciplinas para {CICLO_INSCRIPCION}.</p>
                )}
                {anterior && (
                  <>
                    <p>
                      En {anterior.ciclo}, {nombreAlumno} eligió <b>{enumerar(anterior.clases)}</b>.
                    </p>
                    {!grupo && <p className="mt-2">Completá la edad para continuar.</p>}
                    {grupo && !puedeContinuar && (
                      <p className="mt-2">Por su edad, en {CICLO_INSCRIPCION} le corresponden otras disciplinas. Elegilas acá abajo.</p>
                    )}
                    {puedeContinuar && (
                      <>
                        <p className="mt-3 text-lg">¿Va a continuar con {enumerar(anterior.clases)}?</p>
                        <div className="mt-3 flex flex-wrap gap-3">
                          <button type="button" aria-pressed={eleccion === "continua"} className={BOTON_OPCION(eleccion === "continua")} onClick={() => { setEleccion("continua"); setErrores((p) => ({ ...p, clases: "" })); }}>
                            Sí, continúa
                          </button>
                          <button type="button" aria-pressed={eleccion === "otra"} className={BOTON_OPCION(eleccion === "otra")} onClick={() => { setEleccion("otra"); setErrores((p) => ({ ...p, clases: "" })); }}>
                            Elige otra disciplina
                          </button>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {mostrarOpciones && (
              <div className="mt-2 grid gap-x-6 px-2 sm:grid-cols-2 sm:px-4">
                {GRUPOS.map((g, i) => {
                  const habilitado = grupo?.id === g.id;
                  return (
                    <fieldset key={g.id} disabled={!habilitado} className={i === 0 ? "sm:col-span-2" : ""}>
                      <legend className="mb-2 mt-6 text-xl text-[#9AB1BC]">({g.titulo})</legend>
                      {g.disciplinas.map((d) => (
                        <label key={d.nombre} className={`flex items-start gap-3 py-2.5 text-base ${habilitado ? "cursor-pointer text-zinc-800" : "text-zinc-400"}`}>
                          <input
                            type="checkbox"
                            className="mt-0.5 h-5 w-5 shrink-0 accent-[#DFA57C]"
                            checked={habilitado && elegidas.includes(d.nombre)}
                            onChange={() => alternar(d.nombre)}
                          />
                          <span>
                            {d.nombre}
                            {d.detalle && ` (${d.detalle})`}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  );
                })}
              </div>
            )}
            {errores.clases && <p className="mt-3 text-sm text-red-600">{errores.clases}</p>}
          </div>

          <p className="mt-6 text-[15px] text-zinc-800">➡{INFORMACION.cierre}</p>
          <div className="mt-3">
            <Campo nombre="comentario" etiqueta="Alguna pregunta o comentario" valor={c.comentario} error={errores.comentario} onChange={cambiar} maxLength={300} autoComplete="off" />
          </div>

          {aviso && (
            <p role="alert" className="mt-4 rounded border border-red-300 bg-red-50 p-3 text-center text-red-700">
              {aviso}
            </p>
          )}
          <div className="mt-4 flex justify-center pb-1">
            <button disabled={enviando} className="rounded bg-[#f5eeb7] px-5 py-2 text-base tracking-wide text-black shadow transition hover:brightness-95 disabled:opacity-60">
              {enviando ? "ENVIANDO…" : "ENVIAR"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
