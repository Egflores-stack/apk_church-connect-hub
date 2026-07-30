const http = require("http");
const { PORT, HOST } = require("./config");
const { pool, initializeDatabase, getDashboardSummary, getAttendanceReport, getAdvancedReports } = require("./db");
const {
  getNotificationSettings,
  updateNotificationSettings,
  listUpcomingBirthdays,
  listAppNotifications,
  syncBirthdayCalendarEvents,
  scheduleDailyBirthdayReminderRefresh,
} = require("./reminders");
const { connectToWhatsApp } = require("./whatsapp");
const { getCatalogSettings, updateCatalogSettings, setWhatsAppGroupForAula, getWhatsAppGroupForAula } = require("./catalogs");
const { buildRolePermissions, getPermissionsForRole } = require("./permissions");
const { verifySessionToken, getBearerToken } = require("./auth");
const { sendJson, sendError } = require("./http");

// Middleware
const { buildCorsMiddleware } = require("./middleware/cors");
const { rateLimit, loginRateLimit } = require("./middleware/rateLimit");
const { logger, isProduction } = require("./middleware/logger");

// Routes
const { handleLogin } = require("./routes/auth");
const { handleGetUsers, handleGetUser, handleCreateUser, handleUpdateUser, handleDeleteUser } = require("./routes/users");
const { handleList: handleListMaestros, handleGet: handleGetMaestro, handleCreate: handleCreateMaestro, handleUpdate: handleUpdateMaestro, handleDelete: handleDeleteMaestro } = require("./routes/maestros");
const { handleList: handleListStaff, handleGet: handleGetStaff, handleCreate: handleCreateStaff, handleUpdate: handleUpdateStaff, handleDelete: handleDeleteStaff } = require("./routes/staff");
const { handleList: handleListNinos, handleGet: handleGetNino, handleCreate: handleCreateNino, handleUpdate: handleUpdateNino, handleDelete: handleDeleteNino, handleSearch: handleSearchNinos } = require("./routes/ninos");
const { handleListAttendances, handleSaveAttendance, handleListTeacherAttendances, handleSaveTeacherAttendance, handleCloseAttendance, handleReopenAttendance, handleGetAulasStatus, handleCreateReopenRequest, handleGetReopenRequests, handleResolveReopenRequest } = require("./routes/asistencia");
const { handleListChats, handleGetChatMessages, handleSaveMessage, handleMarkMessageRead, handleSearchMessages, handleResolveChildChat, handleGetUnreadCount, handleMarkAllRead } = require("./routes/chats");
const { handleList: handleListServicios, handleCreate: handleCreateServicio, handleUpdate: handleUpdateServicio } = require("./routes/servicios");
const { handlePrediccionAsistencia, handleResumenServicio, handleIaChat } = require("./routes/ia");
const {
  handleListEventos,
  handleGetEvento,
  handleCreateEvento,
  handleUpdateEvento,
  handleDeleteEvento,
  handleListInscripciones,
  handleCreateInscripcion,
  handleUpdateInscripcion,
  handleUpdateInscripcionPayment,
  handleUpdateInscripcionAsistencia,
  handleDeleteInscripcion,
  handleGetEventoSummary,
  handleGetEventoDashboard,
  handleListInscripcionPagos,
  handleCreateInscripcionPago,
  handleCancelInscripcion,
  handleUpdateAutorizacionFisica,
  handleUpdateInscripcionDigital,
  handleEventoCheckin,
  handleEventoRetiro,
  handleReenviarQrInscripcion,
} = require("./routes/eventos");

// WebSocket
const { initializeWebSocket } = require("./websocket");

// ── Auth helpers ──────────────────────────────────────────

async function authenticateRequest(req, res) {
  const token = getBearerToken(req);
  const session = verifySessionToken(token);
  if (!session) {
    sendError(res, 401, "Sesion invalida o expirada.", {
      operation: "authenticateRequest",
      resource: new URL(req.url, `http://${req.headers.host}`).pathname,
    });
    return null;
  }

  try {
    const { findUserById } = require("./db");
    const user = await findUserById(session.sub);
    if (!user || user.estado === "inactivo") {
      sendError(res, 401, "Usuario no autorizado.", {
        operation: "authenticateRequest",
        resource: new URL(req.url, `http://${req.headers.host}`).pathname,
        parameter: "session.sub",
        value: session.sub,
      });
      return null;
    }

    const roleData = await getPermissionsForRole(user.role);
    return { session, user, permissions: roleData.permissions };
  } catch (err) {
    console.error("[AUTH] Error en DB durante autenticacion:", err.message, err.stack);
    sendError(res, 401, "Sesion invalida o expirada.", {
      operation: "authenticateRequest",
      resource: new URL(req.url, `http://${req.headers.host}`).pathname,
    });
    return null;
  }
}

function hasPermission(auth, permission) {
  return Array.isArray(auth?.permissions) && auth.permissions.includes(permission);
}

function getRequestResource(req) {
  return new URL(req.url, `http://${req.headers.host}`).pathname;
}

async function requirePermission(req, res, permission) {
  let auth;
  try {
    auth = await authenticateRequest(req, res);
  } catch (err) {
    console.error("[AUTH] requirePermission fallo inesperado:", err.message, err.stack);
    if (!res.headersSent) {
      sendError(res, 401, "Sesion invalida o expirada.", {
        operation: "requirePermission",
        resource: getRequestResource(req),
      });
    }
    return null;
  }
  if (!auth) return null;
  if (!hasPermission(auth, permission)) {
    sendError(res, 403, "No tienes permiso para realizar esta accion.", {
      operation: "requirePermission",
      resource: getRequestResource(req),
      parameter: "permission",
      value: permission,
    });
    return null;
  }
  return auth;
}

async function requireAnyPermission(req, res, permissions) {
  let auth;
  try {
    auth = await authenticateRequest(req, res);
  } catch (err) {
    console.error("[AUTH] requireAnyPermission fallo inesperado:", err.message, err.stack);
    if (!res.headersSent) {
      sendError(res, 401, "Sesion invalida o expirada.", {
        operation: "requireAnyPermission",
        resource: getRequestResource(req),
      });
    }
    return null;
  }
  if (!auth) return null;
  if (!permissions.some((p) => hasPermission(auth, p))) {
    sendError(res, 403, "No tienes permiso para realizar esta accion.", {
      operation: "requireAnyPermission",
      resource: getRequestResource(req),
      fields: permissions,
    });
    return null;
  }
  return auth;
}

function isValidMonth(value) {
  return typeof value === "string" && /^\d{4}-\d{2}$/.test(value);
}

// ── Router ────────────────────────────────────────────────

const cors = buildCorsMiddleware();

const server = http.createServer(async (req, res) => {
  // Global middleware
  cors(req, res, () => {});
  if (req.method === "OPTIONS") return;
  logger(req, res, () => {});

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  req.query = Object.fromEntries(url.searchParams.entries());

  try {
    // Health
    if (pathname === "/" && req.method === "GET") {
      sendJson(res, 200, {
        service: "church-connect-hub-backend",
        status: "running",
        database: "postgresql",
        endpoints: [
          "GET /health",
          "POST /api/auth/login",
          "GET /api/dashboard",
          "GET|POST|PUT|DELETE /api/users",
          "GET /api/permisos/roles",
          "GET|POST|PUT|DELETE /api/maestros",
          "GET|POST|PUT|DELETE /api/ninos",
          "GET|POST /api/asistencias",
          "GET|POST /api/asistencias-maestros",
          "POST /api/asistencias/close",
          "POST /api/asistencias/reopen",
          "GET /api/asistencias/estado",
          "GET|POST /api/asistencias/reopen-requests",
          "POST /api/asistencias/resolve-reopen-request",
          "GET|PUT /api/config/notificaciones",
          "GET|PUT /api/config/catalogos",
          "GET /api/notificaciones/app",
          "GET /api/cumpleanos/proximos",
          "POST /api/cumpleanos/sync-calendar",
          "GET /api/reportes/asistencia",
          "GET /api/reportes/avanzados",
          "GET|POST|PUT|DELETE /api/eventos",
          "GET|POST|PUT|DELETE /api/inscripciones",
          "GET|POST /api/inscripciones/:id/pagos",
          "POST /api/inscripciones/:id/cancelar",
          "PUT /api/inscripciones/:id/autorizacion-digital",
          "PUT /api/inscripciones/:id/autorizacion-fisica",
        ],
      });
      return;
    }

    if (pathname === "/health" && req.method === "GET") {
      await pool.query("SELECT 1");
      sendJson(res, 200, { status: "ok", service: "church-connect-hub-backend", database: "connected" });
      return;
    }

    // ── Public registration ──
    if (pathname === "/api/public/registro" && req.method === "POST") {
      const { handlePublicRegistro } = require("./routes/public");
      await handlePublicRegistro(req, res);
      return;
    }

    if (pathname === "/api/public/registro-formacion" && req.method === "POST") {
      const { handlePublicRegistroFormacion } = require("./routes/public");
      await handlePublicRegistroFormacion(req, res);
      return;
    }

    // ── Miembros Formación Cristiana (secured) ──
    if (pathname === "/api/miembros-formacion" && req.method === "GET") {
      const auth = await requirePermission(req, res, "users.manage");
      if (!auth) return;
      const { handleListMiembrosFormacion } = require("./routes/public");
      await handleListMiembrosFormacion(req, res);
      return;
    }

    // ── Auth (with login-specific rate limiting) ──
    if (pathname === "/api/auth/login" && req.method === "POST") {
      await loginRateLimit(req, res, () => {});
      if (res.headersSent) return;
      await handleLogin(req, res);
      return;
    }

    // ── Dashboard ──
    if (pathname === "/api/dashboard" && req.method === "GET") {
      const auth = await requirePermission(req, res, "dashboard.view");
      if (!auth) return;
      const filters = {
        servicioId: url.searchParams.get("servicioId") || undefined,
        fecha: url.searchParams.get("fecha") || undefined,
      };
      sendJson(res, 200, await getDashboardSummary(filters));
      return;
    }

    // ── Users ──
    if (pathname === "/api/users" && req.method === "GET") {
      const auth = await requirePermission(req, res, "users.manage");
      if (!auth) return;
      await handleGetUsers(req, res, auth);
      return;
    }
    if (pathname === "/api/users" && req.method === "POST") {
      const auth = await requirePermission(req, res, "users.manage");
      if (!auth) return;
      await handleCreateUser(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/users/") && req.method === "GET") {
      const auth = await requirePermission(req, res, "users.manage");
      if (!auth) return;
      await handleGetUser(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/users/") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "users.manage");
      if (!auth) return;
      await handleUpdateUser(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/users/") && req.method === "DELETE") {
      const auth = await requirePermission(req, res, "users.manage");
      if (!auth) return;
      await handleDeleteUser(req, res, auth);
      return;
    }

    // ── Maestros ──
    if (pathname === "/api/maestros" && req.method === "GET") {
      const auth = await requireAnyPermission(req, res, ["maestros.manage", "attendance.manage"]);
      if (!auth) return;
      await handleListMaestros(req, res, auth);
      return;
    }
    if (pathname === "/api/maestros" && req.method === "POST") {
      const auth = await requirePermission(req, res, "maestros.manage");
      if (!auth) return;
      await handleCreateMaestro(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/maestros/") && req.method === "GET") {
      const auth = await requireAnyPermission(req, res, ["maestros.manage", "attendance.manage"]);
      if (!auth) return;
      await handleGetMaestro(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/maestros/") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "maestros.manage");
      if (!auth) return;
      await handleUpdateMaestro(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/maestros/") && req.method === "DELETE") {
      const auth = await requirePermission(req, res, "maestros.manage");
      if (!auth) return;
      await handleDeleteMaestro(req, res, auth);
      return;
    }

    // ── Staff ──
    if (pathname === "/api/staff" && req.method === "GET") {
      const auth = await requirePermission(req, res, "maestros.manage");
      if (!auth) return;
      await handleListStaff(req, res, auth);
      return;
    }
    if (pathname === "/api/staff" && req.method === "POST") {
      const auth = await requirePermission(req, res, "maestros.manage");
      if (!auth) return;
      await handleCreateStaff(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/staff/") && req.method === "GET") {
      const auth = await requirePermission(req, res, "maestros.manage");
      if (!auth) return;
      await handleGetStaff(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/staff/") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "maestros.manage");
      if (!auth) return;
      await handleUpdateStaff(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/staff/") && req.method === "DELETE") {
      const auth = await requirePermission(req, res, "maestros.manage");
      if (!auth) return;
      await handleDeleteStaff(req, res, auth);
      return;
    }

    // ── Ninos ──
    if (pathname === "/api/ninos/buscar" && req.method === "GET") {
      const auth = await requireAnyPermission(req, res, ["ninos.manage", "attendance.manage", "ninos.buscar"]);
      if (!auth) return;
      await handleSearchNinos(req, res, auth);
      return;
    }
    if (pathname === "/api/ninos" && req.method === "GET") {
      const auth = await requireAnyPermission(req, res, ["ninos.manage", "attendance.manage", "ninos.buscar"]);
      if (!auth) return;
      await handleListNinos(req, res, auth);
      return;
    }
    if (pathname === "/api/ninos" && req.method === "POST") {
      const auth = await requirePermission(req, res, "ninos.manage");
      if (!auth) return;
      await handleCreateNino(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/ninos/") && req.method === "GET") {
      const auth = await requireAnyPermission(req, res, ["ninos.manage", "attendance.manage"]);
      if (!auth) return;
      await handleGetNino(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/ninos/") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "ninos.manage");
      if (!auth) return;
      await handleUpdateNino(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/ninos/") && req.method === "DELETE") {
      const auth = await requirePermission(req, res, "ninos.manage");
      if (!auth) return;
      await handleDeleteNino(req, res, auth);
      return;
    }

    // ── Asistencia ninos ──
    if (pathname === "/api/asistencias" && req.method === "GET") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleListAttendances(req, res, auth);
      return;
    }
    if (pathname === "/api/asistencias" && req.method === "POST") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleSaveAttendance(req, res, auth);
      return;
    }

    if (pathname === "/api/asistencias/close" && req.method === "POST") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleCloseAttendance(req, res, auth);
      return;
    }

    if (pathname === "/api/asistencias/reopen" && req.method === "POST") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleReopenAttendance(req, res, auth);
      return;
    }

    if (pathname === "/api/asistencias/estado" && req.method === "GET") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleGetAulasStatus(req, res, auth);
      return;
    }

    if (pathname === "/api/asistencias/reopen-requests" && req.method === "POST") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleCreateReopenRequest(req, res, auth);
      return;
    }

    if (pathname === "/api/asistencias/reopen-requests" && req.method === "GET") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleGetReopenRequests(req, res, auth);
      return;
    }

    if (pathname === "/api/asistencias/resolve-reopen-request" && req.method === "POST") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleResolveReopenRequest(req, res, auth);
      return;
    }

    // ── Asistencia maestros ──
    if (pathname === "/api/asistencias-maestros" && req.method === "GET") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleListTeacherAttendances(req, res, auth);
      return;
    }
    if (pathname === "/api/asistencias-maestros" && req.method === "POST") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleSaveTeacherAttendance(req, res, auth);
      return;
    }

    // ── Reportes ──
    if (pathname === "/api/reportes/asistencia" && req.method === "GET") {
      const auth = await requirePermission(req, res, "reports.view");
      if (!auth) return;
      const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
      if (!isValidMonth(month)) {
        sendError(res, 400, "Parametro month invalido. Se espera el formato YYYY-MM.", {
          operation: "getAttendanceReport",
          resource: "/api/reportes/asistencia",
          parameter: "month",
          value: month,
        });
        return;
      }

      try {
        sendJson(res, 200, await getAttendanceReport(month));
      } catch (error) {
        console.error("[reportes/asistencia]", error);
        sendError(res, 500, "Error al generar el reporte de asistencia.", {
          operation: "getAttendanceReport",
          resource: "/api/reportes/asistencia",
          parameter: "month",
          value: month,
          code: error.code,
          detail: isProduction ? undefined : error.message,
        });
      }
      return;
    }
    if (pathname === "/api/reportes/avanzados" && req.method === "GET") {
      const auth = await requirePermission(req, res, "reports.view");
      if (!auth) return;
      const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
      if (!isValidMonth(month)) {
        sendError(res, 400, "Parametro month invalido. Se espera el formato YYYY-MM.", {
          operation: "getAdvancedReports",
          resource: "/api/reportes/avanzados",
          parameter: "month",
          value: month,
        });
        return;
      }

      try {
        sendJson(res, 200, await getAdvancedReports(month));
      } catch (error) {
        console.error("[reportes/avanzados]", error);
        sendError(res, 500, "Error al generar el reporte avanzado.", {
          operation: "getAdvancedReports",
          resource: "/api/reportes/avanzados",
          parameter: "month",
          value: month,
          code: error.code,
          detail: isProduction ? undefined : error.message,
        });
      }
      return;
    }

    // ── WhatsApp (Baileys) ──
    if (pathname === "/api/whatsapp/status" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { getWhatsAppStatus } = require("./whatsapp");
      sendJson(res, 200, await getWhatsAppStatus());
      return;
    }
    if (pathname === "/api/whatsapp/logs" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { query } = require("./db");
      try {
        const result = await query(
          "SELECT id, telefono, tipo, mensaje, estado, error_interno, enviado_at FROM whatsapp_logs ORDER BY enviado_at DESC, id DESC LIMIT 50"
        );
        sendJson(res, 200, { logs: result.rows });
      } catch (err) {
        console.error("[whatsapp] Error getting logs:", err.message);
        sendError(res, 500, "Error al obtener historial de WhatsApp");
      }
      return;
    }
    if (pathname === "/api/whatsapp/test" && req.method === "POST") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const { phone, message } = await readJsonBody(req);
      if (!phone || !message) {
        sendError(res, 400, "Faltan los parámetros 'phone' o 'message'.");
        return;
      }
      const { enviarWhatsApp } = require("./whatsapp");
      const success = await enviarWhatsApp(phone, message, 'Prueba');
      sendJson(res, 200, { success });
      return;
    }
    if (pathname === "/api/whatsapp/desvincular" && req.method === "POST") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { desvincularWhatsApp } = require("./whatsapp");
      const result = await desvincularWhatsApp();
      sendJson(res, 200, result);
      return;
    }

    // ── Coordinadores (Fase 2) ──
    if (pathname === "/api/coordinadores" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { getAllCoordinadores } = require("./coordinadores");
      sendJson(res, 200, await getAllCoordinadores());
      return;
    }
    if (pathname === "/api/coordinadores" && req.method === "POST") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const body = await readJsonBody(req);
      const { createCoordinador } = require("./coordinadores");
      sendJson(res, 201, await createCoordinador(body));
      return;
    }
    if (pathname.match(/^\/api\/coordinadores\/(\d+)$/) && req.method === "PUT") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const id = Number(pathname.split("/")[3]);
      const { readJsonBody } = require("./http");
      const body = await readJsonBody(req);
      const { updateCoordinador } = require("./coordinadores");
      sendJson(res, 200, await updateCoordinador(id, body));
      return;
    }
    if (pathname.match(/^\/api\/coordinadores\/(\d+)$/) && req.method === "DELETE") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const id = Number(pathname.split("/")[3]);
      const { deleteCoordinador } = require("./coordinadores");
      sendJson(res, 200, await deleteCoordinador(id));
      return;
    }
    if (pathname === "/api/coordinadores/grupo-actual" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { calcularGrupoDeTurno, getCoordinadoresByGrupo } = require("./coordinadores");
      const grupo = await calcularGrupoDeTurno(new Date());
      const coordinadores = await getCoordinadoresByGrupo(grupo);
      sendJson(res, 200, { grupo, coordinadores });
      return;
    }
    if (pathname === "/api/coordinadores/config-rotacion" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { getConfigRotacion } = require("./coordinadores");
      sendJson(res, 200, await getConfigRotacion());
      return;
    }
    if (pathname === "/api/coordinadores/config-rotacion" && req.method === "PUT") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const body = await readJsonBody(req);
      const { updateConfigRotacion } = require("./coordinadores");
      sendJson(res, 200, await updateConfigRotacion(body));
      return;
    }

    // ── Encargados de Felicitación Interna (Fase 3) ──
    if (pathname === "/api/encargados-felicitacion/turno-actual" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { calcularEncargadoDeTurno } = require("./felicitacion");
      const encargado = await calcularEncargadoDeTurno(new Date());
      sendJson(res, 200, encargado || { message: "No hay encargados configurados" });
      return;
    }
    if (pathname === "/api/encargados-felicitacion/config-rotacion" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { getConfigRotacionFelicitacion } = require("./felicitacion");
      sendJson(res, 200, await getConfigRotacionFelicitacion());
      return;
    }
    if (pathname === "/api/encargados-felicitacion/config-rotacion" && req.method === "PUT") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const body = await readJsonBody(req);
      const { updateConfigRotacionFelicitacion } = require("./felicitacion");
      sendJson(res, 200, await updateConfigRotacionFelicitacion(body));
      return;
    }
    if (pathname === "/api/encargados-felicitacion" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { getAllEncargados } = require("./felicitacion");
      sendJson(res, 200, await getAllEncargados());
      return;
    }
    if (pathname === "/api/encargados-felicitacion" && req.method === "POST") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const body = await readJsonBody(req);
      const { createEncargado } = require("./felicitacion");
      sendJson(res, 201, await createEncargado(body));
      return;
    }
    if (pathname.match(/^\/api\/encargados-felicitacion\/(\d+)$/) && req.method === "PUT") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const id = Number(pathname.split("/")[3]);
      const { readJsonBody } = require("./http");
      const body = await readJsonBody(req);
      const { updateEncargado } = require("./felicitacion");
      sendJson(res, 200, await updateEncargado(id, body));
      return;
    }
    if (pathname.match(/^\/api\/encargados-felicitacion\/(\d+)$/) && req.method === "DELETE") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const id = Number(pathname.split("/")[3]);
      const { deleteEncargado } = require("./felicitacion");
      sendJson(res, 200, await deleteEncargado(id));
      return;
    }

    // ── Configuracion ──
    if (pathname === "/api/config/notificaciones" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      sendJson(res, 200, await getNotificationSettings());
      return;
    }
    if (pathname === "/api/config/notificaciones" && req.method === "PUT") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const payload = await readJsonBody(req);
      sendJson(res, 200, await updateNotificationSettings(payload));
      return;
    }
    if (pathname === "/api/config/catalogos" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      sendJson(res, 200, await getCatalogSettings());
      return;
    }
    if (pathname === "/api/config/catalogos" && req.method === "PUT") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const payload = await readJsonBody(req);
      sendJson(res, 200, await updateCatalogSettings(payload));
      return;
    }

    // WhatsApp Groups per classroom
    if (pathname === "/api/config/whatsapp-groups" && req.method === "GET") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      var catalogs = await getCatalogSettings();
      sendJson(res, 200, catalogs.whatsappGroups || {});
      return;
    }
    if (pathname === "/api/config/whatsapp-groups" && req.method === "PUT") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const payload = await readJsonBody(req);
      var aula = payload.aula;
      var groupId = payload.groupId;
      if (!aula) {
        sendJson(res, 400, { error: "Falta el aula" });
        return;
      }
      var result = await setWhatsAppGroupForAula(aula, groupId);
      sendJson(res, 200, result.whatsappGroups || {});
      return;
    }

    if (pathname === "/api/servicios" && req.method === "GET") {
      const auth = await authenticateRequest(req, res);
      if (!auth) return;
      await handleListServicios(req, res);
      return;
    }
    if (pathname === "/api/servicios" && req.method === "POST") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      await handleCreateServicio(req, res);
      return;
    }
    if (pathname.startsWith("/api/servicios/") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      await handleUpdateServicio(req, res);
      return;
    }

    // ── Inteligencia Artificial ──
    if (pathname === "/api/ia/prediccion-asistencia" && (req.method === "GET" || req.method === "POST")) {
      const auth = await requirePermission(req, res, "dashboard.view");
      if (!auth) return;
      await handlePrediccionAsistencia(req, res);
      return;
    }
    if (pathname === "/api/ia/resumen-servicio" && req.method === "POST") {
      const auth = await requirePermission(req, res, "attendance.manage");
      if (!auth) return;
      await handleResumenServicio(req, res);
      return;
    }
    if (pathname === "/api/ia/chat" && req.method === "POST") {
      const auth = await authenticateRequest(req, res);
      if (!auth) return;
      if (auth.user.role !== "admin" && auth.user.role !== "supervisor") {
        sendError(res, 403, "No tienes permiso para acceder al Asistente.");
        return;
      }
      await handleIaChat(req, res);
      return;
    }

    // ── Permisos ──
    if (pathname === "/api/permisos/roles" && req.method === "GET") {
      const auth = await authenticateRequest(req, res);
      if (!auth) return;
      const catalogs = await getCatalogSettings();
      sendJson(res, 200, await buildRolePermissions(catalogs.roles));
      return;
    }
    if (pathname.startsWith("/api/permisos/roles/") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "users.manage");
      if (!auth) return;
      const role = pathname.split("/")[4];
      const { readJsonBody } = require("./http");
      const { permissions } = await readJsonBody(req);
      const { updateRolePermissions } = require("./permissions");
      sendJson(res, 200, await updateRolePermissions(role, permissions));
      return;
    }

    // ── Notificaciones ──
    if (pathname === "/api/notificaciones/app" && req.method === "GET") {
      const auth = await requirePermission(req, res, "dashboard.view");
      if (!auth) return;
      const limit = Number(url.searchParams.get("limit") || 6);
      sendJson(res, 200, await listAppNotifications(limit));
      return;
    }

    // ── Cumpleanos ──
    if (pathname === "/api/cumpleanos/proximos" && req.method === "GET") {
      const auth = await requireAnyPermission(req, res, ["dashboard.view", "attendance.manage", "ninos.manage"]);
      if (!auth) return;
      const days = Number(url.searchParams.get("days") || 30);
      sendJson(res, 200, await listUpcomingBirthdays(days, auth.user));
      return;
    }
    if (pathname === "/api/cumpleanos/sync-calendar" && req.method === "POST") {
      const auth = await requirePermission(req, res, "settings.manage");
      if (!auth) return;
      sendJson(res, 200, await syncBirthdayCalendarEvents());
      return;
    }

    // ── Eventos ──
    if (pathname === "/api/eventos" && req.method === "GET") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleListEventos(req, res);
      return;
    }
    if (pathname === "/api/eventos" && req.method === "POST") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleCreateEvento(req, res);
      return;
    }
    if (pathname.startsWith("/api/eventos/") && pathname.endsWith("/dashboard") && req.method === "GET") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleGetEventoDashboard(req, res);
      return;
    }
    if (pathname.startsWith("/api/eventos/") && pathname.endsWith("/summary") && req.method === "GET") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleGetEventoSummary(req, res);
      return;
    }
    if (pathname.startsWith("/api/eventos/") && pathname.endsWith("/checkin") && req.method === "POST") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleEventoCheckin(req, res);
      return;
    }
    if (pathname.startsWith("/api/eventos/") && pathname.endsWith("/retiro") && req.method === "POST") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleEventoRetiro(req, res);
      return;
    }
    if (pathname.startsWith("/api/eventos/") && pathname.endsWith("/inscripciones") && req.method === "GET") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleListInscripciones(req, res);
      return;
    }
    if (pathname.startsWith("/api/eventos/") && req.method === "GET") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleGetEvento(req, res);
      return;
    }
    if (pathname.startsWith("/api/eventos/") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleUpdateEvento(req, res);
      return;
    }
    if (pathname.startsWith("/api/eventos/") && req.method === "DELETE") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleDeleteEvento(req, res);
      return;
    }

    if (pathname.match(/^\/api\/eventos\/\d+\/inscripciones\/\d+\/reenviar-qr$/) && req.method === "POST") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleReenviarQrInscripcion(req, res);
      return;
    }

    // ── Inscripciones ──
    if (pathname === "/api/inscripciones" && req.method === "POST") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleCreateInscripcion(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && pathname.endsWith("/pagos") && req.method === "GET") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleListInscripcionPagos(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && pathname.endsWith("/pagos") && req.method === "POST") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleCreateInscripcionPago(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && pathname.endsWith("/cancelar") && req.method === "POST") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleCancelInscripcion(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && pathname.endsWith("/autorizacion-fisica") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleUpdateAutorizacionFisica(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && pathname.endsWith("/autorizacion-digital") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleUpdateInscripcionDigital(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && pathname.endsWith("/payment") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleUpdateInscripcionPayment(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && pathname.endsWith("/asistencia") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleUpdateInscripcionAsistencia(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleUpdateInscripcion(req, res);
      return;
    }
    if (pathname.startsWith("/api/inscripciones/") && req.method === "DELETE") {
      const auth = await requirePermission(req, res, "eventos.manage");
      if (!auth) return;
      await handleDeleteInscripcion(req, res);
      return;
    }

    // ── Push Subscriptions ──
    if (pathname === "/api/push/vapid-public-key" && req.method === "GET") {
      const { VAPID_PUBLIC_KEY } = require("./config");
      sendJson(res, 200, { publicKey: VAPID_PUBLIC_KEY });
      return;
    }
    if (pathname === "/api/push/subscribe" && req.method === "POST") {
      const auth = await authenticateRequest(req, res);
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const { endpoint, keys, dispositivo_info } = await readJsonBody(req);
      if (!endpoint || !keys || !keys.p256dh || !keys.auth) {
        sendError(res, 400, "Faltan parámetros: endpoint, keys.p256dh, keys.auth");
        return;
      }
      const { subscribeUser } = require("./push");
      const result = await subscribeUser(auth.user.id, { endpoint, keys }, dispositivo_info);
      sendJson(res, 201, { id: result.id, message: "Suscripción guardada." });
      return;
    }
    if (pathname === "/api/push/unsubscribe" && req.method === "POST") {
      const auth = await authenticateRequest(req, res);
      if (!auth) return;
      const { readJsonBody } = require("./http");
      const { endpoint } = await readJsonBody(req);
      if (!endpoint) {
        sendError(res, 400, "Falta el parámetro endpoint");
        return;
      }
      const { unsubscribeUser } = require("./push");
      await unsubscribeUser(endpoint);
      sendJson(res, 200, { message: "Suscripción eliminada." });
      return;
    }

    // ── Chats ──
    if (pathname === "/api/chats/resolve-child" && req.method === "GET") {
      const auth = await requirePermission(req, res, "chats.view");
      if (!auth) return;
      await handleResolveChildChat(req, res, auth);
      return;
    }
    if (pathname === "/api/chats" && req.method === "GET") {
      const auth = await requirePermission(req, res, "chats.view");
      if (!auth) return;
      await handleListChats(req, res, auth);
      return;
    }
    if (pathname === "/api/chats/unread-count" && req.method === "GET") {
      const auth = await requirePermission(req, res, "chats.view");
      if (!auth) return;
      await handleGetUnreadCount(req, res, auth);
      return;
    }
    if (pathname === "/api/chats/mark-read" && req.method === "PUT") {
      const auth = await requirePermission(req, res, "chats.view");
      if (!auth) return;
      await handleMarkAllRead(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/chats/") && pathname.endsWith("/messages") && req.method === "GET") {
      const auth = await requirePermission(req, res, "chats.view");
      if (!auth) return;
      const chatId = pathname.split("/")[3];
      req.params = { chatId };
      await handleGetChatMessages(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/chats/") && pathname.endsWith("/messages") && req.method === "POST") {
      const auth = await requirePermission(req, res, "chats.send_message");
      if (!auth) return;
      const chatId = pathname.split("/")[3];
      req.params = { chatId };
      const { readJsonBody } = require("./http");
      req.body = await readJsonBody(req);
      await handleSaveMessage(req, res, auth);
      return;
    }
    if (pathname.startsWith("/api/chats/") && pathname.includes("/messages/") && pathname.endsWith("/read") && req.method === "PUT") {
      const auth = await requirePermission(req, res, "chats.view");
      if (!auth) return;
      const parts = pathname.split("/");
      req.params = { chatId: parts[3], msgId: parts[5] };
      await handleMarkMessageRead(req, res, auth);
      return;
    }
    if (pathname === "/api/chats/search" && req.method === "GET") {
      const auth = await requirePermission(req, res, "chats.view");
      if (!auth) return;
      await handleSearchMessages(req, res, auth);
      return;
    }

    // 404
    sendError(res, 404, "Ruta no encontrada", {
      operation: "routeMatch",
      resource: pathname,
    });
  } catch (error) {
    if (res.headersSent) return;
    if (error instanceof SyntaxError) {
      sendError(res, 400, "JSON invalido", {
        operation: "readJsonBody",
        resource: pathname,
      });
      return;
    }
    if (error.code === "23505") {
      sendError(res, 409, "Ya existe un registro con ese valor unico", {
        operation: "databaseWrite",
        resource: pathname,
        code: "23505",
      });
      return;
    }
    console.error("[ERROR]", error);
    if (!res.headersSent) {
      sendError(res, 500, "Error interno del servidor", {
        operation: "requestHandler",
        resource: pathname,
        code: error.code,
        detail: isProduction ? undefined : error.message,
      });
    }
  }
});

// ── Startup ───────────────────────────────────────────────

initializeDatabase()
  .then(() => {
    scheduleDailyBirthdayReminderRefresh();
    connectToWhatsApp().catch(err => {
      console.error("[startup] Error al iniciar WhatsApp:", err.message);
    });
    initializeWebSocket(server);
    server.listen(PORT, HOST, () => {
      console.log(`Backend corriendo en http://${HOST}:${PORT}`);
      console.log(`CORS orígenes permitidos: ${process.env.CORS_ORIGINS || "*"}`);
      console.log(`WebSocket disponible en ws://${HOST}:${PORT}/ws/walkie`);
    });
  })
  .catch((error) => {
    console.error("No se pudo inicializar PostgreSQL:", error.message);
    process.exit(1);
  });
