import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPagina } from "@/lib/auth-servidor";
import { ALUMNOS_POR_PAGINA, leerFiltroAlumnos, listarAlumnos, parametrosDeFiltro, resumenAlumnos, type InscripcionAlumno } from "@/lib/alumnos";
import { puede } from "@/lib/permisos";

export const dynamic = "force-dynamic";

type Params = { [clave: string]: string | string[] | undefined };
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function Inscripcion({ i }: { i: InscripcionAlumno }) {
  const clases = i.clases.map((c) => (c.dia ? `${c.disciplina} (${c.dia}${c.horario ? ` ${c.horario}` : ""})` : c.disciplina));
  return (
    <li>
      <span className={i.tipo === "inscripcion" ? "text-green-400" : "text-zinc-400"}>
        {i.tipo === "inscripcion" ? "Inscripción" : "Preinscripción"} {i.ciclo}
      </span>
      {i.condicion && (
        <span className={`ml-2 rounded px-1.5 py-0.5 text-xs ${i.condicion === "renueva" ? "bg-sky-500/15 text-sky-300" : "bg-emerald-500/15 text-emerald-300"}`}>
          {i.condicion === "renueva" ? (i.continua ? "Renueva · continúa" : "Renueva · cambia") : "Nuevo"}
        </span>
      )}
      {i.edad !== null && <span className="text-zinc-500"> · {i.edad} años</span>}
      {clases.length > 0 && <span> · {clases.join(", ")}</span>}
      {i.comentario && <p className="text-xs text-zinc-500">“{i.comentario}”</p>}
    </li>
  );
}

export default async function AlumnosPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sesion = await exigirPagina("alumnos.ver");
  const sp = await searchParams;
  const filtro = leerFiltroAlumnos((nombre) => uno(sp[nombre]));
  const { busqueda, ciclo, condicion, soloRevisar } = filtro;
  const pagina = /^\d{1,4}$/.test(uno(sp.pagina)) ? Number(uno(sp.pagina)) : 1;

  const [resumen, { alumnos, total }] = await Promise.all([
    resumenAlumnos(),
    listarAlumnos({ ...filtro, pagina }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / ALUMNOS_POR_PAGINA));

  const enlace = (p: number) => {
    const q = parametrosDeFiltro(filtro);
    if (p > 1) q.set("pagina", String(p));
    const s = q.toString();
    return s ? `/alumnos?${s}` : "/alumnos";
  };

  // Página fuera de rango (por ejemplo, un enlace viejo): volver a la primera.
  if (alumnos.length === 0 && pagina > 1) redirect(enlace(1));

  const puedeImportar = puede(sesion, "alumnos.importar");
  const parametros = parametrosDeFiltro(filtro);
  const descarga = `/api/alumnos/exportar${parametros.size ? `?${parametros}` : ""}`;
  const BOTON = "rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800";

  if (resumen.alumnos === 0) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Alumnos</h1>
        <p className="text-zinc-400">Todavía no hay alumnos cargados.</p>
        {puedeImportar && (
          <Link href="/alumnos/importar" className={`${BOTON} inline-block`}>
            Importar desde una planilla
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Alumnos</h1>
          <p className="text-sm text-zinc-400">
            {resumen.alumnos} alumnos de {resumen.responsables} responsables
            {resumen.revisar > 0 && <> · {resumen.revisar} para revisar</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {puede(sesion, "alumnos.descargar") && (
            <a href={descarga} download className={BOTON} title="Descarga los alumnos que cumplen la búsqueda y los filtros de abajo">
              Descargar Excel
            </a>
          )}
          {puedeImportar && (
            <Link href="/alumnos/importar" className={BOTON}>
              Importar
            </Link>
          )}
        </div>
      </div>

      <form action="/alumnos" className="flex flex-wrap items-center gap-2 text-sm">
        <input
          name="q"
          defaultValue={busqueda}
          placeholder="Buscar por nombre, responsable, teléfono o email"
          className="min-w-0 flex-1 basis-64 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 outline-none focus:border-zinc-400"
        />
        <select name="ciclo" defaultValue={ciclo ?? ""} className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2">
          <option value="">Todos los ciclos</option>
          {resumen.ciclos.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select name="condicion" defaultValue={condicion ?? ""} className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2">
          <option value="">Renuevan y nuevos</option>
          <option value="renueva">Solo los que renuevan</option>
          <option value="nuevo">Solo los nuevos</option>
        </select>
        <label className="flex items-center gap-2 text-zinc-300">
          <input type="checkbox" name="revisar" value="1" defaultChecked={soloRevisar} />
          Solo para revisar
        </label>
        <button className="rounded-md bg-zinc-100 px-4 py-2 font-medium text-zinc-900 hover:bg-white">Buscar</button>
        {(busqueda || ciclo || condicion || soloRevisar) && (
          <Link href="/alumnos" className="text-zinc-400 underline-offset-2 hover:underline">
            Limpiar
          </Link>
        )}
      </form>

      {alumnos.length === 0 ? (
        <p className="text-sm text-zinc-500">Ningún alumno coincide con la búsqueda.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="bg-zinc-900 text-left text-zinc-400">
              <tr>
                <th className="px-3 py-2 font-medium">Alumno</th>
                <th className="px-3 py-2 font-medium">Responsable</th>
                <th className="px-3 py-2 font-medium">Inscripciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800 align-top">
              {alumnos.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2">
                    <Link href={`/alumnos/${a.id}`} className="font-medium underline-offset-2 hover:underline">
                      {a.apellido}, {a.nombre}
                    </Link>
                    {a.celular && <p className="text-xs text-zinc-500">Cel. {a.celular}</p>}
                    {a.revisar && (
                      <p className="mt-1 max-w-xs text-xs text-amber-400">
                        Revisar: {a.revisar}{" "}
                        <Link href={`/alumnos/${a.id}`} className="underline underline-offset-2">
                          Resolver
                        </Link>
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <p>
                      {a.responsable.nombre} {a.responsable.apellido}
                    </p>
                    <p className="text-xs text-zinc-400">{a.responsable.telefono}</p>
                    <p className="text-xs text-zinc-400">{a.responsable.email}</p>
                  </td>
                  <td className="px-3 py-2">
                    <ul className="space-y-1">
                      {a.inscripciones.map((i) => (
                        <Inscripcion key={i.id} i={i} />
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-zinc-400">
        <span>
          {total} {total === 1 ? "resultado" : "resultados"}
          {paginas > 1 && ` · página ${pagina} de ${paginas}`}
        </span>
        <span className="flex gap-3">
          {pagina > 1 && (
            <Link href={enlace(pagina - 1)} className="underline-offset-2 hover:underline">
              ← Anterior
            </Link>
          )}
          {pagina < paginas && (
            <Link href={enlace(pagina + 1)} className="underline-offset-2 hover:underline">
              Siguiente →
            </Link>
          )}
        </span>
      </div>
    </div>
  );
}
