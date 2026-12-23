import Link from "next/link";
import { exigirPagina } from "@/lib/auth-servidor";
import { puede } from "@/lib/permisos";
import { leerFiltroEntradas, obtenerResumen, parametrosDeFiltro, type TipoCliente } from "@/lib/repo";
import { fechaHora } from "@/lib/formato";
import BotonesDescarga from "../botones-descarga";

export const dynamic = "force-dynamic";

const MAX_LOTES = 200;
const CAMPO = "rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2";

type Params = { [clave: string]: string | string[] | undefined };
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function Tarjeta({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <p className="text-sm text-zinc-400">{titulo}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}

function Tipo({ tipo }: { tipo: TipoCliente }) {
  return tipo === "acorde" ? (
    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-xs text-sky-300">ACORDE</span>
  ) : (
    <span className="rounded bg-zinc-500/15 px-1.5 py-0.5 text-xs text-zinc-300">Invitado</span>
  );
}

export default async function EntradasPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sesion = await exigirPagina("entradas.ver");
  const sp = await searchParams;
  const filtro = leerFiltroEntradas((nombre) => uno(sp[nombre]));
  const { busqueda, tipo } = filtro;
  const desde = filtro.desde ?? "";
  const hasta = filtro.hasta ?? "";
  const filtrado = !!(busqueda || tipo || desde || hasta);

  const { totales, clientes, lotes, totalLotes } = await obtenerResumen(filtro, MAX_LOTES);
  const pendientes = totales.emitidas - totales.usadas;

  const q = parametrosDeFiltro(filtro);
  const descarga = `/api/entradas/exportar${q.size ? `?${q}` : ""}`;

  return (
    <div className="space-y-8">
      <form action="/entradas" className="flex flex-wrap items-end gap-2 text-sm">
        <input
          name="q"
          defaultValue={busqueda}
          placeholder="Buscar por cliente o alumno"
          aria-label="Buscar por cliente o alumno"
          className={`${CAMPO} min-w-0 flex-1 basis-56 px-3 outline-none focus:border-zinc-400`}
        />
        <select name="tipo" defaultValue={tipo ?? ""} aria-label="Tipo de cliente" className={CAMPO}>
          <option value="">Familias e invitados</option>
          <option value="acorde">Solo familias de ACORDE</option>
          <option value="invitado">Solo invitados</option>
        </select>
        <label className="flex items-center gap-1.5 text-zinc-400">
          Desde
          <input type="date" name="desde" defaultValue={desde} className={`${CAMPO} text-zinc-100`} />
        </label>
        <label className="flex items-center gap-1.5 text-zinc-400">
          Hasta
          <input type="date" name="hasta" defaultValue={hasta} className={`${CAMPO} text-zinc-100`} />
        </label>
        <button className="rounded-md bg-zinc-100 px-4 py-2 font-medium text-zinc-900 hover:bg-white">Filtrar</button>
        {filtrado && (
          <Link href="/entradas" className="py-2 text-zinc-400 underline-offset-2 hover:underline">
            Limpiar
          </Link>
        )}
        {puede(sesion, "entradas.descargar") && (
          <a href={descarga} download className="rounded-md border border-zinc-700 px-4 py-2 hover:bg-zinc-800">
            Descargar Excel
          </a>
        )}
      </form>

      <section className="grid grid-cols-3 gap-3">
        <Tarjeta titulo="Emitidas" valor={totales.emitidas} />
        <Tarjeta titulo="Usadas" valor={totales.usadas} />
        <Tarjeta titulo="Pendientes" valor={pendientes} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Por cliente</h2>
        {clientes.length === 0 ? (
          <p className="text-sm text-zinc-500">{filtrado ? "Ningún lote coincide con el filtro." : "Todavía no se generaron entradas."}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 text-left text-zinc-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Cliente</th>
                  <th className="px-3 py-2 text-right font-medium">Lotes</th>
                  <th className="px-3 py-2 text-right font-medium">Emitidas</th>
                  <th className="px-3 py-2 text-right font-medium">Usadas</th>
                  <th className="px-3 py-2 text-right font-medium">Pendientes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800 align-top">
                {clientes.map((c, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2">
                      {c.nombre} <Tipo tipo={c.tipo} />
                      {c.alumnos.length > 0 && <p className="text-xs text-zinc-500">{c.alumnos.join(", ")}</p>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.lotes}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.emitidas}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.usadas}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.emitidas - c.usadas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Lotes generados</h2>
        {lotes.length === 0 ? (
          <p className="text-sm text-zinc-500">Sin lotes.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 text-left text-zinc-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Lote</th>
                  <th className="px-3 py-2 font-medium">Fecha</th>
                  <th className="px-3 py-2 font-medium">Cliente</th>
                  <th className="px-3 py-2 text-right font-medium">Usadas</th>
                  <th className="px-3 py-2 font-medium">Descargar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {lotes.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 tabular-nums">#{l.id}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-zinc-400">{fechaHora(l.creadoEn)}</td>
                    <td className="px-3 py-2">
                      {l.cliente} <Tipo tipo={l.tipo} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                      {l.usadas} / {l.cantidad}
                    </td>
                    <td className="px-3 py-2">
                      <BotonesDescarga lote={l.id} cantidad={l.cantidad} compacto />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalLotes > lotes.length && (
          <p className="mt-2 text-xs text-zinc-500">
            Se muestran los últimos {lotes.length} de {totalLotes} lotes. Usá los filtros para ver otros
            {puede(sesion, "entradas.descargar") && ", o descargá el Excel, que los trae todos"}.
          </p>
        )}
      </section>
    </div>
  );
}
