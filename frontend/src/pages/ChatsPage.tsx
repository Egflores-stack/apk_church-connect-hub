import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Radio, Search, MessageSquare, Send, Shield, User } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getMaestros, getServicios, getNinos, apiFetch } from "@/lib/api";
import { AULAS, canAccessAllAulas, getAllowedAula } from "@/lib/aulas";
import { createWalkieTalkieWebSocketClient } from "@/lib/websocket";
import { useAuth } from "@/context/AuthContext";
import { MessageList } from "@/components/chat/MessageList";
import type { Maestro, Servicio, Chat, ChatMessage, Nino } from "@/types";
import { hasPermission, getDefaultRoute } from "@/lib/auth";
import { useNavigate } from "react-router-dom";

type Room = { grupo: string; chat: Chat };

const playSynthNotification = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.15); // A5
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch (err) {
    console.error("Audio Context play error:", err);
  }
};

const triggerVibration = () => {
  if (navigator.vibrate) {
    navigator.vibrate([200, 100, 200]);
  }
};

export default function ChatsPage() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const hasAccess = hasPermission("chats.view");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [activeService, setActiveService] = useState<Servicio | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState("");

  // Real-time WebSocket connection state
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  // Autocomplete child search for Digitador
  const [searchQuery, setSearchQuery] = useState("");
  const [childrenOptions, setChildrenOptions] = useState<Nino[]>([]);
  const [selectedChild, setSelectedChild] = useState<Nino | null>(null);

  const wsClientRef = useRef(createWalkieTalkieWebSocketClient());

  const canSeeAll = canAccessAllAulas(user);
  const allowedAula = getAllowedAula(user, maestros);

  const isDigitador = user?.role === "digitador";
  const isMaestro = user?.role === "maestro";

  // Load Initial Catalog Data
  useEffect(() => {
    if (!hasAccess) return;
    async function loadData() {
      try {
        const needsMaestros = !canSeeAll && !isDigitador;
        const [maestrosData, serviciosData] = await Promise.all([
          needsMaestros ? getMaestros() : Promise.resolve([]),
          getServicios({ estado: "activo" })
        ]);
        setMaestros(maestrosData);
        setServicios(serviciosData);

        if (serviciosData.length > 0) {
          // Default to first active service
          setActiveService(serviciosData[0]);
        }
      } catch (error) {
        toast.error("No se pudieron cargar las dependencias del chat.");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [canSeeAll, isDigitador, hasAccess]);

  // Fetch rooms list whenever activeService changes
  useEffect(() => {
    if (!activeService || !hasAccess) return;

    async function fetchChats() {
      try {
        const response = await apiFetch<{ chats: Chat[] }>(`/api/chats?servicioId=${activeService?.id}`);
        setChats(response.chats || []);
      } catch (error) {
        console.error("Error fetching chats list:", error);
      }
    }

    fetchChats();
  }, [activeService]);

  // Compute allowed rooms for the logged-in user
  const rooms = useMemo(() => {
    if (!activeService) return [];

    return chats.map(chat => ({
      grupo: chat.grupo,
      chat
    })).filter(room => {
      if (canSeeAll || isDigitador) {
        return true;
      }
      return room.grupo === allowedAula;
    });
  }, [chats, activeService, canSeeAll, allowedAula, isDigitador]);

  // Auto-select first room on load
  useEffect(() => {
    if (rooms.length > 0 && !selectedRoom) {
      setSelectedRoom(rooms[0]);
    }
  }, [rooms, selectedRoom]);

  // Fetch Message History when selectedRoom changes
  useEffect(() => {
    if (!selectedRoom) return;

    async function fetchHistory() {
      try {
        const response = await apiFetch<{ messages: ChatMessage[] }>(
          `/api/chats/${selectedRoom?.chat.id}/messages`
        );
        setMessages(response.messages || []);
      } catch (error) {
        console.error("Error fetching chat messages history:", error);
      }
    }

    fetchHistory();
  }, [selectedRoom]);

  // WebSocket Connection Management
  useEffect(() => {
    if (!token || !selectedRoom || !hasAccess) return;

    const wsClient = wsClientRef.current;
    setConnected(false);

    function handleConnected() {
      setConnected(true);
    }

    function handleDisconnected() {
      setConnected(false);
    }

    function handleTextMessage(data: { message: ChatMessage; grupo: string; servicioId: string }) {
      // Check if message belongs to active room
      if (
        selectedRoom &&
        data.grupo === selectedRoom.grupo &&
        Number(data.servicioId) === Number(selectedRoom.chat.servicio_id)
      ) {
        setMessages(prev => {
          // Avoid duplicates
          if (prev.some(m => m.id === data.message.id)) return prev;
          return [...prev, data.message];
        });
      }

      // Notification behavior
      if (data.message.usuario_id !== user?.id) {
        playSynthNotification();
        triggerVibration();

        // Dispatch custom global event to sync with header bell
        window.dispatchEvent(
          new CustomEvent("cch-new-chat-message", {
            detail: {
              ...data.message,
              grupo: data.grupo,
              servicioId: data.servicioId
            }
          })
        );

        if (selectedRoom && data.grupo !== selectedRoom.grupo) {
          toast.info(`Nuevo mensaje en el Aula ${data.grupo}: "${data.message.contenido.slice(0, 30)}..."`);
        }
      }
    }

    wsClient.on("connected", handleConnected);
    wsClient.on("disconnected", handleDisconnected);
    wsClient.on("text-message", handleTextMessage);

    wsClient.connect(token, selectedRoom.grupo, String(selectedRoom.chat.servicio_id)).catch(() => {
      console.error("Error connecting to chat websocket.");
    });

    return () => {
      wsClient.off("connected", handleConnected);
      wsClient.off("disconnected", handleDisconnected);
      wsClient.off("text-message", handleTextMessage);
      wsClient.disconnect();
    };
  }, [selectedRoom, token, user]);

  // Autocomplete child search effect
  useEffect(() => {
    if (searchQuery.trim().length < 2 || !hasAccess) {
      setChildrenOptions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const response = await getNinos({ search: searchQuery, estado: "activo" });
        setChildrenOptions(Array.isArray(response) ? response : []);
      } catch (err) {
        console.error("Error loading ninos auto:", err);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectChild = async (child: Nino) => {
    setSelectedChild(child);
    setSearchQuery(child.nombre);
    setChildrenOptions([]);

    if (!activeService) return;

    try {
      const response = await apiFetch<{ chat: Chat; grupo: string }>(
        `/api/chats/resolve-child?ninoId=${child.id}&servicioId=${activeService.id}`
      );
      if (response && response.chat) {
        // Enroute to resolved room
        const roomMatch = rooms.find(r => r.grupo === response.grupo);
        if (roomMatch) {
          setSelectedRoom(roomMatch);
          toast.success(`Enrutado automáticamente al Aula ${response.grupo} para ${child.nombre}`);
        } else {
          // If the chat room wasn't pre-loaded, let's inject it into selectedRoom state
          setSelectedRoom({ grupo: response.grupo, chat: response.chat });
        }
      }
    } catch (error) {
      toast.error("No se pudo resolver el aula del niño.");
    }
  };

  // Send Message handler
  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!messageText.trim() || !selectedRoom) return;

    const contentToSend = messageText.trim();
    setMessageText("");

    try {
      // Send directly over real-time WebSocket connection
      if (wsClientRef.current.isConnected()) {
        wsClientRef.current.send({
          type: "text-message",
          contenido: contentToSend
        });
      } else {
        // Fallback to REST API if socket is temporarily offline
        const response = await apiFetch<{ message: ChatMessage }>(
          `/api/chats/${selectedRoom.chat.id}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contenido: contentToSend })
          }
        );
        if (response && response.message) {
          setMessages(prev => [...prev, response.message]);
        }
      }
    } catch (error) {
      toast.error("No se pudo enviar el mensaje.");
    }
  };

  const handleQuickMessage = async (template: string) => {
    if (!selectedChild || !selectedRoom) return;
    const content = template.replace("[Nombre]", selectedChild.nombre);

    try {
      if (wsClientRef.current.isConnected()) {
        wsClientRef.current.send({
          type: "text-message",
          contenido: content
        });
      } else {
        const response = await apiFetch<{ message: ChatMessage }>(
          `/api/chats/${selectedRoom.chat.id}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contenido: content })
          }
        );
        if (response && response.message) {
          setMessages(prev => [...prev, response.message]);
        }
      }
      toast.success("Mensaje rápido enviado.");
    } catch (err) {
      toast.error("Error al enviar mensaje rápido.");
    }
  };

  const handleClearSelectedChild = () => {
    setSelectedChild(null);
    setSearchQuery("");
  };

  if (!hasAccess) {
    return null;
  }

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
        title="Chat de Entrada por Aula"
        description="Notificaciones rápidas y retiro de niños en tiempo real"
        actions={
          <div className="flex items-center gap-3">
            <select
              value={activeService?.id || ""}
              onChange={(e) => {
                const s = servicios.find(serv => serv.id === Number(e.target.value));
                if (s) {
                  setActiveService(s);
                  setSelectedRoom(null); // Reset active room for the new service
                }
              }}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {servicios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre} ({s.hora})
                </option>
              ))}
            </select>
            <Badge variant={connected ? "default" : "secondary"} className="gap-2 px-3 py-1.5">
              <Radio className={`h-3.5 w-3.5 ${connected ? "animate-pulse" : ""}`} />
              {connected ? "En vivo" : "Sin conexión"}
            </Badge>
          </div>
        }
      />

      {/* DIGITADOR PANEL: Children Search for Automated Aula Routing */}
      {isDigitador && (
        <div className="mb-5 rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Search className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Enrutamiento Automático de Mensajes (Digitador)</h3>
          </div>
          <p className="text-xs text-muted-foreground mb-3">
            Busca un niño para detectar su aula automáticamente y enviar mensajes rápidos o personalizados a su maestro.
          </p>
          <div className="relative">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type="text"
                  placeholder="Escribe el nombre del niño..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-8"
                />
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                {selectedChild && (
                  <button
                    onClick={handleClearSelectedChild}
                    className="absolute right-3 top-3.5 text-xs text-rose-500 font-bold hover:underline"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>

            {/* Suggestions list */}
            {childrenOptions.length > 0 && (
              <div className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-md">
                {childrenOptions.map((child) => (
                  <button
                    key={child.id}
                    onClick={() => handleSelectChild(child)}
                    className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                  >
                    <span className="font-medium text-foreground">{child.nombre}</span>
                    <Badge variant="outline">Aula {child.grupo}</Badge>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quick predefined message templates */}
          {selectedChild && selectedRoom && (
            <div className="mt-4 rounded-lg bg-muted/40 p-3 border border-border/50">
              <p className="text-xs font-semibold text-foreground mb-2">
                Enviar mensaje rápido para <span className="text-primary font-bold">{selectedChild.nombre}</span> (Aula {selectedChild.grupo}):
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleQuickMessage("🚪 [Nombre] está en la puerta, listo para retiro")}
                  className="text-xs border-border/80 bg-white hover:bg-muted"
                >
                  🚪 En la puerta para retiro
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleQuickMessage("👨‍👩‍👧 Padre/madre esperando afuera de [Nombre]")}
                  className="text-xs border-border/80 bg-white hover:bg-muted"
                >
                  👨‍👩‍👧 Padre/madre esperando afuera
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {rooms.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground shadow-sm">
          {isMaestro ? (
            "No tienes un aula asignada. Pide a un administrador que vincule tu usuario con un maestro activo usando el mismo email."
          ) : (
            "No hay salas de chat activas para el servicio seleccionado."
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_1fr]">

          {/* SIDEBAR: Classroom Selector (Hidden for Maestros who only have 1 room) */}
          {!isMaestro && (
            <div className="rounded-xl border border-border bg-card p-3 shadow-sm flex flex-col gap-2">
              <div className="flex items-center gap-2 px-2 py-1 text-sm font-bold text-foreground border-b border-border/40 pb-2">
                <Shield className="h-4 w-4 text-muted-foreground" />
                Salas de Aula ({rooms.length})
              </div>
              <div className="grid gap-2">
                {rooms.map((room) => {
                  const selected = selectedRoom?.grupo === room.grupo;
                  return (
                    <button
                      key={room.grupo}
                      onClick={() => {
                        setSelectedRoom(room);
                        handleClearSelectedChild();
                      }}
                      className={`rounded-lg border px-4 py-3 text-left transition-colors flex flex-col ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground shadow-sm"
                          : "border-border bg-background hover:bg-muted"
                      }`}
                    >
                      <span className="text-sm font-semibold">Aula {room.grupo}</span>
                      <span className="text-xs opacity-75 mt-0.5">Servicio ID: {room.chat.servicio_id}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MAIN CHAT AREA */}
          <div className="rounded-xl border border-border bg-card shadow-sm flex flex-col overflow-hidden h-[600px]">

            {/* Chat header */}
            <div className="border-b border-border/50 bg-muted/10 px-4 py-3 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-foreground font-display">
                  Sala de Chat: Aula {selectedRoom?.grupo}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {selectedRoom?.chat.id ? `ID de Sala: #${selectedRoom.chat.id}` : "Cargando..."}
                </p>
              </div>
              {selectedChild && (
                <Badge variant="secondary" className="gap-1.5 py-1 px-2.5">
                  <User className="h-3 w-3" /> Foco: {selectedChild.nombre}
                </Badge>
              )}
            </div>

            {/* Messages scroll list */}
            <div className="flex-1 overflow-y-auto bg-muted/10">
              <MessageList messages={messages} />
            </div>

            {/* Input Message Form */}
            <form onSubmit={handleSend} className="border-t border-border/50 p-3 bg-background flex gap-2 shrink-0">
              <Input
                type="text"
                placeholder="Escribe un mensaje libre..."
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="flex-1"
                disabled={!selectedRoom}
              />
              <Button type="submit" disabled={!selectedRoom || !messageText.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>

        </div>
      )}
    </AppLayout>
  );
}
