const path = require("path");
const fs = require("fs");

function loadEnvFile() {
  const envPath = path.resolve(__dirname, "../.env");
  if (!fs.existsSync(envPath)) return;

  const envFile = fs.readFileSync(envPath, "utf8");
  for (const line of envFile.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();
    if (!key || process.env[key] !== undefined) continue;

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

loadEnvFile();

function buildDatabaseUrlFromParts() {
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  const host = process.env.DB_HOST || "localhost";
  const port = process.env.DB_PORT || "5432";
  const database = process.env.DB_NAME;
  if (!user || !database) return null;

  const url = new URL(`postgresql://${host}:${port}/${database}`);
  url.username = user;
  url.password = password || "";
  return url.toString();
}

const isProduction = process.env.NODE_ENV === "production";

const DATABASE_URL = process.env.DATABASE_URL || buildDatabaseUrlFromParts() || "postgresql://localhost:5432/infantil";
const DB_CONNECTION_TIMEOUT_MS = Number(process.env.DB_CONNECTION_TIMEOUT_MS || 10000);
const DB_SSL =
  process.env.DB_SSL === "true" ||
  process.env.PGSSLMODE === "require" ||
  (isProduction && !process.env.DB_SSL && !process.env.PGSSLMODE);
const PORT = Number(process.env.PORT || 4000);
const HOST = process.env.HOST || "0.0.0.0";
const SCHEMA_PATH = path.resolve(__dirname, "../sql/schema.sql");

function resolveAuthSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (isProduction) throw new Error("AUTH_SECRET es obligatorio en produccion.");
  return "dev-only-secret-change-me";
}

const AUTH_SECRET = resolveAuthSecret();

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "";

module.exports = {
  DATABASE_URL,
  DB_CONNECTION_TIMEOUT_MS,
  DB_SSL,
  PORT,
  HOST,
  SCHEMA_PATH,
  AUTH_SECRET,
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY,
  isProduction,
};
