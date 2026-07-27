const { sendError } = require("../http");

/**
 * Simple in-memory rate limiter.
 *
 * RATE_LIMIT_MAX  — max requests per window (default 20)
 * RATE_LIMIT_WINDOW_MS — window duration in ms (default 60 000 = 1 min)
 */
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX) || 20;
const RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000;

const buckets = new Map();

function rateLimit(req, res, next) {
  const key = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown";
  const now = Date.now();

  let entry = buckets.get(key);
  if (!entry || now - entry.start > RATE_LIMIT_WINDOW_MS) {
    entry = { count: 0, start: now };
    buckets.set(key, entry);
  }

  entry.count += 1;

  res.setHeader("X-RateLimit-Limit", RATE_LIMIT_MAX);
  res.setHeader("X-RateLimit-Remaining", Math.max(0, RATE_LIMIT_MAX - entry.count));

  if (entry.count > RATE_LIMIT_MAX) {
    sendError(res, 429, "Demasiadas solicitudes. Intenta de nuevo mas tarde.", {
      operation: "rateLimit",
      resource: req.url,
      code: "RATE_LIMIT_EXCEEDED",
    });
    return;
  }

  next();
}

/**
 * Dedicated rate limiter for POST /api/auth/login to prevent brute-force attacks.
 * Default limit: 5 attempts per 15 minutes per IP.
 */
const LOGIN_RATE_LIMIT_MAX = Number(process.env.LOGIN_RATE_LIMIT_MAX) || 5;
const LOGIN_RATE_LIMIT_WINDOW_MS = Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS) || 900_000; // 15 minutes

const loginBuckets = new Map();

function loginRateLimit(req, res, next) {
  const key = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown";
  const now = Date.now();

  let entry = loginBuckets.get(key);
  if (!entry || now - entry.start > LOGIN_RATE_LIMIT_WINDOW_MS) {
    entry = { count: 0, start: now };
    loginBuckets.set(key, entry);
  }

  entry.count += 1;

  res.setHeader("X-RateLimit-Limit", LOGIN_RATE_LIMIT_MAX);
  res.setHeader("X-RateLimit-Remaining", Math.max(0, LOGIN_RATE_LIMIT_MAX - entry.count));

  if (entry.count > LOGIN_RATE_LIMIT_MAX) {
    sendError(res, 429, "Demasiados intentos de inicio de sesión. Por favor, intenta de nuevo en 15 minutos.", {
      operation: "loginRateLimit",
      resource: req.url,
      code: "LOGIN_RATE_LIMIT_EXCEEDED",
    });
    return;
  }

  next();
}

/**
 * Cleanup old buckets every 5 minutes to prevent memory leaks.
 */
setInterval(() => {
  const now = Date.now();
  const cutoffGeneral = now - RATE_LIMIT_WINDOW_MS;
  for (const [key, entry] of buckets) {
    if (entry.start < cutoffGeneral) {
      buckets.delete(key);
    }
  }

  const cutoffLogin = now - LOGIN_RATE_LIMIT_WINDOW_MS;
  for (const [key, entry] of loginBuckets) {
    if (entry.start < cutoffLogin) {
      loginBuckets.delete(key);
    }
  }
}, 300_000).unref();

module.exports = { rateLimit, loginRateLimit };
