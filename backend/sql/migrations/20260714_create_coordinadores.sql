-- ── FASE 2: Tabla de Coordinadores con Rotación Automática ──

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

-- Insertar valor inicial: se asume lunes 2026-07-13 con grupo A
-- (EDWIN debe confirmar y ajustar esta fecha/grupo real antes de aplicar)
INSERT INTO config_rotacion_coordinadores (id, fecha_referencia, grupo_referencia)
VALUES (1, '2026-07-13', 'A')
ON CONFLICT (id) DO NOTHING;
