import { exigirPagina } from "@/lib/auth-servidor";
import { obtenerResumen } from "@/lib/repo";
import { fechaHora } from "@/lib/formato";
import BotonesDescarga from "../botones-descarga";

export const dynamic = "force-dynamic";

function Tarjeta({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <p className="text-sm text-zinc-400">{titulo}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}

export default async function EntradasPage() {
  await exigirPagina("qr");
  const { totales, clientes, lotes } = await obtenerResumen();
  const pendientes = totales.emitidas - totales.usadas;

  return (
    <div className="space-y-8">
      <section className="grid grid-cols-3 gap-3">
        <Tarjeta titulo="Emitidas" valor={totales.emitidas} />
        <Tarjeta titulo="Usadas" valor={totales.usadas} />
        <Tarjeta titulo="Pendientes" valor={pendientes} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Por cliente</h2>
        {clientes.length === 0 ? (
          <p className="text-sm text-zinc-500">Todavía no se generaron entradas.</p>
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
              <tbody className="divide-y divide-zinc-800">
                {clientes.map((c) => (
                  <tr key={c.nombre}>
                    <td className="px-3 py-2">{c.nombre}</td>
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
                    <td className="px-3 py-2">{l.cliente}</td>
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
      </section>
    </div>
  );
}
