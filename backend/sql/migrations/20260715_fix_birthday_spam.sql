-- ── FASE 0: Tabla de control de envíos de cumpleaños para evitar duplicados ──
CREATE TABLE IF NOT EXISTS notificaciones_cumpleanos_enviadas (
  id SERIAL PRIMARY KEY,
  persona_id INTEGER NOT NULL,
  tipo_persona VARCHAR(10) NOT NULL CHECK (tipo_persona IN ('nino','staff')),
  fecha DATE NOT NULL,
  destinatario_telefono VARCHAR(20) NOT NULL,
  enviado_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(persona_id, tipo_persona, fecha, destinatario_telefono)
);

-- ── FASE 1: Grupo de rotación para maestros (A/B/C/D) ──
ALTER TABLE maestros ADD COLUMN IF NOT EXISTS grupo_rotacion CHAR(1)
  CHECK (grupo_rotacion IN ('A','B','C','D'));
