-- ── ASISTENCIA/ENTRADA: Agregar columna asistio_at a de evento_inscripciones ──
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS asistio_at TIMESTAMP;
