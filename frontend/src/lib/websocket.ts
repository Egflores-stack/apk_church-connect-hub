type EventCallback = (data: any) => void;

class ChatWebSocketClient {
  private ws: WebSocket | null = null;
  private listeners: Map<string, EventCallback[]> = new Map();
  private grupo: string = "";
  private turno: string = "";
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 3000;

  connect(token: string, grupo: string, turno: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.grupo = grupo;
      this.turno = turno;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const host = window.location.host;
      const wsUrl = `${protocol}//${host}/ws/chat?grupo=${grupo}&turno=${turno}`;

      try {
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          console.log(`Chat WebSocket conectado: ${grupo} - ${turno}`);
          this.reconnectAttempts = 0;
          this.emit("connected", { grupo, turno });
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "message") {
              this.emit("message", data);
            } else if (data.type === "connected") {
              this.emit("connected", data);
            } else if (data.type === "message_read") {
              this.emit("message_read", data);
            } else if (data.type === "error") {
              this.emit("error", data);
            }
          } catch (error) {
            console.error("Error parsing WebSocket message:", error);
          }
        };

        this.ws.onerror = (error) => {
          console.error("WebSocket error:", error);
          this.emit("error", { message: "Conexión de WebSocket fallida" });
          reject(error);
        };

        this.ws.onclose = () => {
          console.log("Chat WebSocket desconectado");
          this.ws = null;
          this.emit("disconnected");
          this.attemptReconnect(token);
        };

        setTimeout(() => {
          if (this.ws?.readyState !== WebSocket.OPEN) {
            reject(new Error("WebSocket connection timeout"));
          }
        }, 5000);
      } catch (error) {
        reject(error);
      }
    });
  }

  private attemptReconnect(token: string) {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      console.log(
        `Reintentando reconexión en ${this.reconnectDelay}ms (intento ${this.reconnectAttempts}/${this.maxReconnectAttempts})`
      );
      setTimeout(() => {
        this.connect(token, this.grupo, this.turno).catch((error) => {
          console.error("Reconexión fallida:", error);
        });
      }, this.reconnectDelay);
    } else {
      console.error("Máximo número de reintentos alcanzado");
      this.emit("reconnect_failed");
    }
  }

  send(contenido: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "message", contenido }));
    } else {
      console.error("WebSocket no está conectado");
      this.emit("error", { message: "Conexión no disponible" });
    }
  }

  on(event: string, callback: EventCallback): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(callback);
  }

  off(event: string, callback: EventCallback): void {
    if (!this.listeners.has(event)) return;
    const callbacks = this.listeners.get(event)!;
    const index = callbacks.indexOf(callback);
    if (index !== -1) {
      callbacks.splice(index, 1);
    }
  }

  private emit(event: string, data?: any): void {
    if (!this.listeners.has(event)) return;
    const callbacks = this.listeners.get(event)!;
    callbacks.forEach((callback) => callback(data));
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.listeners.clear();
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}

export const createChatWebSocketClient = () => new ChatWebSocketClient();
