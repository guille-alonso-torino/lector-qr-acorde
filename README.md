# Entradas ACORDE

Aplicación web para generar entradas con código QR, descargarlas (PNG, ZIP o PDF) y validarlas en la puerta con la cámara del celular. Cada entrada se puede validar **una sola vez**.

## Módulos

| Pantalla | Qué hace |
|---|---|
| `/generar` | Cliente + cantidad (1 a 70) + formato. Crea el lote y descarga: 1 entrada → PNG directo, varias → ZIP de PNG, o PDF (una por página). |
| `/leer` | Escanea con la cámara trasera. Verde **VÁLIDA** / rojo **YA USADA** (con fecha y hora) / **INVÁLIDA**. |
| `/` | Resumen: emitidas, usadas y pendientes, por cliente y por lote. Desde acá se vuelve a descargar cualquier lote. |

Todo está detrás de una clave única (`/login`). Las páginas y la API rechazan cualquier acceso sin sesión.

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
   - `APP_PASSWORD`: para cambiar la clave sin tocar el código.
   - `SESSION_SECRET`: un texto largo al azar para firmar las sesiones.
5. **Redeploy**. Las tablas se crean solas en la primera visita.

## Desarrollo local

```bash
npm install
npm run dev     # http://localhost:3000
```

Sin `DATABASE_URL`, la app usa un Postgres embebido (PGlite) guardado en `./.data`. Para usar Neon también en local, crear `.env.local` con `DATABASE_URL=...`.

> La cámara del navegador solo funciona en `localhost` o con HTTPS. Para probar desde un celular, usar la URL de Vercel.

## Configuración

En [lib/config.ts](lib/config.ts):

- **Clave:** se toma de `APP_PASSWORD`. Si no está definida, usa la clave por defecto del código.
- **Máximo por lote:** `MAX_POR_LOTE`.
- **Duración de la sesión:** 7 días.

El logo de las entradas es [public/logo-blanco.png](public/logo-blanco.png).
