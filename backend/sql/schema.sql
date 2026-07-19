CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password TEXT NOT NULL,
  fecha_cumpleanos DATE,
  role VARCHAR(30) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  creado_en TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE users
DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'supervisor', 'digitador', 'visualizador', 'maestro'));

ALTER TABLE users
ADD COLUMN IF NOT EXISTS fecha_cumpleanos DATE;

CREATE TABLE IF NOT EXISTS maestros (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  telefono VARCHAR(30),
  email VARCHAR(150) UNIQUE,
  fecha_cumpleanos DATE,
  genero VARCHAR(20),
  grupo VARCHAR(20),
  grupo_trabajo VARCHAR(20),
  turno VARCHAR(20) NOT NULL CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d')),
  estado VARCHAR(20) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  creado_en TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE maestros
ADD COLUMN IF NOT EXISTS grupo VARCHAR(20);

ALTER TABLE maestros
ADD COLUMN IF NOT EXISTS genero VARCHAR(20);

ALTER TABLE maestros
ADD COLUMN IF NOT EXISTS grupo_trabajo VARCHAR(20);

ALTER TABLE maestros
ADD COLUMN IF NOT EXISTS grupo_rotacion VARCHAR(20);

CREATE TABLE IF NOT EXISTS ninos (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  fecha_nacimiento DATE,
  genero VARCHAR(20),
  foto_url TEXT,
  grupo VARCHAR(20) NOT NULL,
  grupo_trabajo VARCHAR(20),
  turno VARCHAR(20) NOT NULL CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d')),
  responsable VARCHAR(150),
  telefono_responsable VARCHAR(30),
  estado VARCHAR(20) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  creado_en TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE ninos
ADD COLUMN IF NOT EXISTS genero VARCHAR(20);

ALTER TABLE ninos
ADD COLUMN IF NOT EXISTS grupo_trabajo VARCHAR(20);

ALTER TABLE ninos
ADD COLUMN IF NOT EXISTS foto_url TEXT;

CREATE TABLE IF NOT EXISTS asistencias (
  id SERIAL PRIMARY KEY,
  fecha DATE NOT NULL,
  turno VARCHAR(20) NOT NULL CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d')),
  grupo_trabajo VARCHAR(20),
  nino_id INTEGER NOT NULL REFERENCES ninos(id) ON DELETE CASCADE,
  maestro_id INTEGER REFERENCES maestros(id) ON DELETE SET NULL,
  presente BOOLEAN NOT NULL DEFAULT FALSE,
  maestro_presente BOOLEAN NOT NULL DEFAULT FALSE,
  registrado_por VARCHAR(150) NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT asistencias_unicas UNIQUE (fecha, turno, nino_id)
);

ALTER TABLE asistencias
ADD COLUMN IF NOT EXISTS justificacion VARCHAR(200);

ALTER TABLE asistencias
ADD COLUMN IF NOT EXISTS grupo_trabajo VARCHAR(20);

CREATE TABLE IF NOT EXISTS asistencias_maestros (
  id SERIAL PRIMARY KEY,
  fecha DATE NOT NULL,
  turno VARCHAR(20) NOT NULL CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d')),
  grupo_trabajo VARCHAR(20),
  maestro_id INTEGER NOT NULL REFERENCES maestros(id) ON DELETE CASCADE,
  presente BOOLEAN NOT NULL DEFAULT FALSE,
  registrado_por VARCHAR(150) NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT asistencias_maestros_unicas UNIQUE (fecha, turno, maestro_id)
);

ALTER TABLE asistencias_maestros
ADD COLUMN IF NOT EXISTS grupo_trabajo VARCHAR(20);

ALTER TABLE asistencias_maestros
ADD COLUMN IF NOT EXISTS justificacion VARCHAR(200);

CREATE TABLE IF NOT EXISTS staff (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  telefono VARCHAR(30),
  email VARCHAR(150) UNIQUE,
  fecha_cumpleanos DATE,
  genero VARCHAR(20),
  cargo VARCHAR(100) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  creado_en TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS asistencias_staff (
  id SERIAL PRIMARY KEY,
  fecha DATE NOT NULL,
  turno VARCHAR(20) NOT NULL CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d')),
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  presente BOOLEAN NOT NULL DEFAULT FALSE,
  registrado_por VARCHAR(150) NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT asistencias_staff_unicas UNIQUE (fecha, turno, staff_id)
);

CREATE TABLE IF NOT EXISTS notification_settings (
  id INTEGER PRIMARY KEY,
  app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  wasender_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  google_calendar_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  days_before INTEGER NOT NULL DEFAULT 7,
  recipients_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  wasender_base_url TEXT NOT NULL DEFAULT 'https://www.wasenderapi.com',
  wasender_api_key TEXT,
  google_calendar_id TEXT,
  google_service_account_json TEXT,
  coordinator_phone TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS birthday_reminder_logs (
  id SERIAL PRIMARY KEY,
  reminder_date DATE NOT NULL,
  entity_type VARCHAR(30) NOT NULL,
  entity_id INTEGER NOT NULL,
  channel VARCHAR(30) NOT NULL,
  target TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT birthday_reminder_unique UNIQUE (reminder_date, entity_type, entity_id, channel, target)
);

CREATE TABLE IF NOT EXISTS calendar_birthday_events (
  id SERIAL PRIMARY KEY,
  entity_type VARCHAR(30) NOT NULL,
  entity_id INTEGER NOT NULL,
  calendar_event_id TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT calendar_birthday_unique UNIQUE (entity_type, entity_id)
);

CREATE TABLE IF NOT EXISTS app_notifications (
  id SERIAL PRIMARY KEY,
  type VARCHAR(30) NOT NULL,
  entity_type VARCHAR(30) NOT NULL,
  entity_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  trigger_date DATE NOT NULL,
  birthday_date DATE NOT NULL,
  days_until INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT app_notifications_unique UNIQUE (type, entity_type, entity_id, trigger_date)
);

CREATE TABLE IF NOT EXISTS servicios (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL UNIQUE,
  dia_semana VARCHAR(20) NOT NULL,
  hora TIME NOT NULL,
  tipo VARCHAR(20) NOT NULL DEFAULT 'regular' CHECK (tipo IN ('regular', 'especial')),
  fecha_especial DATE,
  duracion_minutos INTEGER NOT NULL DEFAULT 90,
  cierre_automatico BOOLEAN NOT NULL DEFAULT TRUE,
  estado VARCHAR(20) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  creado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ WHATSAPP INTEGRATION LOGS ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
CREATE TABLE IF NOT EXISTS whatsapp_logs (
  id SERIAL PRIMARY KEY,
  telefono VARCHAR(30) NOT NULL,
  tipo VARCHAR(50) NOT NULL,
  mensaje TEXT NOT NULL,
  estado VARCHAR(20) NOT NULL CHECK (estado IN ('Enviado', 'Fallido')),
  error_interno TEXT,
  enviado_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Migration/Updates for existing database
ALTER TABLE whatsapp_logs ADD COLUMN IF NOT EXISTS telefono VARCHAR(30);
ALTER TABLE whatsapp_logs ADD COLUMN IF NOT EXISTS tipo VARCHAR(50);
ALTER TABLE whatsapp_logs ADD COLUMN IF NOT EXISTS estado VARCHAR(20);
ALTER TABLE whatsapp_logs ADD COLUMN IF NOT EXISTS error_interno TEXT;
ALTER TABLE whatsapp_logs ADD COLUMN IF NOT EXISTS enviado_at TIMESTAMP DEFAULT NOW();

-- Update existing rows (if any) to have non-null values
UPDATE whatsapp_logs SET telefono = destinatario WHERE telefono IS NULL AND destinatario IS NOT NULL;
UPDATE whatsapp_logs SET tipo = 'NotificaciÃƒÆ’Ã‚Â³n' WHERE tipo IS NULL;
UPDATE whatsapp_logs SET estado = CASE WHEN exito = TRUE THEN 'Enviado' ELSE 'Fallido' END WHERE estado IS NULL;
UPDATE whatsapp_logs SET error_interno = error WHERE error_interno IS NULL;
UPDATE whatsapp_logs SET enviado_at = creado_en WHERE enviado_at IS NULL;

-- Set constraints on migrated columns
ALTER TABLE whatsapp_logs ALTER COLUMN telefono SET NOT NULL;
ALTER TABLE whatsapp_logs ALTER COLUMN tipo SET NOT NULL;
ALTER TABLE whatsapp_logs ALTER COLUMN estado SET NOT NULL;

-- Drop check constraint if exists first and then add check constraint
ALTER TABLE whatsapp_logs DROP CONSTRAINT IF EXISTS whatsapp_logs_estado_check;
ALTER TABLE whatsapp_logs ADD CONSTRAINT whatsapp_logs_estado_check CHECK (estado IN ('Enviado', 'Fallido'));

-- MigraciÃƒÆ’Ã‚Â³n: Agregar columna cierre_automatico a servicios
ALTER TABLE servicios ADD COLUMN IF NOT EXISTS cierre_automatico BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE servicios SET cierre_automatico = FALSE WHERE nombre = 'Domingo 10AM';

ALTER TABLE servicios ADD COLUMN IF NOT EXISTS duracion_minutos INTEGER NOT NULL DEFAULT 90;

INSERT INTO servicios (nombre, dia_semana, hora, tipo, fecha_especial, estado)
VALUES
  ('Domingo 8AM', 'domingo', '08:00', 'regular', NULL, 'activo'),
  ('Domingo 10AM', 'domingo', '10:00', 'regular', NULL, 'activo'),
  ('Domingo 2PM', 'domingo', '14:00', 'regular', NULL, 'activo'),
  ('Miercoles Noche', 'miercoles', '19:00', 'regular', NULL, 'activo')
ON CONFLICT (nombre) DO NOTHING;

CREATE TABLE IF NOT EXISTS system_catalogs (
  id INTEGER PRIMARY KEY,
  aulas JSONB NOT NULL DEFAULT '["3-6","7-9","10-12"]'::jsonb,
  turnos JSONB NOT NULL DEFAULT '["grupo-a","grupo-b","grupo-c","grupo-d"]'::jsonb,
  roles JSONB NOT NULL DEFAULT '["admin","supervisor","digitador","visualizador","maestro"]'::jsonb,
  edades JSONB NOT NULL DEFAULT '[{"label":"3-6 anos","min":3,"max":6},{"label":"7-9 anos","min":7,"max":9},{"label":"10-12 anos","min":10,"max":12}]'::jsonb,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

INSERT INTO notification_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO system_catalogs (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ MIGRACIONES DE ACTUALIZACIÃƒÆ’Ã¢â‚¬Å“N DE CONSTRAINTS Y DATOS EXISTENTES ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

-- Drop old check constraints if they exist
ALTER TABLE maestros DROP CONSTRAINT IF EXISTS maestros_turno_check;
ALTER TABLE maestros ADD CONSTRAINT maestros_turno_check CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d'));

ALTER TABLE ninos DROP CONSTRAINT IF EXISTS ninos_turno_check;
ALTER TABLE ninos ADD CONSTRAINT ninos_turno_check CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d'));

ALTER TABLE asistencias DROP CONSTRAINT IF EXISTS asistencias_turno_check;
ALTER TABLE asistencias ADD CONSTRAINT asistencias_turno_check CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d'));

ALTER TABLE asistencias_maestros DROP CONSTRAINT IF EXISTS asistencias_maestros_turno_check;
ALTER TABLE asistencias_maestros ADD CONSTRAINT asistencias_maestros_turno_check CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d'));

ALTER TABLE asistencias_staff DROP CONSTRAINT IF EXISTS asistencias_staff_turno_check;
ALTER TABLE asistencias_staff ADD CONSTRAINT asistencias_staff_turno_check CHECK (turno IN ('manana', 'tarde', 'grupo-a', 'grupo-b', 'grupo-c', 'grupo-d'));

ALTER TABLE asistencias_staff ADD COLUMN IF NOT EXISTS servicio_id INTEGER REFERENCES servicios(id) ON DELETE SET NULL;
ALTER TABLE asistencias_staff DROP CONSTRAINT IF EXISTS asistencias_staff_unicas;
ALTER TABLE asistencias_staff ADD CONSTRAINT asistencias_staff_unicas UNIQUE (fecha, servicio_id, staff_id);

-- Actualizar registros existentes a los nuevos grupos
UPDATE maestros SET turno = 'grupo-a' WHERE turno = 'manana';
UPDATE maestros SET turno = 'grupo-b' WHERE turno = 'tarde';
UPDATE ninos SET turno = 'grupo-a' WHERE turno = 'manana';
UPDATE ninos SET turno = 'grupo-b' WHERE turno = 'tarde';
UPDATE asistencias SET turno = 'grupo-a' WHERE turno = 'manana';
UPDATE asistencias SET turno = 'grupo-b' WHERE turno = 'tarde';
UPDATE asistencias_maestros SET turno = 'grupo-a' WHERE turno = 'manana';
UPDATE asistencias_maestros SET turno = 'grupo-b' WHERE turno = 'tarde';
UPDATE asistencias_staff SET turno = 'grupo-a' WHERE turno = 'manana';
UPDATE asistencias_staff SET turno = 'grupo-b' WHERE turno = 'tarde';

UPDATE asistencias_staff
SET servicio_id = (SELECT id FROM servicios WHERE nombre ILIKE '%' || asistencias_staff.turno || '%' LIMIT 1)
WHERE servicio_id IS NULL;

-- Rango de edad 4-6 -> 3-6
UPDATE ninos SET grupo = '3-6' WHERE grupo = '4-6';
UPDATE maestros SET grupo = '3-6' WHERE grupo = '4-6';
UPDATE system_catalogs SET
  aulas = '["3-6","7-9","10-12"]'::jsonb,
  turnos = '["grupo-a","grupo-b","grupo-c","grupo-d"]'::jsonb,
  roles = '["admin","supervisor","digitador","visualizador","maestro"]'::jsonb,
  edades = '[{"label":"3-6 anos","min":3,"max":6},{"label":"7-9 anos","min":7,"max":9},{"label":"10-12 anos","min":10,"max":12}]'::jsonb
WHERE id = 1;

-- WhatsApp integration - coordinator_phone column
ALTER TABLE notification_settings ADD COLUMN IF NOT EXISTS coordinator_phone TEXT;

-- TelÃƒÆ’Ã‚Â©fono del Encargado de Artes (cumpleaÃƒÆ’Ã‚Â±os de maestro/staff/coordinador)
ALTER TABLE notification_settings ADD COLUMN IF NOT EXISTS telefono_encargado_artes TEXT;

-- Coordinador de Aula (recibe avisos de cumpleaÃƒÆ’Ã‚Â±os de niÃƒÆ’Ã‚Â±os)
ALTER TABLE maestros ADD COLUMN IF NOT EXISTS es_coordinador_ninos BOOLEAN DEFAULT false;

-- NiÃƒÆ’Ã‚Â±os: servicio de asistencia (ParametrizaciÃƒÆ’Ã‚Â³n)
ALTER TABLE ninos ADD COLUMN IF NOT EXISTS servicio_id INTEGER REFERENCES servicios(id);

UPDATE ninos
SET servicio_id = (SELECT id FROM servicios WHERE nombre = 'Domingo 8AM' LIMIT 1)
WHERE servicio_id IS NULL;

-- Staff: grupo de trabajo (A/B/C/D)
ALTER TABLE staff ADD COLUMN IF NOT EXISTS grupo VARCHAR(20);

-- MigraciÃƒÆ’Ã‚Â³n a grupo_trabajo
ALTER TABLE maestros ADD COLUMN IF NOT EXISTS grupo_trabajo VARCHAR(20);
ALTER TABLE ninos ADD COLUMN IF NOT EXISTS grupo_trabajo VARCHAR(20);
ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS grupo_trabajo VARCHAR(20);
ALTER TABLE asistencias_maestros ADD COLUMN IF NOT EXISTS grupo_trabajo VARCHAR(20);

UPDATE maestros SET grupo_trabajo = turno WHERE grupo_trabajo IS NULL;
UPDATE ninos SET grupo_trabajo = turno WHERE grupo_trabajo IS NULL;
UPDATE asistencias SET grupo_trabajo = turno WHERE grupo_trabajo IS NULL;
UPDATE asistencias_maestros SET grupo_trabajo = turno WHERE grupo_trabajo IS NULL;

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ MEJORAS ASISTENCIA ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

-- Agregar columnas de cierre y servicio a asistencias
ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS servicio_id INTEGER REFERENCES servicios(id) ON DELETE SET NULL;
ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS cerrada BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS cerrada_por VARCHAR(150);
ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS cerrada_en TIMESTAMP;
ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS reabierta_manualmente BOOLEAN NOT NULL DEFAULT FALSE;

-- Actualizar restriccion unica para incluir servicio_id en lugar de turno
ALTER TABLE asistencias DROP CONSTRAINT IF EXISTS asistencias_unicas;
ALTER TABLE asistencias ADD CONSTRAINT asistencias_unicas UNIQUE (fecha, servicio_id, nino_id);

-- Lo mismo para asistencias_maestros
ALTER TABLE asistencias_maestros ADD COLUMN IF NOT EXISTS servicio_id INTEGER REFERENCES servicios(id) ON DELETE SET NULL;
ALTER TABLE asistencias_maestros ADD COLUMN IF NOT EXISTS cerrada BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE asistencias_maestros ADD COLUMN IF NOT EXISTS cerrada_por VARCHAR(150);
ALTER TABLE asistencias_maestros ADD COLUMN IF NOT EXISTS cerrada_en TIMESTAMP;
ALTER TABLE asistencias_maestros ADD COLUMN IF NOT EXISTS reabierta_manualmente BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE asistencias_maestros DROP CONSTRAINT IF EXISTS asistencias_maestros_unicas;
ALTER TABLE asistencias_maestros ADD CONSTRAINT asistencias_maestros_unicas UNIQUE (fecha, servicio_id, maestro_id);

-- Migrar datos existentes de turno a servicio_id basandose en el nombre si es posible
-- Esto es aproximado y depende de que los nombres de los servicios coincidan con los antiguos turnos
UPDATE asistencias
SET servicio_id = (SELECT id FROM servicios WHERE nombre ILIKE '%' || asistencias.turno || '%' LIMIT 1)
WHERE servicio_id IS NULL;

UPDATE asistencias_maestros
SET servicio_id = (SELECT id FROM servicios WHERE nombre ILIKE '%' || asistencias_maestros.turno || '%' LIMIT 1)
WHERE servicio_id IS NULL;

-- Fix users_role_check constraint to include digitador and visualizador
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'supervisor', 'digitador', 'visualizador', 'maestro'));

ALTER TABLE users ADD COLUMN IF NOT EXISTS maestro_id INTEGER REFERENCES maestros(id);

ALTER TABLE ninos ALTER COLUMN fecha_nacimiento DROP NOT NULL;

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ PERFORMANCE INDEXES ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
CREATE INDEX IF NOT EXISTS idx_ninos_estado_grupo ON ninos(estado, grupo);
CREATE INDEX IF NOT EXISTS idx_maestros_estado_grupo ON maestros(estado, grupo);
CREATE INDEX IF NOT EXISTS idx_maestros_grupo_trabajo ON maestros(grupo_trabajo);

CREATE INDEX IF NOT EXISTS idx_asistencias_fecha_servicio ON asistencias(fecha, servicio_id);
CREATE INDEX IF NOT EXISTS idx_asistencias_maestros_fecha_servicio ON asistencias_maestros(fecha, servicio_id);

CREATE TABLE IF NOT EXISTS attendance_reopen_requests (
  id SERIAL PRIMARY KEY,
  fecha DATE NOT NULL,
  servicio_id INTEGER NOT NULL REFERENCES servicios(id) ON DELETE CASCADE,
  grupo VARCHAR(20) NOT NULL,
  solicitado_por VARCHAR(150) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  creado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT attendance_reopen_requests_unica UNIQUE (fecha, servicio_id, grupo, estado)
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role VARCHAR(30) PRIMARY KEY,
  access_level VARCHAR(30) NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ MODULO DE PUSH NOTIFICATIONS ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES users(id),
  endpoint TEXT NOT NULL UNIQUE,
  keys_p256dh TEXT NOT NULL,
  keys_auth TEXT NOT NULL,
  dispositivo_info TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  last_used_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_usuario_id ON push_subscriptions(usuario_id);

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ MODULO DE EVENTOS ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

CREATE TABLE IF NOT EXISTS eventos (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(200) NOT NULL,
  descripcion TEXT,
  fecha DATE NOT NULL,
  lugar VARCHAR(200),
  edad_minima INTEGER,
  edad_maxima INTEGER,
  cupos_limite INTEGER,
  inversion DECIMAL(10,2) DEFAULT 0,
  moneda VARCHAR(10) DEFAULT 'C$',
  estado VARCHAR(20) DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo', 'finalizado')),
  creado_en TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evento_inscripciones (
  id SERIAL PRIMARY KEY,
  evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  nino_id INTEGER REFERENCES ninos(id) ON DELETE SET NULL,
  nombre_nino VARCHAR(150),
  edad INTEGER,
  grupo VARCHAR(20),
  responsable VARCHAR(150),
  telefono_responsable VARCHAR(30),
  estado_pago VARCHAR(20) DEFAULT 'pendiente' CHECK (estado_pago IN ('pendiente', 'pagado', 'exonerado')),
  monto_pagado DECIMAL(10,2) DEFAULT 0,
  asistio BOOLEAN DEFAULT FALSE,
  notas TEXT,
  creado_en TIMESTAMP DEFAULT NOW()
);

INSERT INTO eventos (nombre, descripcion, fecha, lugar, edad_minima, edad_maxima, cupos_limite, inversion, moneda)
SELECT 'Campa Retiro GPS - Guiados Por Su Voz', '1 Samuel 3:10 - Habla, SeÃƒÆ’Ã‚Â±or, que tu siervo escucha.', '2026-08-22', 'Centro de CapacitaciÃƒÆ’Ã‚Â³n El Faro, Managua, Nicaragua', 7, 12, NULL, 700, 'C$'
WHERE NOT EXISTS (SELECT 1 FROM eventos WHERE nombre = 'Campa Retiro GPS - Guiados Por Su Voz');

-- Asegurar que los roles admin y supervisor tengan el nuevo permiso de eventos
UPDATE role_permissions
SET permissions = permissions || '["eventos.manage"]'::jsonb
WHERE role IN ('admin', 'supervisor')
AND NOT (permissions @> '["eventos.manage"]'::jsonb);

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ MEJORAS DE EVENTOS ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
ALTER TABLE evento_inscripciones DROP CONSTRAINT IF EXISTS evento_inscripciones_estado_pago_check;
ALTER TABLE evento_inscripciones ADD CONSTRAINT evento_inscripciones_estado_pago_check CHECK (estado_pago IN ('pendiente', 'pagado', 'exonerado', 'abono', 'cancelado'));

ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS autorizacion_firmada BOOLEAN DEFAULT FALSE;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS firma_imagen TEXT;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS firma_fecha TIMESTAMP;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS autorizacion_fisica BOOLEAN DEFAULT FALSE;

-- MEJORA 4: Parentesco del responsable
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS parentesco_responsable VARCHAR(50);
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS parentesco_otro_detalle VARCHAR(100);

-- MEJORA 3: Permitir NULL en grupo (aula) para niÃƒÆ’Ã‚Â±os no recurrentes
ALTER TABLE evento_inscripciones ALTER COLUMN grupo DROP NOT NULL;

-- QR CHECK-IN: Token único para generar QR de check-in
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS qr_token VARCHAR(64);
CREATE INDEX IF NOT EXISTS idx_evento_inscripciones_qr_token ON evento_inscripciones(qr_token);

CREATE TABLE IF NOT EXISTS evento_pagos (
  id SERIAL PRIMARY KEY,
  inscripcion_id INTEGER NOT NULL REFERENCES evento_inscripciones(id) ON DELETE CASCADE,
  monto DECIMAL(10,2) NOT NULL,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('abono', 'pago_completo', 'devolucion')),
  nota TEXT,
  registrado_por VARCHAR(150),
  creado_en TIMESTAMP DEFAULT NOW()
);

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ INTELIGENCIA ARTIFICIAL ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
CREATE TABLE IF NOT EXISTS servicio_resumenes_ia (
  fecha DATE NOT NULL,
  servicio_id INTEGER NOT NULL REFERENCES servicios(id) ON DELETE CASCADE,
  resumen TEXT NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT servicio_resumenes_ia_pkey PRIMARY KEY (fecha, servicio_id)
);

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ SISTEMA DE CHAT POR AULA CON ENRUTAMIENTO AUTOMÃƒÆ’Ã‚ÂTICO ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
CREATE TABLE IF NOT EXISTS chats (
  id SERIAL PRIMARY KEY,
  grupo VARCHAR(20) NOT NULL,
  servicio_id INTEGER NOT NULL REFERENCES servicios(id) ON DELETE CASCADE,
  turno VARCHAR(20),  -- legacy column, nullable ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â chat ahora se organiza por servicio_id
  creado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chats_grupo_servicio_unique UNIQUE (grupo, servicio_id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  usuario_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  tipo_usuario VARCHAR(50) NOT NULL,
  contenido TEXT NOT NULL,
  leido BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chat_messages_tipo_usuario_check CHECK (tipo_usuario IN ('admin', 'supervisor', 'digitador', 'maestro', 'staff'))
);

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ MIGRACIÃƒÆ’Ã¢â‚¬Å“N: chats.servicio_id (faltaba en DBs creadas antes de agregar chat) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
ALTER TABLE chats ADD COLUMN IF NOT EXISTS servicio_id INTEGER REFERENCES servicios(id) ON DELETE CASCADE;
ALTER TABLE chats DROP CONSTRAINT IF EXISTS chats_grupo_servicio_unique;
ALTER TABLE chats ADD CONSTRAINT chats_grupo_servicio_unique UNIQUE (grupo, servicio_id);

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ MIGRACIÃƒÆ’Ã¢â‚¬Å“N: chats.turno nullable (legacy column, chat ahora usa servicio_id) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
ALTER TABLE chats ALTER COLUMN turno DROP NOT NULL;

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ MIGRACIÃƒÆ’Ã¢â‚¬Å“N: chat_messages.tipo_usuario CHECK constraint (incluye digitador) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_tipo_usuario_check;
ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_tipo_usuario_check
  CHECK (tipo_usuario IN ('admin', 'supervisor', 'digitador', 'maestro', 'staff'));

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ FASE 2: Tabla de Coordinadores con RotaciÃƒÆ’Ã‚Â³n AutomÃƒÆ’Ã‚Â¡tica ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
CREATE TABLE IF NOT EXISTS coordinadores (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(255) NOT NULL,
  telefono VARCHAR(20) NOT NULL,
  grupo CHAR(1) NOT NULL CHECK (grupo IN ('A','B','C','D')),
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS config_rotacion_coordinadores (
  id SERIAL PRIMARY KEY,
  fecha_referencia DATE NOT NULL,
  grupo_referencia CHAR(1) NOT NULL CHECK (grupo_referencia IN ('A','B','C','D'))
);

-- Insertar valor inicial si no existe (lunes 2026-07-13, grupo A)
INSERT INTO config_rotacion_coordinadores (id, fecha_referencia, grupo_referencia)
VALUES (1, '2026-07-13', 'A')
ON CONFLICT (id) DO NOTHING;

-- ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ FASE 3: Encargados de FelicitaciÃƒÆ’Ã‚Â³n Interna (rotaciÃƒÆ’Ã‚Â³n mensual) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
CREATE TABLE IF NOT EXISTS encargados_felicitacion_interna (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(255) NOT NULL,
  telefono VARCHAR(20) NOT NULL,
  orden INTEGER NOT NULL,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS config_rotacion_felicitacion (
  id SERIAL PRIMARY KEY,
  mes_referencia DATE NOT NULL,
  encargado_referencia_id INTEGER NOT NULL
    REFERENCES encargados_felicitacion_interna(id)
);

-- Insertar datos iniciales de encargados
INSERT INTO encargados_felicitacion_interna (nombre, telefono, orden, activo)
VALUES
  ('Scarleth Gomez', '77412349', 1, true),
  ('Natasha Largaespada', '58685326', 2, true)
ON CONFLICT DO NOTHING;

-- Ancla de rotaciÃƒÆ’Ã‚Â³n: julio 2026 le corresponde a Scarleth (orden 1)
INSERT INTO config_rotacion_felicitacion (mes_referencia, encargado_referencia_id)
SELECT '2026-07-01', id FROM encargados_felicitacion_interna
WHERE nombre = 'Scarleth Gomez'
AND NOT EXISTS (SELECT 1 FROM config_rotacion_felicitacion);
-- Tabla de control de envios de cumpleanos para evitar duplicados
CREATE TABLE IF NOT EXISTS notificaciones_cumpleanos_enviadas (
  id SERIAL PRIMARY KEY,
  persona_id INTEGER NOT NULL,
  tipo_persona VARCHAR(10) NOT NULL CHECK (tipo_persona IN ('nino','staff')),
  fecha DATE NOT NULL,
  destinatario_telefono VARCHAR(20) NOT NULL,
  enviado_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(persona_id, tipo_persona, fecha, destinatario_telefono)
);