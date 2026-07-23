console.log(`============================================================`);
console.log(`  AUDITORIA DE MIGRACIONES - CHURCH CONNECT HUB`);
console.log(`============================================================`);
console.log(``);
console.log(`=== INSTRUCCIONES ===`);
console.log(``);
console.log(`1. Conectate a tu VPS por SSH`);
console.log(`2. Navega al directorio del backend:`);
console.log(`   cd /ruta/al/backend`);
console.log(`3. Ejecuta este script con:`);
console.log(`   node scripts/audit-migrations.js`);
console.log(`4. O, si prefieres SQL directo, copia y pega las consultas de`);
console.log(`   verificacion en tu cliente SQL (psql, DBeaver, etc.)`);
console.log(``);

const fs = require("fs");
const path = require("path");

const MIGRATIONS_DIR = path.resolve(__dirname, "../sql/migrations");

const migrations = fs.readdirSync(MIGRATIONS_DIR)
  .filter(f => f.endsWith(".sql"))
  .sort();

console.log(`\n============================================================`);
console.log(`  REPORTE COMPLETO DE MIGRACIONES (basado en archivos)`);
console.log(`============================================================\n`);

console.log(`Total de archivos de migracion: ${migrations.length}\n`);

console.log(`------------------------------------------------------------`);
console.log(`  LISTADO CRONOLOGICO CON CAMBIOS ESPERADOS`);
console.log(`------------------------------------------------------------\n`);

for (const file of migrations) {
  const content = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
  const lines = content.split("\n").filter(l => {
    const t = l.trim();
    return t.startsWith("CREATE") || t.startsWith("ALTER") || t.startsWith("INSERT");
  });

  console.log(`📄 ${file}`);
  for (const line of lines) {
    console.log(`     ${line.trim().substring(0, 120)}`);
  }
  console.log(``);
}

console.log(`------------------------------------------------------------`);
console.log(`  CONSULTAS DE VERIFICACION (ejecutar contra la DB)`);
console.log(`------------------------------------------------------------\n`);

console.log(`-- ========================================`);
console.log(`-- 1. Crear tabla de control (si no existe)`);
console.log(`-- ========================================`);
console.log(`CREATE TABLE IF NOT EXISTS schema_migrations (`);
console.log(`  id SERIAL PRIMARY KEY,`);
console.log(`  filename VARCHAR(255) NOT NULL UNIQUE,`);
console.log(`  applied_at TIMESTAMP DEFAULT NOW(),`);
console.log(`  checksum VARCHAR(64)`);
console.log(`);\n`);

console.log(`-- ========================================`);
console.log(`-- 2. Verificar que tablas/columnas existen`);
console.log(`-- ========================================\n`);

console.log(`-- 20260713: CHECK constraint chat_messages_tipo_usuario_check`);
console.log(`SELECT constraint_name, check_clause`);
console.log(`FROM information_schema.check_constraints`);
console.log(`WHERE constraint_name = 'chat_messages_tipo_usuario_check';\n`);

console.log(`-- 20260714: Tabla coordinadores`);
console.log(`SELECT table_name FROM information_schema.tables`);
console.log(`WHERE table_name IN ('coordinadores', 'config_rotacion_coordinadores');\n`);

console.log(`-- 20260714: Tabla push_subscriptions`);
console.log(`SELECT table_name FROM information_schema.tables`);
console.log(`WHERE table_name = 'push_subscriptions';`);
console.log(`SELECT indexname FROM pg_indexes WHERE indexname = 'idx_push_subscriptions_usuario_id';\n`);

console.log(`-- 20260715: Tabla encargados_felicitacion_interna`);
console.log(`SELECT table_name FROM information_schema.tables`);
console.log(`WHERE table_name IN ('encargados_felicitacion_interna', 'config_rotacion_felicitacion');\n`);

console.log(`-- 20260715: Tabla notificaciones_cumpleanos_enviadas + columna maestros.grupo_rotacion`);
console.log(`SELECT table_name FROM information_schema.tables WHERE table_name = 'notificaciones_cumpleanos_enviadas';`);
console.log(`SELECT column_name FROM information_schema.columns WHERE table_name = 'maestros' AND column_name = 'grupo_rotacion';\n`);

console.log(`-- 20260718: Columna evento_inscripciones.qr_token`);
console.log(`SELECT column_name FROM information_schema.columns WHERE table_name = 'evento_inscripciones' AND column_name = 'qr_token';`);
console.log(`SELECT indexname FROM pg_indexes WHERE indexname = 'idx_evento_inscripciones_qr_token';\n`);

console.log(`-- 20260719: Columna staff.grupo_rotacion`);
console.log(`SELECT column_name FROM information_schema.columns WHERE table_name = 'staff' AND column_name = 'grupo_rotacion';\n`);

console.log(`-- 20260719: Columnas evento_inscripciones.retirado, retirado_at`);
console.log(`SELECT column_name FROM information_schema.columns`);
console.log(`WHERE table_name = 'evento_inscripciones' AND column_name IN ('retirado', 'retirado_at');`);
console.log(`SELECT indexname FROM pg_indexes WHERE indexname = 'idx_evento_inscripciones_retirado';\n`);

console.log(`-- 20260720: Columna maestros.foto_url`);
console.log(`SELECT column_name FROM information_schema.columns WHERE table_name = 'maestros' AND column_name = 'foto_url';\n`);

console.log(`-- 20260720: Columna system_catalogs.whatsapp_groups`);
console.log(`SELECT column_name FROM information_schema.columns WHERE table_name = 'system_catalogs' AND column_name = 'whatsapp_groups';\n`);

console.log(`-- 20260720: Tabla invitaciones_grupo_enviadas`);
console.log(`SELECT table_name FROM information_schema.tables WHERE table_name = 'invitaciones_grupo_enviadas';`);
console.log(`SELECT column_name, is_nullable FROM information_schema.columns`);
console.log(`WHERE table_name = 'invitaciones_grupo_enviadas' AND column_name = 'nino_id';\n`);

console.log(`------------------------------------------------------------`);
console.log(`  COMANDO PARA AUDITAR AUTOMATICAMENTE (CUANDO TENGAS`);
console.log(`  LA CONEXION CONFIGURADA EN .env DE PRODUCCION)`);
console.log(`------------------------------------------------------------\n`);
console.log(`# En tu VPS, con el .env correctamente configurado, ejecuta:`);
console.log(`node scripts/run-migrations.js --audit`);
console.log(`\nO directamente con psql:`);
console.log(`cat scripts/audit.sql | psql -U postgres -d infantil\n`);
