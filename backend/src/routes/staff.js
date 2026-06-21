const {
  listStaff,
  getStaffById,
  createStaff,
  updateStaff,
  deleteStaff,
} = require("../db");
const { readJsonBody, sendJson, sendError, parseId } = require("../http");
const { validateRequired, validateEnum } = require("../middleware/validator");

function normalizeGrupo(grupo) {
  if (!grupo) return null;
  const value = String(grupo).toLowerCase().trim();
  if (["grupo-a", "grupo-b", "grupo-c", "grupo-d"].includes(value)) {
    return value;
  }
  return null;
}

function buildFilters(url) {
  return {
    estado: url.searchParams.get("estado") || undefined,
    grupo: normalizeGrupo(url.searchParams.get("grupo")) || undefined,
    search: url.searchParams.get("search") || undefined,
    page: url.searchParams.get("page") || undefined,
    limit: url.searchParams.get("limit") || undefined,
  };
}

async function handleList(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  sendJson(res, 200, await listStaff(buildFilters(url)));
}

async function handleGet(req, res) {
  const id = parseId(req.url);
  if (!id) {
    sendError(res, 400, "Id invalido", { operation: "handleGetStaff", resource: "/api/staff/:id", parameter: "id", value: req.url });
    return;
  }
  const member = await getStaffById(id);
  if (!member) {
    sendError(res, 404, "Staff no encontrado", { operation: "handleGetStaff", resource: "/api/staff/:id", parameter: "id", value: id });
    return;
  }
  sendJson(res, 200, member);
}

async function handleCreate(req, res) {
  const payload = await readJsonBody(req);
  payload.grupo = normalizeGrupo(payload.grupo);
  const required = validateRequired(payload, ["nombre", "cargo"]);
  if (!required.valid) {
    sendError(res, 400, required.error, { operation: "handleCreateStaff", resource: "/api/staff", fields: required.fields });
    return;
  }
  if (payload.estado && !validateEnum(payload.estado, ["activo", "inactivo"])) {
    sendError(res, 400, "Estado debe ser 'activo' o 'inactivo'", {
      operation: "handleCreateStaff",
      resource: "/api/staff",
      field: "estado",
      value: payload.estado,
    });
    return;
  }
  sendJson(res, 201, await createStaff(payload));
}

async function handleUpdate(req, res) {
  const id = parseId(req.url);
  if (!id) {
    sendError(res, 400, "Id invalido", { operation: "handleUpdateStaff", resource: "/api/staff/:id", parameter: "id", value: req.url });
    return;
  }
  const member = await getStaffById(id);
  if (!member) {
    sendError(res, 404, "Staff no encontrado", { operation: "handleUpdateStaff", resource: "/api/staff/:id", parameter: "id", value: id });
    return;
  }

  const payload = await readJsonBody(req);
  payload.grupo = normalizeGrupo(payload.grupo);
  const required = validateRequired(payload, ["nombre", "cargo"]);
  if (!required.valid) {
    sendError(res, 400, required.error, {
      operation: "handleUpdateStaff",
      resource: "/api/staff/:id",
      parameter: "id",
      value: id,
      fields: required.fields,
    });
    return;
  }
  if (payload.estado && !validateEnum(payload.estado, ["activo", "inactivo"])) {
    sendError(res, 400, "Estado debe ser 'activo' o 'inactivo'", {
      operation: "handleUpdateStaff",
      resource: "/api/staff/:id",
      parameter: "id",
      value: id,
      field: "estado",
      value: payload.estado,
    });
    return;
  }

  sendJson(res, 200, await updateStaff(id, payload));
}

async function handleDelete(req, res) {
  const id = parseId(req.url);
  if (!id) {
    sendError(res, 400, "Id invalido", { operation: "handleDeleteStaff", resource: "/api/staff/:id", parameter: "id", value: req.url });
    return;
  }
  const deleted = await deleteStaff(id);
  if (!deleted) {
    sendError(res, 404, "Staff no encontrado", { operation: "handleDeleteStaff", resource: "/api/staff/:id", parameter: "id", value: id });
    return;
  }
  sendJson(res, 200, { message: "Staff eliminado" });
}

module.exports = { handleList, handleGet, handleCreate, handleUpdate, handleDelete };
