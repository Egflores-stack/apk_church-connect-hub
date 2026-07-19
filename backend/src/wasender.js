const { getNotificationSettings } = require("./reminders");
const { enviarWhatsApp, enviarWhatsAppImage } = require("./whatsapp");

/**
 * Envia un mensaje de WhatsApp a traves de la integración Baileys
 */
async function sendWhatsApp(phone, message, tipo = 'Notificación') {
  try {
    const settings = await getNotificationSettings();

    if (!settings.wasenderEnabled) {
      console.log(`[wasender] Envío de WhatsApp deshabilitado en configuración. Mensaje no enviado a ${phone}`);
      return false;
    }

    return await enviarWhatsApp(phone, message, tipo);
  } catch (error) {
    console.error(`[wasender] Error de conexión al enviar WhatsApp a ${phone}:`, error.message);
    const db = require("./db");
    try {
      await db.query(
        `INSERT INTO whatsapp_logs (telefono, tipo, mensaje, estado, error_interno, enviado_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [phone, tipo, message, 'Fallido', error.message]
      );
    } catch (logErr) {
      console.error("[wasender] Error al insertar log de error en wasender:", logErr.message);
    }
    return false;
  }
}

/**
 * Notifica el cumpleaños de un maestro a su propio telefono
 */
async function notifyBirthdayMaestro(maestro) {
  if (!maestro.telefono) {
    console.log(`[wasender] Maestro ${maestro.nombre} no tiene telefono registrado.`);
    return false;
  }
  const msg = `¡Hola ${maestro.nombre}! Desde el Ministerio Infantil LIDERA te deseamos un muy Feliz Cumpleaños. Que Dios te bendiga grandemente y gracias por tu dedicación en el aula. ¡Felicidades! 🎉🎂`;
  return sendWhatsApp(maestro.telefono, msg, 'Cumpleaños');
}

/**
 * Notifica el cumpleaños de un staff a su propio telefono
 */
async function notifyBirthdayStaff(staff) {
  if (!staff.telefono) {
    console.log(`[wasender] Staff ${staff.nombre} no tiene telefono registrado.`);
    return false;
  }
  const msg = `¡Hola ${staff.nombre}! Desde el Ministerio Infantil LIDERA te deseamos un muy Feliz Cumpleaños. Que Dios te bendiga abundantemente y te guíe en todas tus labores. ¡Feliz Cumpleaños! 🎉🎂`;
  return sendWhatsApp(staff.telefono, msg, 'Cumpleaños');
}

/**
 * Notifica el cumpleaños de un maestro/staff/coordinador al Encargado de Artes
 */
async function notifyBirthdayToEncargadoArtes(person, tipo, telefonoEncargadoArtes) {
  if (!telefonoEncargadoArtes) {
    console.log(`[wasender] Cumpleaños de ${tipo} ${person.nombre}: no hay teléfono del Encargado de Artes configurado.`);
    return false;
  }
  if (!person.nombre) {
    return false;
  }
  const msg = `🎉 ¡Hoy es el cumpleaños de ${person.nombre}, ${tipo}! No olvides preparar su arte de felicitación.`;
  return sendWhatsApp(telefonoEncargadoArtes, msg, 'Cumpleaños');
}

/**
 * Notifica el cumpleaños de un niño a un maestro específico (coordinador o maestro de turno)
 */
async function notifyBirthdayNinoToMaestros(nino, maestro) {
  if (!maestro.telefono) {
    console.log(`[wasender] Cumpleaños de niño ${nino.nombre}: maestro ${maestro.nombre} no tiene teléfono.`);
    return false;
  }
  const aulaStr = nino.grupo ? ` de Aula ${nino.grupo}` : "";
  const msg = `🎂 Hoy ${nino.nombre}${aulaStr} cumple años. ¡No olvides felicitarle en el servicio de hoy!`;
  return sendWhatsApp(maestro.telefono, msg, 'Cumpleaños');
}

/**
 * Notifica el cumpleaños de un niño al coordinador (legacy, Flujo 2)
 */
async function notifyBirthdayNino(nino, coordinatorPhone) {
  if (!coordinatorPhone) {
    console.log(`[wasender] Cumpleaños de niño ${nino.nombre}: no hay telefono de coordinador configurado.`);
    return false;
  }
  const aulaStr = nino.grupo ? ` del aula ${nino.grupo}` : "";
  const msg = `[LIDERA] Recordatorio de Cumpleaños: Hoy cumple años el niño(a) ${nino.nombre}${aulaStr}. ¡No olvides felicitarlo! 🎉🎈`;
  return sendWhatsApp(coordinatorPhone, msg, 'Cumpleaños');
}

/**
 * Notifica el cambio de aula de un niño al coordinador
 */
async function notifyClassroomChange(nino, oldClassroom, newClassroom, coordinatorPhone) {
  if (!coordinatorPhone) {
    console.log(`[wasender] Cambio de aula para ${nino.nombre}: no hay telefono de coordinador configurado.`);
    return false;
  }
  const msg = `[LIDERA] Notificación de Cambio de Aula: El niño(a) ${nino.nombre} ha cumplido la edad para transicionar de aula. Debe cambiar de ${oldClassroom} a ${newClassroom} para el próximo día de servicio.`;
  return sendWhatsApp(coordinatorPhone, msg, 'Notificación');
}

async function notifyEventRegistration(inscripcion, evento) {
  if (!inscripcion.telefonoResponsable) {
    return false;
  }
  const dateObj = new Date(evento.fecha + 'T00:00:00');
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const formattedDate = `${dateObj.getDate()} de ${meses[dateObj.getMonth()]} de ${dateObj.getFullYear()}`;
  
  const msg = `✅ ${inscripcion.nombreNino} ha sido inscrito en el ${evento.nombre} 🎉
📅 Fecha: ${formattedDate}
📍 Lugar: ${evento.lugar || 'el ministerio'}
💰 Inversión: ${evento.moneda || 'C$'}${evento.inversion}
Para más información contacta al coordinador.`;
  
  // Send text confirmation first
  const textResult = await sendWhatsApp(inscripcion.telefonoResponsable, msg, 'Notificación');

  // Then send QR image for check-in
  try {
    const { generateQrImage, buildQrPayload } = require("./qr");
    if (inscripcion.qrToken) {
      const qrPayload = buildQrPayload(evento.id, inscripcion.id, inscripcion.qrToken);
      const qrDataUrl = await generateQrImage(qrPayload);
      const base64Data = qrDataUrl.replace(/^data:image\/png;base64,/, "");
      const imageBuffer = Buffer.from(base64Data, "base64");
      const caption = `📱 Guarda esta imagen. Preséntala el día del evento para agilizar el ingreso de ${inscripcion.nombreNino}.`;
      await enviarWhatsAppImage(inscripcion.telefonoResponsable, imageBuffer, caption, 'Notificación');
    }
  } catch (err) {
    console.error("[wasender] Error al enviar QR por WhatsApp:", err.message);
  }

  return textResult;
}

/**
 * Notifica recordatorio de un evento
 */
async function notifyEventReminder(inscripcion, evento, daysLeft) {
  if (!inscripcion.telefonoResponsable) {
    return false;
  }
  const label = daysLeft === 1 ? "mañana" : `en ${daysLeft} días`;
  const msg = `⏰ Recordatorio: ${evento.nombre} es ${label}. ¡Te esperamos con ${inscripcion.nombreNino}! Lugar: ${evento.lugar}`;
  return sendWhatsApp(inscripcion.telefonoResponsable, msg, 'Notificación');
}

module.exports = {
  sendWhatsApp,
  notifyBirthdayMaestro,
  notifyBirthdayStaff,
  notifyBirthdayNino,
  notifyBirthdayToEncargadoArtes,
  notifyBirthdayNinoToMaestros,
  notifyClassroomChange,
  notifyEventRegistration,
  notifyEventReminder
};
