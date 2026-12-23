import { exigirApi } from "@/lib/auth-servidor";
import { ErrorValidacion } from "@/lib/errores";
import { editarAlumno, quitarMarca, separarInscripcion, unirAlumnos } from "@/lib/alumnos";

type Contexto = { params: Promise<{ id: string }> };

async function preparar(request: Request, ctx: Contexto) {
  const sesion = await exigirApi("alumnos.editar");
  if (sesion instanceof Response) return sesion;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Alumno inválido" }, { status: 400 });
  return { id, body: await request.json().catch(() => ({})) };
}

function error(e: unknown) {
  if (e instanceof ErrorValidacion) return Response.json({ error: e.message }, { status: 400 });
  console.error(e);
  return Response.json({ error: "No se pudo guardar el cambio." }, { status: 500 });
}

/** Corrige nombre, apellido y celular del alumno. */
export async function PATCH(request: Request, ctx: Contexto) {
  const p = await preparar(request, ctx);
  if (p instanceof Response) return p;
  try {
    await editarAlumno(p.id, { nombre: p.body?.nombre, apellido: p.body?.apellido, celular: p.body?.celular });
    return Response.json({ ok: true });
  } catch (e) {
    return error(e);
  }
}

/** Acciones para resolver casos de revisión: quitar la marca, unir o separar. */
export async function POST(request: Request, ctx: Contexto) {
  const p = await preparar(request, ctx);
  if (p instanceof Response) return p;
  const entero = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : null);
  try {
    switch (p.body?.accion) {
      case "quitar_marca":
        await quitarMarca(p.id, p.body?.incluirDuplicados === true);
        return Response.json({ ok: true });
      case "unir": {
        const otroId = entero(p.body?.otroId);
        if (!otroId) return Response.json({ error: "Falta el alumno a unir." }, { status: 400 });
        await unirAlumnos(p.id, otroId);
        return Response.json({ ok: true });
      }
      case "separar": {
        const inscripcionId = entero(p.body?.inscripcionId);
        if (!inscripcionId) return Response.json({ error: "Falta la inscripción a separar." }, { status: 400 });
        return Response.json({ ok: true, alumnoId: await separarInscripcion(p.id, inscripcionId) });
      }
      default:
        return Response.json({ error: "Acción desconocida." }, { status: 400 });
    }
  } catch (e) {
    return error(e);
  }
}
