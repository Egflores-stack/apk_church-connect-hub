import { useEffect, useRef, useState } from "react";
import { Send, Loader2, Search, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createChatWebSocketClient } from "@/lib/websocket";
import { useAuth } from "@/context/AuthContext";
import type { Chat, ChatMessage } from "@/types";

export default function ChatsPage() {
  const { user, token } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState<Record<number, number>>({});
  const wsClientRef = useRef(createChatWebSocketClient());
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function loadChats() {
      try {
        setLoading(true);
        const response = await fetch("/api/chats", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error("No se pudieron cargar los chats");
        const data = await response.json();
        setChats(data.chats || []);
        if (data.chats && data.chats.length > 0) {
          setSelectedChat(data.chats[0]);
        }
      } catch (err) {
        toast.error("Error al cargar chats");
      } finally {
        setLoading(false);
      }
    }
    loadChats();
  }, [token]);

  useEffect(() => {
    if (!selectedChat || !token) return;

    async function loadMessages() {
      try {
        const response = await fetch(
          `/api/chats/${selectedChat.id}/messages?limit=100`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!response.ok) throw new Error("Error al cargar mensajes");
        const data = await response.json();
        setMessages(data.messages || []);
      } catch (err) {
        toast.error("Error al cargar mensajes");
      }
    }

    loadMessages();

    const wsClient = wsClientRef.current;
    wsClient
      .connect(token, selectedChat.grupo, selectedChat.turno)
      .then(() => {
        setWsConnected(true);
      })
      .catch((error) => {
        console.error("WebSocket connection failed:", error);
        toast.error("No se pudo conectar al chat");
      });

    wsClient.on("message", (message: ChatMessage) => {
      setMessages((prev) => [...prev, message]);
    });

    wsClient.on("error", (error) => {
      toast.error(error.message || "Error en el chat");
    });

    return () => {
      wsClient.disconnect();
      setWsConnected(false);
    };
  }, [selectedChat, token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSendMessage() {
    if (!inputValue.trim() || !selectedChat || !wsConnected) return;

    const messageText = inputValue;
    setInputValue("");
    setSending(true);

    try {
      wsClientRef.current.send(messageText);
    } catch (error) {
      toast.error("Error al enviar mensaje");
      setInputValue(messageText);
    } finally {
      setSending(false);
    }
  }

  const handleSelectChat = (chat: Chat) => {
    setSelectedChat(chat);
    setUnreadCounts((prev) => ({
      ...prev,
      [chat.id]: 0,
    }));
  };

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
        title="Chats de Coordinación"
        description="Comunícate con maestros y staff de recepción para coordinar entregas de niños"
      />

      <div className="grid h-[calc(100vh-200px)] grid-cols-1 gap-4 lg:grid-cols-4">
        {/* Chat List */}
        <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm lg:col-span-1">
          <div className="border-b border-border/50 bg-muted/30 px-4 py-3">
            <h3 className="text-sm font-semibold text-foreground">Grupos</h3>
          </div>
          <div className="space-y-2 overflow-y-auto p-2">
            {chats.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                No hay chats disponibles
              </p>
            ) : (
              chats.map((chat) => (
                <button
                  key={chat.id}
                  onClick={() => handleSelectChat(chat)}
                  className={`w-full rounded-lg px-3 py-2 text-left transition-colors ${
                    selectedChat?.id === chat.id
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted/50 text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">{chat.grupo} años</p>
                      <p className="text-xs opacity-75">{chat.turno}</p>
                    </div>
                    {unreadCounts[chat.id] > 0 && (
                      <span className="inline-flex items-center justify-center rounded-full bg-red-500 w-5 h-5 text-xs font-bold text-white">
                        {unreadCounts[chat.id]}
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Messages */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm lg:col-span-3">
          {selectedChat ? (
            <>
              <div className="border-b border-border/50 bg-muted/30 px-5 py-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      Grupo {selectedChat.grupo} años - {selectedChat.turno}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {wsConnected ? "✓ Conectado" : "○ Conectando..."}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <MessageCircle className="h-12 w-12 mb-2 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">
                      Sin mensajes aún. ¡Comienza la conversación!
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${
                        msg.usuarioId === user?.id ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-xs rounded-lg px-4 py-2 ${
                          msg.usuarioId === user?.id
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-foreground"
                        }`}
                      >
                        <p className="text-xs font-medium opacity-75">
                          {msg.usuarioNombre}
                        </p>
                        <p className="text-sm">{msg.contenido}</p>
                        <p className="text-xs opacity-50">
                          {new Date(msg.creadoEn).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="border-t border-border/50 bg-muted/10 p-4">
                <div className="flex gap-2">
                  <Input
                    placeholder="Escribe un mensaje..."
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    disabled={!wsConnected || sending}
                  />
                  <Button
                    onClick={handleSendMessage}
                    disabled={!wsConnected || sending || !inputValue.trim()}
                    size="sm"
                    className="gap-2"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground">
                Selecciona un grupo para comenzar
              </p>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
