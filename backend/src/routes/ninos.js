const {
  listNinos,
  getNinoById,
  createNino,
  updateNino,
  deleteNino,
  findNinoByNombre,
} = require("../db");
const { readJsonBody, sendJson, sendError, parseId } = require("../http");
const { validateRequired, validateEnum, validateDate } = require("../middleware/validator");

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
    estado: url.searchParams.get("estado") || undefined,
    turno: normalizeTurno(url.searchParams.get("turno")) || undefined,
    grupo_trabajo: normalizeTurno(url.searchParams.get("grupo_trabajo")) || undefined,
    servicioId: url.searchParams.get("servicioId") || undefined,
    grupo: url.searchParams.get("grupo") || undefined,
    search: url.searchParams.get("search") || undefined,
    page: url.searchParams.get("page") || undefined,
    limit: url.searchParams.get("limit") || undefined,
  };
}

async function handleList(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  sendJson(res, 200, await listNinos(buildFilters(url)));
}

async function handleGet(req, res) {
  const id = parseId(req.url);
  if (!id) {
    sendError(res, 400, "Id invalido", { operation: "handleGetNino", resource: "/api/ninos/:id", parameter: "id", value: req.url });
    return;
  }
  const n = await getNinoById(id);
  if (!n) {
    sendError(res, 404, "Nino no encontrado", { operation: "handleGetNino", resource: "/api/ninos/:id", parameter: "id", value: id });
    return;
  }
  sendJson(res, 200, n);
}

async function handleCreate(req, res) {
  const payload = await readJsonBody(req);
  payload.turno = normalizeTurno(payload.turno) || "grupo-a";
  const required = validateRequired(payload, ["nombre", "grupo", "servicioId"]);
  if (!required.valid) {
    sendError(res, 400, required.error, { operation: "handleCreateNino", resource: "/api/ninos", fields: required.fields });
    return;
  }
  if (payload.fechaNacimiento && !validateDate(payload.fechaNacimiento)) {
    sendError(res, 400, "Fecha de nacimiento invalida (YYYY-MM-DD)", {
      operation: "handleCreateNino",
      resource: "/api/ninos",
      field: "fechaNacimiento",
      value: payload.fechaNacimiento,
    });
    return;
  }
  if (payload.estado && !validateEnum(payload.estado, ["activo", "inactivo"])) {
    sendError(res, 400, "Estado debe ser 'activo' o 'inactivo'", {
      operation: "handleCreateNino",
      resource: "/api/ninos",
      field: "estado",
      value: payload.estado,
    });
    return;
  }
  const created = await createNino(payload);
  sendJson(res, 201, created);
  const { enviarInvitacionSiCorresponde } = require("./invitacionWhatsApp");
  enviarInvitacionSiCorresponde(created);
}

async function handleUpdate(req, res) {
  const id = parseId(req.url);
  if (!id) {
    sendError(res, 400, "Id invalido", { operation: "handleUpdateNino", resource: "/api/ninos/:id", parameter: "id", value: req.url });
    return;
  }
  const n = await getNinoById(id);
  if (!n) {
    sendError(res, 404, "Nino no encontrado", { operation: "handleUpdateNino", resource: "/api/ninos/:id", parameter: "id", value: id });
    return;
  }

  const payload = await readJsonBody(req);
  payload.turno = normalizeTurno(payload.turno) || n.turno || "grupo-a";
  const required = validateRequired(payload, ["nombre", "grupo", "servicioId"]);
  if (!required.valid) {
    sendError(res, 400, required.error, {
      operation: "handleUpdateNino",
      resource: "/api/ninos/:id",
      parameter: "id",
      value: id,
      fields: required.fields,
    });
    return;
  }
  if (payload.fechaNacimiento && !validateDate(payload.fechaNacimiento)) {
    sendError(res, 400, "Fecha de nacimiento invalida (YYYY-MM-DD)", {
      operation: "handleUpdateNino",
      resource: "/api/ninos/:id",
      parameter: "id",
      value: id,
      field: "fechaNacimiento",
      value: payload.fechaNacimiento,
    });
    return;
  }

  // Recalculate birthday notifications if estado changed
  if (payload.estado && n.estado !== payload.estado) {
    const { recalculateAppBirthdayNotifications } = require("../reminders");
    recalculateAppBirthdayNotifications().catch(() => {});
  }

  const updated = await updateNino(id, payload);
  sendJson(res, 200, updated);

  // If responsible phone changed, try to send WhatsApp group invitation to new number
  const oldPhone = n.telefonoResponsable;
  const newPhone = updated.telefonoResponsable;
  if (oldPhone !== newPhone && newPhone) {
    const { enviarInvitacionSiCorresponde } = require("./invitacionWhatsApp");
    enviarInvitacionSiCorresponde(updated);
  }
}

async function handleDelete(req, res) {
  const id = parseId(req.url);
  if (!id) {
    sendError(res, 400, "Id invalido", { operation: "handleDeleteNino", resource: "/api/ninos/:id", parameter: "id", value: req.url });
    return;
  }
  const deleted = await deleteNino(id);
  if (!deleted) {
    sendError(res, 404, "Nino no encontrado", { operation: "handleDeleteNino", resource: "/api/ninos/:id", parameter: "id", value: id });
    return;
  }
  sendJson(res, 200, { message: "Nino eliminado" });
}

async function handleSearch(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const nombre = url.searchParams.get("nombre");
  if (!nombre) {
    sendJson(res, 200, null);
    return;
  }
  const result = await findNinoByNombre(nombre);
  sendJson(res, 200, result);
}

module.exports = { handleList, handleGet, handleCreate, handleUpdate, handleDelete, handleSearch };
