const path = require("path");
const fs = require("fs");
const baileys = require("@whiskeysockets/baileys");
const makeWASocket = baileys.default || baileys;
const { useMultiFileAuthState, DisconnectReason } = baileys;
const pino = require("pino");
const QRCode = require("qrcode");
const qrcodeTerminal = require("qrcode-terminal");
const { query } = require("./db");

// Configuration
const authFolder = path.join(__dirname, "../auth_info_baileys");
const DAILY_LIMIT = Number(process.env.WHATSAPP_DAILY_LIMIT || 200);

let sock = null;
let latestQr = null;
let connectionStatus = "disconnected"; // "disconnected", "connecting", "connected", "loggedOut"
let messageQueue = [];
let processingQueue = false;

// Ensure auth folder exists
if (!fs.existsSync(authFolder)) {
  fs.mkdirSync(authFolder, { recursive: true });
}

/**
 * Initialize WhatsApp connection
 */
async function connectToWhatsApp() {
  try {
    console.log("[whatsapp] Iniciando conexión con Baileys...");
    connectionStatus = "connecting";

    const { state, saveCreds } = await useMultiFileAuthState(authFolder);

    const s = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      logger: pino({ level: "silent" })
    });

    sock = s;

    s.ev.on("creds.update", saveCreds);

    s.ev.on("connection.update", async (update) => {
      if (s !== sock) {
        console.log("[whatsapp] Ignorando evento de conexión de un socket antiguo.");
        return;
      }
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        latestQr = qr;
        connectionStatus = "connecting";
        console.log("\n========================================================");
        console.log("[whatsapp] NUEVO CÓDIGO QR RECIBIDO. ESCANÉALO CON TU TELÉFONO:");
        console.log("========================================================\n");
        qrcodeTerminal.generate(qr, { small: true });
        console.log("\n========================================================\n");
      }

      if (connection === "close") {
        latestQr = null;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const errorMsg = lastDisconnect?.error?.message || lastDisconnect?.error?.output?.payload?.message || "Desconocido";
        const errorStack = lastDisconnect?.error?.stack || "";
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        console.log(`[whatsapp] Conexión cerrada. Código: ${statusCode}. Reintentar: ${shouldReconnect}`);
        console.log(`[whatsapp] Razón de desconexión: ${errorMsg}`);
        if (errorStack) {
          console.log(`[whatsapp] Stack del error: ${errorStack}`);
        }

        if (shouldReconnect) {
          connectionStatus = "connecting";
          // Try to reconnect in 5 seconds
          setTimeout(connectToWhatsApp, 5000);
        } else {
          connectionStatus = "loggedOut";
          console.error("[whatsapp] La sesión de WhatsApp ha sido cerrada desde el teléfono. Requiere re-escanear el QR.");
          // Clear credentials so we start fresh on next scan
          try {
            fs.rmSync(authFolder, { recursive: true, force: true });
            fs.mkdirSync(authFolder, { recursive: true });
          } catch (err) {
            console.error("[whatsapp] Error al limpiar carpeta de autenticación:", err.message);
          }
        }
      } else if (connection === "open") {
        latestQr = null;
        connectionStatus = "connected";
        console.log("[whatsapp] ¡Conexión exitosa a WhatsApp con Baileys!");
        console.log(`[whatsapp] Socket ID: ${s.user?.id || "N/A"}, Nombre: ${s.user?.name || "N/A"}`);
      }
    });

  } catch (err) {
    console.error("[whatsapp] Error al conectar a WhatsApp:", err);
    connectionStatus = "disconnected";
    setTimeout(connectToWhatsApp, 10000);
  }
}

/**
 * Normaliza un número de teléfono al formato que espera Baileys (solo dígitos,
 * con código de país 505 para Nicaragua).
 *
 * - Elimina espacios, guiones, signos + y cualquier caracter no numérico
 * - Si el número NO empieza con "505" y tiene entre 7-9 dígitos, se lo agrega
 * - Si el número YA empieza con "505" se deja como está (no duplica prefijo)
 * - Devuelve null si después de limpiar no tiene entre 10-15 dígitos
 * - Loguea el error específico (número original, cantidad de dígitos, motivo)
 */
function normalizarTelefono(numero) {
  if (!numero) {
    console.warn("[whatsapp] normalizarTelefono: número vacío o nulo");
    return null;
  }

  const original = String(numero);
  let cleaned = original.replace(/\D/g, "");

  console.log(`[whatsapp] Normalizando: original="${original}" -> solo dígitos="${cleaned}" (${cleaned.length} díg)`);

  // Si ya tiene prefijo 505, validar largo directamente
  if (cleaned.startsWith("505")) {
    if (cleaned.length >= 10 && cleaned.length <= 15) {
      return cleaned;
    }
    console.warn(`[whatsapp] Número con prefijo 505 pero largo inválido: "${original}" -> "${cleaned}" (${cleaned.length} díg, se esperaban 10-15)`);
    return null;
  }

  // Si no empieza con 505 y tiene 7-9 dígitos, asumir número local nicaragüense
  if (cleaned.length >= 7 && cleaned.length <= 9) {
    cleaned = `505${cleaned}`;
    console.log(`[whatsapp] Prefijo 505 agregado: "${original}" -> "${cleaned}"`);
    return cleaned;
  }

  // Si llegó acá, el número no es reconocible
  console.warn(`[whatsapp] Formato de número inválido: original="${original}", limpio="${cleaned}" (${cleaned.length} díg). Se esperaban 7-9 díg sin prefijo, o 10-15 con prefijo.`);
  return null;
}

/**
 * Query how many messages were successfully sent today
 */
async function getSentCountToday() {
  try {
    const res = await query(
      `SELECT COUNT(*)::int AS total FROM whatsapp_logs
       WHERE enviado_at >= CURRENT_DATE AND estado = 'Enviado'`
    );
    return res.rows[0]?.total || 0;
  } catch (err) {
    console.error("[whatsapp] Error al consultar contador diario:", err.message);
    return 0;
  }
}

/**
 * Insert a log entry into database
 */
async function logWhatsApp(phone, message, success, errorMsg = null, tipo = 'Notificación') {
  try {
    const estado = success ? 'Enviado' : 'Fallido';
    await query(
      `INSERT INTO whatsapp_logs (telefono, tipo, mensaje, estado, error_interno, enviado_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [phone, tipo, message, estado, errorMsg]
    );
  } catch (err) {
    console.error("[whatsapp] Error al escribir log de WhatsApp en BD:", err.message);
  }
}

/**
 * Apply subtle text variations to the message body to mitigate spam detection
 */
function varyMessage(text) {
  const greetings = ["¡Hola!", "Hola,", "Buen día,", "Hola ¿cómo estás?"];
  let modified = text;

  // Vary greeting if it starts with "Hola" or "¡Hola"
  if (modified.startsWith("Hola ") || modified.startsWith("¡Hola ")) {
    const remaining = modified.replace(/^(Hola|¡Hola!)\s*,?\s*/, "");
    const randomGreeting = greetings[Math.floor(Math.random() * greetings.length)];
    modified = `${randomGreeting} ${remaining}`;
  }

  // Add a subtle random ending spacing/character (invisible variation)
  const spaces = " ".repeat(Math.floor(Math.random() * 3) + 1);
  const endings = ["", ".", "!", "✨", "📌"];
  const randomEnding = endings[Math.floor(Math.random() * endings.length)];

  return `${modified}${spaces}${randomEnding}`.trim();
}

/**
 * Send a message directly via Baileys
 */
async function sendWhatsAppDirectly(phone, message, tipo = 'Notificación') {
  if (!sock || connectionStatus !== "connected") {
    const errMsg = "WhatsApp no está conectado.";
    console.error(`[whatsapp] ${errMsg} Mensaje no enviado a ${phone}`);
    await logWhatsApp(phone, message, false, errMsg, tipo);
    return false;
  }

  // Apply subtle variations
  const finalMessage = varyMessage(message);

  try {
    const jid = `${phone}@s.whatsapp.net`;
    console.log(`[whatsapp] Enviando mensaje a ${jid}...`);

    await sock.sendMessage(jid, { text: finalMessage });

    await logWhatsApp(phone, finalMessage, true, null, tipo);
    console.log(`[whatsapp] Mensaje enviado con éxito a ${phone}`);
    return true;
  } catch (err) {
    console.error(`[whatsapp] Error al enviar mensaje a ${phone}:`, err.message);
    await logWhatsApp(phone, finalMessage, false, err.message, tipo);
    return false;
  }
}

/**
 * Send an image directly via Baileys
 */
async function sendWhatsAppImageDirectly(phone, imageBuffer, caption = '', tipo = 'Notificación') {
  if (!sock || connectionStatus !== "connected") {
    const errMsg = "WhatsApp no está conectado.";
    console.error(`[whatsapp] ${errMsg} Imagen no enviada a ${phone}`);
    await logWhatsApp(phone, caption || '(imagen)', false, errMsg, tipo);
    return false;
  }

  try {
    const jid = `${phone}@s.whatsapp.net`;
    console.log(`[whatsapp] Enviando imagen a ${jid}...`);

    await sock.sendMessage(jid, {
      image: imageBuffer,
      caption: caption,
    });

    await logWhatsApp(phone, caption || '(imagen)', true, null, tipo);
    console.log(`[whatsapp] Imagen enviada con éxito a ${phone}`);
    return true;
  } catch (err) {
    console.error(`[whatsapp] Error al enviar imagen a ${phone}:`, err.message);
    await logWhatsApp(phone, caption || '(imagen)', false, err.message, tipo);
    return false;
  }
}

/**
 * Process queue sequentially with random delay
 */
async function processQueue() {
  if (processingQueue) return;
  processingQueue = true;

  while (messageQueue.length > 0) {
    const item = messageQueue.shift();
    const { phone, message, tipo, resolve, imageBuffer, caption } = item;

    const result = imageBuffer
      ? await sendWhatsAppImageDirectly(phone, imageBuffer, caption, tipo)
      : await sendWhatsAppDirectly(phone, message, tipo);
    resolve(result);

    // Apply random delay between 3 and 8 seconds
    const delay = Math.floor(Math.random() * 5000) + 3000;
    console.log(`[whatsapp] Aplicando delay de ${(delay/1000).toFixed(1)}s antes del próximo mensaje...`);
    await new Promise((r) => setTimeout(r, delay));
  }

  processingQueue = false;
}

/**
 * Queue message for transmission
 */
function queueWhatsApp(phone, message, tipo = 'Notificación') {
  return new Promise((resolve) => {
    messageQueue.push({ phone, message, tipo, resolve });
    processQueue();
  });
}

/**
 * Queue image for transmission
 */
function queueWhatsAppImage(phone, imageBuffer, caption = '', tipo = 'Notificación') {
  return new Promise((resolve) => {
    messageQueue.push({ phone, imageBuffer, caption, tipo, resolve, message: '(imagen)' });
    processQueue();
  });
}

/**
 * Central function to send a WhatsApp image
 */
async function enviarWhatsAppImage(numero, imageBuffer, caption = '', tipo = 'Notificación') {
  const cleanPhone = normalizarTelefono(numero);
  if (!cleanPhone) {
    await logWhatsApp(String(numero), caption || '(imagen)', false, `Número inválido: "${numero}"`, tipo);
    return false;
  }

  const countToday = await getSentCountToday();
  if (countToday >= DAILY_LIMIT) {
    const limitMsg = `Límite diario de mensajes alcanzado (${DAILY_LIMIT}).`;
    console.warn(`[whatsapp] ${limitMsg} Imagen no enviada a ${cleanPhone}`);
    await logWhatsApp(cleanPhone, caption || '(imagen)', false, limitMsg, tipo);
    return false;
  }

  return queueWhatsAppImage(cleanPhone, imageBuffer, caption, tipo);
}

/**
 * Central, reusable function to send a WhatsApp message
 */
async function enviarWhatsApp(numero, mensaje, tipo = 'Notificación') {
  // 1. Normalizar formato del número
  const cleanPhone = normalizarTelefono(numero);
  if (!cleanPhone) {
    await logWhatsApp(String(numero), mensaje, false, `Número de teléfono inválido después de normalizar: "${numero}"`, tipo);
    return false;
  }

  // 2. Check daily limit
  const countToday = await getSentCountToday();
  if (countToday >= DAILY_LIMIT) {
    const limitMsg = `Límite diario de mensajes alcanzado (${DAILY_LIMIT}).`;
    console.warn(`[whatsapp] ${limitMsg} Mensaje no enviado a ${cleanPhone}`);
    await logWhatsApp(cleanPhone, mensaje, false, limitMsg, tipo);
    return false;
  }

  // 3. Send using the queue to guarantee serialization & random delays
  return queueWhatsApp(cleanPhone, mensaje, tipo);
}

/**
 * Expose live WhatsApp status and Base64 QR code for Admin Panel
 */
async function getWhatsAppStatus() {
  let qrDataUrl = null;
  if (latestQr) {
    try {
      qrDataUrl = await QRCode.toDataURL(latestQr);
    } catch (err) {
      console.error("[whatsapp] Error al convertir QR a data URL:", err.message);
    }
  }

  const phone = sock?.user?.id ? sock.user.id.split(":")[0].split("@")[0] : null;

  return {
    connected: connectionStatus === "connected",
    status: connectionStatus,
    qr: qrDataUrl,
    phone,
    dailyLimit: DAILY_LIMIT,
    sentToday: await getSentCountToday()
  };
}

/**
 * Unlink the current WhatsApp session and reset the connection state
 */
async function desvincularWhatsApp() {
  try {
    console.log("[whatsapp] Iniciando desvinculación de WhatsApp...");
    latestQr = null;
    connectionStatus = "disconnected";

    if (sock) {
      try {
        await sock.logout();
      } catch (err) {
        console.warn("[whatsapp] Error durante sock.logout():", err.message);
        try {
          sock.end();
        } catch (e) {}
      }
      sock = null;
    }

    // Clean credentials folder
    try {
      if (fs.existsSync(authFolder)) {
        fs.rmSync(authFolder, { recursive: true, force: true });
      }
      fs.mkdirSync(authFolder, { recursive: true });
    } catch (err) {
      console.error("[whatsapp] Error al limpiar carpeta de autenticación en desvincular:", err.message);
    }

    // Start a brand new connection so Baileys generates a new QR code immediately
    connectToWhatsApp();

    return { success: true };
  } catch (err) {
    console.error("[whatsapp] Error al desvincular WhatsApp:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Generate a WhatsApp group invite link using Baileys groupInviteCode
 */
async function generateGroupInviteLink(groupJid) {
  if (!sock || connectionStatus !== "connected") {
    console.error("[whatsapp] No se puede generar link de invitación: WhatsApp no conectado");
    return null;
  }
  try {
    const code = await sock.groupInviteCode(groupJid);
    const link = `https://chat.whatsapp.com/${code}`;
    console.log(`[whatsapp] Link de invitación generado para ${groupJid}: ${link}`);
    return link;
  } catch (err) {
    console.error(`[whatsapp] Error al generar link de invitación para ${groupJid}:`, err.message);
    return null;
  }
}

module.exports = {
  connectToWhatsApp,
  enviarWhatsApp,
  enviarWhatsAppImage,
  normalizarTelefono,
  getWhatsAppStatus,
  desvincularWhatsApp,
  generateGroupInviteLink
};
