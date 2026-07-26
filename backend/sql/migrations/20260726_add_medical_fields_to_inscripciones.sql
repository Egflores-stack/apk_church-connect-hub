-- ── INFORMACIÓN MÉDICA BÁSICA: Agregar 7 columnas a evento_inscripciones ──
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS telefono_alternativo VARCHAR(20);
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS padece_enfermedad BOOLEAN DEFAULT FALSE;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS enfermedad_detalle TEXT;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS presenta_alergias BOOLEAN DEFAULT FALSE;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS alergias_detalle TEXT;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS toma_medicamento BOOLEAN DEFAULT FALSE;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS medicamento_detalle TEXT;