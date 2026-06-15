const WebSocket = require("ws");
const { verifySessionToken, getBearerToken } = require("./auth");
const { pool } = require("./db");
const { getPermissionsForRole } = require("./permissions");

const chatConnections = new Map();

async function authenticateWebSocket(req) {
  const token = getBearerToken(req);
  const session = verifySessionToken(token);
  if (!session) return null;

  const result = await pool.query("SELECT * FROM users WHERE id = $1", [
    session.sub,
  ]);
  if (result.rows.length === 0 || result.rows[0].estado === "inactivo") {
    return null;
  }

  const user = result.rows[0];
  return {
    session,
    user,
    permissions: getPermissionsForRole(user.role).permissions,
  };
}

function initializeWebSocket(server) {
  const wss = new WebSocket.Server({ noServer: true });

  server.on("upgrade", async (req, socket, head) => {
    if (req.url.startsWith("/ws/chat")) {
      const auth = await authenticateWebSocket(req);
      if (!auth) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }

      if (!auth.permissions.includes("chats.view")) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }

      const url = new URL(req.url, `http://${req.headers.host}`);
      const grupo = url.searchParams.get("grupo");
      const turno = url.searchParams.get("turno");

      if (!grupo || !turno) {
        socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        const chatKey = `${grupo}-${turno}`;
        if (!chatConnections.has(chatKey)) {
          chatConnections.set(chatKey, []);
        }

        const clientData = {
          ws,
          user: auth.user,
          permissions: auth.permissions,
          grupo,
          turno,
          userId: auth.user.id,
        };

        chatConnections.get(chatKey).push(clientData);

        ws.on("message", async (message) => {
          try {
            const data = JSON.parse(message.toString());

            if (data.type === "message" && data.contenido) {
              if (!auth.permissions.includes("chats.send_message")) {
                ws.send(
                  JSON.stringify({
                    type: "error",
                    message: "No tiene permiso para enviar mensajes",
                  })
                );
                return;
              }

              const tipoUsuario =
                auth.user.role === "admin" || auth.user.role === "supervisor"
                  ? "staff"
                  : "maestro";

              const chatResult = await pool.query(
                "SELECT id FROM chats WHERE grupo = $1 AND turno = $2",
                [grupo, turno]
              );

              let chatId;
              if (chatResult.rows.length === 0) {
                const createResult = await pool.query(
                  "INSERT INTO chats (grupo, turno) VALUES ($1, $2) RETURNING id",
                  [grupo, turno]
                );
                chatId = createResult.rows[0].id;
              } else {
                chatId = chatResult.rows[0].id;
              }

              const msgResult = await pool.query(
                `INSERT INTO chat_messages (chat_id, usuario_id, tipo_usuario, contenido, leido)
                 VALUES ($1, $2, $3, $4, FALSE)
                 RETURNING id, chat_id, usuario_id, tipo_usuario, contenido, leido, creado_en`,
                [chatId, auth.user.id, tipoUsuario, data.contenido]
              );

              const messageData = {
                type: "message",
                id: msgResult.rows[0].id,
                chatId: msgResult.rows[0].chat_id,
                usuarioId: msgResult.rows[0].usuario_id,
                usuarioNombre: auth.user.nombre,
                tipoUsuario: msgResult.rows[0].tipo_usuario,
                contenido: msgResult.rows[0].contenido,
                leido: msgResult.rows[0].leido,
                creadoEn: msgResult.rows[0].creado_en,
              };

              const connections = chatConnections.get(chatKey) || [];
              connections.forEach((client) => {
                if (client.ws.readyState === WebSocket.OPEN) {
                  client.ws.send(JSON.stringify(messageData));
                }
              });
            }
          } catch (error) {
            console.error("WebSocket message error:", error);
            ws.send(
              JSON.stringify({
                type: "error",
                message: "Error procesando mensaje",
              })
            );
          }
        });

        ws.on("close", () => {
          const connections = chatConnections.get(chatKey) || [];
          const index = connections.findIndex((c) => c.ws === ws);
          if (index !== -1) {
            connections.splice(index, 1);
          }
          if (connections.length === 0) {
            chatConnections.delete(chatKey);
          }
        });

        ws.on("error", (error) => {
          console.error("WebSocket error:", error);
        });

        ws.send(
          JSON.stringify({
            type: "connected",
            grupo,
            turno,
            usuarioNombre: auth.user.nombre,
          })
        );
      });
    }
  });

  return wss;
}

module.exports = { initializeWebSocket };
