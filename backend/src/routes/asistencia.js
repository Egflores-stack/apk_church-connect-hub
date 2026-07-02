const {
  listAttendances,
  listTeacherAttendances,
  upsertAttendance,
  upsertTeacherAttendance,
  closeAttendance,
  reopenAttendance,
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
    sendJson(res, 200, await upsertAttendance({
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
    }));
  } catch (error) {
    sendError(res, 403, error.message);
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
    sendJson(res, 200, await upsertTeacherAttendance({
      fecha: payload.fecha,
      turno: payload.turno,
      grupoTrabajo: payload.grupoTrabajo || payload.turno,
      servicioId: Number(payload.servicioId),
      maestroId: Number(payload.maestroId),
      presente: Boolean(payload.presente),
      justificacion: Boolean(payload.presente) ? null : normalizeJustificacion(payload.justificacion),
      registradoPor: auth.user.email,
    }));
  } catch (error) {
    sendError(res, 403, error.message);
  }
}

async function handleCloseAttendance(req, res, auth) {
  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["fecha", "servicioId"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }

  sendJson(res, 200, await closeAttendance(payload.fecha, payload.servicioId, auth.user.email, payload.grupo));
}

async function handleReopenAttendance(req, res, auth) {
  if (auth.user.role !== "admin" && auth.user.role !== "supervisor") {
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

module.exports = {
  handleListAttendances,
  handleSaveAttendance,
  handleListTeacherAttendances,
  handleSaveTeacherAttendance,
  handleCloseAttendance,
  handleReopenAttendance,
};
