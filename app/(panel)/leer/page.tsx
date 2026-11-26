"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { fechaHora } from "@/lib/formato";

type Resultado =
  | { estado: "valida"; numero: number; cliente: string }
  | { estado: "usada"; numero: number; cliente: string; usadaEn: string }
  | { estado: "invalida" }
  | { estado: "error"; mensaje: string };

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

const num = (n: number) => String(n).padStart(6, "0");

export default function LeerPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausadoRef = useRef(false);
  // Evita re-leer la misma entrada que sigue frente a la cámara al reanudar.
  const ultimoRef = useRef({ token: "", ignorarHasta: 0 });
  const [camara, setCamara] = useState<"iniciando" | "activa" | "error">("iniciando");
  const [errorCamara, setErrorCamara] = useState("");
  const [validando, setValidando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const validar = useCallback(async (token: string) => {
    pausadoRef.current = true;
    ultimoRef.current = { token, ignorarHasta: Infinity };
    setValidando(true);
    try {
      const res = await fetch("/api/validar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const datos = await res.json();
      if (!res.ok) throw new Error(datos.error || "Error al validar");
      setResultado(datos);
      navigator.vibrate?.(datos.estado === "valida" ? 120 : [80, 60, 80, 60, 80]);
    } catch (e) {
      setResultado({ estado: "error", mensaje: e instanceof Error ? e.message : "Sin conexión" });
    } finally {
      setValidando(false);
    }
  }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let activo = true;
    const BD = (globalThis as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
    const detector: Detector | null = BD ? new BD({ formats: ["qr_code"] }) : null;

    async function leerCuadro(video: HTMLVideoElement): Promise<string | null> {
      if (detector) {
        try {
          const codigos = await detector.detect(video);
          return codigos[0]?.rawValue ?? null;
        } catch {
          /* cae a jsQR */
        }
      }
      const escala = Math.min(1, 640 / video.videoWidth);
      const w = Math.round(video.videoWidth * escala);
      const h = Math.round(video.videoHeight * escala);
      if (!canvasRef.current) canvasRef.current = document.createElement("canvas");
      const c = canvasRef.current;
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(video, 0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      return jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
    }

    async function ciclo() {
      const video = videoRef.current;
      if (!activo) return;
      if (video && !pausadoRef.current && video.readyState >= 2 && video.videoWidth) {
        const texto = await leerCuadro(video);
        const ultimo = ultimoRef.current;
        const repetido = texto === ultimo.token && Date.now() < ultimo.ignorarHasta;
        if (texto && !repetido && activo && !pausadoRef.current) await validar(texto);
      }
      timer = setTimeout(ciclo, 150);
    }

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Este navegador no permite usar la cámara (se necesita HTTPS).");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!activo) return stream.getTracks().forEach((t) => t.stop());
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setCamara("activa");
        ciclo();
      } catch (e) {
        setCamara("error");
        const nombre = e instanceof Error ? e.name : "";
        const msg = e instanceof Error ? e.message : String(e);
        setErrorCamara(
          nombre === "NotAllowedError" || /Permission/i.test(msg)
            ? "Se negó el permiso de la cámara. Habilitalo en la configuración del navegador y recargá la página."
            : nombre === "NotFoundError" || nombre === "OverconstrainedError"
              ? "No se encontró ninguna cámara en este dispositivo."
              : nombre === "NotReadableError"
                ? "La cámara está siendo usada por otra aplicación."
                : msg,
        );
      }
    })();

    return () => {
      activo = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [validar]);

  function siguiente() {
    setResultado(null);
    ultimoRef.current.ignorarHasta = Date.now() + 4000;
    pausadoRef.current = false;
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-xl font-semibold">Leer entradas</h1>

      <div className="relative aspect-square overflow-hidden rounded-2xl border border-zinc-800 bg-black">
        <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
        {camara === "activa" && !resultado && (
          <div className="pointer-events-none absolute inset-[15%] rounded-2xl border-2 border-white/70" />
        )}
        {camara === "iniciando" && (
          <p className="absolute inset-0 flex items-center justify-center text-zinc-400">Iniciando cámara…</p>
        )}
        {camara === "error" && (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-red-400">{errorCamara}</p>
        )}
        {validando && (
          <p className="absolute inset-0 flex items-center justify-center bg-black/60 text-lg">Validando…</p>
        )}
        {resultado && <PanelResultado r={resultado} onSiguiente={siguiente} />}
      </div>

      <p className="text-center text-sm text-zinc-500">
        Apuntá la cámara al código QR de la entrada. Cada entrada se valida una sola vez.
      </p>
    </div>
  );
}

function PanelResultado({ r, onSiguiente }: { r: Resultado; onSiguiente: () => void }) {
  const estilos = {
    valida: "bg-green-600",
    usada: "bg-red-600",
    invalida: "bg-red-700",
    error: "bg-amber-600",
  }[r.estado];

  return (
    <button
      onClick={onSiguiente}
      className={`absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-white ${estilos}`}
    >
      {r.estado === "valida" && (
        <>
          <span className="text-5xl font-black">VÁLIDA</span>
          <span className="text-2xl font-semibold tabular-nums">Nº {num(r.numero)}</span>
          <span className="text-lg">{r.cliente}</span>
        </>
      )}
      {r.estado === "usada" && (
        <>
          <span className="text-5xl font-black">YA USADA</span>
          <span className="text-2xl font-semibold tabular-nums">Nº {num(r.numero)}</span>
          <span className="text-lg">{r.cliente}</span>
          <span>Ingresó el {fechaHora(r.usadaEn)}</span>
        </>
      )}
      {r.estado === "invalida" && (
        <>
          <span className="text-5xl font-black">INVÁLIDA</span>
          <span className="text-lg">El código no corresponde a ninguna entrada.</span>
        </>
      )}
      {r.estado === "error" && (
        <>
          <span className="text-3xl font-black">NO SE PUDO VALIDAR</span>
          <span>{r.mensaje}</span>
          <span className="text-sm">Revisá la conexión y volvé a escanear.</span>
        </>
      )}
      <span className="mt-6 rounded-full bg-black/25 px-5 py-2 text-base font-semibold">Tocar para escanear otra</span>
    </button>
  );
}
