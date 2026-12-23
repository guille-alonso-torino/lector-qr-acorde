// Esquema de la base. Lo usan la app (lib/db.ts) y los scripts de scripts/,
// por eso es un módulo JS sin dependencias. Cada sentencia debe poder
// ejecutarse más de una vez (IF NOT EXISTS).
export const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS clientes (
     id SERIAL PRIMARY KEY,
     nombre TEXT NOT NULL,
     nombre_norm TEXT NOT NULL UNIQUE,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS lotes (
     id SERIAL PRIMARY KEY,
     cliente_id INTEGER NOT NULL REFERENCES clientes(id),
     cantidad INTEGER NOT NULL,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS entradas (
     id SERIAL PRIMARY KEY,
     token TEXT NOT NULL UNIQUE,
     lote_id INTEGER NOT NULL REFERENCES lotes(id),
     usada_en TIMESTAMPTZ,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS entradas_lote_idx ON entradas(lote_id)`,
  `CREATE TABLE IF NOT EXISTS usuarios (
     id SERIAL PRIMARY KEY,
     usuario TEXT NOT NULL UNIQUE,
     nombre TEXT NOT NULL,
     clave_hash TEXT NOT NULL,
     rol TEXT NOT NULL,
     activo BOOLEAN NOT NULL DEFAULT true,
     sesion_version INTEGER NOT NULL DEFAULT 1,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,

  // --- Alumnos ---
  // Responsable: el padre, madre o tutor que anota al alumno.
  `CREATE TABLE IF NOT EXISTS responsables (
     id SERIAL PRIMARY KEY,
     nombre TEXT NOT NULL,
     apellido TEXT NOT NULL,
     telefono TEXT NOT NULL,
     email TEXT NOT NULL,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  // revisar: motivo por el que conviene mirar el registro a mano (NULL = nada que revisar).
  `CREATE TABLE IF NOT EXISTS alumnos (
     id SERIAL PRIMARY KEY,
     responsable_id INTEGER NOT NULL REFERENCES responsables(id),
     nombre TEXT NOT NULL,
     apellido TEXT NOT NULL,
     celular TEXT,
     revisar TEXT,
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS alumnos_responsable_idx ON alumnos(responsable_id)`,
  // Una fila por formulario enviado. origen/origen_id/original identifican el
  // registro del sistema anterior (MongoDB) y guardan sus datos tal cual llegaron.
  `CREATE TABLE IF NOT EXISTS inscripciones (
     id SERIAL PRIMARY KEY,
     alumno_id INTEGER NOT NULL REFERENCES alumnos(id),
     ciclo INTEGER NOT NULL,
     tipo TEXT NOT NULL CHECK (tipo IN ('preinscripcion', 'inscripcion')),
     edad INTEGER,
     comentario TEXT,
     fecha TIMESTAMPTZ NOT NULL DEFAULT now(),
     origen TEXT,
     origen_id TEXT UNIQUE,
     original JSONB
   )`,
  `CREATE INDEX IF NOT EXISTS inscripciones_alumno_idx ON inscripciones(alumno_id)`,
  `CREATE TABLE IF NOT EXISTS inscripcion_clases (
     id SERIAL PRIMARY KEY,
     inscripcion_id INTEGER NOT NULL REFERENCES inscripciones(id) ON DELETE CASCADE,
     disciplina TEXT NOT NULL,
     dia TEXT,
     horario TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS inscripcion_clases_inscripcion_idx ON inscripcion_clases(inscripcion_id)`,

  // Formulario público de preinscripción.
  // condicion: lo que respondió a "¿Ya sos miembro de ACORDE?" (renueva = sí, nuevo = no).
  // continua: si renueva, si sigue con las mismas disciplinas (true) o eligió otras (false).
  `ALTER TABLE inscripciones ADD COLUMN IF NOT EXISTS condicion TEXT CHECK (condicion IN ('renueva', 'nuevo'))`,
  `ALTER TABLE inscripciones ADD COLUMN IF NOT EXISTS continua BOOLEAN`,
  // Contador de pedidos por origen y ventana de tiempo, para frenar abusos en las rutas públicas.
  `CREATE TABLE IF NOT EXISTS limites (
     clave TEXT NOT NULL,
     ventana TIMESTAMPTZ NOT NULL,
     cantidad INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (clave, ventana)
   )`,

  // --- Roles y permisos ---
  // permisos: lista de "pantalla.accion" (ver lib/permisos.ts). El rol 'administrador'
  // es fijo: puede todo y no se edita ni se borra.
  `CREATE TABLE IF NOT EXISTS roles (
     clave TEXT PRIMARY KEY,
     nombre TEXT NOT NULL,
     permisos JSONB NOT NULL DEFAULT '[]',
     creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS roles_nombre_idx ON roles (lower(nombre))`,
  // Los tres roles con los que nació el sistema. Solo se cargan si la tabla está vacía:
  // después mandan los cambios que haga el administrador.
  `INSERT INTO roles (clave, nombre, permisos)
   SELECT v.clave, v.nombre, v.permisos::jsonb
     FROM (VALUES
       ('administrador', 'Administrador', '[]'),
       ('secretario', 'Secretario', '["alumnos.ver","alumnos.editar","alumnos.descargar","alumnos.importar"]'),
       ('asistente', 'Asistente', '["entradas.ver","entradas.descargar","generar.ver","leer.ver"]')
     ) AS v(clave, nombre, permisos)
    WHERE NOT EXISTS (SELECT 1 FROM roles)`,
  // usuarios.rol guardaba uno de tres valores fijos; ahora es la clave de un rol.
  `ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check`,
  `DO $$ BEGIN
     IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_rol_fk') THEN
       ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_fk FOREIGN KEY (rol) REFERENCES roles(clave);
     END IF;
   END $$`,

  // --- Entradas ligadas a las familias de ACORDE ---
  // Un cliente con responsable_id es una familia cargada; sin él, es un invitado (nombre libre).
  `ALTER TABLE clientes ADD COLUMN IF NOT EXISTS responsable_id INTEGER REFERENCES responsables(id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS clientes_responsable_idx ON clientes(responsable_id) WHERE responsable_id IS NOT NULL`,
];
