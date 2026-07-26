import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getEventoById, eventoCheckin } from "@/lib/api";
import type { EventoInscripcion } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Camera, CameraOff, CheckCircle2, AlertTriangle, XCircle, QrCode, RotateCcw } from "lucide-react";

export default function CheckinPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const eventoId = Number(id);

  const [scannerActive, setScannerActive] = useState(false);
  const [scanResult, setScanResult] = useState<{
    type: "success" | "already" | "error" | "invalid";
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

  const checkinMutation = useMutation({
    mutationFn: (qrData: string) => eventoCheckin(eventoId, qrData),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["evento", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      if (data.alreadyCheckedIn) {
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
      } else if (error.message?.includes("inválido")) {
        msg = "Código QR inválido o no reconocido.";
      } else if (error.message?.includes("Inscripción no encontrada")) {
        msg = "Inscripción no encontrada.";
      }
      setScanResult({ type: "invalid", message: msg });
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

      const html5QrCode = new Html5Qrcode("qr-scanner");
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
          checkinMutation.mutate(decodedText);
        },
        () => {}
      );
      setScannerActive(true);
    } catch (err) {
      console.error("[checkin] Error al iniciar escáner:", err);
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
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <p className="text-lg text-muted-foreground">Cargando evento...</p>
      </div>
    );
  }

  if (!evento) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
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

  const formatEstadoPago = (estado: string) => {
    const map: Record<string, { label: string; color: string }> = {
      pagado: { label: "Pagado", color: "bg-green-100 text-green-700" },
      pendiente: { label: "Pendiente", color: "bg-amber-100 text-amber-700" },
      exonerado: { label: "Exonerado", color: "bg-blue-100 text-blue-700" },
      abono: { label: "Abono", color: "bg-cyan-100 text-cyan-700" },
      cancelado: { label: "Cancelado", color: "bg-red-100 text-red-700" },
    };
    return map[estado] || { label: estado, color: "bg-gray-100 text-gray-700" };
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="max-w-md mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" onClick={() => navigate(`/eventos/${eventoId}`)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-lg font-bold leading-tight">{evento.nombre}</h1>
            <p className="text-xs text-muted-foreground">Escanear QR de Check-in</p>
          </div>
        </div>

        <Card className="overflow-hidden mb-4">
          <div className="bg-black relative" style={{ minHeight: "320px" }}>
            <div id="qr-scanner" ref={scannerRef} className="w-full" style={{ minHeight: "320px" }} />
            {!scannerActive && !scanResult && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white p-6">
                <QrCode className="h-16 w-16 mb-4 opacity-60" />
                <p className="text-center text-sm mb-4">
                  Presiona "Iniciar Escáner" para activar la cámara y escanear el código QR del padre.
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
            scanResult.type === "success" ? "border-green-500" :
            scanResult.type === "already" ? "border-amber-400" :
            "border-red-400"
          }`}>
            <CardContent className="p-6 text-center">
               {scanResult.type === "success" && (
                 <div className="space-y-4">
                   <div className="bg-green-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto">
                     <CheckCircle2 className="h-10 w-10 text-green-600" />
                   </div>
                   <div>
                     <p className="text-2xl font-bold text-green-700">{scanResult.inscripcion.nombreNino}</p>
                     {scanResult.inscripcion.grupo && (
                       <p className="text-lg text-muted-foreground">Aula: {scanResult.inscripcion.grupo}</p>
                     )}
                     <span className={`inline-block mt-2 px-4 py-1 rounded-full text-sm font-bold uppercase ${
                       formatEstadoPago(scanResult.inscripcion.estadoPago).color
                     }`}>
                       {formatEstadoPago(scanResult.inscripcion.estadoPago).label}
                     </span>
                   </div>
                   <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                     <p className="text-sm font-bold text-green-800">
                       Presente • Entrada: {scanResult.inscripcion.asistioAt
                         ? new Date(scanResult.inscripcion.asistioAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
                         : new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                     </p>
                   </div>
                   <p className="text-sm text-green-600 font-medium">{scanResult.message}</p>
                 </div>
               )}
              {scanResult.type === "already" && (
                <div className="space-y-4">
                  <div className="bg-amber-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto">
                    <AlertTriangle className="h-10 w-10 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-amber-700">{scanResult.inscripcion.nombreNino}</p>
                    {scanResult.inscripcion.grupo && (
                      <p className="text-lg text-muted-foreground">Aula: {scanResult.inscripcion.grupo}</p>
                    )}
                    <span className={`inline-block mt-2 px-4 py-1 rounded-full text-sm font-bold uppercase ${
                      formatEstadoPago(scanResult.inscripcion.estadoPago).color
                    }`}>
                      {formatEstadoPago(scanResult.inscripcion.estadoPago).label}
                    </span>
                  </div>
                   <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                     <p className="text-sm font-bold text-amber-800">
                       Este niño ya fue registrado como presente.
                       {scanResult.inscripcion.asistioAt && (
                         <span className="block text-xs mt-1">
                           Entrada: {new Date(scanResult.inscripcion.asistioAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                         </span>
                       )}
                     </p>
                   </div>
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
            Escanea el código QR desde el celular del padre/responsable para marcar asistencia automáticamente.
          </p>
        </div>
      </div>
    </div>
  );
}
