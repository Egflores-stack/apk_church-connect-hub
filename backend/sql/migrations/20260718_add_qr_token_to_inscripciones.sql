-- ── QR CHECK-IN: Agregar columna qr_token a evento_inscripciones ──
ALTER TABLE evento_inscripciones ADD COLUMN IF NOT EXISTS qr_token VARCHAR(64);
CREATE INDEX IF NOT EXISTS idx_evento_inscripciones_qr_token ON evento_inscripciones(qr_token);
