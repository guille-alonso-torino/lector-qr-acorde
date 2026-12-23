# Sistema ACORDE

Aplicación web de gestión de ACORDE. Hoy tiene dos módulos: **alumnos** (responsables, inscripciones por ciclo) y **entradas QR** (generar, descargar y validar en la puerta, cada una una sola vez), más el **formulario público de preinscripción**. Cada persona entra con su propio usuario y ve solo lo que su rol permite; el formulario es lo único que se abre sin usuario.

## Módulos

| Pantalla | Qué hace | Permiso que pide |
|---|---|---|
| `/` | Inicio: un resumen de cada módulo que el rol puede ver, con Alumnos primero. | Tener usuario |
| `/alumnos` | Listado de alumnos con su responsable y su historial de inscripciones. Búsqueda por nombre, responsable, teléfono o email; filtro por ciclo, por renuevan o nuevos y por registros a revisar. Cada alumno tiene su ficha, desde donde se resuelven los casos a revisar. | Alumnos |
| `/alumnos/importar` | Carga masiva de alumnos desde una planilla, con plantilla para descargar. | Alumnos · Importar |
| `/entradas` | Entradas QR: emitidas, usadas y pendientes, por cliente y por lote, con filtros. Desde acá se vuelve a descargar cualquier lote. | Entradas QR · Resumen |
| `/generar` | Familia de ACORDE o invitado + cantidad (1 a 70) + formato. Crea el lote y descarga: 1 entrada → PNG directo, varias → ZIP de PNG, o PDF (una por página). | Entradas QR · Generar |
| `/leer` | Escanea con la cámara trasera. Verde **VÁLIDA** / rojo **YA USADA** (con fecha y hora) / **INVÁLIDA**. | Entradas QR · Leer |
| `/usuarios` | Alta de usuarios, cambio de rol, cambio de clave, activar y desactivar. | Usuarios |
| `/usuarios/roles` | Roles y permisos: crear roles y elegir qué pantallas ve y qué acciones puede hacer cada uno. | Solo administradores |
| `/cuenta` | Cambiar la clave propia. | Tener usuario |
| `/inscripcion` | Formulario público de preinscripción: portada, formulario y pantalla de gracias. | Ninguno, sin usuario |

## Usuarios, roles y permisos

Cada usuario tiene un rol, y cada rol tiene una lista de permisos que el administrador edita en **Usuarios → Roles y permisos**. Por cada pantalla se elige si el rol **la ve** y qué **acciones** puede hacer adentro:

| Pantalla | Verla permite | Acciones que se habilitan aparte |
|---|---|---|
| **Alumnos** | Ver el listado y las fichas | Corregir datos y resolver casos a revisar · Descargar el listado · Importar desde un archivo |
| **Entradas QR · Resumen** | Ver el resumen y volver a descargar entradas | Descargar el listado |
| **Entradas QR · Generar** | Generar entradas | — |
| **Entradas QR · Leer** | Leer y validar entradas en la puerta | — |
| **Usuarios** | Ver el listado | Crear usuarios, cambiar rol y clave, activar y desactivar · Descargar el listado |

- El sistema arranca con tres roles: **Administrador**, **Secretario** (todo lo de Alumnos) y **Asistente** (las tres pantallas de Entradas QR). Los dos últimos se pueden editar o borrar, y se pueden crear los que hagan falta.
- **Administrador** es fijo: puede todo, no se edita ni se borra, y es el único que gestiona roles y permisos.
- Un cambio de permisos rige desde el siguiente clic de quien tenga ese rol; no hace falta que vuelva a entrar.
- Lo que el rol no permite no aparece en el menú ni en los botones, y el servidor lo rechaza aunque se escriba la dirección a mano.
- Un rol solo se puede borrar cuando ningún usuario lo tiene.
- Quien tenga el permiso de gestionar usuarios sin ser administrador no puede crear administradores, dar ese rol ni modificar a un administrador.
- Los usuarios no se borran, se **desactivan**: dejan de poder entrar y se pueden reactivar.
- Si a alguien lo desactivan, le cambian el rol o le cambian la clave, su sesión abierta se cierra en el momento.
- Un administrador no puede desactivarse ni cambiarse el rol a sí mismo, así siempre queda al menos uno.
- Las claves se guardan cifradas (scrypt); nadie puede verlas, solo cambiarlas.

Para sumar una pantalla o una acción al sistema se agrega al catálogo `PANTALLAS` de [lib/permisos.ts](lib/permisos.ts) y se exige en la página o en la API con `exigirPagina` / `exigirApi` ([lib/auth-servidor.ts](lib/auth-servidor.ts)). Aparece sola en la pantalla de roles.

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

## Entradas QR: a quién se le generan

En **Generar** se elige para quién son las entradas:

- **Familia de ACORDE:** se busca por el nombre del alumno o del padre o madre (desde dos letras, sin importar tildes ni mayúsculas) y se elige de la lista. Las entradas quedan ligadas a esa familia y salen a nombre del responsable. Si después se corrige el nombre del responsable, el resumen muestra el nombre actual.
- **Invitado:** para quien no está cargado en el sistema. Se escribe el nombre a mano; si ya se le generaron entradas antes, se suman al mismo invitado.

La búsqueda de familias muestra solo nombres (del responsable y de sus alumnos), nunca teléfonos ni emails. En el **Resumen** cada cliente lleva la marca **ACORDE** o **Invitado**, y se filtra por nombre (del cliente o de un alumno de la familia), por tipo y por fecha de generación. Los clientes cargados antes de este cambio figuran como invitados.

## Descargas en Excel

Cada listado tiene un botón **Descargar Excel** que baja un `.xlsx` con lo que se está viendo: respeta los filtros puestos en la pantalla. Cada descarga tiene su propio permiso.

| Listado | Hojas del archivo |
|---|---|
| **Alumnos** | *Alumnos* (una fila por alumno, con su responsable y su última inscripción) e *Inscripciones* (una fila por inscripción). |
| **Entradas QR** | *Clientes* (emitidas, usadas y pendientes), *Lotes* y *Entradas* (una por una, con fecha de uso). |
| **Usuarios** | *Usuarios* (nombre, usuario, rol, estado y fecha de alta). Nunca incluye claves. |

## Importación masiva de alumnos

En **Alumnos → Importar**:

1. **Descargar la plantilla**, un `.xlsx` con los títulos de las columnas y una hoja de instrucciones con un ejemplo de cada una.
2. Completar una fila por alumno y por ciclo, y subir el archivo (`.xlsx` o `.csv`, hasta 2.000 filas y 2 MB).
3. La pantalla muestra primero una **vista previa**: cuántas familias, alumnos e inscripciones nuevas hay y qué pasa con cada fila. Recién al confirmar se guarda.

Reglas:

- **Solo agrega.** No modifica ni borra nada de lo ya cargado, y subir dos veces el mismo archivo no duplica nada.
- Son obligatorios el nombre y apellido del alumno y del responsable, y al menos el teléfono o el email del responsable. Si hay ciclo, se carga también la inscripción (tipo, edad, disciplinas, comentario).
- Las filas con el mismo teléfono o email del responsable quedan en la misma familia, sea nueva o ya existente.
- Si el alumno ya existe en esa familia (mismo nombre, sin distinguir tildes ni mayúsculas) no se duplica; si ya tiene una inscripción de ese ciclo y tipo, tampoco.
- Un nombre parecido al de otro alumno de la misma familia se carga como alumno aparte y queda marcado **para revisar**.
- Si una sola fila tiene un error, **no se importa nada**: la pantalla lista los errores por número de fila para corregir el archivo y volver a subirlo.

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

- **Permisos de cada rol:** desde la app, en **Usuarios → Roles y permisos**. El catálogo de pantallas y acciones está en [lib/permisos.ts](lib/permisos.ts).
- **Columnas de la plantilla de importación:** [lib/importar-alumnos.ts](lib/importar-alumnos.ts).
- **Máximo por lote** y **duración de la sesión** (7 días): [lib/config.ts](lib/config.ts).
- **Logo de las entradas:** [public/logo-blanco.png](public/logo-blanco.png).
- **Formulario público:** ciclo, edades, disciplinas y textos en [lib/oferta.ts](lib/oferta.ts); imágenes en [public/publico/](public/publico/).
