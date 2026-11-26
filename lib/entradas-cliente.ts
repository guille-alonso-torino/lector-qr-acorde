// Generación de imágenes/ZIP/PDF de entradas. Corre sólo en el navegador.
import QRCode from "qrcode";

export type DatosLote = {
  id: number;
  cliente: string;
  entradas: { id: number; token: string }[];
};

const ANCHO = 900;
const ALTO = 1260;

let logoPromesa: Promise<HTMLImageElement> | null = null;
function cargarLogo() {
  if (!logoPromesa) {
    logoPromesa = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        logoPromesa = null;
        reject(new Error("No se pudo cargar el logo"));
      };
      img.src = "/logo-blanco.png";
    });
  }
  return logoPromesa;
}

export function numeroEntrada(id: number) {
  return String(id).padStart(6, "0");
}

function rectRedondeado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function textoEspaciado(ctx: CanvasRenderingContext2D, texto: string, cx: number, y: number, espacio: number) {
  const anchos = [...texto].map((c) => ctx.measureText(c).width);
  const total = anchos.reduce((a, b) => a + b, 0) + espacio * (texto.length - 1);
  let x = cx - total / 2;
  ctx.textAlign = "left";
  [...texto].forEach((c, i) => {
    ctx.fillText(c, x, y);
    x += anchos[i] + espacio;
  });
  ctx.textAlign = "center";
}

function recortarTexto(ctx: CanvasRenderingContext2D, texto: string, max: number) {
  if (ctx.measureText(texto).width <= max) return texto;
  let t = texto;
  while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

export async function dibujarEntrada(entrada: { id: number; token: string }, cliente: string): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = ANCHO;
  canvas.height = ALTO;
  const ctx = canvas.getContext("2d")!;
  const fuente = `system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;

  // Fondo
  const grad = ctx.createLinearGradient(0, 0, 0, ALTO);
  grad.addColorStop(0, "#1b1b22");
  grad.addColorStop(1, "#0b0b0f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ANCHO, ALTO);

  // Logo
  const logo = await cargarLogo();
  const altoLogo = 250;
  const anchoLogo = (logo.width / logo.height) * altoLogo;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(logo, (ANCHO - anchoLogo) / 2, 60, anchoLogo, altoLogo);

  // Etiqueta
  ctx.fillStyle = "#a1a1aa";
  ctx.font = `600 30px ${fuente}`;
  ctx.textBaseline = "alphabetic";
  textoEspaciado(ctx, "ENTRADA", ANCHO / 2, 375, 14);

  // QR sobre recuadro blanco (el margen blanco incluye la zona de silencio de 4 módulos)
  const qr = QRCode.create(entrada.token, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const lado = 600;
  const modulo = Math.floor(lado / (n + 8));
  const ladoQr = modulo * n;
  const caja = ladoQr + modulo * 8;
  const cajaX = (ANCHO - caja) / 2;
  const cajaY = 410;
  ctx.fillStyle = "#ffffff";
  rectRedondeado(ctx, cajaX, cajaY, caja, caja, 28);
  ctx.fill();
  ctx.fillStyle = "#000000";
  const qx = cajaX + modulo * 4;
  const qy = cajaY + modulo * 4;
  for (let fila = 0; fila < n; fila++) {
    for (let col = 0; col < n; col++) {
      if (qr.modules.get(fila, col)) ctx.fillRect(qx + col * modulo, qy + fila * modulo, modulo, modulo);
    }
  }

  // Número y cliente
  const baseTexto = cajaY + caja + 95;
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 64px ${fuente}`;
  ctx.fillText(`Nº ${numeroEntrada(entrada.id)}`, ANCHO / 2, baseTexto);
  ctx.fillStyle = "#d4d4d8";
  ctx.font = `400 34px ${fuente}`;
  ctx.fillText(recortarTexto(ctx, cliente, ANCHO - 120), ANCHO / 2, baseTexto + 58);
  ctx.fillStyle = "#71717a";
  ctx.font = `400 24px ${fuente}`;
  ctx.fillText("Válida para un único ingreso", ANCHO / 2, ALTO - 50);

  return canvas;
}

function aBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo generar la imagen"))), "image/png"),
  );
}

function slug(texto: string) {
  return (
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "cliente"
  );
}

function bajarArchivo(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Una entrada → PNG directo. Varias → ZIP de PNGs. */
export async function descargarImagenes(lote: DatosLote) {
  if (lote.entradas.length === 1) {
    const e = lote.entradas[0];
    const blob = await aBlob(await dibujarEntrada(e, lote.cliente));
    bajarArchivo(blob, `entrada-${numeroEntrada(e.id)}.png`);
    return;
  }
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const e of lote.entradas) {
    const blob = await aBlob(await dibujarEntrada(e, lote.cliente));
    zip.file(`entrada-${numeroEntrada(e.id)}.png`, blob);
  }
  const contenido = await zip.generateAsync({ type: "blob" });
  bajarArchivo(contenido, `entradas-${slug(lote.cliente)}-lote-${lote.id}.zip`);
}

/** PDF con una entrada por página. */
export async function descargarPdf(lote: DatosLote) {
  const { jsPDF } = await import("jspdf");
  const anchoMm = 90;
  const altoMm = (ALTO / ANCHO) * anchoMm;
  const pdf = new jsPDF({ unit: "mm", format: [anchoMm, altoMm], orientation: "portrait" });
  for (let i = 0; i < lote.entradas.length; i++) {
    const e = lote.entradas[i];
    if (i > 0) pdf.addPage([anchoMm, altoMm], "portrait");
    const canvas = await dibujarEntrada(e, lote.cliente);
    pdf.addImage(canvas, "PNG", 0, 0, anchoMm, altoMm, undefined, "FAST");
  }
  const sufijo = lote.entradas.length === 1 ? `entrada-${numeroEntrada(lote.entradas[0].id)}` : `entradas-${slug(lote.cliente)}-lote-${lote.id}`;
  pdf.save(`${sufijo}.pdf`);
}
