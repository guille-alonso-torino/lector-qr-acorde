import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPagina } from "@/lib/auth-servidor";
import { obtenerFicha, type AlumnoListado, type AlumnoRelacionado, type InscripcionAlumno } from "@/lib/alumnos";
import { clave } from "@/lib/normalizar.mjs";
import { puede } from "@/lib/permisos";
import { fechaHora } from "@/lib/formato";
import { BotonAccion, EditarAlumno } from "./acciones";

export const dynamic = "force-dynamic";

const nombreCompleto = (a: { nombre: string; apellido: string }) => `${a.nombre} ${a.apellido}`;
const textoClases = (i: InscripcionAlumno) =>
  i.clases.map((c) => (c.dia ? `${c.disciplina} (${c.dia}${c.horario ? ` ${c.horario}` : ""})` : c.disciplina)).join(", ");
const titulo = (i: InscripcionAlumno) => `${i.tipo === "inscripcion" ? "Inscripción" : "Preinscripción"} ${i.ciclo}`;

function Responsable({ a }: { a: AlumnoListado }) {
  return (
    <>
      <p>{nombreCompleto(a.responsable)}</p>
      <p className="text-xs text-zinc-400">
        {a.responsable.telefono} · {a.responsable.email}
      </p>
    </>
  );
}

/** Otro alumno que podría unirse con el de la ficha. */
function Relacionado({ actual, otro, editable }: { actual: AlumnoListado; otro: AlumnoRelacionado; editable: boolean }) {
  const mismoResponsable = otro.responsable.id === actual.responsable.id;
  const etiqueta =
    otro.relacion === "mismo_nombre"
      ? mismoResponsable
        ? "Mismo nombre y apellido"
        : "Mismo nombre y apellido, con otro responsable"
      : otro.relacion === "nombre_parecido"
        ? "Mismo responsable, nombre parecido"
        : "Mismo responsable";
  return (
    <li className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-sm">
      <div>
        <Link href={`/alumnos/${otro.id}`} className="font-medium underline-offset-2 hover:underline">
          {otro.apellido}, {otro.nombre}
        </Link>
        <span className="ml-2 text-xs text-zinc-500">{etiqueta}</span>
      </div>
      {!mismoResponsable && (
        <div>
          <p className="text-xs text-zinc-500">Responsable</p>
          <Responsable a={otro} />
        </div>
      )}
      <ul className="space-y-0.5 text-zinc-300">
        {otro.inscripciones.map((i) => (
          <li key={i.id}>
            <span className="text-zinc-400">{titulo(i)}</span>
            {i.edad !== null && <span className="text-zinc-500"> · {i.edad} años</span>}
            {i.clases.length > 0 && <> · {textoClases(i)}</>}
          </li>
        ))}
      </ul>
      {editable && <BotonAccion
        alumnoId={actual.id}
        cuerpo={{ accion: "unir", otroId: otro.id }}
        etiqueta="Es el mismo alumno: unir"
        confirmar={
          `Las inscripciones de «${nombreCompleto(otro)}» pasan a «${nombreCompleto(actual)}» y queda un solo alumno.\n\n` +
          `Se conserva el nombre «${nombreCompleto(actual)}»` +
          (mismoResponsable ? "." : ` y el responsable ${nombreCompleto(actual.responsable)}.`) +
          `\n\n¿Unir?`
        }
      />}
    </li>
  );
}

export default async function FichaAlumnoPage({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await exigirPagina("alumnos.ver");
  const editable = puede(sesion, "alumnos.editar");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const ficha = await obtenerFicha(id);
  if (!ficha) notFound();
  const { alumno, duplicados, hermanos } = ficha;
  const duplicadosMarcados = duplicados.filter((d) => d.revisar);

  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <p className="flex flex-wrap gap-x-4 text-sm text-zinc-400">
          <Link href="/alumnos" className="underline-offset-2 hover:underline">
            ← Alumnos
          </Link>
          <Link href="/alumnos?revisar=1" className="underline-offset-2 hover:underline">
            Pendientes de revisión
          </Link>
        </p>
        {editable ? (
          <EditarAlumno id={alumno.id} nombre={alumno.nombre} apellido={alumno.apellido} celular={alumno.celular} />
        ) : (
          <h1 className="text-xl font-semibold">
            {alumno.apellido}, {alumno.nombre}
          </h1>
        )}
        {alumno.celular && <p className="text-sm text-zinc-400">Celular del alumno: {alumno.celular}</p>}
      </div>

      {alumno.revisar && (
        <section className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <p className="font-medium text-amber-300">Para revisar</p>
          <p>{alumno.revisar}</p>
          {editable && (
            <>
              <p className="text-zinc-400">
                Si hay que corregir algo, usá los botones de esta página. Si está todo bien, quitá la marca.
              </p>
              <BotonAccion
                alumnoId={alumno.id}
                cuerpo={{ accion: "quitar_marca", incluirDuplicados: true }}
                etiqueta="Está bien así: quitar la marca"
                principal
              />
            </>
          )}
          {editable && duplicadosMarcados.length > 0 && (
            <p className="text-xs text-zinc-400">
              También se quita la marca de {duplicadosMarcados.map((d) => `«${nombreCompleto(d)}»`).join(", ")}, porque
              quedan como alumnos distintos.
            </p>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Responsable</h2>
        <div className="text-sm">
          <Responsable a={alumno} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Inscripciones</h2>
        <ul className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 text-sm">
          {alumno.inscripciones.map((i) => {
            const otroNombre = i.nombreFormulario && clave(i.nombreFormulario) !== clave(nombreCompleto(alumno));
            return (
              <li key={i.id} className="space-y-1 p-3">
                <p>
                  <span className={i.tipo === "inscripcion" ? "text-green-400" : "text-zinc-300"}>{titulo(i)}</span>
                  {i.condicion && (
                    <span className={`ml-2 rounded px-1.5 py-0.5 text-xs ${i.condicion === "renueva" ? "bg-sky-500/15 text-sky-300" : "bg-emerald-500/15 text-emerald-300"}`}>
                      {i.condicion === "renueva" ? (i.continua ? "Renueva · continúa" : "Renueva · cambia") : "Nuevo"}
                    </span>
                  )}
                  {i.edad !== null && <span className="text-zinc-500"> · {i.edad} años</span>}
                  <span className="text-zinc-500"> · {fechaHora(i.fecha)}</span>
                </p>
                {i.clases.length > 0 && <p>{textoClases(i)}</p>}
                {otroNombre && <p className="text-amber-400">En este formulario figura como «{i.nombreFormulario}».</p>}
                {i.comentario && <p className="text-xs text-zinc-500">“{i.comentario}”</p>}
                {editable && alumno.inscripciones.length > 1 && (
                  <BotonAccion
                    alumnoId={alumno.id}
                    cuerpo={{ accion: "separar", inscripcionId: i.id }}
                    etiqueta="Es de otro alumno: separar"
                    confirmar={
                      `Se crea un alumno nuevo${i.nombreFormulario ? ` («${i.nombreFormulario}»)` : ""} con el mismo responsable ` +
                      `y esta inscripción (${titulo(i)}) pasa a ser suya.\n\n¿Separar?`
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {duplicados.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Posibles duplicados</h2>
          {editable && (
            <p className="text-sm text-zinc-400">
              Si alguno es el mismo alumno, unilo: sus inscripciones pasan a esta ficha. Para conservar los datos del otro,
              abrí su ficha y unilo desde ahí.
            </p>
          )}
          <ul className="space-y-3">
            {duplicados.map((d) => (
              <Relacionado key={d.id} actual={alumno} otro={d} editable={editable} />
            ))}
          </ul>
        </section>
      )}

      {hermanos.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Otros alumnos del mismo responsable</h2>
          <ul className="space-y-3">
            {hermanos.map((h) => (
              <Relacionado key={h.id} actual={alumno} otro={h} editable={editable} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
