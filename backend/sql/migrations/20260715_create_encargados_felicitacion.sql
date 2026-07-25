-- ── FASE 3: Encargados de Felicitación Interna (rotación mensual) ──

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

-- Encargados de felicitación interna
INSERT INTO encargados_felicitacion_interna (nombre, telefono, orden, activo)
SELECT 'Scarleth Gomez', '77412349', 1, true
WHERE NOT EXISTS (SELECT 1 FROM encargados_felicitacion_interna WHERE nombre = 'Scarleth Gomez');

INSERT INTO encargados_felicitacion_interna (nombre, telefono, orden, activo)
SELECT 'Natasha Largaespada', '58685326', 2, true
WHERE NOT EXISTS (SELECT 1 FROM encargados_felicitacion_interna WHERE nombre = 'Natasha Largaespada');

-- Ancla de rotación: julio 2026 le corresponde a Scarleth (orden 1)
INSERT INTO config_rotacion_felicitacion (mes_referencia, encargado_referencia_id)
SELECT '2026-07-01', id FROM encargados_felicitacion_interna
WHERE nombre = 'Scarleth Gomez'
  AND NOT EXISTS (SELECT 1 FROM config_rotacion_felicitacion)
LIMIT 1;
