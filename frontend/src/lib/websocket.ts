type EventCallback = (data: Record<string, unknown>) => void;

class WalkieTalkieWebSocketClient {
  private ws: WebSocket | null = null;
  private listeners: Map<string, EventCallback[]> = new Map();
  private grupo = "";
  private servicioId = "";
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 5;
  private readonly reconnectDelay = 3000;
  private intentionallyClosed = false;

  connect(token: string, grupo: string, servicioId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.grupo = grupo;
      this.servicioId = servicioId;
      this.intentionallyClosed = false;

      let apiBase = import.meta.env.VITE_API_URL;
      if (!apiBase || apiBase.trim() === "") {
        apiBase = window.location.origin;
      }
      const wsBase = apiBase
        .replace(/^https:\/\//, "wss://")
        .replace(/^http:\/\//, "ws://")
        .replace(/\/$/, "");
      const params = new URLSearchParams({ token, grupo, servicioId });
      const wsUrl = `${wsBase}/ws/walkie?${params.toString()}`;

      try {
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          this.reconnectAttempts = 0;
          this.emit("connected", { grupo, servicioId });
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data?.type) {
              this.emit(data.type, data);
            }
          } catch (error) {
            console.error("Error parsing WebSocket message:", error);
          }
        };

        this.ws.onerror = (error) => {
          this.emit("error", { message: "Conexion de WebSocket fallida" });
          reject(error);
        };

        this.ws.onclose = () => {
          this.ws = null;
          this.emit("disconnected");
          if (!this.intentionallyClosed) {
            this.attemptReconnect(token);
          }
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
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit("reconnect_failed");
      return;
    }

    this.reconnectAttempts += 1;
    setTimeout(() => {
      this.connect(token, this.grupo, this.servicioId).catch((error) => {
        console.error("Reconexion fallida:", error);
      });
    }, this.reconnectDelay);
  }

  send(data: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
      return;
    }

    this.emit("error", { message: "Conexion no disponible" });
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

  private emit(event: string, data?: Record<string, unknown>): void {
    const callbacks = this.listeners.get(event) ?? [];
    callbacks.forEach((callback) => callback(data || {}));
  }

  disconnect(): void {
    this.intentionallyClosed = true;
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

export const createWalkieTalkieWebSocketClient = () => new WalkieTalkieWebSocketClient();
