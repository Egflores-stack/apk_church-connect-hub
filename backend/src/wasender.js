const { getNotificationSettings } = require("./reminders");

/**
 * Envia un mensaje de WhatsApp generico a traves de WaSender
 */
async function sendWhatsApp(phone, message) {
  try {
    const settings = await getNotificationSettings();

    if (!settings.wasenderEnabled) {
      console.log(`[wasender] Envío de WhatsApp deshabilitado. Mensaje no enviado a ${phone}`);
      return false;
    }

    if (!settings.wasenderBaseUrl || !settings.wasenderApiKey) {
      console.log(`[wasender] WaSender no configurado (falta API Key o URL). Intento de mensaje a ${phone}: "${message}"`);
      return false;
    }

    const cleanPhone = String(phone).replace(/\D/g, "");
    if (!cleanPhone) {
      console.warn("[wasender] Teléfono vacío o inválido para envío de WhatsApp.");
      return false;
    }

    const url = `${settings.wasenderBaseUrl.replace(/\/$/, "")}/api/send`;
    
    console.log(`[wasender] Enviando WhatsApp a ${cleanPhone} a traves de ${url}...`);

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${settings.wasenderApiKey}`
      },
      body: JSON.stringify({
        phone: cleanPhone,
        message: message
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[wasender] Error al enviar WhatsApp: ${response.status} ${response.statusText} - ${errorText}`);
      return false;
    }

    console.log(`[wasender] Mensaje enviado con éxito a ${cleanPhone}`);
    return true;
  } catch (error) {
    console.error(`[wasender] Error de conexión al enviar WhatsApp a ${phone}:`, error.message);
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
  return sendWhatsApp(maestro.telefono, msg);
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
  return sendWhatsApp(staff.telefono, msg);
}

/**
 * Notifica el cumpleaños de un niño al coordinador
 */
async function notifyBirthdayNino(nino, coordinatorPhone) {
  if (!coordinatorPhone) {
    console.log(`[wasender] Cumpleaños de niño ${nino.nombre}: no hay telefono de coordinador configurado.`);
    return false;
  }
  const aulaStr = nino.grupo ? ` del aula ${nino.grupo}` : "";
  const msg = `[LIDERA] Recordatorio de Cumpleaños: Hoy cumple años el niño(a) ${nino.nombre}${aulaStr}. ¡No olvides felicitarlo! 🎉🎈`;
  return sendWhatsApp(coordinatorPhone, msg);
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
  return sendWhatsApp(coordinatorPhone, msg);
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
  return sendWhatsApp(inscripcion.telefonoResponsable, msg);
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
  return sendWhatsApp(inscripcion.telefonoResponsable, msg);
}

module.exports = {
  sendWhatsApp,
  notifyBirthdayMaestro,
  notifyBirthdayStaff,
  notifyBirthdayNino,
  notifyClassroomChange,
  notifyEventRegistration,
  notifyEventReminder
};
