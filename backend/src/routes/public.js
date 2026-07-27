const { query, createMaestro, updateMaestro, createStaff, updateStaff } = require("../db");
const { createCoordinador, updateCoordinador } = require("../coordinadores");
const { readJsonBody, sendJson, sendError } = require("../http");

// Simple in-memory rate limiter for public submissions
// Maximum 5 submissions per IP per hour.
const submissionBuckets = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  let bucket = submissionBuckets.get(ip);
  if (!bucket || now - bucket.start > 3600000) { // 1 hour window
    bucket = { count: 0, start: now };
    submissionBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  return bucket.count > 5;
}

// Cleanup interval to prevent memory leaks (runs every 10 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [ip, bucket] of submissionBuckets.entries()) {
    if (now - bucket.start > 3600000) {
      submissionBuckets.delete(ip);
    }
  }
}, 600000).unref();

function normalizeTurno(turno) {
  if (!turno) return "grupo-a";
  const t = String(turno).toLowerCase().trim();
  if (["manana", "tarde", "grupo-a", "grupo-b", "grupo-c", "grupo-d"].includes(t)) {
    return t;
  }
  return "grupo-a";
}

async function handlePublicRegistro(req, res) {
  // 1. Check rate limit by IP
  const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown";
  if (isRateLimited(ip)) {
    sendError(res, 429, "Has excedido el límite de registros permitidos por hora (máximo 5). Por favor, intenta más tarde.", {
      operation: "handlePublicRegistro",
      resource: "/api/public/registro",
      code: "RATE_LIMIT_EXCEEDED",
    });
    return;
  }

  // 2. Parse request body
  const payload = await readJsonBody(req);
  const { rol, website, ...data } = payload;

  // 3. Honeypot check - if website is filled, discard silently
  if (website && website.trim() !== "") {
    console.log(`[SPAM DETECTED] Public registration silently ignored. Honeypot field filled: "${website}"`);
    sendJson(res, 201, { success: true, message: "Registro completado con éxito." });
    return;
  }

  if (!rol) {
    sendError(res, 400, "El campo 'rol' es requerido.", {
      operation: "handlePublicRegistro",
      resource: "/api/public/registro",
      field: "rol"
    });
    return;
  }

  try {
    if (rol === "maestro") {
      if (!data.nombre || !data.nombre.trim()) {
        sendError(res, 400, "El nombre completo es requerido.", { operation: "handlePublicRegistro", field: "nombre" });
        return;
      }
      const formattedTurno = normalizeTurno(data.turno);

      // Check for duplicate by email or phone
      let existing = null;
      if (data.email && data.email.trim()) {
        const checkEmail = await query("SELECT id FROM maestros WHERE email = $1 LIMIT 1", [data.email.trim()]);
        if (checkEmail.rows.length > 0) {
          existing = checkEmail.rows[0];
        }
      }
      if (!existing && data.telefono && data.telefono.trim()) {
        const checkPhone = await query("SELECT id FROM maestros WHERE telefono = $1 LIMIT 1", [data.telefono.trim()]);
        if (checkPhone.rows.length > 0) {
          existing = checkPhone.rows[0];
        }
      }

      const maestroPayload = {
        nombre: data.nombre.trim(),
        telefono: data.telefono || "",
        email: data.email || null,
        fechaCumpleanos: data.fechaCumpleanos || null,
        genero: data.genero || "Varon",
        fotoUrl: data.fotoUrl || null,
        grupo: data.grupo || "3-6",
        turno: formattedTurno,
        grupoTrabajo: formattedTurno,
        grupoRotacion: data.grupoRotacion || null,
        estado: "activo",
        esCoordinadorNinos: Boolean(data.esCoordinadorNinos),
      };

      if (existing) {
        console.log(`[DUPLICATE DETECTED] Updating existing maestro ID: ${existing.id}`);
        await updateMaestro(existing.id, maestroPayload);
      } else {
        await createMaestro(maestroPayload);
      }

    } else if (rol === "staff") {
      if (!data.nombre || !data.nombre.trim()) {
        sendError(res, 400, "El nombre completo es requerido.", { operation: "handlePublicRegistro", field: "nombre" });
        return;
      }

      // Check for duplicate by email or phone
      let existing = null;
      if (data.email && data.email.trim()) {
        const checkEmail = await query("SELECT id FROM staff WHERE email = $1 LIMIT 1", [data.email.trim()]);
        if (checkEmail.rows.length > 0) {
          existing = checkEmail.rows[0];
        }
      }
      if (!existing && data.telefono && data.telefono.trim()) {
        const checkPhone = await query("SELECT id FROM staff WHERE telefono = $1 LIMIT 1", [data.telefono.trim()]);
        if (checkPhone.rows.length > 0) {
          existing = checkPhone.rows[0];
        }
      }

      const staffPayload = {
        nombre: data.nombre.trim(),
        telefono: data.telefono || "",
        email: data.email || null,
        fechaCumpleanos: data.fechaCumpleanos || null,
        genero: data.genero || "Varon",
        grupo: data.grupo || "grupo-a",
        grupoRotacion: data.grupoRotacion || null,
        fotoUrl: data.fotoUrl || null,
        estado: "activo",
      };

      if (existing) {
        console.log(`[DUPLICATE DETECTED] Updating existing staff ID: ${existing.id}`);
        await updateStaff(existing.id, staffPayload);
      } else {
        await createStaff(staffPayload);
      }

    } else if (rol === "coordinador") {
      if (!data.nombre || !data.nombre.trim()) {
        sendError(res, 400, "El nombre completo es requerido.", { operation: "handlePublicRegistro", field: "nombre" });
        return;
      }
      if (!data.telefono || !data.telefono.trim()) {
        sendError(res, 400, "El teléfono de contacto es requerido.", { operation: "handlePublicRegistro", field: "telefono" });
        return;
      }
      const grupo = data.grupo || "A";

      // Check duplicate by phone
      const checkPhone = await query("SELECT id FROM coordinadores WHERE telefono = $1 LIMIT 1", [data.telefono.trim()]);
      let existing = checkPhone.rows[0];

      if (existing) {
        console.log(`[DUPLICATE DETECTED] Updating existing coordinator ID: ${existing.id}`);
        await updateCoordinador(existing.id, {
          nombre: data.nombre.trim(),
          telefono: data.telefono.trim(),
          grupo: grupo,
          activo: true
        });
      } else {
        await createCoordinador({
          nombre: data.nombre.trim(),
          telefono: data.telefono.trim(),
          grupo: grupo
        });
      }

    } else {
      sendError(res, 400, "El rol especificado es inválido.", { operation: "handlePublicRegistro", field: "rol" });
      return;
    }

    sendJson(res, 201, { success: true, message: "Registro completado con éxito." });
  } catch (err) {
    console.error("[PUBLIC_REGISTRO] Error:", err.message, err.stack);
    sendError(res, 500, "Error interno al procesar el registro público.", {
      operation: "handlePublicRegistro",
      detail: err.message,
    });
  }
}

module.exports = { handlePublicRegistro };
