import { API_BASE_URL } from "./api";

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
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private readonly pingIntervalMs = 25000; // 25 seconds
  private connectResolve: ((value: void | PromiseLike<void>) => void) | null = null;
  private connectReject: ((reason?: any) => void) | null = null;

  connect(token: string, grupo: string, servicioId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      // Validate token before attempting connection
      if (!token || token.trim() === "") {
        reject(new Error("Token no disponible"));
        return;
      }

      this.grupo = grupo;
      this.servicioId = servicioId;
      this.intentionallyClosed = false;
      this.connectResolve = resolve;
      this.connectReject = reject;

      let apiBase = API_BASE_URL;
      if (!apiBase || apiBase.trim() === "") {
        apiBase = window.location.origin;
      }
      const wsBase = apiBase
        .replace(/^https:\/\//, "wss://")
        .replace(/^http:\/\//, "ws://")
        .replace(/\/$/, "");
      const params = new URLSearchParams({ token, grupo, servicioId });
      const wsUrl = `${wsBase}/ws/chat?${params.toString()}`;

      try {
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          this.reconnectAttempts = 0;
          this.startPingInterval();
          this.emit("connected", { grupo, servicioId });
          if (this.connectResolve) {
            this.connectResolve();
            this.connectResolve = null;
            this.connectReject = null;
          }
        };

        this.ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            // Handle pong from server
            if (data?.type === "pong") {
              return;
            }
            if (data?.type) {
              this.emit(data.type, data);
            }
          } catch (error) {
            console.error("Error parsing WebSocket message:", error);
          }
        };

        this.ws.onerror = (error) => {
          this.emit("error", { message: "Conexion de WebSocket fallida" });
          // Don't reject here - let onclose handle it with proper reconnection
        };

        this.ws.onclose = (event) => {
          this.stopPingInterval();
          this.ws = null;
          this.emit("disconnected", { code: event.code, reason: event.reason });
          
          // If we were still in the initial connection phase
          if (this.connectReject) {
            this.connectReject(new Error(`WebSocket closed before connection established: ${event.code}`));
            this.connectResolve = null;
            this.connectReject = null;
          }

          if (!this.intentionallyClosed) {
            this.attemptReconnect(token);
          }
        };

        // Connection timeout
        setTimeout(() => {
          if (this.ws?.readyState !== WebSocket.OPEN) {
            this.ws?.close();
            if (this.connectReject) {
              this.connectReject(new Error("WebSocket connection timeout"));
              this.connectResolve = null;
              this.connectReject = null;
            }
          }
        }, 10000);
      } catch (error) {
        if (this.connectReject) {
          this.connectReject(error);
          this.connectResolve = null;
          this.connectReject = null;
        }
      }
    });
  }

  private startPingInterval(): void {
    this.stopPingInterval();
    this.pingInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: "ping" }));
      }
    }, this.pingIntervalMs);
  }

  private stopPingInterval(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private attemptReconnect(token: string) {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit("reconnect_failed");
      return;
    }

    this.reconnectAttempts += 1;
    const delay = Math.min(this.reconnectDelay * this.reconnectAttempts, 30000);
    
    setTimeout(() => {
      if (!this.intentionallyClosed) {
        this.connect(token, this.grupo, this.servicioId).catch((error) => {
          console.error("Reconexion fallida:", error);
        });
      }
    }, delay);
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
    this.stopPingInterval();
    if (this.ws) {
      this.ws.close(1000, "Client disconnecting");
      this.ws = null;
    }
    this.listeners.clear();
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}

export const createWalkieTalkieWebSocketClient = () => new WalkieTalkieWebSocketClient();