import { useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types";

interface MessageListProps {
  messages: ChatMessage[];
}

export function MessageList({ messages }: MessageListProps) {
  const { user } = useAuth();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sortedMessages = [...messages].sort(
    (a, b) => new Date(a.creado_en).getTime() - new Date(b.creado_en).getTime()
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[300px] max-h-[500px]">
      {sortedMessages.length === 0 ? (
        <div className="flex h-full items-center justify-center text-muted-foreground text-sm italic">
          No hay mensajes en este chat.
        </div>
      ) : (
        sortedMessages.map((msg) => {
          const isMe = msg.usuario_id === user?.id;
          return (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col max-w-[80%] space-y-1",
                isMe ? "ml-auto items-end" : "mr-auto items-start"
              )}
            >
              <div className="flex items-center gap-2 px-1">
                <span className="text-[10px] font-bold uppercase text-muted-foreground">
                  {msg.usuario_nombre} ({msg.tipo_usuario})
                </span>
                <span className="text-[10px] text-muted-foreground/70">
                  {new Date(msg.creado_en).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <div
                className={cn(
                  "rounded-2xl px-4 py-2 text-sm shadow-sm",
                  isMe
                    ? "bg-primary text-primary-foreground rounded-tr-none"
                    : "bg-muted text-foreground rounded-tl-none"
                )}
              >
                {msg.contenido}
              </div>
            </div>
          );
        })
      )}
      <div ref={bottomRef} />
    </div>
  );
}
