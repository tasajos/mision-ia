-- Agrega columna para la selfie del estudiante (base64)
-- mysql -u root -p mision_ia < migration_foto.sql

USE mision_ia;

ALTER TABLE sessions
  ADD COLUMN photo_url MEDIUMTEXT DEFAULT NULL AFTER team_name;
