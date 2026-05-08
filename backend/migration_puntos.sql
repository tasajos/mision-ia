-- Ejecutar para agregar el sistema de puntos al schema existente
-- mysql -u root -p mision_ia < migration_puntos.sql

USE mision_ia;

ALTER TABLE sessions
  ADD COLUMN total_score INT DEFAULT 0 AFTER total_turns;

ALTER TABLE decisions
  ADD COLUMN points_earned INT DEFAULT 0 AFTER is_correct,
  ADD COLUMN response_time_ms INT DEFAULT NULL AFTER points_earned;
