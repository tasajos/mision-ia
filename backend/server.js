import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import 'dotenv/config';
import { db, testConnection } from './db.js';
import { generarEscenarioInicial, evaluarDecisionYContinuar } from './aiService.js';
import { addClient, broadcast } from './liveEvents.js';

const app = express();
app.use(cors());
app.use(express.json());

const MAX_TURNS = 4;
const TURN_TIMEOUT_MS = 30000;       // 30s por turno
const SESSION_TIMEOUT_MS = 600000;   // 10 min por sesión

// ─── Sistema de puntos ─────────────────────────────────────────────────
function calcularPuntos({ isCorrect, responseTimeMs }) {
  if (!isCorrect) return 0;
  let pts = 100;
  if (responseTimeMs != null) {
    if (responseTimeMs < 15000) pts += 50;
    else if (responseTimeMs < 30000) pts += 25;
  }
  return pts;
}

// Memoria del momento en que se entregó cada turno (para medir tiempo de respuesta)
const turnStartedAt = new Map();

// ─── 1. Listar misiones ────────────────────────────────────────────────
app.get('/api/config', (req, res) => {
  res.json({
    turn_timeout_ms: TURN_TIMEOUT_MS,
    session_timeout_ms: SESSION_TIMEOUT_MS,
    max_turns: MAX_TURNS,
  });
});

app.get('/api/missions', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT type, title FROM missions');
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error obteniendo misiones' });
  }
});

// ─── 2. Iniciar sesión ─────────────────────────────────────────────────
app.post('/api/sessions', async (req, res) => {
  const { student_name, team_name, mission_type, photo_url } = req.body;
  if (!student_name || !mission_type) {
    return res.status(400).json({ error: 'Faltan datos' });
  }

  // Limitar tamaño de la foto a ~200KB (para no saturar la DB)
  let safePhoto = null;
  if (photo_url && typeof photo_url === 'string' && photo_url.startsWith('data:image/')) {
    if (photo_url.length < 300000) {
      safePhoto = photo_url;
    }
  }

  try {
    const [missions] = await db.query(
      'SELECT title, context_prompt FROM missions WHERE type = ?',
      [mission_type]
    );
    if (missions.length === 0) return res.status(404).json({ error: 'Misión no encontrada' });
    const mission = missions[0];

    const sessionId = uuidv4();
    await db.query(
      `INSERT INTO sessions (id, student_name, team_name, photo_url, mission_type)
       VALUES (?, ?, ?, ?, ?)`,
      [sessionId, student_name, team_name || null, safePhoto, mission_type]
    );

    const aiResponse = await generarEscenarioInicial(mission.context_prompt, mission.title);

    const [insertResult] = await db.query(
      `INSERT INTO decisions (session_id, turn_number, scenario_text, options_json)
       VALUES (?, 1, ?, ?)`,
      [sessionId, aiResponse.scenario, JSON.stringify(aiResponse.options)]
    );
    turnStartedAt.set(insertResult.insertId, Date.now());

    broadcast('session_started', {
      session_id: sessionId,
      student_name,
      team_name,
      mission_type,
      mission_title: mission.title,
      started_at: new Date().toISOString(),
    });

    res.json({
      session_id: sessionId,
      mission_title: mission.title,
      turn_number: 1,
      scenario: aiResponse.scenario,
      options: aiResponse.options,
      max_turns: MAX_TURNS,
    });
  } catch (err) {
    console.error('Error iniciando sesión:', err);
    res.status(500).json({ error: 'Error iniciando la misión' });
  }
});

// ─── 3. Procesar decisión ──────────────────────────────────────────────
app.post('/api/sessions/:id/decide', async (req, res) => {
  const sessionId = req.params.id;
  const { choice_id } = req.body;
  if (!choice_id) return res.status(400).json({ error: 'Falta choice_id' });

  try {
    const [sessions] = await db.query(
      `SELECT s.*, m.title, m.context_prompt
       FROM sessions s JOIN missions m ON s.mission_type = m.type
       WHERE s.id = ?`,
      [sessionId]
    );
    if (sessions.length === 0) return res.status(404).json({ error: 'Sesión no encontrada' });
    const session = sessions[0];
    if (session.status === 'finished') return res.status(400).json({ error: 'Sesión terminada' });

    const [decisions] = await db.query(
      `SELECT * FROM decisions WHERE session_id = ? ORDER BY turn_number ASC`,
      [sessionId]
    );
    const currentDecision = decisions[decisions.length - 1];
    if (currentDecision.choice_made) return res.status(400).json({ error: 'Ya respondiste' });

    const options = typeof currentDecision.options_json === 'string'
      ? JSON.parse(currentDecision.options_json)
      : currentDecision.options_json;
    const chosen = options.find(o => o.id === choice_id);
    if (!chosen) return res.status(400).json({ error: 'choice_id inválido' });

    // Tiempo de respuesta
    const startTs = turnStartedAt.get(currentDecision.id);
    const responseTimeMs = startTs ? Date.now() - startTs : null;
    turnStartedAt.delete(currentDecision.id);

    const history = decisions.map(d => ({
      scenario_text: d.scenario_text,
      options: typeof d.options_json === 'string' ? JSON.parse(d.options_json) : d.options_json,
      choice_made: d.id === currentDecision.id ? `${choice_id}: ${chosen.text}` : d.choice_made,
    }));

    const aiResponse = await evaluarDecisionYContinuar({
      missionTitle: session.title,
      missionContext: session.context_prompt,
      history,
      currentTurn: currentDecision.turn_number,
      maxTurns: MAX_TURNS,
    });

    const pointsEarned = calcularPuntos({
      isCorrect: aiResponse.is_correct,
      responseTimeMs,
    });

    await db.query(
      `UPDATE decisions
       SET choice_made=?, ai_evaluation=?, is_correct=?, points_earned=?, response_time_ms=?
       WHERE id=?`,
      [`${choice_id}: ${chosen.text}`, aiResponse.evaluation, aiResponse.is_correct,
       pointsEarned, responseTimeMs, currentDecision.id]
    );

    await db.query(
      `UPDATE sessions SET total_score = total_score + ? WHERE id = ?`,
      [pointsEarned, sessionId]
    );

    // 🔴 Evento en vivo: nueva decisión
    broadcast('decision', {
      session_id: sessionId,
      student_name: session.student_name,
      team_name: session.team_name,
      mission_type: session.mission_type,
      mission_title: session.title,
      turn_number: currentDecision.turn_number,
      choice_text: chosen.text,
      choice_id,
      is_correct: aiResponse.is_correct,
      evaluation: aiResponse.evaluation,
      points_earned: pointsEarned,
      response_time_ms: responseTimeMs,
      timestamp: new Date().toISOString(),
    });

    if (currentDecision.turn_number >= MAX_TURNS) {
      const finalBonus = aiResponse.final_outcome === 'saved' ? 200 : 0;
      await db.query(
        `UPDATE sessions
         SET status='finished', final_outcome=?, finished_at=NOW(),
             total_turns=?, total_score = total_score + ?
         WHERE id=?`,
        [aiResponse.final_outcome, MAX_TURNS, finalBonus, sessionId]
      );

      const [[{ total_score }]] = await db.query(
        `SELECT total_score FROM sessions WHERE id=?`, [sessionId]
      );

      broadcast('session_finished', {
        session_id: sessionId,
        student_name: session.student_name,
        team_name: session.team_name,
        mission_title: session.title,
        final_outcome: aiResponse.final_outcome,
        total_score,
        bonus: finalBonus,
        lesson: aiResponse.lesson,
      });

      broadcast('podium_update', await obtenerPodio());

      return res.json({
        finished: true,
        evaluation: aiResponse.evaluation,
        is_correct: aiResponse.is_correct,
        points_earned: pointsEarned,
        final_bonus: finalBonus,
        total_score,
        final_outcome: aiResponse.final_outcome,
        final_narrative: aiResponse.final_narrative,
        lesson: aiResponse.lesson,
      });
    }

    const nextTurn = currentDecision.turn_number + 1;
    const [insertResult] = await db.query(
      `INSERT INTO decisions (session_id, turn_number, scenario_text, options_json)
       VALUES (?, ?, ?, ?)`,
      [sessionId, nextTurn, aiResponse.scenario, JSON.stringify(aiResponse.options)]
    );
    turnStartedAt.set(insertResult.insertId, Date.now());

    broadcast('podium_update', await obtenerPodio());

    res.json({
      finished: false,
      evaluation: aiResponse.evaluation,
      is_correct: aiResponse.is_correct,
      points_earned: pointsEarned,
      turn_number: nextTurn,
      scenario: aiResponse.scenario,
      options: aiResponse.options,
      max_turns: MAX_TURNS,
    });
  } catch (err) {
    console.error('Error procesando decisión:', err);
    res.status(500).json({ error: 'Error procesando tu decisión' });
  }
});

// ─── 3b. Tiempo agotado en un turno ────────────────────────────────────
app.post('/api/sessions/:id/timeout', async (req, res) => {
  const sessionId = req.params.id;
  try {
    const [sessions] = await db.query(
      `SELECT s.*, m.title FROM sessions s
       JOIN missions m ON s.mission_type = m.type
       WHERE s.id = ?`,
      [sessionId]
    );
    if (sessions.length === 0) return res.status(404).json({ error: 'Sesión no encontrada' });
    const session = sessions[0];
    if (session.status === 'finished') return res.json({ already_finished: true });

    const [decisions] = await db.query(
      `SELECT * FROM decisions WHERE session_id = ? ORDER BY turn_number ASC`,
      [sessionId]
    );
    const currentDecision = decisions[decisions.length - 1];
    if (currentDecision.choice_made) return res.json({ already_answered: true });

    // Marcar el turno como timeout: 0 puntos, decisión incorrecta
    await db.query(
      `UPDATE decisions
       SET choice_made='TIMEOUT', ai_evaluation='Se acabó el tiempo del turno.',
           is_correct=FALSE, points_earned=0
       WHERE id=?`,
      [currentDecision.id]
    );
    turnStartedAt.delete(currentDecision.id);

    broadcast('decision', {
      session_id: sessionId,
      student_name: session.student_name,
      team_name: session.team_name,
      mission_type: session.mission_type,
      mission_title: session.title,
      turn_number: currentDecision.turn_number,
      choice_text: '⏱ Tiempo agotado',
      choice_id: 'TIMEOUT',
      is_correct: false,
      evaluation: 'Se acabó el tiempo del turno.',
      points_earned: 0,
      response_time_ms: TURN_TIMEOUT_MS,
      timestamp: new Date().toISOString(),
    });

    // Si era el último turno → cerrar sesión como perdida
    if (currentDecision.turn_number >= MAX_TURNS) {
      await db.query(
        `UPDATE sessions SET status='finished', final_outcome='lost', finished_at=NOW(), total_turns=?
         WHERE id=?`,
        [MAX_TURNS, sessionId]
      );
      broadcast('session_finished', {
        session_id: sessionId,
        student_name: session.student_name,
        team_name: session.team_name,
        mission_title: session.title,
        final_outcome: 'lost',
        total_score: session.total_score || 0,
        bonus: 0,
        lesson: 'Tomar decisiones bajo presión requiere práctica. ¡Sigue intentando!',
      });
      broadcast('podium_update', await obtenerPodio());
      return res.json({ finished: true, final_outcome: 'lost' });
    }

    // Avanzar al siguiente turno automáticamente con la IA
    const history = decisions.map(d => ({
      scenario_text: d.scenario_text,
      options: typeof d.options_json === 'string' ? JSON.parse(d.options_json) : d.options_json,
      choice_made: d.id === currentDecision.id ? 'TIMEOUT (no respondió a tiempo)' : d.choice_made,
    }));

    const aiResponse = await evaluarDecisionYContinuar({
      missionTitle: session.title,
      missionContext: session.context_prompt || '',
      history,
      currentTurn: currentDecision.turn_number,
      maxTurns: MAX_TURNS,
    });

    const nextTurn = currentDecision.turn_number + 1;
    const [insertResult] = await db.query(
      `INSERT INTO decisions (session_id, turn_number, scenario_text, options_json)
       VALUES (?, ?, ?, ?)`,
      [sessionId, nextTurn, aiResponse.scenario, JSON.stringify(aiResponse.options)]
    );
    turnStartedAt.set(insertResult.insertId, Date.now());
    broadcast('podium_update', await obtenerPodio());

    res.json({
      finished: false,
      timeout: true,
      turn_number: nextTurn,
      scenario: aiResponse.scenario,
      options: aiResponse.options,
      max_turns: MAX_TURNS,
    });
  } catch (err) {
    console.error('Error en timeout:', err);
    res.status(500).json({ error: 'Error procesando timeout' });
  }
});

// ─── 4. Stream SSE en vivo ─────────────────────────────────────────────
app.get('/api/live', async (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const ping = setInterval(() => {
    try { res.write(`: ping\n\n`); } catch {}
  }, 25000);

  addClient(res);

  try {
    const podio = await obtenerPodio();
    res.write(`event: podium_update\ndata: ${JSON.stringify(podio)}\n\n`);
  } catch {}

  req.on('close', () => clearInterval(ping));
});

// ─── 5. Podio ──────────────────────────────────────────────────────────
async function obtenerPodio() {
  const [rows] = await db.query(`
    SELECT s.id, s.student_name, s.team_name, s.photo_url, s.mission_type,
           s.status, s.final_outcome, s.total_score,
           COUNT(CASE WHEN d.is_correct = 1 THEN 1 END) AS correct_count,
           COUNT(d.choice_made) AS answered_count
    FROM sessions s
    LEFT JOIN decisions d ON d.session_id = s.id
    GROUP BY s.id
    ORDER BY s.total_score DESC, s.finished_at ASC
    LIMIT 50
  `);
  return rows;
}

app.get('/api/podium', async (req, res) => {
  try { res.json(await obtenerPodio()); }
  catch (err) { res.status(500).json({ error: 'Error obteniendo podio' }); }
});

app.get('/api/results', async (req, res) => {
  try { res.json(await obtenerPodio()); }
  catch (err) { res.status(500).json({ error: 'Error obteniendo resultados' }); }
});

// ─── 6. Cerrar todas las sesiones activas (acabó el tiempo global) ─────
app.post('/api/admin/close-all-sessions', async (req, res) => {
  // Token simple para evitar que cualquiera dispare el cierre
  const token = req.headers['x-admin-token'];
  if (process.env.ADMIN_TOKEN && token !== process.env.ADMIN_TOKEN) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  try {
    // Buscar sesiones activas
    const [active] = await db.query(
      `SELECT s.id, s.student_name, s.team_name, s.mission_type, m.title, s.total_score
       FROM sessions s JOIN missions m ON s.mission_type = m.type
       WHERE s.status = 'active'`
    );

    if (active.length === 0) {
      return res.json({ closed: 0 });
    }

    // Marcar todas como finalizadas y perdidas
    await db.query(
      `UPDATE sessions
       SET status='finished', final_outcome='lost', finished_at=NOW()
       WHERE status='active'`
    );

    // Limpiar los timestamps en memoria
    turnStartedAt.clear();

    // Notificar a cada sesión + a las pantallas
    for (const s of active) {
      broadcast('session_finished', {
        session_id: s.id,
        student_name: s.student_name,
        team_name: s.team_name,
        mission_title: s.title,
        final_outcome: 'lost',
        total_score: s.total_score || 0,
        bonus: 0,
        forced_end: true,
        lesson: 'Se acabó el tiempo de la actividad. Las emergencias no esperan.',
      });
    }

    // Evento global para que la pantalla del proyector muestre el cierre
    broadcast('global_timeout', {
      closed_count: active.length,
      timestamp: new Date().toISOString(),
    });

    // Refrescar podio final
    broadcast('podium_update', await obtenerPodio());

    res.json({ closed: active.length });
  } catch (err) {
    console.error('Error cerrando sesiones:', err);
    res.status(500).json({ error: 'Error cerrando sesiones' });
  }
});

// ─── 7. Reset: limpiar sesiones para una nueva ronda ───────────────────
app.post('/api/admin/reset', async (req, res) => {
  const token = req.headers['x-admin-token'];
  if (process.env.ADMIN_TOKEN && token !== process.env.ADMIN_TOKEN) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  try {
    // Borra decisions primero (FK), luego sessions
    await db.query('DELETE FROM decisions');
    await db.query('DELETE FROM sessions');
    turnStartedAt.clear();

    broadcast('reset', { timestamp: new Date().toISOString() });
    broadcast('podium_update', []);

    res.json({ ok: true });
  } catch (err) {
    console.error('Error reseteando:', err);
    res.status(500).json({ error: 'Error reseteando' });
  }
});

const PORT = process.env.PORT || 3001;
testConnection().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 http://localhost:${PORT}`);
    console.log(`📡 Stream: http://localhost:${PORT}/api/live`);
  });
});
