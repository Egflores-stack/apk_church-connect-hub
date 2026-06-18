import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Mic, MicOff, Radio, Search, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getMaestros, getServicios } from "@/lib/api";
import { AULAS, canAccessAllAulas, getAllowedAula } from "@/lib/aulas";
import { createWalkieTalkieWebSocketClient } from "@/lib/websocket";
import { useAuth } from "@/context/AuthContext";
import type { Maestro, Servicio } from "@/types";

type Room = { grupo: string; servicio: Servicio };
type Peer = { clientId: string; usuarioNombre: string };
type SpeakingState = { clientId: string; usuarioNombre: string; grupo: string; servicioId: string; servicioNombre: string } | null;

const iceServers: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

export default function ChatsPage() {
  const { user, token } = useAuth();
  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [connected, setConnected] = useState(false);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [speaking, setSpeaking] = useState<SpeakingState>(null);
  const [isHolding, setIsHolding] = useState(false);
  const [loading, setLoading] = useState(true);
  const wsClientRef = useRef(createWalkieTalkieWebSocketClient());
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  const canSeeAll = canAccessAllAulas(user);
  const allowedAula = getAllowedAula(user, maestros);

  const rooms = useMemo(() => {
    const activeServices = servicios.filter((servicio) => servicio.estado === "activo");
    const allRooms = AULAS.flatMap((grupo) => activeServices.map((servicio) => ({ grupo, servicio })));
    if (canSeeAll) {
      return allRooms;
    }
    return allRooms.filter((room) => room.grupo === allowedAula);
  }, [allowedAula, canSeeAll, servicios]);

  useEffect(() => {
    async function loadMaestros() {
      try {
        const [maestrosData, serviciosData] = await Promise.all([getMaestros(), getServicios({ estado: "activo" })]);
        setMaestros(maestrosData);
        setServicios(serviciosData);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudieron cargar las aulas.");
      } finally {
        setLoading(false);
      }
    }

    loadMaestros();
  }, []);

  useEffect(() => {
    if (!selectedRoom && rooms.length > 0) {
      setSelectedRoom(rooms[0]);
    }
  }, [rooms, selectedRoom]);

  useEffect(() => {
    if (!token || !selectedRoom) return;

    const wsClient = wsClientRef.current;
    setConnected(false);
    setPeers([]);
    setSpeaking(null);
    closePeerConnections();

    function handleConnected(data: { clientId: string; peers: Peer[]; speaking?: SpeakingState }) {
      setConnected(true);
      setPeers(data.peers ?? []);
      setSpeaking(data.speaking ?? null);
    }

    function handlePeerJoined(data: { peer: Peer }) {
      setPeers((current) => (current.some((peer) => peer.clientId === data.peer.clientId) ? current : [...current, data.peer]));
    }

    function handlePeerLeft(data: { clientId: string }) {
      setPeers((current) => current.filter((peer) => peer.clientId !== data.clientId));
      closePeerConnection(data.clientId);
    }

    async function handleOffer(data: { fromClientId: string; offer: RTCSessionDescriptionInit }) {
      const pc = createPeerConnection(data.fromClientId);
      await pc.setRemoteDescription(data.offer);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      wsClient.send({ type: "answer", targetClientId: data.fromClientId, answer });
    }

    async function handleAnswer(data: { fromClientId: string; answer: RTCSessionDescriptionInit }) {
      const pc = peerConnectionsRef.current.get(data.fromClientId);
      if (pc) {
        await pc.setRemoteDescription(data.answer);
      }
    }

    async function handleIceCandidate(data: { fromClientId: string; candidate: RTCIceCandidateInit }) {
      const pc = peerConnectionsRef.current.get(data.fromClientId);
      if (pc && data.candidate) {
        await pc.addIceCandidate(data.candidate);
      }
    }

    function handleSpeakingStart(data: { speaking: SpeakingState }) {
      setSpeaking(data.speaking);
    }

    function handleSpeakingEnd(data: { clientId: string }) {
      setSpeaking((current) => (current?.clientId === data.clientId ? null : current));
      closePeerConnection(data.clientId);
    }

    function handleBusy(data: { speaking: SpeakingState }) {
      setSpeaking(data.speaking);
      toast.info("El aula esta ocupada en este momento.");
      stopTalking();
    }

    function handleError(data: { message?: string }) {
      toast.error(data.message || "Error en la conexion del walkie-talkie.");
    }

    wsClient.on("connected", handleConnected);
    wsClient.on("peer-joined", handlePeerJoined);
    wsClient.on("peer-left", handlePeerLeft);
    wsClient.on("offer", handleOffer);
    wsClient.on("answer", handleAnswer);
    wsClient.on("ice-candidate", handleIceCandidate);
    wsClient.on("speaking-start", handleSpeakingStart);
    wsClient.on("speaking-end", handleSpeakingEnd);
    wsClient.on("busy", handleBusy);
    wsClient.on("error", handleError);

    wsClient.connect(token, selectedRoom.grupo, String(selectedRoom.servicio.id)).catch(() => {
      toast.error("No se pudo conectar al walkie-talkie.");
    });

    return () => {
      wsClient.disconnect();
      setConnected(false);
      stopLocalStream();
      closePeerConnections();
    };
  }, [selectedRoom, token]);

  function createPeerConnection(peerId: string) {
    const existing = peerConnectionsRef.current.get(peerId);
    if (existing) {
      return existing;
    }

    const pc = new RTCPeerConnection(iceServers);
    peerConnectionsRef.current.set(peerId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        wsClientRef.current.send({ type: "ice-candidate", targetClientId: peerId, candidate: event.candidate.toJSON() });
      }
    };

    pc.ontrack = (event) => {
      let audio = audioElementsRef.current.get(peerId);
      if (!audio) {
        audio = new Audio();
        audio.autoplay = true;
        audio.playsInline = true;
        audioElementsRef.current.set(peerId, audio);
      }
      audio.srcObject = event.streams[0];
      audio.play().catch(() => {
        toast.info("Toca la pantalla para activar el audio del navegador.");
      });
    };

    return pc;
  }

  function closePeerConnection(peerId: string) {
    peerConnectionsRef.current.get(peerId)?.close();
    peerConnectionsRef.current.delete(peerId);
    const audio = audioElementsRef.current.get(peerId);
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      audioElementsRef.current.delete(peerId);
    }
  }

  function closePeerConnections() {
    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
    audioElementsRef.current.forEach((audio) => {
      audio.pause();
      audio.srcObject = null;
    });
    audioElementsRef.current.clear();
  }

  function stopLocalStream() {
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
  }

  async function startTalking() {
    if (!connected || !selectedRoom || isHolding) return;
    if (speaking && speaking.clientId !== "local") {
      toast.info("El aula esta ocupada en este momento.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      localStreamRef.current = stream;
      setIsHolding(true);
      wsClientRef.current.send({ type: "ptt-start" });

      await Promise.all(
        peers.map(async (peer) => {
          const pc = createPeerConnection(peer.clientId);
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          wsClientRef.current.send({ type: "offer", targetClientId: peer.clientId, offer });
        }),
      );
    } catch (error) {
      toast.error("No se pudo activar el microfono. Revisa los permisos del navegador.");
      stopTalking();
    }
  }

  function stopTalking() {
    if (!isHolding && !localStreamRef.current) return;
    setIsHolding(false);
    wsClientRef.current.send({ type: "ptt-end" });
    stopLocalStream();
    closePeerConnections();
  }

  const isBusy = Boolean(speaking) && !isHolding;

  if (loading) {
    return (
      <AppLayout>
        <div className="flex h-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageHeader
        title="Walkie-Talkie por Aula"
        description="Audio en vivo para avisar llegadas sin escribir mensajes"
        actions={
          <Badge variant={connected ? "default" : "secondary"} className="gap-2 px-3 py-2">
            <Radio className="h-4 w-4" /> {connected ? "Conectado" : "Conectando"}
          </Badge>
        }
      />

      {rooms.length === 0 ? (
        <div className="rounded-lg border border-border/50 bg-card p-6 text-sm text-muted-foreground shadow-sm">
          No tienes un aula asignada. Pide a un administrador que vincule tu usuario con un maestro activo usando el mismo email.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_1fr]">
          <div className="rounded-lg border border-border/50 bg-card p-3 shadow-sm">
            <div className="mb-3 flex items-center gap-2 px-2 text-sm font-semibold text-foreground">
              <Search className="h-4 w-4 text-muted-foreground" /> Aulas disponibles
            </div>
            <div className="grid gap-2">
              {rooms.map((room) => {
                const selected = selectedRoom?.grupo === room.grupo && selectedRoom.servicio.id === room.servicio.id;
                return (
                  <button
                    key={`${room.grupo}-${room.servicio.id}`}
                    onClick={() => setSelectedRoom(room)}
                    className={`rounded-lg border px-4 py-4 text-left transition-colors ${
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"
                    }`}
                  >
                    <span className="block text-base font-semibold">Aula {room.grupo}</span>
                    <span className="text-sm opacity-80">{room.servicio.nombre} - {room.servicio.hora}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-border/50 bg-card p-5 shadow-sm">
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-foreground">
                  Aula {selectedRoom?.grupo} - {selectedRoom?.servicio.nombre}
                </h2>
                <p className="text-sm text-muted-foreground">{peers.length} dispositivo(s) escuchando</p>
              </div>
              <Badge variant={isBusy ? "destructive" : "secondary"} className="w-fit gap-2 px-3 py-2 text-sm">
                {isBusy ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                {isBusy ? "Ocupado" : "Libre"}
              </Badge>
            </div>

            <div className="mb-6 rounded-lg border border-border/50 bg-muted/30 px-4 py-5">
              <div className="flex items-center gap-3">
                <div className={`flex h-11 w-11 items-center justify-center rounded-full ${speaking || isHolding ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground"}`}>
                  <Volume2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {isHolding
                      ? `${user?.nombre || "Tu"} esta hablando`
                      : speaking
                        ? `${speaking.usuarioNombre} esta hablando`
                        : "Canal libre"}
                  </p>
                  <p className="text-xs text-muted-foreground">Indicador en vivo para el aula seleccionada</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!connected || isBusy}
              onPointerDown={(event) => {
                event.preventDefault();
                startTalking();
              }}
              onPointerUp={stopTalking}
              onPointerCancel={stopTalking}
              onPointerLeave={() => {
                if (isHolding) stopTalking();
              }}
              className={`flex min-h-56 w-full touch-none select-none flex-col items-center justify-center gap-4 rounded-lg border text-center transition-all ${
                isHolding
                  ? "border-primary bg-primary text-primary-foreground shadow-lg"
                  : "border-border bg-background text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
              }`}
            >
              {isHolding ? <Mic className="h-16 w-16" /> : <Radio className="h-16 w-16" />}
              <span className="text-2xl font-bold">{isHolding ? "Hablando..." : "Mantener para hablar"}</span>
              <span className="max-w-xs text-sm opacity-75">Presiona y manten presionado. Suelta para terminar.</span>
            </button>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
