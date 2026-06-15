const db = require("../db");
const { sendJson, sendError } = require("../utils/response");
const { validateRequired } = require("../middleware/validator");

async function handleListChats(req, res, user) {
  if (!user.permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos para ver chats");
  }

  try {
    const { turno } = req.query;
    const maestroResult = await db.query(
      "SELECT grupo FROM maestros WHERE id IN (SELECT usuario_id FROM users WHERE id = $1)",
      [user.id]
    );
    const staffResult = await db.query(
      "SELECT * FROM staff WHERE id IN (SELECT usuario_id FROM users WHERE id = $1)",
      [user.id]
    );

    let chats = [];

    if (maestroResult.rows.length > 0) {
      const maestroGrupo = maestroResult.rows[0].grupo;
      const query = turno
        ? "SELECT * FROM chats WHERE grupo = $1 AND turno = $2"
        : "SELECT * FROM chats WHERE grupo = $1";
      const params = turno ? [maestroGrupo, turno] : [maestroGrupo];
      const result = await db.query(query, params);
      chats = result.rows;
    } else if (staffResult.rows.length > 0) {
      const query = turno
        ? "SELECT * FROM chats WHERE turno = $1 ORDER BY grupo"
        : "SELECT * FROM chats ORDER BY grupo";
      const params = turno ? [turno] : [];
      const result = await db.query(query, params);
      chats = result.rows;
    } else if (user.permissions.includes("chats.manage_participants")) {
      const query = turno
        ? "SELECT * FROM chats WHERE turno = $1 ORDER BY grupo"
        : "SELECT * FROM chats ORDER BY grupo";
      const params = turno ? [turno] : [];
      const result = await db.query(query, params);
      chats = result.rows;
    }

    sendJson(res, 200, { chats });
  } catch (err) {
    sendError(res, 500, "Error al obtener chats", { error: err.message });
  }
}

async function handleGetChatMessages(req, res, user) {
  if (!user.permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos para ver mensajes");
  }

  const { chatId } = req.params;
  const { limit = 50, offset = 0 } = req.query;

  try {
    validateRequired(chatId, "chatId");

    const chatResult = await db.query("SELECT * FROM chats WHERE id = $1", [
      chatId,
    ]);
    if (chatResult.rows.length === 0) {
      return sendError(res, 404, "Chat no encontrado");
    }

    const messagesResult = await db.query(
      `SELECT m.*, u.nombre as usuario_nombre
       FROM chat_messages m
       LEFT JOIN users u ON m.usuario_id = u.id
       WHERE m.chat_id = $1
       ORDER BY m.creado_en DESC
       LIMIT $2 OFFSET $3`,
      [chatId, limit, offset]
    );

    sendJson(res, 200, { messages: messagesResult.rows });
  } catch (err) {
    sendError(res, 500, "Error al obtener mensajes", { error: err.message });
  }
}

async function handleSaveMessage(req, res, user) {
  if (!user.permissions.includes("chats.send_message")) {
    return sendError(res, 403, "No tiene permisos para enviar mensajes");
  }

  const { chatId } = req.params;
  const { contenido } = req.body;

  try {
    validateRequired(contenido, "contenido");
    validateRequired(chatId, "chatId");

    const chatResult = await db.query("SELECT * FROM chats WHERE id = $1", [
      chatId,
    ]);
    if (chatResult.rows.length === 0) {
      return sendError(res, 404, "Chat no encontrado");
    }

    const tipoUsuario = user.role === "admin" || user.role === "supervisor"
      ? "staff"
      : user.role === "digitador"
      ? "maestro"
      : "staff";

    const result = await db.query(
      `INSERT INTO chat_messages (chat_id, usuario_id, tipo_usuario, contenido, leido)
       VALUES ($1, $2, $3, $4, FALSE)
       RETURNING *`,
      [chatId, user.id, tipoUsuario, contenido]
    );

    sendJson(res, 201, { message: result.rows[0] });
  } catch (err) {
    sendError(res, 500, "Error al guardar mensaje", { error: err.message });
  }
}

async function handleMarkMessageRead(req, res, user) {
  if (!user.permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos");
  }

  const { chatId, msgId } = req.params;

  try {
    validateRequired(chatId, "chatId");
    validateRequired(msgId, "msgId");

    const result = await db.query(
      `UPDATE chat_messages
       SET leido = TRUE, actualizado_en = CURRENT_TIMESTAMP
       WHERE id = $1 AND chat_id = $2
       RETURNING *`,
      [msgId, chatId]
    );

    if (result.rows.length === 0) {
      return sendError(res, 404, "Mensaje no encontrado");
    }

    sendJson(res, 200, { message: result.rows[0] });
  } catch (err) {
    sendError(res, 500, "Error al marcar mensaje", { error: err.message });
  }
}

async function handleSearchMessages(req, res, user) {
  if (!user.permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos");
  }

  const { query, chatId } = req.query;

  try {
    validateRequired(query, "query");

    let sqlQuery = `
      SELECT m.*, u.nombre as usuario_nombre
      FROM chat_messages m
      LEFT JOIN users u ON m.usuario_id = u.id
      WHERE m.contenido ILIKE $1
    `;
    let params = [`%${query}%`];

    if (chatId) {
      sqlQuery += " AND m.chat_id = $2";
      params.push(chatId);
    }

    sqlQuery += " ORDER BY m.creado_en DESC LIMIT 100";

    const result = await db.query(sqlQuery, params);
    sendJson(res, 200, { messages: result.rows });
  } catch (err) {
    sendError(res, 500, "Error en búsqueda", { error: err.message });
  }
}

module.exports = {
  handleListChats,
  handleGetChatMessages,
  handleSaveMessage,
  handleMarkMessageRead,
  handleSearchMessages,
};
