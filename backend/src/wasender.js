var getNotificationSettings = require("./reminders").getNotificationSettings;
var enviarWhatsApp = require("./whatsapp").enviarWhatsApp;
var enviarWhatsAppImage = require("./whatsapp").enviarWhatsAppImage;

var http = require("http");
var https = require("https");
var fs = require("fs");

function getFotoBuffer(fotoUrl) {
  return new Promise(function (resolve) {
    if (!fotoUrl) return resolve(null);

    // If it's a local file path
    if (fotoUrl.startsWith('/') || fotoUrl.match(/^[A-Za-z]:\\/) || !fotoUrl.includes('://')) {
      var abspath = fotoUrl;
      if (fotoUrl.startsWith('uploads') || fotoUrl.startsWith('images')) {
        abspath = require('path').join(__dirname, '..', fotoUrl);
      }
      try {
        if (fs.existsSync(abspath)) {
          resolve(fs.readFileSync(abspath));
          return;
        }
      } catch (err) {
        console.log('[wasender] Local file not found:', abspath);
      }
      resolve(null);
      return;
    }

    // Remote URL
    var lib = fotoUrl.startsWith('https') ? https : http;
    lib.get(fotoUrl, function (res) {
      if (res.statusCode !== 200) {
        console.log('[wasender] Failed to fetch image, status:', res.statusCode);
        resolve(null);
        return;
      }
      var chunks = [];
      res.on('data', function (ch) { chunks.push(ch); });
      res.on('end', function () {
        resolve(Buffer.concat(chunks));
      });
    }).on('error', function () {
      console.log('[wasender] Error fetching image');
      resolve(null);
    });
  });
}

function buildFallbackBirthdayText(nombre, tipo) {
  var typeLabel = tipo ? tipo + ' ' : '';
  return '\uD83C\uDF89 \u00a1Feliz cumplea\u00f1os, ' + typeLabel + nombre + '! Que Dios te bendiga en este d\u00eda. N\u00fameros 6:24 - Jehov\u00e1 te bendiga, y te guarde.';
}

function buildCaptionTexto(nombre) {
  return '\uD83C\uDF89 \u00a1Feliz cumplea\u00f1os, ' + nombre + '! N\u00fameros 6:24';
}

async function sendBirthdayCard(phone, nombre, fotoUrl, tipo) {
  var fotoBuffer = await getFotoBuffer(fotoUrl);
  if (!fotoBuffer) {
    // Fallback to text message
    var message = buildFallbackBirthdayText(nombre, tipo);
    return await enviarWhatsApp(phone, message, 'Cumplea\u00f1os');
  }

  try {
    var generateBirthdayCard = require('./birthdayCard').generateBirthdayCard;
    var cardBuffer = await generateBirthdayCard(fotoBuffer, nombre);
    if (!cardBuffer) {
      var message = buildFallbackBirthdayText(nombre, tipo);
      return await enviarWhatsApp(phone, message, 'Cumplea\u00f1os');
    }
    var caption = buildCaptionTexto(nombre);
    return await enviarWhatsAppImage(phone, cardBuffer, caption, 'Cumplea\u00f1os');
  } catch (err) {
    console.error("[wasender] Error generating birthday card:", err.message);
    var message = buildFallbackBirthdayText(nombre, tipo);
    return await enviarWhatsApp(phone, message, 'Cumplea\u00f1os');
  }
}

async function sendBirthdayCardToGroup(groupJid, nombre, fotoUrl) {
  var fotoBuffer = await getFotoBuffer(fotoUrl);
  if (!fotoBuffer) {
    var message = buildFallbackBirthdayText(nombre);
    return await enviarWhatsApp(groupJid, message, 'Cumplea\u00f1os');
  }

  try {
    var generateBirthdayCard = require('./birthdayCard').generateBirthdayCard;
    var cardBuffer = await generateBirthdayCard(fotoBuffer, nombre);
    if (!cardBuffer) {
      var message = buildFallbackBirthdayText(nombre);
      return await enviarWhatsApp(groupJid, message, 'Cumplea\u00f1os');
    }
    var caption = buildCaptionTexto(nombre);
    return await enviarWhatsAppImage(groupJid, cardBuffer, caption, 'Cumplea\u00f1os');
  } catch (err) {
    console.error("[wasender] Error generating birthday card for group:", err.message);
    var message = buildFallbackBirthdayText(nombre);
    return await enviarWhatsApp(groupJid, message, 'Cumplea\u00f1os');
  }
}

async function sendBirthdayCardUpdated(phone, nombre, fotoUrl, tipo) {
  return await sendBirthdayCard(phone, nombre, fotoUrl, tipo);
}

/**
 * Envia un mensaje de WhatsApp a través de la integración Baileys
 */
async function sendWhatsApp(phone, message, tipo) {
  if (tipo === undefined) { tipo = 'Notificaci\u00f3n'; }
  try {
    var settings = await getNotificationSettings();
    if (!settings.wasenderEnabled) {
      console.log("[wasender] Envío de WhatsApp deshabilitado en configuración. Mensaje no enviado a " + phone);
      return false;
    }
    return await enviarWhatsApp(phone, message, tipo);
  } catch (error) {
    console.error("[wasender] Error de conexión:", error.message);
    var db = require("./db");
    try {
      await db.query(
        "INSERT INTO whatsapp_logs (telefono, tipo, mensaje, estado, error_interno, enviado_at) VALUES ($1, $2, $3, $4, $5, NOW())",
        [phone, tipo, message, 'Fallido', error.message]
      );
    } catch (logErr) {
      console.error("[wasender] Error al insertar log:", logErr.message);
    }
    return false;
  }
}

function notifyBirthdayMaestro(maestro) {
  if (!maestro.telefono) {
    console.log("[wasender] Maestro " + maestro.nombre + " no tiene telefono.");
    return false;
  }
  var msg = "\u00a1Hola " + maestro.nombre + "! Desde el Ministerio Infantil LIDERA te deseamos un muy Feliz Cumpleaños. Que Dios te bendiga grandemente y gracias por tu dedicación en el aula. ¡Felicidades! \uD83C\uDF89\uD83C\uDF82";
  return sendWhatsApp(maestro.telefono, msg, 'Cumpleaños');
}

function notifyBirthdayStaff(staff) {
  if (!staff.telefono) {
    console.log("[wasender] Staff " + staff.nombre + " no tiene telefono.");
    return false;
  }
  var msg = "\u00a1Hola " + staff.nombre + "! Desde el Ministerio Infantil LIDERA te deseamos un muy Feliz Cumpleaños. Que Dios te bendiga abundantemente y te guíe en todas tus labores. \u00a1Feliz Cumpleaños! \uD83C\uDF89\uD83C\uDF82";
  return sendWhatsApp(staff.telefono, msg, 'Cumpleaños');
}

async function notifyBirthdayToEncargadoArtes(person, tipo, telefonoEncargado) {
  if (!telefonoEncargado) {
    console.log("[wasender] Cumpleaños de " + tipo + " " + person.nombre + ": no hay teléfono del Encargado.");
    return false;
  }
  if (!person.nombre) return false;
  // Updated: send birthday card or fallback text
  return await sendBirthdayCard(telefonoEncargado, person.nombre, person.fotoUrl || null, tipo);
}

async function notifyBirthdayNinoToMaestros(nino, maestro) {
  if (!maestro.telefono) {
    console.log("[wasender] Cumpleaños de niño " + nino.nombre + ": maestro " + maestro.nombre + " no tiene teléfono.");
    return false;
  }
  // Replaced: send birthday card instead of simple text
  return await sendBirthdayCard(maestro.telefono, nino.nombre, nino.fotoUrl || null);
}

async function notifyBirthdayNinoToGroup(nino, groupJid) {
  if (!groupJid) {
    console.log("[wasender] Cumpleaños de niño " + nino.nombre + ": no hay grupo de WhatsApp configurado para su aula.");
    return false;
  }
  return await sendBirthdayCardToGroup(groupJid, nino.nombre, nino.fotoUrl || null);
}

function notifyBirthdayNino(nino, coordinatorPhone) {
  // note: this is legacy and not used
  if (!coordinatorPhone) {
    console.log("[wasender] Cumpleaños de niño " + nino.nombre + ": no hay teléfono de coordinador.");
    return false;
  }
  var aulaStr = nino.grupo ? " del aula " + nino.grupo : "";
  var msg = "[LIDERA] Recordatorio de Cumpleaños: Hoy cumple años el niño(a) " + nino.nombre + aulaStr + ". ¡No olvides felicitarlo! \uD83C\uDF89\uD83C\uDF88";
  return sendWhatsApp(coordinatorPhone, msg, 'Cumpleaños');
}

async function notifyClassroomChange(nino, oldClass, newClass, coordinatorPhone) {
  if (!coordinatorPhone) {
    console.log("[wasender] Cambio de aula para " + nino.nombre + ": no hay teléfono.");
    return false;
  }
  var msg = "[LIDERA] Notificación de Cambio de Aula: El niño(a) " + nino.nombre + " ha cumplido la edad para transicionar de aula. Debe cambiar de " + oldClass + " a " + newClass + ".";
  return sendWhatsApp(coordinatorPhone, msg, 'Notificación');
}

async function notifyEventRegistration(inscripcion, evento) {
  if (!inscripcion.telefonoResponsable) return false;
  var dateObj = new Date(evento.fecha + 'T00:00:00');
  var meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var formattedDate = dateObj.getDate() + ' de ' + meses[dateObj.getMonth()] + ' de ' + dateObj.getFullYear();

  var horarioLine = '';
  if (evento.horaInicio && evento.horaFin) {
    horarioLine = '\n🕖 Horario: ' + evento.horaInicio + ' a ' + evento.horaFin + '\n';
  }

  var extraBlock = '';
  if (evento.direccion || evento.ubicacionMaps) {
    extraBlock = '\n';
    if (evento.direccion) {
      extraBlock += '\n📍 Dirección: ' + evento.direccion;
    }
    if (evento.ubicacionMaps) {
      extraBlock += '\n🗺️ Ver ubicación: ' + evento.ubicacionMaps;
    }
  }

  var msg = '✅ ' + inscripcion.nombreNino + ' ha sido inscrito en ' + evento.nombre + ' 🎉\n' +
    '📅 Fecha: ' + formattedDate + '\n' +
    '📍 Lugar: ' + (evento.lugar || 'el ministerio') + '\n' +
    horarioLine +
    '💰 Inversión: ' + (evento.moneda || 'C$') + evento.inversion + '\n' +
    '👕 Recuerda traer la camiseta del evento y ropa cómoda.\n' +
    'Para más información contacta al coordinador.' +
    extraBlock;

  var textResult = await sendWhatsApp(inscripcion.telefonoResponsable, msg, 'Notificación');
  try {
    var qrModule = require("./qr");
    if (inscripcion.qrToken) {
      var qrPayload = qrModule.buildQrPayload(evento.id, inscripcion.id, inscripcion.qrToken);
      var qrDataUrl = await qrModule.generateQrImage(qrPayload);
      var base64Data = qrDataUrl.replace(/^data:image\/png;base64,/, "");
      var imageBuffer = Buffer.from(base64Data, "base64");
      var qrCaption = '📱 Guarda esta imagen. Preséntala día del evento.\n\n' +
        'Este código QR es para marcar tu presencia en el ingreso al Campa Retiro. Por favor, preséntalo al llegar.\n\n' +
        'Recuerda: el PAPÁ debe presentar este MISMO código QR al momento de retirar a su hijo del evento, para marcar la salida.';
      await enviarWhatsAppImage(inscripcion.telefonoResponsable, imageBuffer, qrCaption, 'Notificación');
    }
  } catch (err) {
    console.error("[wasender] Error al enviar QR:", err.message);
  }
  return textResult;
}

async function notifyEventPayment(inscripcion, evento) {
  if (!inscripcion.telefonoResponsable) return false;
  var moneda = evento.moneda || 'C$';
  var inversion = Number(evento.inversion || 0);
  var montoPagado = Number(inscripcion.montoPagado || 0);
  var estadoPago = inscripcion.estadoPago;

  var msg;

  if (estadoPago === 'pagado' || estadoPago === 'cancelado') {
    msg = '✅ ¡Pago completado!\n\n' +
      'El pago de ' + inscripcion.nombreNino + ' para "' + evento.nombre + '" está completo.\n' +
      'Estado: ' + estadoPago + '\n' +
      'Monto abonado: ' + moneda + montoPagado.toFixed(2) + '\n\n' +
      '¡Gracias por tu pago completo!';
  } else if (estadoPago === 'abono') {
    var faltante = inversion - montoPagado;
    if (faltante < 0) faltante = 0;
    msg = '💰 Pago parcial registrado (Abono)\n\n' +
      'El pago de ' + inscripcion.nombreNino + ' para "' + evento.nombre + '" es parcial.\n' +
      'Inversión total: ' + moneda + inversion.toFixed(2) + '\n' +
      'Monto abonado: ' + moneda + montoPagado.toFixed(2) + '\n' +
      'Monto que falta por pagar: ' + moneda + faltante.toFixed(2) + '\n\n' +
      '¡Gracias por tu abono! Recuerda completar el pago restante.';
  } else {
    msg = '📋 Actualización de pago\n\n' +
      'El estado de pago de ' + inscripcion.nombreNino + ' para "' + evento.nombre + '" ha sido actualizado.\n' +
      'Estado: ' + estadoPago + '\n' +
      'Monto abonado: ' + moneda + montoPagado.toFixed(2) + '\n' +
      'Inversión total: ' + moneda + inversion.toFixed(2) + '\n\n' +
      'Para más información contacta al coordinador.';
  }

  return sendWhatsApp(inscripcion.telefonoResponsable, msg, 'Notificación');
}

async function notifyEventReminder(inscripcion, evento, daysLeft) {
  if (!inscripcion.telefonoResponsable) return false;
  var label = daysLeft === 1 ? 'mañana' : 'en ' + daysLeft + ' días';
  var msg = '⏰ Recordatorio: ' + evento.nombre + ' es ' + label + '. ¡Te esperamos con ' + inscripcion.nombreNino + '! ' + evento.lugar;
  return sendWhatsApp(inscripcion.telefonoResponsable, msg, 'Notificación');
}

module.exports = {
  sendWhatsApp,
  sendBirthdayCard,
  sendBirthdayCardToGroup,
  notifyBirthdayMaestro,
  notifyBirthdayStaff,
  notifyBirthdayNino,
  notifyBirthdayToEncargadoArtes,
  notifyBirthdayNinoToMaestros,
  notifyBirthdayNinoToGroup,
  notifyClassroomChange,
  notifyEventRegistration,
  notifyEventPayment,
  notifyEventReminder,
  buildFallbackBirthdayText
};