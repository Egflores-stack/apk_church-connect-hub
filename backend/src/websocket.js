const WebSocket = require("ws");
const { verifySessionToken, getBearerToken } = require("./auth");
const { pool } = require("./db");
const { getPermissionsForRole } = require("./permissions");

const walkieRooms = new Map();

function getTokenFromRequest(req) {
  const bearerToken = getBearerToken(req);
  if (bearerToken) {
    return bearerToken;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  return url.searchParams.get("token");
}

function deriveTurnoFromHora(hora) {
  if (!hora) return "manana";
  const hour = parseInt(String(hora).split(":")[0], 10);
  return hour < 12 ? "manana" : "tarde";
}

async function getAssignedClassroom(user) {
  if (user.role === "admin" || user.role === "supervisor" || user.role === "digitador") {
    return null;
  }

  const result = await pool.query(
    "SELECT grupo FROM maestros WHERE LOWER(email) = LOWER($1) AND estado = 'activo' LIMIT 1",
    [user.email],
  );

  return result.rows[0] || null;
}

async function authenticateWebSocket(req) {
  const token = getTokenFromRequest(req);
  const session = verifySessionToken(token);
  if (!session) return null;

  const result = await pool.query("SELECT * FROM users WHERE id = $1", [session.sub]);
  if (result.rows.length === 0 || result.rows[0].estado === "inactivo") {
    return null;
  }

  const user = result.rows[0];
  const roleData = await getPermissionsForRole(user.role);
  return {
    session,
    user,
    permissions: roleData.permissions,
    assignedClassroom: await getAssignedClassroom(user),
  };
}

function roomKey(grupo, servicioId) {
  return `sala_${grupo}_servicio_${servicioId}`;
}

function serializeClient(client) {
  return {
    clientId: client.clientId,
    userId: client.user.id,
    usuarioNombre: client.user.nombre,
    role: client.user.role,
  };
}

function broadcast(room, payload, exceptClientId = null) {
  room.forEach((client) => {
    if (client.clientId === exceptClientId || client.ws.readyState !== WebSocket.OPEN) {
      return;
    }
    client.ws.send(JSON.stringify(payload));
  });
}

function sendTo(room, targetClientId, payload) {
  const target = room.find((client) => client.clientId === targetClientId);
  if (target?.ws.readyState === WebSocket.OPEN) {
    target.ws.send(JSON.stringify(payload));
  }
}

function broadcastToRoom(grupo, servicioId, payload) {
  const key = roomKey(grupo, servicioId);
  const room = walkieRooms.get(key);
  if (room) {
    broadcast(room, payload);
  }
}

function initializeWebSocket(server) {
  const wss = new WebSocket.Server({ noServer: true });

  server.on("upgrade", async (req, socket, head) => {
    if (!req.url.startsWith("/ws/walkie") && !req.url.startsWith("/ws/chat")) {
      return;
    }

    const auth = await authenticateWebSocket(req);
    if (!auth) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    // Ensure that the 'chats.view' permission is used to protect the WebSocket connection
    if (!auth.permissions.includes("chats.view")) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    const grupo = url.searchParams.get("grupo");
    const servicioId = url.searchParams.get("servicioId") || url.searchParams.get("turno");

    if (!grupo || !servicioId) {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }

    if (
      auth.assignedClassroom &&
      auth.assignedClassroom.grupo !== grupo
    ) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    if (!auth.assignedClassroom && auth.user.role !== "admin" && auth.user.role !== "supervisor" && auth.user.role !== "digitador") {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    const serviceResult = await pool.query(
      "SELECT id, nombre, hora, estado FROM servicios WHERE id = $1 AND estado = 'activo'",
      [Number(servicioId)],
    );
    if (serviceResult.rows.length === 0) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      const key = roomKey(grupo, servicioId);
      if (!walkieRooms.has(key)) {
        walkieRooms.set(key, []);
      }

      const room = walkieRooms.get(key);
      const clientData = {
        ws,
        user: auth.user,
        permissions: auth.permissions,
        grupo,
        servicioId,
        clientId: `${auth.user.id}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      };

      room.push(clientData);

      ws.send(
        JSON.stringify({
          type: "connected",
          grupo,
          servicioId,
          servicioNombre: serviceResult.rows[0].nombre,
          clientId: clientData.clientId,
          peers: room.filter((client) => client.clientId !== clientData.clientId).map(serializeClient),
        }),
      );

      broadcast(room, { type: "peer-joined", peer: serializeClient(clientData) }, clientData.clientId);

      ws.on("message", async (message) => {
        try {
          const data = JSON.parse(message.toString());

          // Handle real-time text message payload
          if (data.type === "text-message") {
            const { contenido } = data;
            if (!contenido) return;

            const t0 = Date.now();
            const isQuickMsg = contenido.includes("🚪") || contenido.includes("👨‍👩‍👧");

            // Find or create chat
            const chatCheck = await pool.query(
              "SELECT id FROM chats WHERE grupo = $1 AND servicio_id = $2",
              [grupo, Number(servicioId)]
            );
            const t1 = Date.now();
            let chatId;
            if (chatCheck.rows.length > 0) {
              chatId = chatCheck.rows[0].id;
            } else {
              const chatInsert = await pool.query(
                "INSERT INTO chats (grupo, servicio_id, turno) VALUES ($1, $2, $3) RETURNING id",
                [grupo, Number(servicioId), deriveTurnoFromHora(serviceResult.rows[0]?.hora)]
              );
              chatId = chatInsert.rows[0].id;
            }
            const t1b = Date.now();

            // Save message
            const msgInsert = await pool.query(
              `INSERT INTO chat_messages (chat_id, usuario_id, tipo_usuario, contenido, leido)
               VALUES ($1, $2, $3, $4, FALSE)
               RETURNING *`,
              [chatId, auth.user.id, auth.user.role, contenido]
            );
            const t2 = Date.now();

            const savedMsg = msgInsert.rows[0];
            const payload = {
              type: "text-message",
              message: {
                id: savedMsg.id,
                chat_id: savedMsg.chat_id,
                usuario_id: savedMsg.usuario_id,
                usuario_nombre: auth.user.nombre,
                tipo_usuario: savedMsg.tipo_usuario,
                contenido: savedMsg.contenido,
                leido: savedMsg.leido,
                creado_en: savedMsg.creado_en,
              },
              grupo,
              servicioId
            };

            // Broadcast to everyone in the room
            broadcast(room, payload);
            const t3 = Date.now();

            console.log(
              `[WS-PERF] ${isQuickMsg ? "QUICK_MSG" : "FREE_TEXT"} | ` +
              `user=${auth.user.id} role=${auth.user.role} | ` +
              `t_recv=${t0} t_chatQuery=${t1} t_chatUpsert=${t1b} t_insert=${t2} t_broadcast=${t3} | ` +
              `chatQuery=${t1 - t0}ms chatUpsert=${t1b - t1}ms insert=${t2 - t1b}ms broadcast=${t3 - t2}ms TOTAL=${t3 - t0}ms | ` +
              `content="${contenido.slice(0, 50)}"`
            );

            // Send push notification to classroom recipients (except sender)
            try {
              const { enviarPush, getUsuarioIdsByGrupo } = require("./push");
              const recipientIds = await getUsuarioIdsByGrupo(grupo);
              for (const rid of recipientIds) {
                if (rid !== auth.user.id) {
                  enviarPush(rid, `${auth.user.nombre} dijo:`, contenido, { data: { grupo, servicioId, chatId } });
                }
              }
            } catch (pushErr) {
              console.error("[websocket] Error enviando push notification:", pushErr.message);
            }
            return;
          }

          // Legacy Walkie-Talkie WebRTC signaling (comented/inactive)
          /*
          if (data.type === "ptt-start") {
            const activeSpeaker = room.find((client) => client.speaking);
            if (activeSpeaker && activeSpeaker.clientId !== clientData.clientId) {
              ws.send(JSON.stringify({ type: "busy", speaking: activeSpeaker.speaking }));
              return;
            }

            clientData.speaking = {
              clientId: clientData.clientId,
              userId: auth.user.id,
              usuarioNombre: auth.user.nombre,
              grupo,
              servicioId,
              servicioNombre: serviceResult.rows[0].nombre,
            };
            broadcast(room, { type: "speaking-start", speaking: clientData.speaking });
            return;
          }

          if (data.type === "ptt-end") {
            clientData.speaking = null;
            broadcast(room, { type: "speaking-end", clientId: clientData.clientId });
            return;
          }

          if (data.type === "offer" && !clientData.speaking) {
            return;
          }

          if (["offer", "answer", "ice-candidate"].includes(data.type) && data.targetClientId) {
            sendTo(room, data.targetClientId, {
              ...data,
              fromClientId: clientData.clientId,
              usuarioNombre: auth.user.nombre,
            });
          }
          */
        } catch (error) {
          console.error("Chat WebSocket message error:", error);
          ws.send(JSON.stringify({ type: "error", message: "Error procesando señal de chat" }));
        }
      });

      ws.on("close", () => {
        const connections = walkieRooms.get(key) || [];
        const index = connections.findIndex((client) => client.ws === ws);
        if (index !== -1) {
          connections.splice(index, 1);
        }
        broadcast(connections, { type: "peer-left", clientId: clientData.clientId });
        if (connections.length === 0) {
          walkieRooms.delete(key);
        }
      });

      ws.on("error", (error) => {
        console.error("WebSocket error:", error);
      });
    });
  });

  return wss;
}

module.exports = { initializeWebSocket, broadcastToRoom };
