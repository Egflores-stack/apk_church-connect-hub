const {
  listEventos,
  getEventoById,
  createEvento,
  updateEvento,
  deleteEvento,
  listInscripciones,
  createInscripcion,
  updateInscripcion,
  updateInscripcionPayment,
  updateInscripcionAsistencia,
  updateInscripcionRetiro,
  deleteInscripcion,
  getEventoSummary,
  getEventoDashboard,
  listInscripcionPagos,
  createInscripcionPago,
  cancelInscripcion,
  updateAutorizacionFisica,
  updateInscripcionDigital,
  partialUpdateNino,
} = require("../db");
const { readJsonBody, sendJson, sendError, parseId: originalParseId } = require("../http");
const { validateRequired } = require("../middleware/validator");
const { notifyEventRegistration, notifyEventPayment } = require("../wasender");

function parseId(urlStr) {
  try {
    const url = new URL(urlStr, "http://localhost");
    const segments = url.pathname.split("/").filter(Boolean);
    
    const eventosIdx = segments.indexOf("eventos");
    if (eventosIdx !== -1 && segments[eventosIdx + 1]) {
      const id = Number(segments[eventosIdx + 1]);
      if (Number.isInteger(id)) return id;
    }
    
    const inscripcionesIdx = segments.indexOf("inscripciones");
    if (inscripcionesIdx !== -1 && segments[inscripcionesIdx + 1]) {
      const id = Number(segments[inscripcionesIdx + 1]);
      if (Number.isInteger(id)) return id;
    }
  } catch (e) {
    console.error("[eventos] parseId error parsing url:", urlStr, e);
  }
  return originalParseId(urlStr);
}

async function handleListEventos(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const filters = {
    estado: url.searchParams.get("estado") || undefined,
    search: url.searchParams.get("search") || undefined,
  };
  sendJson(res, 200, await listEventos(filters));
}

async function handleGetEvento(req, res) {
  const id = parseId(req.url);
  const e = await getEventoById(id);
  if (!e) {
    sendError(res, 404, "Evento no encontrado");
    return;
  }
  sendJson(res, 200, e);
}

async function handleCreateEvento(req, res) {
  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["nombre", "fecha"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }
  sendJson(res, 201, await createEvento(payload));
}

async function handleUpdateEvento(req, res) {
  const id = parseId(req.url);
  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["nombre", "fecha"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }
  const updated = await updateEvento(id, payload);
  if (!updated) {
    sendError(res, 404, "Evento no encontrado");
    return;
  }
  sendJson(res, 200, updated);
}

async function handleDeleteEvento(req, res) {
  const id = parseId(req.url);
  const deleted = await deleteEvento(id);
  if (!deleted) {
    sendError(res, 404, "Evento no encontrado");
    return;
  }
  sendJson(res, 200, { message: "Evento eliminado" });
}

async function handleListInscripciones(req, res) {
  const eventoId = parseId(req.url);
  const url = new URL(req.url, `http://${req.headers.host}`);
  const filters = {
    search: url.searchParams.get("search") || undefined,
    estadoPago: url.searchParams.get("estadoPago") || undefined,
  };
  sendJson(res, 200, await listInscripciones(eventoId, filters));
}

async function handleCreateInscripcion(req, res) {
  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["eventoId", "nombreNino"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }
  const inscripcion = await createInscripcion(payload);

  try {
    // If the child exists and profile updates were provided, update the permanent record
    if (payload.ninoId && payload.updateNinoProfile) {
      try {
        await partialUpdateNino(payload.ninoId, payload.updateNinoProfile);
      } catch (err) {
        console.error("[eventos] Error updating nino profile:", err);
      }
    }

    // Try to send WhatsApp notification (text + QR image)
    const evento = await getEventoById(payload.eventoId);
    if (evento && inscripcion.telefonoResponsable) {
      notifyEventRegistration(inscripcion, evento).catch(err => {
        console.error("[eventos] Error sending registration notification:", err);
      });
    }

    // If child doesn't exist in DB, also send WhatsApp group invitation link to the parent
    if (!payload.ninoId && inscripcion.telefonoResponsable && inscripcion.grupo) {
      const { enviarInvitacionSiCorresponde } = require("./invitacionWhatsApp");
      enviarInvitacionSiCorresponde({
        id: null,
        nombre: inscripcion.nombreNino,
        grupo: inscripcion.grupo,
        telefonoResponsable: inscripcion.telefonoResponsable,
      }).catch(err => {
        console.error("[eventos] Error sending group invitation:", err);
      });
    }
  } catch (error) {
    console.error("[eventos] Error en post-inscripcion (notificacion/invitacion):", error);
  }

  if (!res.headersSent) {
    sendJson(res, 201, inscripcion);
  }
}

async function handleUpdateInscripcion(req, res) {
  const id = parseId(req.url);
  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["nombreNino"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }
  const updated = await updateInscripcion(id, payload);

  if (!updated) {
    sendError(res, 404, "Inscripcion no encontrada");
    return;
  }

  try {
    if (payload.ninoId && payload.updateNinoProfile) {
      try {
        await partialUpdateNino(payload.ninoId, payload.updateNinoProfile);
      } catch (err) {
        console.error("[eventos] Error updating nino profile on edit:", err);
      }
    }
  } catch (error) {
    console.error("[eventos] Error en post-edicion de inscripcion:", error);
  }

  if (!res.headersSent) {
    sendJson(res, 200, updated);
  }
}

async function handleUpdateInscripcionPayment(req, res) {
  const id = parseId(req.url);
  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["estadoPago", "montoPagado"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }
  const updated = await updateInscripcionPayment(id, payload);
  if (!updated) {
    sendError(res, 404, "Inscripcion no encontrada");
    return;
  }
  if (updated.telefonoResponsable) {
    const evento = await getEventoById(updated.eventoId);
    if (evento) {
      notifyEventPayment(updated, evento).catch(err => {
        console.error("[eventos] Error sending payment notification:", err);
      });
    }
  }
  sendJson(res, 200, updated);
}

async function handleUpdateInscripcionAsistencia(req, res) {
  const id = parseId(req.url);
  const { asistio } = await readJsonBody(req);
  const updated = await updateInscripcionAsistencia(id, asistio);
  if (!updated) {
    sendError(res, 404, "Inscripcion no encontrada");
    return;
  }
  sendJson(res, 200, updated);
}

async function handleDeleteInscripcion(req, res) {
  const id = parseId(req.url);
  const deleted = await deleteInscripcion(id);
  if (!deleted) {
    sendError(res, 404, "Inscripcion no encontrada");
    return;
  }
  sendJson(res, 200, { message: "Inscripcion eliminada" });
}

async function handleGetEventoSummary(req, res) {
  const id = parseId(req.url);
  sendJson(res, 200, await getEventoSummary(id));
}

async function handleGetEventoDashboard(req, res) {
  const id = parseId(req.url);
  sendJson(res, 200, await getEventoDashboard(id));
}

async function handleListInscripcionPagos(req, res) {
  const id = parseId(req.url);
  sendJson(res, 200, await listInscripcionPagos(id));
}

async function handleCreateInscripcionPago(req, res) {
  const id = parseId(req.url);
  const payload = await readJsonBody(req);
  const required = validateRequired(payload, ["monto", "tipo"]);
  if (!required.valid) {
    sendError(res, 400, required.error);
    return;
  }
  const result = await createInscripcionPago(id, payload);
  if (result.inscripcion && result.inscripcion.telefonoResponsable) {
    const evento = await getEventoById(result.inscripcion.eventoId);
    if (evento) {
      notifyEventPayment(result.inscripcion, evento).catch(err => {
        console.error("[eventos] Error sending payment notification:", err);
      });
    }
  }
  sendJson(res, 201, result);
}

async function handleCancelInscripcion(req, res) {
  const id = parseId(req.url);
  const payload = await readJsonBody(req);
  // payload can contain: refundAmount, nota, registradoPor
  const refundAmount = Number(payload.refundAmount || 0);
  const updated = await cancelInscripcion(id, refundAmount, payload.nota, payload.registradoPor);
  if (!updated) {
    sendError(res, 404, "Inscripción no encontrada");
    return;
  }
  sendJson(res, 200, updated);
}

async function handleUpdateAutorizacionFisica(req, res) {
  const id = parseId(req.url);
  const { autorizacionFisica } = await readJsonBody(req);
  const updated = await updateAutorizacionFisica(id, autorizacionFisica);
  if (!updated) {
    sendError(res, 404, "Inscripción no encontrada");
    return;
  }
  sendJson(res, 200, updated);
}

async function handleUpdateInscripcionDigital(req, res) {
  const id = parseId(req.url);
  const payload = await readJsonBody(req);
  // payload: { autorizacionFirmada, firmaImagen, firmaFecha }
  const updated = await updateInscripcionDigital(id, payload);
  if (!updated) {
    sendError(res, 404, "Inscripción no encontrada");
    return;
  }
  sendJson(res, 200, updated);
}

async function handleEventoCheckin(req, res) {
  const eventoId = parseId(req.url);
  const payload = await readJsonBody(req);
  const { qrData } = payload;

  if (!qrData) {
    sendError(res, 400, "Falta el dato qrData del código QR escaneado.");
    return;
  }

  const { parseQrPayload, verifyToken } = require("../qr");
  const { getInscripcionById, updateInscripcionAsistencia } = require("../db");

  const parsed = parseQrPayload(qrData);
  if (!parsed) {
    sendError(res, 400, "Código QR inválido o no reconocido.");
    return;
  }

  if (parsed.eventoId !== eventoId) {
    sendError(res, 400, "Este código QR no corresponde a este evento.");
    return;
  }

  const inscripcion = await getInscripcionById(parsed.inscripcionId);
  if (!inscripcion) {
    sendError(res, 404, "Inscripción no encontrada.");
    return;
  }

  if (!verifyToken(parsed.token, inscripcion.qrToken)) {
    sendError(res, 400, "Código QR inválido o alterado.");
    return;
  }

  if (inscripcion.asistio) {
    sendJson(res, 200, {
      alreadyCheckedIn: true,
      message: `Este niño ya fue registrado como presente.`,
      inscripcion,
    });
    return;
  }

  const updated = await updateInscripcionAsistencia(parsed.inscripcionId, true);
  if (!updated) {
    sendError(res, 500, "Error al marcar asistencia.");
    return;
  }

  sendJson(res, 200, {
    alreadyCheckedIn: false,
    message: `✅ ${updated.nombreNino} marcado como presente.`,
    inscripcion: updated,
  });
}

async function handleEventoRetiro(req, res) {
  const eventoId = parseId(req.url);
  const payload = await readJsonBody(req);
  const { qrData } = payload;

  if (!qrData) {
    sendError(res, 400, "Falta el dato qrData del código QR escaneado.");
    return;
  }

  const { parseQrPayload, verifyToken } = require("../qr");
  const { getInscripcionById } = require("../db");

  const parsed = parseQrPayload(qrData);
  if (!parsed) {
    sendError(res, 400, "Código QR inválido o no reconocido.");
    return;
  }

  if (parsed.eventoId !== eventoId) {
    sendError(res, 400, "Este código QR no corresponde a este evento.");
    return;
  }

  const inscripcion = await getInscripcionById(parsed.inscripcionId);
  if (!inscripcion) {
    sendError(res, 404, "Inscripción no encontrada.");
    return;
  }

  if (!verifyToken(parsed.token, inscripcion.qrToken)) {
    sendError(res, 400, "Código QR inválido o alterado.");
    return;
  }

  const result = await updateInscripcionRetiro(parsed.inscripcionId);

  if (result.error) {
    sendError(res, 400, result.error);
    return;
  }

  if (result.alreadyRetirado) {
    sendJson(res, 200, {
      alreadyRetirado: true,
      message: result.message,
      inscripcion: result.inscripcion,
    });
    return;
  }

  sendJson(res, 200, {
    alreadyRetirado: false,
    message: `✅ ${result.inscripcion.nombreNino} marcado como retirado.`,
    inscripcion: result.inscripcion,
  });
}

async function handleReenviarQrInscripcion(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const segments = url.pathname.split("/").filter(Boolean);
  const eventosIdx = segments.indexOf("eventos");
  const inscripcionesIdx = segments.indexOf("inscripciones");

  if (eventosIdx === -1 || inscripcionesIdx === -1) {
    sendError(res, 400, "URL inválida");
    return;
  }

  const eventoId = Number(segments[eventosIdx + 1]);
  const inscripcionId = Number(segments[inscripcionesIdx + 1]);

  if (!Number.isInteger(eventoId) || !Number.isInteger(inscripcionId)) {
    sendError(res, 400, "IDs inválidos");
    return;
  }

  const { getInscripcionById } = require("../db");
  const inscripcion = await getInscripcionById(inscripcionId);
  if (!inscripcion) {
    sendError(res, 404, "Inscripción no encontrada");
    return;
  }

  const evento = await getEventoById(eventoId);
  if (!evento) {
    sendError(res, 404, "Evento no encontrado");
    return;
  }

  if (!inscripcion.telefonoResponsable) {
    sendError(res, 400, "La inscripción no tiene un número de teléfono registrado");
    return;
  }

  try {
    await notifyEventRegistration(inscripcion, evento);
    sendJson(res, 200, { message: "QR reenviado correctamente", telefono: inscripcion.telefonoResponsable });
  } catch (err) {
    console.error("[eventos] Error reenviando QR:", err);
    sendError(res, 500, "Error al reenviar el QR por WhatsApp");
  }
}

module.exports = {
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
};
