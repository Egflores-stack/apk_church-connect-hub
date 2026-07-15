const db = require("../db");
const { sendJson, sendError } = require("../http");
const { validateRequired } = require("../middleware/validator");
const { broadcastToRoom } = require("../websocket");

function deriveTurnoFromHora(hora) {
  if (!hora) return "manana";
  const hour = parseInt(String(hora).split(":")[0], 10);
  return hour < 12 ? "manana" : "tarde";
}

async function getOrCreateChat(grupo, servicioId) {
  const check = await db.query(
    "SELECT * FROM chats WHERE grupo = $1 AND servicio_id = $2",
    [grupo, servicioId]
  );
  if (check.rows.length > 0) {
    return check.rows[0];
  }

  const servicioResult = await db.query(
    "SELECT hora FROM servicios WHERE id = $1",
    [servicioId]
  );
  const turno = deriveTurnoFromHora(servicioResult.rows[0]?.hora);

  const result = await db.query(
    "INSERT INTO chats (grupo, servicio_id, turno) VALUES ($1, $2, $3) ON CONFLICT (grupo, servicio_id) DO UPDATE SET grupo = EXCLUDED.grupo RETURNING *",
    [grupo, servicioId, turno]
  );
  return result.rows[0];
}

async function handleListChats(req, res, auth) {
  const { user, permissions } = auth || {};
  if (!permissions || !permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos para ver chats");
  }

  try {
    const { servicioId } = req.query;
    let targetServicioId = servicioId ? Number(servicioId) : null;

    if (!targetServicioId) {
      const serviceResult = await db.query(
        "SELECT id FROM servicios WHERE estado = 'activo' LIMIT 1"
      );
      targetServicioId = serviceResult.rows[0]?.id || null;
    }

    if (!targetServicioId) {
      return sendJson(res, 200, { chats: [] });
    }

    // Auto-create/ensure chats exist for the basic catalog classrooms
    const catalogResult = await db.query("SELECT aulas FROM system_catalogs WHERE id = 1");
    const aulas = catalogResult.rows[0]?.aulas || ["3-6", "7-9", "10-12"];

    for (const aula of aulas) {
      await getOrCreateChat(aula, targetServicioId);
    }

    let queryStr = "SELECT * FROM chats WHERE servicio_id = $1";
    let params = [targetServicioId];

    if (user.role === "maestro") {
      const maestroResult = await db.query(
        "SELECT grupo FROM maestros WHERE id = $1 OR LOWER(email) = LOWER($2) LIMIT 1",
        [user.maestroId, user.email]
      );
      if (maestroResult.rows.length > 0 && maestroResult.rows[0].grupo) {
        queryStr += " AND grupo = $2";
        params.push(maestroResult.rows[0].grupo);
      } else {
        // If teacher has no assigned classroom, return nothing
        return sendJson(res, 200, { chats: [] });
      }
    }

    const result = await db.query(queryStr, params);
    sendJson(res, 200, { chats: result.rows });
  } catch (err) {
    console.error("[chats] Error en handleListChats:", err.message, err.stack);
    sendError(res, 500, "Error al obtener chats", { detail: err.message });
  }
}

async function handleGetChatMessages(req, res, auth) {
  const { user, permissions } = auth || {};
  if (!permissions || !permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos para ver mensajes");
  }

  const { chatId } = req.params;
  const { limit = 100, offset = 0 } = req.query;

  try {
    if (!chatId) {
      return sendError(res, 400, "Falta el parámetro chatId");
    }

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
       ORDER BY m.creado_en ASC
       LIMIT $2 OFFSET $3`,
      [chatId, limit, offset]
    );

    sendJson(res, 200, { messages: messagesResult.rows });
  } catch (err) {
    console.error("[chats] Error en handleGetChatMessages:", err.message, err.stack);
    sendError(res, 500, "Error al obtener mensajes", { detail: err.message });
  }
}

async function handleSaveMessage(req, res, auth) {
  const { user, permissions } = auth || {};
  if (!permissions || !permissions.includes("chats.send_message")) {
    return sendError(res, 403, "No tiene permisos para enviar mensajes");
  }

    const { chatId } = req.params;
    const { contenido } = req.body;

    try {
      if (!contenido) {
        return sendError(res, 400, "Falta el parámetro contenido");
      }
      if (!chatId) {
        return sendError(res, 400, "Falta el parámetro chatId");
      }

      const t0 = Date.now();
      const isQuickMsg = contenido.includes("🚪") || contenido.includes("👨‍👩‍👧");

      const chatResult = await db.query("SELECT * FROM chats WHERE id = $1", [
        chatId,
      ]);
      if (chatResult.rows.length === 0) {
        return sendError(res, 404, "Chat no encontrado");
      }
      const t1 = Date.now();

      const result = await db.query(
        `INSERT INTO chat_messages (chat_id, usuario_id, tipo_usuario, contenido, leido)
         VALUES ($1, $2, $3, $4, FALSE)
         RETURNING *`,
        [chatId, user.id, user.role, contenido]
      );
      const t2 = Date.now();

    // Get user name to return formatted message
    const withUser = {
      ...result.rows[0],
      usuario_nombre: user.nombre
    };

    // Broadcast to websocket room
    const chatInfo = chatResult.rows[0];
    broadcastToRoom(chatInfo.grupo, chatInfo.servicio_id, {
      type: "text-message",
      message: {
        id: withUser.id,
        chat_id: withUser.chat_id,
        usuario_id: withUser.usuario_id,
        usuario_nombre: withUser.usuario_nombre,
        tipo_usuario: withUser.tipo_usuario,
        contenido: withUser.contenido,
        leido: withUser.leido,
        creado_en: withUser.creado_en,
      },
      grupo: chatInfo.grupo,
      servicioId: chatInfo.servicio_id
    });

    // Send push notification to classroom recipients (except sender)
    try {
      const { enviarPush, getUsuarioIdsByGrupo } = require("../push");
      const recipientIds = await getUsuarioIdsByGrupo(chatInfo.grupo);
      for (const rid of recipientIds) {
        if (rid !== user.id) {
          enviarPush(rid, `${user.nombre} dijo:`, contenido, { data: { grupo: chatInfo.grupo, servicioId: chatInfo.servicio_id, chatId } });
        }
      }
    } catch (pushErr) {
      console.error("[chats] Error enviando push notification:", pushErr.message);
    }

    const t3 = Date.now();
    console.log(
      `[REST-PERF] ${isQuickMsg ? "QUICK_MSG" : "FREE_TEXT"} | ` +
      `user=${user.id} role=${user.role} | ` +
      `t_recv=${t0} t_chatCheck=${t1} t_insert=${t2} t_broadcast=${t3} | ` +
      `chatCheck=${t1 - t0}ms insert=${t2 - t1}ms broadcast=${t3 - t2}ms TOTAL=${t3 - t0}ms | ` +
      `content="${contenido.slice(0, 50)}"`
    );

    sendJson(res, 201, { message: withUser });
  } catch (err) {
    console.error("[chats] Error en handleSaveMessage:", err.message, err.stack);
    sendError(res, 500, "Error al guardar mensaje", { detail: err.message });
  }
}

async function handleMarkMessageRead(req, res, auth) {
  const { user, permissions } = auth || {};
  if (!permissions || !permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos");
  }

  const { chatId, msgId } = req.params;

  try {
    if (!chatId) {
      return sendError(res, 400, "Falta el parámetro chatId");
    }
    if (!msgId) {
      return sendError(res, 400, "Falta el parámetro msgId");
    }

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
    console.error("[chats] Error en handleMarkMessageRead:", err.message, err.stack);
    sendError(res, 500, "Error al marcar mensaje", { detail: err.message });
  }
}

async function handleSearchMessages(req, res, auth) {
  const { user, permissions } = auth || {};
  if (!permissions || !permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos");
  }

  const { query, chatId } = req.query;

  try {
    if (!query) {
      return sendError(res, 400, "Falta el parámetro query");
    }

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
    console.error("[chats] Error en handleSearchMessages:", err.message, err.stack);
    sendError(res, 500, "Error en búsqueda", { detail: err.message });
  }
}

// Helper endpoint for auto-routing children
async function handleResolveChildChat(req, res, auth) {
  const { user, permissions } = auth || {};
  if (!permissions || !permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos");
  }

  try {
    const { ninoId, servicioId } = req.query;
    if (!ninoId) {
      return sendError(res, 400, "Falta el parámetro ninoId");
    }

    let targetServicioId = servicioId ? Number(servicioId) : null;
    if (!targetServicioId) {
      const serviceResult = await db.query(
        "SELECT id FROM servicios WHERE estado = 'activo' LIMIT 1"
      );
      targetServicioId = serviceResult.rows[0]?.id || null;
    }

    if (!targetServicioId) {
      return sendError(res, 400, "No hay servicios activos disponibles");
    }

    const ninoResult = await db.query(
      "SELECT grupo FROM ninos WHERE id = $1",
      [Number(ninoId)]
    );

    if (ninoResult.rows.length === 0) {
      return sendError(res, 404, "Niño no encontrado");
    }

    const grupo = ninoResult.rows[0].grupo;
    if (!grupo) {
      return sendError(res, 400, "El niño no tiene un aula asignada");
    }

    const chat = await getOrCreateChat(grupo, targetServicioId);

    sendJson(res, 200, { chat, grupo });
  } catch (err) {
    console.error("[chats] Error en handleResolveChildChat:", err.message, err.stack);
    sendError(res, 500, "Error al resolver chat del niño", { detail: err.message });
  }
}

async function handleGetUnreadCount(req, res, auth) {
  const { user, permissions } = auth || {};
  if (!permissions || !permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos");
  }

  try {
    const { servicioId } = req.query;
    let targetServicioId = servicioId ? Number(servicioId) : null;

    if (!targetServicioId) {
      const serviceResult = await db.query(
        "SELECT id FROM servicios WHERE estado = 'activo' LIMIT 1"
      );
      targetServicioId = serviceResult.rows[0]?.id || null;
    }

    if (!targetServicioId) {
      return sendJson(res, 200, { count: 0 });
    }

    if (user.role === "maestro") {
      const maestroResult = await db.query(
        "SELECT grupo FROM maestros WHERE id = $1 OR LOWER(email) = LOWER($2) LIMIT 1",
        [user.maestroId, user.email]
      );
      const grupo = maestroResult.rows[0]?.grupo;
      if (!grupo) {
        return sendJson(res, 200, { count: 0 });
      }

      const result = await db.query(
        `SELECT COUNT(*) as count FROM chat_messages m
         JOIN chats c ON m.chat_id = c.id
         WHERE m.leido = FALSE AND c.grupo = $1 AND c.servicio_id = $2 AND m.usuario_id != $3`,
        [grupo, targetServicioId, user.id]
      );
      return sendJson(res, 200, { count: parseInt(result.rows[0]?.count || "0", 10) });
    }

    const result = await db.query(
      `SELECT COUNT(*) as count FROM chat_messages m
       JOIN chats c ON m.chat_id = c.id
       WHERE m.leido = FALSE AND c.servicio_id = $1 AND m.usuario_id != $2`,
      [targetServicioId, user.id]
    );
    sendJson(res, 200, { count: parseInt(result.rows[0]?.count || "0", 10) });
  } catch (err) {
    console.error("[chats] Error en handleGetUnreadCount:", err.message, err.stack);
    sendError(res, 500, "Error al obtener conteo de mensajes sin leer", { detail: err.message });
  }
}

async function handleMarkAllRead(req, res, auth) {
  const { user, permissions } = auth || {};
  if (!permissions || !permissions.includes("chats.view")) {
    return sendError(res, 403, "No tiene permisos");
  }

  try {
    const { servicioId, grupo } = req.query;
    let targetServicioId = servicioId ? Number(servicioId) : null;

    if (!targetServicioId) {
      const serviceResult = await db.query(
        "SELECT id FROM servicios WHERE estado = 'activo' LIMIT 1"
      );
      targetServicioId = serviceResult.rows[0]?.id || null;
    }

    if (!targetServicioId) {
      return sendJson(res, 200, { marked: 0 });
    }

    let result;

    if (user.role === "maestro") {
      const maestroResult = await db.query(
        "SELECT grupo FROM maestros WHERE id = $1 OR LOWER(email) = LOWER($2) LIMIT 1",
        [user.maestroId, user.email]
      );
      const userGrupo = maestroResult.rows[0]?.grupo;
      if (!userGrupo) {
        return sendJson(res, 200, { marked: 0 });
      }
      result = await db.query(
        `UPDATE chat_messages SET leido = TRUE, actualizado_en = CURRENT_TIMESTAMP
         WHERE leido = FALSE
           AND chat_id IN (SELECT id FROM chats WHERE grupo = $1 AND servicio_id = $2)
           AND usuario_id != $3`,
        [userGrupo, targetServicioId, user.id]
      );
    } else if (grupo) {
      result = await db.query(
        `UPDATE chat_messages SET leido = TRUE, actualizado_en = CURRENT_TIMESTAMP
         WHERE leido = FALSE
           AND chat_id IN (SELECT id FROM chats WHERE grupo = $1 AND servicio_id = $2)
           AND usuario_id != $3`,
        [grupo, targetServicioId, user.id]
      );
    } else {
      result = await db.query(
        `UPDATE chat_messages SET leido = TRUE, actualizado_en = CURRENT_TIMESTAMP
         WHERE leido = FALSE
           AND chat_id IN (SELECT id FROM chats WHERE servicio_id = $1)
           AND usuario_id != $2`,
        [targetServicioId, user.id]
      );
    }

    sendJson(res, 200, { marked: result.rowCount });
  } catch (err) {
    console.error("[chats] Error en handleMarkAllRead:", err.message, err.stack);
    sendError(res, 500, "Error al marcar mensajes como leidos", { detail: err.message });
  }
}

module.exports = {
  handleListChats,
  handleGetChatMessages,
  handleSaveMessage,
  handleMarkMessageRead,
  handleSearchMessages,
  handleResolveChildChat,
  handleGetUnreadCount,
  handleMarkAllRead,
};
