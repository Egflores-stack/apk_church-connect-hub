-- ── RETIRO/SALIDA: Agregar columnas retirado y retirado_at a evento_inscripciones ──
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS retirado BOOLEAN DEFAULT FALSE;
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS retirado_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_evento_inscripciones_retirado ON evento_inscripciones(retirado);
