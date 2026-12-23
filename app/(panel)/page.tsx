import Link from "next/link";
import { exigirPagina } from "@/lib/auth-servidor";
import { inscripcionesPorCiclo, resumenAlumnos } from "@/lib/alumnos";
import { puede, type Acceso } from "@/lib/permisos";
import { totalesEntradas } from "@/lib/repo";
import { listarUsuarios } from "@/lib/usuarios";

export const dynamic = "force-dynamic";

const ENLACE = "text-sm text-zinc-400 underline-offset-2 hover:text-white hover:underline";
const BOTON = "rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800";

function Dato({ titulo, valor, href, destacar }: { titulo: string; valor: number; href?: string; destacar?: boolean }) {
  const contenido = (
    <>
      <p className="text-sm text-zinc-400">{titulo}</p>
      <p className={`mt-1 text-3xl font-semibold tabular-nums ${destacar ? "text-amber-400" : ""}`}>{valor}</p>
    </>
  );
  const caja = "rounded-xl border border-zinc-800 bg-zinc-900/60 p-4";
  return href ? (
    <Link href={href} className={`${caja} block hover:border-zinc-600`}>
      {contenido}
    </Link>
  ) : (
    <div className={caja}>{contenido}</div>
  );
}

function Seccion({ titulo, href, enlace, children }: { titulo: string; href?: string; enlace: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        {href && (
          <Link href={href} className={ENLACE}>
            {enlace} →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

async function Alumnos() {
  const [resumen, ciclos] = await Promise.all([resumenAlumnos(), inscripcionesPorCiclo()]);
  return (
    <Seccion titulo="Alumnos" href="/alumnos" enlace="Ver alumnos">
      {resumen.alumnos === 0 ? (
        <p className="text-sm text-zinc-500">Todavía no hay alumnos cargados.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Dato titulo="Alumnos" valor={resumen.alumnos} href="/alumnos" />
            <Dato titulo="Responsables" valor={resumen.responsables} />
            <Dato titulo="Para revisar" valor={resumen.revisar} href="/alumnos?revisar=1" destacar={resumen.revisar > 0} />
          </div>
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 text-left text-zinc-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Ciclo</th>
                  <th className="px-3 py-2 text-right font-medium">Alumnos</th>
                  <th className="px-3 py-2 text-right font-medium">Preinscripciones</th>
                  <th className="px-3 py-2 text-right font-medium">Inscripciones</th>
                  <th className="px-3 py-2 text-right font-medium">Renuevan</th>
                  <th className="px-3 py-2 text-right font-medium">Nuevos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {ciclos.map((c) => (
                  <tr key={c.ciclo}>
                    <td className="px-3 py-2">
                      <Link href={`/alumnos?ciclo=${c.ciclo}`} className="underline-offset-2 hover:underline">
                        {c.ciclo}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.alumnos}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.preinscripciones}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.inscripciones}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {c.renuevan + c.nuevos > 0 ? (
                        <Link href={`/alumnos?ciclo=${c.ciclo}&condicion=renueva`} className="underline-offset-2 hover:underline">
                          {c.renuevan}
                        </Link>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {c.renuevan + c.nuevos > 0 ? (
                        <Link href={`/alumnos?ciclo=${c.ciclo}&condicion=nuevo`} className="underline-offset-2 hover:underline">
                          {c.nuevos}
                        </Link>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Seccion>
  );
}

async function Entradas({ acceso }: { acceso: Acceso }) {
  const verResumen = puede(acceso, "entradas.ver");
  const totales = verResumen ? await totalesEntradas() : null;
  return (
    <Seccion titulo="Entradas QR" href={verResumen ? "/entradas" : undefined} enlace="Ver detalle">
      {totales && (
        <div className="grid grid-cols-3 gap-3">
          <Dato titulo="Emitidas" valor={totales.emitidas} />
          <Dato titulo="Usadas" valor={totales.usadas} />
          <Dato titulo="Pendientes" valor={totales.emitidas - totales.usadas} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {puede(acceso, "leer.ver") && (
          <Link href="/leer" className={BOTON}>
            Leer entradas
          </Link>
        )}
        {puede(acceso, "generar.ver") && (
          <Link href="/generar" className={BOTON}>
            Generar entradas
          </Link>
        )}
      </div>
    </Seccion>
  );
}

async function Usuarios() {
  const usuarios = await listarUsuarios();
  const activos = usuarios.filter((u) => u.activo).length;
  return (
    <Seccion titulo="Usuarios" href="/usuarios" enlace="Ver usuarios">
      <p className="text-sm text-zinc-400">
        {activos} {activos === 1 ? "usuario activo" : "usuarios activos"}
        {usuarios.length > activos && ` · ${usuarios.length - activos} desactivados`}
      </p>
    </Seccion>
  );
}

/** Inicio: un resumen de cada módulo que el rol puede ver. */
export default async function InicioPage() {
  const sesion = await exigirPagina();
  const alumnos = puede(sesion, "alumnos.ver");
  const entradas = puede(sesion, "entradas.ver") || puede(sesion, "generar.ver") || puede(sesion, "leer.ver");
  const usuarios = puede(sesion, "usuarios.ver");
  return (
    <div className="space-y-10">
      <h1 className="text-xl font-semibold">Hola, {sesion.nombre}</h1>
      {alumnos && <Alumnos />}
      {entradas && <Entradas acceso={sesion} />}
      {usuarios && <Usuarios />}
      {!alumnos && !entradas && !usuarios && (
        <p className="text-sm text-zinc-400">
          Tu rol ({sesion.rolNombre}) todavía no tiene pantallas asignadas. Pedile a un administrador que te las habilite.
        </p>
      )}
    </div>
  );
}
