ALTER TABLE system_catalogs
ADD COLUMN IF NOT EXISTS whatsapp_groups JSONB NOT NULL DEFAULT '{}'::jsonb;
