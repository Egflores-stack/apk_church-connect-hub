-- ============================================================
-- Migración: Agregar 'digitador' al CHECK constraint de
-- chat_messages.tipo_usuario
-- Fecha: 2026-07-13
-- Descripción: El constraint chat_messages_tipo_usuario_check
-- no incluía el valor 'digitador', causando que TODOS los
-- mensajes enviados por usuarios con rol digitador fallaran
-- al insertarse en la base de datos.
-- ============================================================

-- 1. Eliminar el constraint viejo (si existe)
ALTER TABLE chat_messages
DROP CONSTRAINT IF EXISTS chat_messages_tipo_usuario_check;

-- 2. Crear el constraint nuevo con todos los valores permitidos
ALTER TABLE chat_messages
ADD CONSTRAINT chat_messages_tipo_usuario_check
CHECK (tipo_usuario IN ('admin', 'supervisor', 'digitador', 'maestro', 'staff'));
