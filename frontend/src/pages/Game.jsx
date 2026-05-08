import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { sendDecision, sendTimeout, getConfig } from '../api.js';
import CountdownTimer from '../components/CountdownTimer.jsx';

const FALLBACK_TURN_MS = 30000;
const FALLBACK_SESSION_MS = 600000;

export default function Game() {
  const location = useLocation();
  const navigate = useNavigate();

  const [state, setState] = useState(location.state);
  const [loading, setLoading] = useState(false);
  const [evaluation, setEvaluation] = useState(null);
  const [finalResult, setFinalResult] = useState(null);
  const [config, setConfig] = useState({
    turn_timeout_ms: FALLBACK_TURN_MS,
    session_timeout_ms: FALLBACK_SESSION_MS,
  });

  // Para evitar enviar timeout dos veces si el usuario clickea justo en el límite
  const timeoutSentRef = useRef(false);
  const sessionStartRef = useRef(Date.now());

  useEffect(() => {
    if (!state?.session_id) navigate('/');
    getConfig().then(setConfig).catch(() => {});
  }, [state, navigate]);

  // Escuchar cierre forzado por parte del profesor (timer global expirado)
  useEffect(() => {
    if (!state?.session_id) return;
    const es = new EventSource('/api/live');

    es.addEventListener('session_finished', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.session_id === state.session_id && data.forced_end) {
          setFinalResult({
            final_outcome: 'lost',
            final_narrative: '⏱ El profesor cerró la actividad. Se acabó el tiempo.',
            lesson: data.lesson || 'En las emergencias reales, el tiempo es vida.',
            total_score: data.total_score || 0,
            forced: true,
          });
        }
      } catch {}
    });

    return () => es.close();
  }, [state?.session_id]);

  if (!state?.session_id) return null;

  // Reiniciar el flag de timeout cuando llega un nuevo turno
  useEffect(() => {
    timeoutSentRef.current = false;
  }, [state.turn_number]);

  const elegir = async (optionId) => {
    if (timeoutSentRef.current || loading) return;
    timeoutSentRef.current = true; // bloquea el handler de timeout
    setLoading(true);
    try {
      const result = await sendDecision(state.session_id, optionId);
      setEvaluation({
        evaluation: result.evaluation,
        is_correct: result.is_correct,
        points: result.points_earned,
      });

      if (result.finished) {
        setFinalResult(result);
      } else {
        setTimeout(() => {
          setState({
            ...state,
            turn_number: result.turn_number,
            scenario: result.scenario,
            options: result.options,
          });
          setEvaluation(null);
          setLoading(false);
        }, 3500);
        return;
      }
    } catch (err) {
      alert('Error procesando tu decisión.');
    }
    setLoading(false);
  };

  const onTurnTimeout = async () => {
    if (timeoutSentRef.current || loading) return;
    timeoutSentRef.current = true;
    setLoading(true);
    setEvaluation({
      evaluation: '⏱ Se acabó el tiempo del turno. La IA está continuando…',
      is_correct: false,
      points: 0,
    });
    try {
      const result = await sendTimeout(state.session_id);
      if (result.finished) {
        setFinalResult({
          final_outcome: 'lost',
          final_narrative: 'Se acabó el tiempo y no completaste la misión.',
          lesson: 'Las emergencias no esperan: practica la toma rápida de decisiones.',
          total_score: 0,
        });
      } else if (result.timeout && !result.finished) {
        setTimeout(() => {
          setState({
            ...state,
            turn_number: result.turn_number,
            scenario: result.scenario,
            options: result.options,
          });
          setEvaluation(null);
          setLoading(false);
        }, 3000);
        return;
      }
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const onSessionTimeout = () => {
    if (finalResult) return;
    setFinalResult({
      final_outcome: 'lost',
      final_narrative: '⏱ Se acabaron los 10 minutos. La emergencia no fue resuelta a tiempo.',
      lesson: 'En situaciones reales, el tiempo es vida. Cada segundo cuenta.',
      total_score: 0,
    });
  };

  // ── Pantalla final ────────────────────────────────────────────────
  if (finalResult) {
    const salvado = finalResult.final_outcome === 'saved';
    return (
      <div className="min-h-screen flex flex-col p-5 max-w-md mx-auto">
        <div className={`rounded-2xl p-6 mt-8 text-center ${
          salvado ? 'bg-green-900/40 border border-green-600' : 'bg-red-900/40 border border-red-600'
        }`}>
          <div className="text-6xl mb-3">{salvado ? '🎉' : '💔'}</div>
          <h2 className="text-2xl font-bold mb-2">
            {salvado ? '¡Vida salvada!' : 'No lo lograste'}
          </h2>
          <p className="text-slate-200 mb-4">{finalResult.final_narrative}</p>
          {finalResult.total_score != null && (
            <div className="bg-slate-900/50 rounded-xl p-4 inline-block">
              <div className="text-4xl font-bold text-amber-400">{finalResult.total_score}</div>
              <div className="text-xs text-slate-400 uppercase tracking-wider">puntos finales</div>
            </div>
          )}
        </div>

        {finalResult.lesson && (
          <div className="bg-slate-800 rounded-2xl p-5 mt-4">
            <h3 className="font-semibold mb-2 text-amber-400">📚 Lección</h3>
            <p className="text-slate-200 text-sm">{finalResult.lesson}</p>
          </div>
        )}

        <button
          onClick={() => navigate('/')}
          className="bg-amber-500 text-slate-900 font-bold py-4 rounded-2xl text-lg mt-6 active:scale-95 transition"
        >
          Jugar de nuevo
        </button>
      </div>
    );
  }

  // ── Evaluación intermedia ─────────────────────────────────────────
  if (evaluation && !finalResult) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-5 max-w-md mx-auto">
        <div className={`rounded-2xl p-6 text-center w-full ${
          evaluation.is_correct ? 'bg-green-900/40 border border-green-600' : 'bg-orange-900/40 border border-orange-600'
        }`}>
          <div className="text-5xl mb-3">{evaluation.is_correct ? '✅' : '⚠️'}</div>
          <p className="text-slate-100 mb-3">{evaluation.evaluation}</p>
          {evaluation.points > 0 && (
            <div className="text-2xl font-bold text-amber-400">+{evaluation.points} pts</div>
          )}
        </div>
        <p className="text-slate-400 text-sm mt-4">La IA está preparando lo que sigue…</p>
      </div>
    );
  }

  // ── Turno activo ──────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col p-5 max-w-md mx-auto">
      <header className="flex items-center justify-between py-3">
        <span className="text-amber-400 font-bold text-sm">{state.mission_title}</span>
        <span className="text-xs bg-slate-800 px-3 py-1 rounded-full">
          Turno {state.turn_number} / {state.max_turns}
        </span>
      </header>

      {/* Timer de sesión global (más pequeño, arriba) */}
      <div className="bg-slate-900/50 rounded-xl p-3 mb-3 flex items-center gap-3">
        <span className="text-2xl">⏱</span>
        <div className="flex-1">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Misión total</div>
          <SessionClock
            startedAt={sessionStartRef.current}
            durationMs={config.session_timeout_ms}
            onExpire={onSessionTimeout}
          />
        </div>
      </div>

      {/* Timer del turno (grande, prominente) */}
      <div className="bg-slate-800 rounded-2xl p-4 mb-4">
        <CountdownTimer
          durationMs={config.turn_timeout_ms}
          resetKey={state.turn_number}
          onExpire={onTurnTimeout}
          paused={loading}
          variant="compact"
        />
      </div>

      <div className="bg-slate-800 rounded-2xl p-5 mb-4 border-l-4 border-amber-400">
        <div className="flex items-center gap-2 mb-2 text-amber-400 text-xs font-semibold uppercase tracking-wider">
          <span>🤖 IA en tiempo real</span>
        </div>
        <p className="text-slate-100 leading-relaxed">{state.scenario}</p>
      </div>

      <h3 className="font-semibold mb-3 text-slate-300">¿Qué decides?</h3>
      <div className="flex flex-col gap-3">
        {state.options.map(opt => (
          <button
            key={opt.id}
            onClick={() => elegir(opt.id)}
            disabled={loading}
            className="bg-slate-800 hover:bg-slate-700 active:bg-slate-600 active:scale-[0.98] transition rounded-xl p-4 text-left border border-slate-700 disabled:opacity-50"
          >
            <span className="inline-block bg-amber-500 text-slate-900 font-bold w-7 h-7 rounded-full text-center leading-7 mr-3">
              {opt.id}
            </span>
            <span className="text-slate-100">{opt.text}</span>
          </button>
        ))}
      </div>

      {loading && (
        <p className="text-center text-slate-400 text-sm mt-5 animate-pulse">
          La IA está procesando tu decisión…
        </p>
      )}
    </div>
  );
}

/**
 * Reloj de sesión: muestra mm:ss restantes desde startedAt.
 * Lo hago como componente aparte porque NO debe reiniciarse cuando cambia el turno.
 */
function SessionClock({ startedAt, durationMs, onExpire }) {
  const [now, setNow] = useState(Date.now());
  const expiredRef = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const elapsed = now - startedAt;
  const remaining = Math.max(0, durationMs - elapsed);
  const seconds = Math.ceil(remaining / 1000);
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toString().padStart(2, '0');
  const isWarn = remaining < 60000;

  if (remaining <= 0 && !expiredRef.current) {
    expiredRef.current = true;
    onExpire?.();
  }

  return (
    <div className={`text-lg font-bold tabular-nums ${
      isWarn ? 'text-red-400' : 'text-slate-200'
    }`}>
      {m}:{s}
    </div>
  );
}
