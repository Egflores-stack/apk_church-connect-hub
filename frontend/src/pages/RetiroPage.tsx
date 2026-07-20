import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getEventoById, eventoRetiro } from "@/lib/api";
import type { EventoInscripcion } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Camera, CameraOff, CheckCircle2, AlertTriangle, XCircle, QrCode, DoorOpen, RotateCcw } from "lucide-react";

export default function RetiroPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const eventoId = Number(id);

  const [scannerActive, setScannerActive] = useState(false);
  const [scanResult, setScanResult] = useState<{
    type: "success" | "already" | "error" | "invalid" | "noCheckin";
    message: string;
    inscripcion?: EventoInscripcion;
  } | null>(null);
  const scannerRef = useRef<HTMLDivElement>(null);
  const html5QrCodeRef = useRef<{ stop: () => Promise<void>; clear: () => Promise<void>; start: (...args: unknown[]) => Promise<void> } | null>(null);

  const { data: evento, isLoading } = useQuery({
    queryKey: ["evento", eventoId],
    queryFn: () => getEventoById(eventoId),
    enabled: !!eventoId,
  });

  const retiroMutation = useMutation({
    mutationFn: (qrData: string) => eventoRetiro(eventoId, qrData),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["evento", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      if (data.alreadyRetirado) {
        setScanResult({
          type: "already",
          message: data.message,
          inscripcion: data.inscripcion,
        });
      } else {
        setScanResult({
          type: "success",
          message: data.message,
          inscripcion: data.inscripcion,
        });
      }
    },
    onError: (error: unknown) => {
      const errMsg = error instanceof Error ? error.message : String(error);
      let msg = "Error al procesar el código QR.";
      if (errMsg.includes("no corresponde")) {
        msg = "Este código QR no corresponde a este evento.";
      } else if (errMsg.includes("inválido") || errMsg.includes("alterado")) {
        msg = "Código QR inválido o no reconocido.";
      } else if (errMsg.includes("Inscripción no encontrada")) {
        msg = "Inscripción no encontrada.";
      } else if (errMsg.includes("no ha sido marcado como presente") || errMsg.includes("check-in de entrada")) {
        msg = "Este niño NO ha realizado check-in de entrada. Debe marcar entrada antes del retiro.";
      }
      setScanResult({ type: errMsg.includes("check-in") ? "noCheckin" : "invalid", message: msg });
    },
  });

  const startScanner = async () => {
    setScanResult(null);
    if (!scannerRef.current) return;

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (html5QrCodeRef.current) {
        await html5QrCodeRef.current.stop();
        await html5QrCodeRef.current.clear();
      }

      const html5QrCode = new Html5Qrcode("qr-scanner-retiro");
      html5QrCodeRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 280, height: 280 },
        },
        (decodedText: string) => {
          html5QrCode.stop().catch(() => {});
          setScannerActive(false);
          retiroMutation.mutate(decodedText);
        },
        () => {}
      );
      setScannerActive(true);
    } catch (err) {
      console.error("[retiro] Error al iniciar escáner:", err);
      setScanResult({
        type: "error",
        message: "No se pudo acceder a la cámara. Asegúrate de permitir el acceso.",
      });
    }
  };

  const stopScanner = async () => {
    if (html5QrCodeRef.current) {
      try {
        await html5QrCodeRef.current.stop();
        await html5QrCodeRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      html5QrCodeRef.current = null;
    }
    setScannerActive(false);
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-amber-100">
        <p className="text-lg text-muted-foreground">Cargando evento...</p>
      </div>
    );
  }

  if (!evento) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-amber-100">
        <Card className="p-8 text-center">
          <XCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">Evento no encontrado</h2>
          <Button variant="outline" onClick={() => navigate("/eventos")}>
            Volver a Eventos
          </Button>
        </Card>
      </div>
    );
  }

  const formatRetiroTime = (dateStr: string | null | undefined) => {
    if (!dateStr) return "";
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-amber-100">
      <div className="max-w-md mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" onClick={() => navigate(`/eventos/${eventoId}`)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-lg font-bold leading-tight">{evento.nombre}</h1>
            <p className="text-xs text-muted-foreground">Escanear QR de Retiro/Salida</p>
          </div>
        </div>

        <Card className="overflow-hidden mb-4">
          <div className="bg-black relative" style={{ minHeight: "320px" }}>
            <div id="qr-scanner-retiro" ref={scannerRef} className="w-full" style={{ minHeight: "320px" }} />
            {!scannerActive && !scanResult && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white p-6">
                <DoorOpen className="h-16 w-16 mb-4 opacity-60" />
                <p className="text-center text-sm mb-4">
                  Presiona "Iniciar Escáner" para activar la cámara y escanear el QR del niño para registrar su SALIDA.
                </p>
                <Button onClick={startScanner} className="gap-2 bg-white text-black hover:bg-gray-200">
                  <Camera className="h-5 w-5" />
                  Iniciar Escáner
                </Button>
              </div>
            )}
          </div>
        </Card>

        {scannerActive && (
          <Button variant="outline" onClick={stopScanner} className="w-full gap-2 mb-4 border-red-300 text-red-600">
            <CameraOff className="h-4 w-4" />
            Detener Escáner
          </Button>
        )}

        {scanResult && (
          <Card className={`border-2 ${
            scanResult.type === "success" ? "border-orange-500" :
            scanResult.type === "already" ? "border-blue-400" :
            scanResult.type === "noCheckin" ? "border-purple-400" :
            "border-red-400"
          }`}>
            <CardContent className="p-6 text-center">
              {scanResult.type === "success" && (
                <div className="space-y-4">
                  <div className="bg-orange-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto">
                    <DoorOpen className="h-10 w-10 text-orange-600" />
                  </div>
                  <div>
                    <p className="text-3xl font-bold text-orange-700">{scanResult.inscripcion.nombreNino}</p>
                    {scanResult.inscripcion.grupo && (
                      <p className="text-lg text-muted-foreground">Aula: {scanResult.inscripcion.grupo}</p>
                    )}
                    {scanResult.inscripcion.responsable && (
                      <p className="text-sm text-muted-foreground">Responsable: {scanResult.inscripcion.responsable}</p>
                    )}
                  </div>
                  <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                    <p className="text-lg font-bold text-orange-700">
                      Retirado a las {formatRetiroTime(scanResult.inscripcion.retiradoAt)}
                    </p>
                  </div>
                  <p className="text-sm text-orange-600 font-medium">{scanResult.message}</p>
                </div>
              )}
              {scanResult.type === "already" && (
                <div className="space-y-4">
                  <div className="bg-blue-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto">
                    <AlertTriangle className="h-10 w-10 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-blue-700">{scanResult.inscripcion.nombreNino}</p>
                    {scanResult.inscripcion.grupo && (
                      <p className="text-lg text-muted-foreground">Aula: {scanResult.inscripcion.grupo}</p>
                    )}
                  </div>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <p className="text-base font-bold text-blue-800">
                      Este niño YA FUE RETIRADO a las {formatRetiroTime(scanResult.inscripcion.retiradoAt)}.
                    </p>
                  </div>
                </div>
              )}
              {scanResult.type === "noCheckin" && (
                <div className="space-y-4">
                  <div className="bg-purple-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto">
                    <XCircle className="h-10 w-10 text-purple-600" />
                  </div>
                  <p className="text-lg font-medium text-purple-700">{scanResult.message}</p>
                </div>
              )}
              {(scanResult.type === "error" || scanResult.type === "invalid") && (
                <div className="space-y-4">
                  <div className="bg-red-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto">
                    <XCircle className="h-10 w-10 text-red-600" />
                  </div>
                  <p className="text-lg font-medium text-red-700">{scanResult.message}</p>
                </div>
              )}
              <div className="mt-4 flex flex-col gap-2">
                <Button onClick={startScanner} variant="default" className="gap-2">
                  <RotateCcw className="h-4 w-4" />
                  Escanear otro
                </Button>
                <Button variant="outline" onClick={() => navigate(`/eventos/${eventoId}`)} className="gap-2">
                  Volver al evento
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="mt-6 text-center">
          <p className="text-xs text-muted-foreground">
            Escanea el código QR del niño para registrar su salida del evento.
            Solo niños con check-in de entrada previo pueden ser retirados.
          </p>
        </div>
      </div>
    </div>
  );
}
