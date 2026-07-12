import { useEffect, useState, useRef } from "react";
import { MessageSquare } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getServicios, getMaestros } from "@/lib/api";
import { createWalkieTalkieWebSocketClient } from "@/lib/websocket";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getAllowedAula } from "@/lib/aulas";
import { useNavigate } from "react-router-dom";
import type { ChatMessage } from "@/types";

const playSynthNotification = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.15);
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

export function ChatBell() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [unreadMessages, setUnreadMessages] = useState<ChatMessage[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const wsClientRef = useRef<any>(null);

  // Clear unread count when clicking to view chats
  const handleViewChats = () => {
    setIsOpen(false);
    setUnreadMessages([]);
    navigate("/walkie-talkie");
  };

  // 1. Listen to local custom events from ChatsPage (if active)
  useEffect(() => {
    const handleNewMessage = (e: Event) => {
      const customEvent = e as CustomEvent<ChatMessage>;
      const msg = customEvent.detail;

      // Avoid duplicate alerts in same tick
      setUnreadMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [msg, ...prev];
      });
    };

    window.addEventListener("cch-new-chat-message", handleNewMessage);
    return () => {
      window.removeEventListener("cch-new-chat-message", handleNewMessage);
    };
  }, []);

  // 2. Silent Background WebSocket connection for Maestros and other roles on non-chat pages
  useEffect(() => {
    if (!token || !user) return;

    // We only open background WS connection if we are NOT on the Chat Page itself
    // to prevent dual connection overhead.
    const isChatPage = window.location.pathname === "/walkie-talkie";
    if (isChatPage) return;

    let activeWS: any = null;

    async function initBackgroundWS() {
      try {
        const [maestros, servicios] = await Promise.all([
          getMaestros(),
          getServicios({ estado: "activo" }),
        ]);

        if (servicios.length === 0) return;
        const activeService = servicios[0];

        // Determine user group
        let targetGroup = "";
        if (user?.role === "maestro") {
          targetGroup = getAllowedAula(user, maestros) || "";
        } else if (user?.role === "admin" || user?.role === "supervisor" || user?.role === "digitador") {
          // Defaults to "3-6" or they can listen to 3-6 globally
          targetGroup = "3-6";
        }

        if (!targetGroup) return;

        const wsClient = createWalkieTalkieWebSocketClient();
        activeWS = wsClient;
        wsClientRef.current = wsClient;

        wsClient.on("text-message", (data: any) => {
          const msg = data.message;
          if (msg && msg.usuario_id !== user.id) {
            setUnreadMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [msg, ...prev];
            });
            playSynthNotification();
            triggerVibration();
          }
        });

        await wsClient.connect(token, targetGroup, String(activeService.id));
      } catch (err) {
        console.error("Error setting up background Chat WebSocket:", err);
      }
    }

    initBackgroundWS();

    return () => {
      if (activeWS) {
        activeWS.disconnect();
      }
    };
  }, [user, token, window.location.pathname]);

  const notificationCount = unreadMessages.length;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="relative h-10 w-10 rounded-full border border-border bg-card shadow-sm hover:bg-muted"
          aria-label="Notificaciones de chat"
        >
          <MessageSquare className="h-5 w-5 text-foreground" />
          {notificationCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground shadow-sm ring-2 ring-background">
              {notificationCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0 sm:w-96 rounded-2xl shadow-lg border border-border/60 bg-popover overflow-hidden">
        <div className="flex flex-col">
          {/* Header */}
          <div className="border-b border-border/50 px-4 py-3 bg-muted/40 flex justify-between items-center">
            <div>
              <h3 className="text-md font-bold font-display text-foreground">
                Alertas de Entrada
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Mensajes recientes recibidos en tiempo real
              </p>
            </div>
            {notificationCount > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setUnreadMessages([])} className="text-xs text-muted-foreground hover:text-foreground h-auto p-1">
                Limpiar
              </Button>
            )}
          </div>

          {/* List */}
          <ScrollArea className="h-72 max-h-72">
            <div className="p-2 space-y-1">
              {unreadMessages.length > 0 ? (
                unreadMessages.map((msg) => (
                  <div
                    key={msg.id}
                    onClick={handleViewChats}
                    className="flex flex-col rounded-xl border border-border/40 px-3 py-2.5 bg-white shadow-sm hover:bg-muted/50 cursor-pointer transition-colors"
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-[10px] font-bold text-primary uppercase">
                        {msg.usuario_nombre} ({msg.tipo_usuario})
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(msg.creado_en).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <p className="text-sm text-foreground leading-normal line-clamp-2">
                      {msg.contenido}
                    </p>
                  </div>
                ))
              ) : (
                <div className="py-16 text-center text-sm text-muted-foreground px-4 leading-relaxed">
                  No hay mensajes nuevos 🎉
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Footer */}
          <div className="border-t border-border/50 p-2 bg-muted/20">
            <Button size="sm" className="w-full text-xs font-semibold" onClick={handleViewChats}>
              Ir al centro de chats
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
