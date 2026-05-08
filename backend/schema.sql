-- Base de datos para Misión IA: Salva una vida
-- Ejecutar en MySQL: mysql -u root -p < schema.sql

CREATE DATABASE IF NOT EXISTS mision_ia
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE mision_ia;

-- Catálogo de misiones disponibles
CREATE TABLE IF NOT EXISTS missions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(50) NOT NULL UNIQUE,
  title VARCHAR(150) NOT NULL,
  context_prompt TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Sesiones de juego (una por estudiante / equipo)
CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(36) PRIMARY KEY,
  student_name VARCHAR(100) NOT NULL,
  team_name VARCHAR(100),
  mission_type VARCHAR(50) NOT NULL,
  status ENUM('active','finished') DEFAULT 'active',
  final_outcome ENUM('saved','lost','pending') DEFAULT 'pending',
  total_turns INT DEFAULT 0,
  started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  finished_at TIMESTAMP NULL,
  INDEX idx_status (status),
  INDEX idx_mission (mission_type)
);

-- Cada decisión que toma el estudiante en un turno
CREATE TABLE IF NOT EXISTS decisions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(36) NOT NULL,
  turn_number INT NOT NULL,
  scenario_text TEXT NOT NULL,
  options_json JSON NOT NULL,
  choice_made VARCHAR(255),
  ai_evaluation TEXT,
  is_correct BOOLEAN DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  INDEX idx_session (session_id)
);

-- Datos iniciales: misiones disponibles
INSERT INTO missions (type, title, context_prompt) VALUES
('incendio', 'Incendio en el colegio',
 'Hay un incendio en el segundo piso del colegio. Hay humo en los pasillos y un compañero quedó atrapado en un aula. El estudiante tiene que tomar decisiones para salvarlo y evacuar de forma segura.'),
('inundacion', 'Inundación repentina',
 'Una crecida repentina ha inundado las calles cerca del colegio. El nivel del agua sube rápido y hay personas en riesgo. El estudiante debe decidir cómo actuar para mantener a todos a salvo.'),
('paro_cardiaco', 'Paro cardíaco en clase',
 'Un compañero se desmayó en el aula y no responde ni respira con normalidad. La ambulancia tardará 8 minutos. El estudiante debe tomar decisiones de primeros auxilios mientras llega la ayuda.'),
('accidente', 'Accidente de tránsito',
 'Un accidente acaba de ocurrir frente al colegio. Hay un herido consciente y otro que parece más grave. El estudiante debe decidir cómo asistir sin poner en riesgo a más personas.')
ON DUPLICATE KEY UPDATE title=VALUES(title);
