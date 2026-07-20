const {
  listAttendances,
  listTeacherAttendances,
  upsertAttendance,
  upsertTeacherAttendance,
  closeAttendance,
  reopenAttendance,
  getAulasStatus,
  createReopenRequest,
  getReopenRequests,
  resolveReopenRequest,
  isServiceExpired,
} = require("../db");
const { readJsonBody, sendJson, sendError } = require("../http");
const { validateRequired, validateDate, validateEnum } = require("../middleware/validator");

function normalizeTurno(turno) {
  if (!turno) return null;
  const t = String(turno).toLowerCase().trim();
  if (["manana", "tarde", "grupo-a", "grupo-b", "grupo-c", "grupo-d"].includes(t)) {
    return t;
  }
  return null;
}

function buildFilters(url) {
  return {
    fecha: url.searchParams.get("fecha") || undefined,
    turno: normalizeTurno(url.searchParams.get("turno")) || undefined,
    grupo_trabajo: normalizeTurno(url.searchParams.get("grupo_trabajo")) || undefined,
    servicioId: url.searchParams.get("servicioId") || undefined,
    grupo: url.searchParams.get("grupo") || undefined,
  };
}

function normalizeJustificacion(value) {
  const text = String(value || "").trim();
  return text ? text.slice(0, 200) : null;
}

async function handleListAttendances(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  sendJson(res, 200, await listAttendances(buildFilters(url)));
}

async function handleSaveAttendance(req, res, auth) {
  const payload = await readJsonBody(req);
  payload.turno = normalizeTurno(payload.turno);
  const required = validateRequired(payload, ["fecha", "turno", "servicioId", "ninoId", "registradoPor"]);
  if (!required.valid) {
    sendError(res, 400, required.error, {
      operation: "handleSaveAttendance",
      resource: "/api/asistencias",
      fields: required.fields,
    });
    return;
  }
  if (!validateDate(payload.fecha)) {
    sendError(res, 400, "Fecha invalida (YYYY-MM-DD)", {
      operation: "handleSaveAttendance",
      resource: "/api/asistencias",
      field: "fecha",
      value: payload.fecha,
    });
    return;
  }

  try {
    const result = await upsertAttendance({
      fecha: payload.fecha,
      turno: payload.turno,
      grupoTrabajo: payload.grupoTrabajo || payload.turno,
      servicioId: Number(payload.servicioId),
      ninoId: Number(payload.ninoId),
      maestroId: payload.maestroId ? Number(payload.maestroId) : null,
      presente: Boolean(payload.presente),
      maestroPresente: Boolean(payload.maestroPresente),
      justificacion: normalizeJustificacion(payload.justificacion),
      registradoPor: auth.user.email,
    });
    sendJson(res, 200, result);
  } catch (error) {
    console.error("[handleSaveAttendance]", error);
    const isBusinessError = error.message.includes("expirado") || error.message.includes("cerrada");
    sendError(res, isBusinessError ? 403 : 500, error.message, {
      operation: "handleSaveAttendance",
      code: error.code,
    });
  }
}

async function handleListTeacherAttendances(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    sendJson(res, 200, await listTeacherAttendances(buildFilters(url)));
  } catch (error) {
    console.error("Error in handleListTeacherAttendances:", error);
    sendError(res, 500, "Error interno del servidor al listar asistencias de maestros");
  }
}

async function handleSaveTeacherAttendance(req, res, auth) {
  const payload = await readJsonBody(req);
  payload.turno = normalizeTurno(payload.turno);
  const required = validateRequired(payload, ["fecha", "turno", "servicioId", "maestroId", "registradoPor"]);
  if (!required.valid) {
    sendError(res, 400, required.error, {
      operation: "handleSaveTeacherAttendance",
      resource: "/api/asistencias-maestros",
      fields: required.fields,
    });
    return;
  }
  if (!validateDate(payload.fecha)) {
    sendError(res, 400, "Fecha invalida (YYYY-MM-DD)", {
      operation: "handleSaveTeacherAttendance",
      resource: "/api/asistencias-maestros",
      field: "fecha",
      value: payload.fecha,
    });
    return;
  }

  try {
    const result = await upsertTeacherAttendance({
      fecha: payload.fecha,
      turno: payload.turno,
      grupoTrabajo: payload.grupoTrabajo || payload.turno,
      servicioId: Number(payload.servicioId),
      maestroId: Number(payload.maestroId),
      presente: Boolean(payload.presente),
      justificacion: Boolean(payload.presente) ? null : normalizeJustificacion(payload.justificacion),
      registradoPor: auth.user.email,
    });
    sendJson(res, 200, result);
  } catch (error) {
    console.error("[handleSaveTeacherAttendance]", error);
    const isBusinessError = error.message.includes("expirado") || error.message.includes("cerrada");
    sendError(res, isBusinessError ? 403 : 500, error.message, {
      operation: "handleSaveTeacherAttendance",
      code: error.code,
    });
  }
}

async function handleCloseAttendance(req, res, auth) {
  try {
    const payload = await readJsonBody(req);
    const required = validateRequired(payload, ["fecha", "servicioId"]);
    if (!required.valid) {
      sendError(res, 400, required.error);
      return;
    }

    const role = String(auth.user.role || "").trim().toLowerCase();

    const expired = await isServiceExpired(payload.fecha, Number(payload.servicioId));
    if (!expired && !payload.force && role !== "admin") {
      sendError(res, 400, "El turno sigue activo. El cierre manual solo se permite una vez finalizado el horario del turno (o usa el parametro force).", {
        code: "SHIFT_ACTIVE",
        detail: "No se puede cerrar manualmente un turno que todavia esta en curso segun su horario definido."
      });
      return;
    }
    let targetGrupo = payload.grupo;

    if (role !== "admin" && role !== "supervisor") {
      if (!targetGrupo) {
        sendError(res, 403, "Solo administradores pueden hacer un cierre general.");
        return;
      }
    }

    sendJson(res, 200, await closeAttendance(payload.fecha, payload.servicioId, auth.user.nombre || auth.user.email, targetGrupo));
  } catch (error) {
    console.error("[handleCloseAttendance]", error);
    sendError(res, 500, "Error interno al cerrar la asistencia", {
      operation: "handleCloseAttendance",
      code: error.code,
      detail: error.message
    });
  }
}

async function handleReopenAttendance(req, res, auth) {
  const role = String(auth.user.role || "").trim().toLowerCase();
  if (role !== "admin" && role !== "supervisor") {
    sendError(res, 403, "Solo administradores pueden reabrir la asistencia.");
    return;
  }

  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["fecha", "servicioId"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }

  sendJson(res, 200, await reopenAttendance(payload.fecha, payload.servicioId, payload.grupo));
}

async function handleGetAulasStatus(req, res, auth) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const fecha = url.searchParams.get("fecha");
  const servicioId = url.searchParams.get("servicioId");

  if (!fecha || !servicioId) {
    sendError(res, 400, "Faltan parametros fecha o servicioId.");
    return;
  }

  sendJson(res, 200, await getAulasStatus(fecha, Number(servicioId)));
}

async function handleCreateReopenRequest(req, res, auth) {
  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["fecha", "servicioId", "grupo"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }

  sendJson(res, 200, await createReopenRequest(payload.fecha, Number(payload.servicioId), payload.grupo, auth.user.nombre || auth.user.email));
}

async function handleGetReopenRequests(req, res, auth) {
  const role = String(auth.user.role || "").trim().toLowerCase();
  if (role !== "admin" && role !== "supervisor") {
    sendError(res, 403, "Solo administradores pueden ver las solicitudes de reapertura.");
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const fecha = url.searchParams.get("fecha");
  const servicioId = url.searchParams.get("servicioId");

  sendJson(res, 200, await getReopenRequests(fecha, servicioId ? Number(servicioId) : null));
}

async function handleResolveReopenRequest(req, res, auth) {
  const role = String(auth.user.role || "").trim().toLowerCase();
  if (role !== "admin" && role !== "supervisor") {
    sendError(res, 403, "Solo administradores pueden resolver solicitudes de reapertura.");
    return;
  }

  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["id", "estado"]); // estado: 'aprobada' | 'rechazada'
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }

  const request = await resolveReopenRequest(payload.id, payload.estado);
  if (payload.estado === 'aprobada' && request) {
    // Si se aprueba, reabrir automaticamente el aula
    await reopenAttendance(request.fecha, request.servicio_id, request.grupo);
  }

  sendJson(res, 200, request);
}

module.exports = {
  handleListAttendances,
  handleSaveAttendance,
  handleListTeacherAttendances,
  handleSaveTeacherAttendance,
  handleCloseAttendance,
  handleReopenAttendance,
  handleGetAulasStatus,
  handleCreateReopenRequest,
  handleGetReopenRequests,
  handleResolveReopenRequest,
};
