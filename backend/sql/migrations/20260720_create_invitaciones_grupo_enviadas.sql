CREATE TABLE IF NOT EXISTS invitaciones_grupo_enviadas (
  id SERIAL PRIMARY KEY,
  telefono VARCHAR(30) NOT NULL,
  aula VARCHAR(20) NOT NULL,
  nino_id INTEGER NOT NULL REFERENCES ninos(id) ON DELETE CASCADE,
  enviado_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE(telefono, aula)
);
