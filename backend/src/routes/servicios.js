const {
  listServicios,
  getServicioById,
  createServicio,
  updateServicio,
} = require("../db");
const { readJsonBody, sendJson, sendError, parseId } = require("../http");
const { validateRequired, validateEnum, validateDate } = require("../middleware/validator");

const diasSemana = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

function normalizePayload(payload) {
  return {
    nombre: String(payload.nombre || "").trim(),
    diaSemana: String(payload.diaSemana || payload.dia_semana || "").trim().toLowerCase(),
    hora: String(payload.hora || "").trim(),
    tipo: String(payload.tipo || "regular").trim().toLowerCase(),
    fechaEspecial: payload.fechaEspecial || payload.fecha_especial || null,
    duracionMinutos: Number(payload.duracionMinutos || payload.duracion_minutos) || 90,
    cierreAutomatico: payload.cierreAutomatico !== undefined ? !!payload.cierreAutomatico : (payload.cierre_automatico !== undefined ? !!payload.cierre_automatico : undefined),
    estado: String(payload.estado || "activo").trim().toLowerCase(),
  };
}

function validateServicioPayload(payload, res, operation) {
  const required = validateRequired(payload, ["nombre", "diaSemana", "hora", "tipo"]);
  if (!required.valid) {
    sendError(res, 400, required.error, { operation, resource: "/api/servicios", fields: required.fields });
    return false;
  }

  if (!validateEnum(payload.diaSemana, diasSemana)) {
    sendError(res, 400, "Dia de semana invalido", { operation, resource: "/api/servicios", field: "diaSemana" });
    return false;
  }

  if (!/^\d{2}:\d{2}$/.test(payload.hora)) {
    sendError(res, 400, "Hora invalida (HH:mm)", { operation, resource: "/api/servicios", field: "hora" });
    return false;
  }

  if (!validateEnum(payload.tipo, ["regular", "especial"])) {
    sendError(res, 400, "Tipo debe ser regular o especial", { operation, resource: "/api/servicios", field: "tipo" });
    return false;
  }

  if (payload.tipo === "especial" && (!payload.fechaEspecial || !validateDate(payload.fechaEspecial))) {
    sendError(res, 400, "Los servicios especiales requieren fecha especial valida (YYYY-MM-DD)", {
      operation,
      resource: "/api/servicios",
      field: "fechaEspecial",
    });
    return false;
  }

  if (!validateEnum(payload.estado, ["activo", "inactivo"])) {
    sendError(res, 400, "Estado debe ser activo o inactivo", { operation, resource: "/api/servicios", field: "estado" });
    return false;
  }

  return true;
}

async function handleList(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  sendJson(res, 200, await listServicios({
    estado: url.searchParams.get("estado") || undefined,
  }));
}

async function handleCreate(req, res) {
  const payload = normalizePayload(await readJsonBody(req));
  if (!validateServicioPayload(payload, res, "handleCreateServicio")) return;
  sendJson(res, 201, await createServicio(payload));
}

async function handleUpdate(req, res) {
  const id = parseId(req.url);
  if (!id) {
    sendError(res, 400, "Id invalido", { operation: "handleUpdateServicio", resource: "/api/servicios/:id" });
    return;
  }

  const current = await getServicioById(id);
  if (!current) {
    sendError(res, 404, "Servicio no encontrado", { operation: "handleUpdateServicio", resource: "/api/servicios/:id", value: id });
    return;
  }

  const payload = normalizePayload(await readJsonBody(req));
  if (!validateServicioPayload(payload, res, "handleUpdateServicio")) return;
  sendJson(res, 200, await updateServicio(id, payload));
}

module.exports = { handleList, handleCreate, handleUpdate };
