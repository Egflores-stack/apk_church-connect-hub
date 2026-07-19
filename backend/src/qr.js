const crypto = require("crypto");
const QRCode = require("qrcode");

const QR_SECRET = process.env.QR_SECRET || "ch-checkin-secret-change-in-prod";
const QR_PREFIX = "ch-checkin";

function generateQrToken(inscripcionId) {
  const raw = `${inscripcionId}:${Date.now()}:${crypto.randomBytes(16).toString("hex")}`;
  return crypto.createHmac("sha256", QR_SECRET).update(raw).digest("hex").slice(0, 32);
}

function buildQrPayload(eventoId, inscripcionId, token) {
  return `${QR_PREFIX}:${eventoId}:${inscripcionId}:${token}`;
}

function parseQrPayload(data) {
  if (!data || typeof data !== "string") return null;
  const parts = data.split(":");
  if (parts.length < 4 || parts[0] !== QR_PREFIX) return null;
  return {
    eventoId: Number(parts[1]),
    inscripcionId: Number(parts[2]),
    token: parts.slice(3).join(":"),
  };
}

function verifyToken(token, storedToken) {
  if (!token || !storedToken) return false;
  if (token.length !== storedToken.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(storedToken));
  } catch {
    return false;
  }
}

async function generateQrImage(payload) {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 400,
    color: { dark: "#1a1a2e", light: "#ffffff" },
  });
}

module.exports = {
  generateQrToken,
  buildQrPayload,
  parseQrPayload,
  verifyToken,
  generateQrImage,
};
