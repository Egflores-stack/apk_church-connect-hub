import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, Send, Loader2, Bot, User, CornerDownLeft } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { MarkdownRenderer } from "@/components/shared/MarkdownRenderer";
import { enviarIaChat } from "@/lib/api";
import { getAuthUser, hasPermission, getDefaultRoute } from "@/lib/auth";

interface ChatMessage {
  id: string;
  sender: "user" | "ia";
  text: string;
  timestamp: Date;
}

const EXAMPLE_QUESTIONS = [
  "¿Cuántos niños del aula 7-9 asistieron en junio?",
  "¿Qué maestro faltó más este mes?",
  "¿Cuál fue el domingo con más asistencia?",
  "¿Cuántos niños nuevos se registraron este mes?",
  "¿Qué niños no asistieron entre el 1 y el 15 de julio?"
];

export default function AsistenteIaPage() {
  const navigate = useNavigate();
  const user = getAuthUser();
  const hasAccess = hasPermission("users.manage");

  // Restricción de acceso para Admin y Supervisor
  useEffect(() => {
    if (!hasAccess) {
      toast.error("No tienes acceso al Asistente.");
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [progressMessage, setProgressMessage] = useState("Analizando tu pregunta...");

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Perceived loading message transitions
  useEffect(() => {
    if (!loading) {
      setProgressMessage("Analizando tu pregunta...");
      return;
    }

    const stage1 = setTimeout(() => {
      setProgressMessage("Buscando información exacta en la base de datos...");
    }, 2000);

    const stage2 = setTimeout(() => {
      setProgressMessage("Redactando una respuesta clara y detallada...");
    }, 4500);

    return () => {
      clearTimeout(stage1);
      clearTimeout(stage2);
    };
  }, [loading]);

  // Auto scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSend = async (textToSend: string) => {
    if (!textToSend.trim() || loading) return;

    const userMessage: ChatMessage = {
      id: Math.random().toString(36).substring(7),
      sender: "user",
      text: textToSend.trim(),
      timestamp: new Date()
    };

    const historyToSend = messages.map((m) => ({ sender: m.sender, text: m.text }));

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const response = await enviarIaChat(textToSend.trim(), historyToSend);

      const iaMessage: ChatMessage = {
        id: Math.random().toString(36).substring(7),
        sender: "ia",
        text: response.response,
        timestamp: new Date()
      };

      setMessages((prev) => [...prev, iaMessage]);
    } catch (error: any) {
      toast.error(error.message || "Error al comunicarse con el asistente.");

      const errorMessage: ChatMessage = {
        id: Math.random().toString(36).substring(7),
        sender: "ia",
        text: "Lo siento, ocurrió un error al intentar procesar tu pregunta. Por favor, asegúrate de que el servidor esté encendido e intenta de nuevo.",
        timestamp: new Date()
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  if (!hasAccess) {
    return null;
  }

  return (
    <AppLayout>
      <PageHeader
        title="¡Hola! Soy tu Asistente 👋"
        description="Pregúntame lo que quieras sobre la asistencia, los niños, los maestros o el ministerio, y te ayudo a encontrar la respuesta."
      />

      <div className="flex flex-col h-[calc(100vh-14rem)] min-h-[480px] rounded-2xl border border-border/50 bg-card overflow-hidden shadow-sm animate-fade-in">
        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center max-w-xl mx-auto space-y-6 py-8">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Sparkles className="h-8 w-8 animate-pulse" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-foreground">¡Bienvenido al Asistente Ministerial!</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Puedes preguntarme lo que quieras sobre el ministerio infantil en lenguaje natural. Yo analizaré la base de datos de LIDERA en tiempo real para darte respuestas exactas.
                </p>
              </div>

              <div className="w-full space-y-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest text-left">Preguntas sugeridas:</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-left">
                  {EXAMPLE_QUESTIONS.map((question, i) => (
                    <button
                      key={i}
                      onClick={() => handleSend(question)}
                      className="p-4 rounded-xl border border-border/60 bg-muted/20 text-sm font-medium hover:bg-primary/5 hover:border-primary/30 transition-all text-foreground text-left"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((message) => {
                const isUser = message.sender === "user";
                return (
                  <div
                    key={message.id}
                    className={`flex items-start gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {!isUser && (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                        <Bot className="h-5 w-5" />
                      </div>
                    )}
                    <div
                      className={`rounded-2xl px-4 py-3.5 max-w-[80%] text-sm leading-relaxed shadow-sm ${
                        isUser
                          ? "bg-primary text-primary-foreground rounded-tr-none"
                          : "bg-muted/40 border border-border/40 text-foreground rounded-tl-none"
                      }`}
                    >
                      {isUser ? message.text : <MarkdownRenderer content={message.text} />}
                      <div
                        className={`text-[10px] mt-1.5 ${
                          isUser ? "text-primary-foreground/75 text-right" : "text-muted-foreground text-left"
                        }`}
                      >
                        {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    {isUser && (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted border border-border/50 text-foreground">
                        <User className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                );
              })}

              {loading && (
                <div className="flex items-start gap-3 justify-start animate-pulse">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <Bot className="h-5 w-5 animate-bounce" />
                  </div>
                  <div className="rounded-2xl px-4 py-3.5 bg-muted/40 border border-border/40 text-sm text-muted-foreground rounded-tl-none flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span>{progressMessage}</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Form */}
        <div className="border-t border-border/40 bg-muted/10 px-6 py-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(input);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Escribe tu pregunta aquí..."
                disabled={loading}
                className="h-12 text-sm pr-12 rounded-xl focus-visible:ring-primary border-input"
              />
              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] text-muted-foreground font-semibold uppercase tracking-wider select-none hidden md:flex">
                <span>Enter</span>
                <CornerDownLeft className="h-3 w-3" />
              </div>
            </div>
            <Button
              type="submit"
              disabled={loading || !input.trim()}
              className="h-12 w-12 rounded-xl shrink-0 p-0"
            >
              <Send className="h-5 w-5" />
            </Button>
          </form>
        </div>
      </div>
    </AppLayout>
  );
}
