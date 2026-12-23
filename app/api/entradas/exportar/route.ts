import { exigirApi } from "@/lib/auth-servidor";
import { hoyArgentina, respuestaXlsx } from "@/lib/planillas";
import { leerFiltroEntradas, listarEntradas, obtenerResumen, type TipoCliente } from "@/lib/repo";

const tipo = (t: TipoCliente) => (t === "acorde" ? "Familia de ACORDE" : "Invitado");

/** Descarga en Excel las entradas que cumplen los filtros del resumen: por cliente, por lote y una por una. */
export async function GET(request: Request) {
  const sesion = await exigirApi("entradas.descargar");
  if (sesion instanceof Response) return sesion;

  const params = new URL(request.url).searchParams;
  const filtro = leerFiltroEntradas((nombre) => params.get(nombre) ?? "");
  try {
    const [resumen, entradas] = await Promise.all([obtenerResumen(filtro, null), listarEntradas(filtro)]);
    return await respuestaXlsx(`entradas-${hoyArgentina()}.xlsx`, [
      {
        nombre: "Clientes",
        columnas: ["Cliente", "Tipo", "Alumnos", "Lotes", "Emitidas", "Usadas", "Pendientes"],
        filas: resumen.clientes.map((c) => [c.nombre, tipo(c.tipo), c.alumnos.join(", "), c.lotes, c.emitidas, c.usadas, c.emitidas - c.usadas]),
      },
      {
        nombre: "Lotes",
        columnas: ["Lote", "Fecha", "Cliente", "Tipo", "Entradas", "Usadas", "Pendientes"],
        filas: resumen.lotes.map((l) => [l.id, new Date(l.creadoEn), l.cliente, tipo(l.tipo), l.cantidad, l.usadas, l.cantidad - l.usadas]),
      },
      {
        nombre: "Entradas",
        columnas: ["Número", "Lote", "Cliente", "Tipo", "Generada", "Estado", "Usada el"],
        filas: entradas.map((e) => [
          e.numero, e.lote, e.cliente, tipo(e.tipo), new Date(e.generadaEn),
          e.usadaEn ? "Usada" : "Pendiente", e.usadaEn ? new Date(e.usadaEn) : null,
        ]),
      },
    ]);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "No se pudo preparar la descarga." }, { status: 500 });
  }
}
