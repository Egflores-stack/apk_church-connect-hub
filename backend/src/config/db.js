const { Pool } = require("pg");
const { DATABASE_URL, DB_CONNECTION_TIMEOUT_MS, DB_SSL, isProduction } = require("../config");

const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MS,
  ssl: DB_SSL ? { rejectUnauthorized: false } : false,
});

if (!process.env.DB_PASSWORD && !process.env.DATABASE_URL && isProduction) {
  console.warn("[WARN] DB_PASSWORD o DATABASE_URL no esta configurada. Configurala en produccion.");
}

pool.on("error", (error) => {
  console.error("[ERROR] Conexion PostgreSQL inactiva:", error.message);
});

module.exports = { pool };
