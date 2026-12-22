# Entradas ACORDE

Aplicación web para generar entradas con código QR, descargarlas (PNG, ZIP o PDF) y validarlas en la puerta con la cámara del celular. Cada entrada se puede validar **una sola vez**. Cada persona entra con su propio usuario y ve solo lo que su rol permite.

## Módulos

| Pantalla | Qué hace | Quién la ve |
|---|---|---|
| `/` | Resumen: emitidas, usadas y pendientes, por cliente y por lote. Desde acá se vuelve a descargar cualquier lote. | Administrador, Asistente |
| `/generar` | Cliente + cantidad (1 a 70) + formato. Crea el lote y descarga: 1 entrada → PNG directo, varias → ZIP de PNG, o PDF (una por página). | Administrador, Asistente |
| `/leer` | Escanea con la cámara trasera. Verde **VÁLIDA** / rojo **YA USADA** (con fecha y hora) / **INVÁLIDA**. | Administrador, Asistente |
| `/alumnos` | Gestión de alumnos (próximamente). | Administrador, Secretario |
| `/usuarios` | Alta de usuarios, cambio de rol, cambio de clave, activar y desactivar. | Administrador |
| `/cuenta` | Cambiar la clave propia. | Todos |

## Usuarios y roles

| Rol | Acceso |
|---|---|
| **Administrador** | Todo, incluida la gestión de usuarios. |
| **Secretario** | Solo gestión de alumnos. |
| **Asistente** | Solo entradas QR (resumen, generar y leer). |

- Qué ve cada rol se define en una sola tabla: `MODULOS_POR_ROL` en [lib/permisos.ts](lib/permisos.ts).
- Los usuarios no se borran, se **desactivan**: dejan de poder entrar y se pueden reactivar.
- Si el administrador desactiva a alguien, le cambia el rol o le cambia la clave, la sesión abierta de esa persona se cierra en el momento.
- Un administrador no puede desactivarse ni cambiarse el rol a sí mismo, así siempre queda al menos uno.
- Las claves se guardan cifradas (scrypt); nadie puede verlas, solo cambiarlas.

### Primer ingreso

Mientras no exista ningún usuario, la app muestra la pantalla **Crear el administrador**. Pide la clave de instalación (la clave única que se usaba antes, o la de `APP_PASSWORD` si está definida) y los datos del primer administrador. Una vez creado, esa pantalla deja de existir y la clave de instalación ya no sirve para nada.

## Cómo funciona el "un solo uso"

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
