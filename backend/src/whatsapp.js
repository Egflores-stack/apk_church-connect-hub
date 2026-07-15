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
 * Clean and validate phone number format (must be 10-15 digits with country code)
 * Auto-prefixes +505 (Nicaragua) if the number has 7-9 digits (local format)
 */
function validateAndCleanPhone(phone) {
  if (!phone) return null;
  let cleaned = String(phone).replace(/\D/g, "");
  // Si tiene 7-9 dígitos, probablemente es número local sin código de país
  // Se asume +505 (Nicaragua) por defecto
  if (cleaned.length >= 7 && cleaned.length <= 9) {
    cleaned = `505${cleaned}`;
    console.log(`[whatsapp] Número normalizado con código de país +505: ${cleaned}`);
  }
  // Standard format for WhatsApp jid: country code + number (10 to 15 digits)
  if (cleaned.length >= 10 && cleaned.length <= 15) {
    return cleaned;
  }
  console.warn(`[whatsapp] Número inválido después de normalización: ${phone} -> ${cleaned} (${cleaned.length} dígitos)`);
  return null;
}

/**
 * Query how many messages were successfully sent today
 */
async function getSentCountToday() {
  try {
    const res = await query(
      `SELECT COUNT(*)::int AS total FROM whatsapp_logs
       WHERE creado_en >= CURRENT_DATE AND exito = TRUE`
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
async function logWhatsApp(phone, message, success, errorMsg = null) {
  try {
    await query(
      `INSERT INTO whatsapp_logs (destinatario, mensaje, exito, error, creado_en)
       VALUES ($1, $2, $3, $4, NOW())`,
      [phone, message, success, errorMsg]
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
async function sendWhatsAppDirectly(phone, message) {
  if (!sock || connectionStatus !== "connected") {
    const errMsg = "WhatsApp no está conectado.";
    console.error(`[whatsapp] ${errMsg} Mensaje no enviado a ${phone}`);
    await logWhatsApp(phone, message, false, errMsg);
    return false;
  }

  // Apply subtle variations
  const finalMessage = varyMessage(message);

  try {
    const jid = `${phone}@s.whatsapp.net`;
    console.log(`[whatsapp] Enviando mensaje a ${jid}...`);

    await sock.sendMessage(jid, { text: finalMessage });

    await logWhatsApp(phone, finalMessage, true);
    console.log(`[whatsapp] Mensaje enviado con éxito a ${phone}`);
    return true;
  } catch (err) {
    console.error(`[whatsapp] Error al enviar mensaje a ${phone}:`, err.message);
    await logWhatsApp(phone, finalMessage, false, err.message);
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
    const { phone, message, resolve } = item;

    const result = await sendWhatsAppDirectly(phone, message);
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
function queueWhatsApp(phone, message) {
  return new Promise((resolve) => {
    messageQueue.push({ phone, message, resolve });
    processQueue();
  });
}

/**
 * Central, reusable function to send a WhatsApp message
 */
async function enviarWhatsApp(numero, mensaje) {
  // 1. Validate format
  const cleanPhone = validateAndCleanPhone(numero);
  if (!cleanPhone) {
    console.warn(`[whatsapp] Formato de número inválido: ${numero}`);
    await logWhatsApp(String(numero), mensaje, false, "Número de teléfono inválido (debe tener entre 10 y 15 dígitos con código de país)");
    return false;
  }

  // 2. Check daily limit
  const countToday = await getSentCountToday();
  if (countToday >= DAILY_LIMIT) {
    const limitMsg = `Límite diario de mensajes alcanzado (${DAILY_LIMIT}).`;
    console.warn(`[whatsapp] ${limitMsg} Mensaje no enviado a ${cleanPhone}`);
    await logWhatsApp(cleanPhone, mensaje, false, limitMsg);
    return false;
  }

  // 3. Send using the queue to guarantee serialization & random delays
  return queueWhatsApp(cleanPhone, mensaje);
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

module.exports = {
  connectToWhatsApp,
  enviarWhatsApp,
  getWhatsAppStatus,
  desvincularWhatsApp
};
