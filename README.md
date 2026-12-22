# Sistema ACORDE

Aplicación web de gestión de ACORDE. Hoy tiene dos módulos: **alumnos** (responsables, inscripciones por ciclo) y **entradas QR** (generar, descargar y validar en la puerta, cada una una sola vez), más el **formulario público de preinscripción**. Cada persona entra con su propio usuario y ve solo lo que su rol permite; el formulario es lo único que se abre sin usuario.

## Módulos

| Pantalla | Qué hace | Quién la ve |
|---|---|---|
| `/` | Inicio: un resumen de cada módulo que el rol puede ver, con Alumnos primero. | Todos |
| `/alumnos` | Listado de alumnos con su responsable y su historial de inscripciones. Búsqueda por nombre, responsable, teléfono o email; filtro por ciclo, por renuevan o nuevos y por registros a revisar. Cada alumno tiene su ficha, desde donde se resuelven los casos a revisar. | Administrador, Secretario |
| `/entradas` | Entradas QR: emitidas, usadas y pendientes, por cliente y por lote. Desde acá se vuelve a descargar cualquier lote. | Administrador, Asistente |
| `/generar` | Cliente + cantidad (1 a 70) + formato. Crea el lote y descarga: 1 entrada → PNG directo, varias → ZIP de PNG, o PDF (una por página). | Administrador, Asistente |
| `/leer` | Escanea con la cámara trasera. Verde **VÁLIDA** / rojo **YA USADA** (con fecha y hora) / **INVÁLIDA**. | Administrador, Asistente |
| `/usuarios` | Alta de usuarios, cambio de rol, cambio de clave, activar y desactivar. | Administrador |
| `/cuenta` | Cambiar la clave propia. | Todos |
| `/inscripcion` | Formulario público de preinscripción: portada, formulario y pantalla de gracias. | Cualquiera, sin usuario |

## Usuarios y roles

| Rol | Acceso |
|---|---|
| **Administrador** | Todo, incluida la gestión de usuarios. |
| **Secretario** | Solo gestión de alumnos. |
| **Asistente** | Solo el módulo de entradas QR (resumen, generar y leer). |

- Qué ve cada rol se define en una sola tabla: `MODULOS_POR_ROL` en [lib/permisos.ts](lib/permisos.ts).
- Los usuarios no se borran, se **desactivan**: dejan de poder entrar y se pueden reactivar.
- Si el administrador desactiva a alguien, le cambia el rol o le cambia la clave, la sesión abierta de esa persona se cierra en el momento.
- Un administrador no puede desactivarse ni cambiarse el rol a sí mismo, así siempre queda al menos uno.
- Las claves se guardan cifradas (scrypt); nadie puede verlas, solo cambiarlas.

### Primer ingreso

Mientras no exista ningún usuario, la app muestra la pantalla **Crear el administrador**. Pide la clave de instalación (la clave única que se usaba antes, o la de `APP_PASSWORD` si está definida) y los datos del primer administrador. Una vez creado, esa pantalla deja de existir y la clave de instalación ya no sirve para nada.

## Formulario público de preinscripción

Es el enlace que se comparte con las familias: `/inscripcion`. No pide usuario ni clave.

1. Primero pregunta **¿Ya sos miembro de ACORDE?**
2. **No, soy nuevo:** completa los datos y elige las disciplinas de su edad.
3. **Sí, ya soy miembro:** al escribir el nombre y apellido del alumno y el celular o email del padre o madre, el formulario muestra qué eligió la última vez y pregunta **¿Va a continuar con …?** Con *Sí, continúa* no hace falta elegir nada más; con *Elige otra disciplina* recién ahí aparecen las opciones.

Cada formulario queda como una inscripción del ciclo, marcada como **Renueva** (y si continúa o cambia de disciplina) o **Nuevo**. En **Alumnos** se filtra por esa condición y el Inicio muestra cuántos renuevan y cuántos son nuevos por ciclo.

- La inscripción anterior solo se muestra si coinciden el nombre del alumno **y** el celular o email del padre o madre: con el nombre solo no se muestra nada.
- Si dice ser miembro y no se lo encuentra, el formulario se guarda igual y el alumno queda marcado **para revisar**.
- Si un miembro pasa de grupo de edad (por ejemplo de 5 a 6 años), no puede continuar con lo mismo: elige entre las disciplinas de su nuevo grupo.
- Los datos de contacto del responsable se actualizan con los del último formulario.
- Contra el abuso: un campo trampa para robots y un tope de 20 envíos y 60 búsquedas por hora desde una misma conexión.

Para abrir un ciclo nuevo o cambiar la oferta se edita [lib/oferta.ts](lib/oferta.ts): año (`CICLO_INSCRIPCION`), edades, disciplinas por grupo, lugar y horarios.

## Entradas QR: cómo funciona el "un solo uso"

- Cada QR contiene un token aleatorio de 128 bits: no se puede adivinar ni fabricar.
- Al leerlo, el servidor hace `UPDATE ... WHERE usada_en IS NULL` en una sola operación atómica. Si dos lectores escanean la misma entrada al mismo tiempo, solo uno la valida.
- Una entrada se puede fotografiar o reenviar, pero solo entra la primera vez.
- La lectura necesita conexión a internet.

## Subir a Vercel (gratis)

1. Subir esta carpeta a un repositorio de GitHub, **preferentemente privado**.
2. En [vercel.com](https://vercel.com): **Add New → Project** e importar el repositorio. No hace falta cambiar nada de la configuración.
3. En el proyecto: **Storage → Create Database → Neon (Postgres)** y conectarla al proyecto. Esto crea la variable `DATABASE_URL`.
4. Opcional, en **Settings → Environment Variables**:
   - `SESSION_SECRET`: un texto largo al azar para firmar las sesiones. Si no se define, se deriva de `DATABASE_URL`.
   - `APP_PASSWORD`: para cambiar la clave de instalación sin tocar el código.
5. **Redeploy**. Las tablas se crean solas en la primera visita.

## Migración desde el sistema anterior (MongoDB)

Los formularios de preinscripción e inscripción del sistema anterior se traen con un script. Solo lee de MongoDB; nunca lo modifica.

```bash
npm run migrar:mongo                        # simula: muestra qué haría, no escribe nada
npm run migrar:mongo -- --aplicar --remoto  # migra a la base remota (producción)
npm run migrar:mongo -- --aplicar --local   # migra a la base local de desarrollo
```

Variables en `.env.local` (el archivo no se sube a git):

- `MONGO_URL`: conexión al MongoDB anterior. Conviene un usuario de solo lectura.
- `MIGRACION_DATABASE_URL`: Postgres remoto de destino (la `DATABASE_URL` de Neon en Vercel). Si está definida, `--aplicar` exige indicar `--remoto` o `--local`, para no escribir en producción por descuido.

Cómo se organizan los datos:

- **Responsables:** los formularios que comparten teléfono o email del padre o madre son una misma familia.
- **Alumnos:** dentro de una familia, mismo nombre y apellido (sin distinguir tildes, mayúsculas ni espacios). Los casos dudosos no se unen: quedan marcados y se ven con el filtro **Solo para revisar**.
- **Inscripciones:** una por formulario enviado, con ciclo, tipo (preinscripción o inscripción), edad declarada y clases elegidas. Cada una guarda el formulario original completo.

Se puede correr más de una vez: solo agrega los formularios que todavía no están, y no modifica ni borra lo ya migrado. Los registros de prueba (nombre o apellido "prueba" o "test") se descartan.

### Resolver los casos a revisar

En **Alumnos**, el filtro **Solo para revisar** lista los pendientes y **Resolver** abre la ficha del alumno. Desde ahí:

- **Está bien así: quitar la marca.** No cambia datos. Si el aviso era por un posible duplicado, también quita la marca del otro alumno.
- **Es el mismo alumno: unir.** Las inscripciones del otro pasan a la ficha abierta y queda un solo alumno, con el nombre y el responsable de la ficha abierta. Para conservar los datos del otro, se une desde su ficha.
- **Es de otro alumno: separar.** Saca una inscripción a un alumno nuevo con el mismo responsable. Sirve para deshacer una unión equivocada; se revierte volviendo a unir.
- **Corregir datos.** Nombre, apellido y celular del alumno.

Ninguna de estas acciones pierde inscripciones, y volver a correr la migración después no las deshace.

## Desarrollo local

```bash
npm install
npm run dev     # http://localhost:3000
```

Sin `DATABASE_URL`, la app usa un Postgres embebido (PGlite) guardado en `./.data` (o en la carpeta que indique `PGLITE_DIR`). Para usar Neon también en local, crear `.env.local` con `DATABASE_URL=...`.

> La cámara del navegador solo funciona en `localhost` o con HTTPS. Para probar desde un celular, usar la URL de Vercel.

## Configuración

- **Permisos por rol:** [lib/permisos.ts](lib/permisos.ts).
- **Máximo por lote** y **duración de la sesión** (7 días): [lib/config.ts](lib/config.ts).
- **Logo de las entradas:** [public/logo-blanco.png](public/logo-blanco.png).
- **Formulario público:** ciclo, edades, disciplinas y textos en [lib/oferta.ts](lib/oferta.ts); imágenes en [public/publico/](public/publico/).
