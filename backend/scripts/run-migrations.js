#!/usr/bin/env node
/**
 * run-migrations.js — Control de migraciones automatico
 *
 * USO:
 *   node scripts/run-migrations.js            # Aplica migraciones pendientes
 *   node scripts/run-migrations.js --audit     # Solo auditar, no aplicar
 *   node scripts/run-migrations.js --dry-run   # Mostrar que se aplicaria sin hacerlo
 *
 * Como funciona:
 *   1. Crea la tabla schema_migrations si no existe
 *   2. Lee todos los archivos .sql en sql/migrations/ ordenados por nombre
 *   3. Compara contra los registros en schema_migrations
 *   4. Aplica SOLO los que no estan registrados
 *   5. Registra cada migracion aplicada en schema_migrations
 *
 * Despues de cada git pull, ejecutar:
 *   node scripts/run-migrations.js
 */

const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// ── Cargar .env ────────────────────────────────────────────

function loadEnv() {
  const envPath = path.resolve(__dirname, "../.env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const sep = t.indexOf("=");
    if (sep === -1) continue;
    const key = t.slice(0, sep).trim();
    let val = t.slice(sep + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnv();

function buildDbUrl() {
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

const DATABASE_URL = process.env.DATABASE_URL || buildDbUrl();
if (!DATABASE_URL) {
  console.error("ERROR: No se encontro DATABASE_URL. Configura .env");
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: Number(process.env.DB_CONNECTION_TIMEOUT_MS || 10000),
  ssl: process.env.DB_SSL === "true" || process.env.PGSSLMODE === "require"
    ? { rejectUnauthorized: false }
    : false,
});

const MIGRATIONS_DIR = path.resolve(__dirname, "../sql/migrations");

// ── Modo del script ────────────────────────────────────────

const args = process.argv.slice(2);
const ONLY_AUDIT = args.includes("--audit");
const DRY_RUN = args.includes("--dry-run");

// ── Funciones core ─────────────────────────────────────────

async function ensureTrackingTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMP DEFAULT NOW(),
      checksum VARCHAR(64)
    )
  `);
}

async function getAppliedMigrations() {
  const result = await pool.query("SELECT filename, checksum FROM schema_migrations ORDER BY filename");
  const map = {};
  for (const row of result.rows) {
    map[row.filename] = row.checksum;
  }
  return map;
}

function getMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    console.error(`ERROR: No existe el directorio ${MIGRATIONS_DIR}`);
    process.exit(1);
  }
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith(".sql"))
    .sort();
}

function checksum(content) {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex").substring(0, 16);
}

async function main() {
  console.log("");
  console.log("  ╔══════════════════════════════════════════════╗");
  console.log("  ║   CHURCH CONNECT HUB — RUN MIGRATIONS       ║");
  console.log("  ╚══════════════════════════════════════════════╝");
  console.log("");

  // 1. Conectar
  try {
    await pool.query("SELECT 1");
    console.log("  ✓ Conectado a la base de datos\n");
  } catch (err) {
    console.error("  ✗ Error de conexion:", err.message);
    console.error("");
    console.error("  Asegurate de que el .env tenga las credenciales correctas.");
    console.error("  En produccion (VPS), verifica DATABASE_URL o DB_HOST/DB_USER/DB_PASSWORD/DB_NAME");
    process.exit(1);
  }

  // 2. Asegurar tabla de control
  await ensureTrackingTable();
  const applied = await getAppliedMigrations();
  const files = getMigrationFiles();

  // 3. Auditoria
  console.log("  Archivos de migracion encontrados:", files.length);
  console.log("  Migraciones ya registradas en DB:", Object.keys(applied).length);
  console.log("");

  const pending = [];
  const modified = [];

  for (const file of files) {
    const filePath = path.join(MIGRATIONS_DIR, file);
    const content = fs.readFileSync(filePath, "utf8");
    const chk = checksum(content);

    if (!applied[file]) {
      pending.push({ file, content, checksum: chk });
    } else if (applied[file] !== chk) {
      modified.push({ file, content, checksum: chk, expectedChecksum: applied[file] });
    }
  }

  // 4. Reporte
  if (pending.length === 0 && modified.length === 0) {
    console.log("  ✅ TODAS LAS MIGRACIONES ESTAN APLICADAS Y AL DIA.");
    console.log("  No hay nada que ejecutar.\n");
    await pool.end();
    return;
  }

  if (pending.length > 0) {
    console.log(`  📄 Migraciones PENDIENTES (${pending.length}):`);
    console.log("");
    for (const p of pending) {
      console.log(`     ${p.file}`);
    }
    console.log("");
  }

  if (modified.length > 0) {
    console.log(`  ⚠️  Migraciones MODIFICADAS (checksum distinto al aplicado) (${modified.length}):`);
    console.log("");
    for (const m of modified) {
      console.log(`     ${m.file}`);
      console.log(`        checksum actual: ${m.checksum}`);
      console.log(`        checksum DB:     ${m.expectedChecksum}`);
    }
    console.log("");
    console.log("  Estas migraciones ya se aplicaron pero su contenido cambio.");
    console.log("  Si el cambio es intencional, reconsidera crear una nueva migracion.");
    console.log("");
  }

  if (ONLY_AUDIT || DRY_RUN) {
    console.log(`  Modo: ${ONLY_AUDIT ? "--audit (solo auditoria)" : "--dry-run (solo simulacion)"}`);
    if (DRY_RUN && pending.length > 0) {
      console.log("");
      console.log("  SQL que se ejecutaria:");
      console.log("");
      for (const p of pending) {
        console.log(`  -- === ${p.file} ===`);
        console.log(p.content);
        console.log("");
      }
    }
    await pool.end();
    return;
  }

  // 5. Aplicar pendientes
  console.log("  ──────────────────────────────────────────────");
  console.log("  APLICANDO MIGRACIONES PENDIENTES...");
  console.log("  ──────────────────────────────────────────────\n");

  let successCount = 0;
  let failCount = 0;

  for (const p of pending) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Ejecutar la migracion
      await client.query(p.content);

      // Registrar en schema_migrations
      await client.query(
        "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)",
        [p.file, p.checksum]
      );

      await client.query("COMMIT");
      console.log(`  ✅ ${p.file}  -> APLICADA`);
      successCount++;
    } catch (err) {
      await client.query("ROLLBACK");
      console.log(`  ❌ ${p.file}  -> ERROR: ${err.message}`);
      console.log(`     SQL: ${p.content.substring(0, 200)}...`);
      failCount++;
    } finally {
      client.release();
    }
  }

  // 6. Resumen
  console.log("");
  console.log("  ──────────────────────────────────────────────");
  console.log("  RESUMEN");
  console.log("  ──────────────────────────────────────────────\n");
  console.log(`     Aplicadas:  ${successCount}`);
  console.log(`     Fallidas:   ${failCount}`);
  console.log(`     Pendientes: ${pending.length - successCount}`);
  console.log("");

  if (failCount === 0 && successCount > 0) {
    console.log("  ✅ BASE DE DATOS SINCRONIZADA.");
  } else if (failCount > 0) {
    console.log("  ⚠️  Algunas migraciones fallaron. Revisa los errores arriba.");
  }
  console.log("");

  await pool.end();
}

main().catch(err => {
  console.error("Error fatal:", err);
  process.exit(1);
});
