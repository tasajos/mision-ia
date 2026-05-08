import { useEffect, useRef, useState } from 'react';
import CountdownTimer from '../components/CountdownTimer.jsx';
import ResultsGala from '../components/ResultsGala.jsx';
import { closeAllSessions } from '../api.js';

const ICONOS = {
  incendio: '🔥',
  inundacion: '🌊',
  paro_cardiaco: '❤️',
  accidente: '🚗',
};

export default function Live() {
  const [feed, setFeed] = useState([]);
  const [podium, setPodium] = useState([]);
  const [connected, setConnected] = useState(false);
  const [stats, setStats] = useState({ saved: 0, lost: 0, active: 0 });
  const audioCtxRef = useRef(null);

  // Cronómetro global de la actividad (controlado por el profesor)
  const [timerMinutes, setTimerMinutes] = useState(10);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerKey, setTimerKey] = useState(0);
  const [timerExpired, setTimerExpired] = useState(false);

  // Cierre forzado de la actividad
  const [adminToken, setAdminToken] = useState(
    () => localStorage.getItem('mision_ia_admin_token') || ''
  );
  const [closingAll, setClosingAll] = useState(false);
  const [closedCount, setClosedCount] = useState(null);
  const [showGala, setShowGala] = useState(false);

  // Sonido suave al entrar evento (Web Audio, sin archivos externos)
  const playBeep = (correct) => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = correct ? 880 : 220;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {}
  };

  useEffect(() => {
    const es = new EventSource('/api/live');

    es.addEventListener('connected', () => setConnected(true));

    es.addEventListener('decision', (e) => {
      const d = JSON.parse(e.data);
      setFeed(prev => [{ ...d, _id: crypto.randomUUID(), kind: 'decision' }, ...prev].slice(0, 30));
      playBeep(d.is_correct);
    });

    es.addEventListener('session_started', (e) => {
      const d = JSON.parse(e.data);
      setFeed(prev => [{ ...d, _id: crypto.randomUUID(), kind: 'started' }, ...prev].slice(0, 30));
    });

    es.addEventListener('session_finished', (e) => {
      const d = JSON.parse(e.data);
      setFeed(prev => [{ ...d, _id: crypto.randomUUID(), kind: 'finished' }, ...prev].slice(0, 30));
      playBeep(d.final_outcome === 'saved');
    });

    es.addEventListener('podium_update', (e) => {
      const list = JSON.parse(e.data);
      setPodium(list);
      const saved = list.filter(r => r.final_outcome === 'saved').length;
      const lost = list.filter(r => r.final_outcome === 'lost').length;
      const active = list.filter(r => r.status === 'active').length;
      setStats({ saved, lost, active });
    });

    es.addEventListener('reset', () => {
      setPodium([]);
      setFeed([]);
      setStats({ saved: 0, lost: 0, active: 0 });
      setClosedCount(null);
    });

    es.addEventListener('global_timeout', (e) => {
      const data = JSON.parse(e.data);
      setClosedCount(data.closed_count);
      // Sonido fuerte de cierre
      try {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
        }
        const ctx = audioCtxRef.current;
        [0, 0.2, 0.4].forEach(delay => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain); gain.connect(ctx.destination);
          osc.frequency.value = 440;
          osc.type = 'square';
          gain.gain.setValueAtTime(0.15, ctx.currentTime + delay);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.18);
          osc.start(ctx.currentTime + delay);
          osc.stop(ctx.currentTime + delay + 0.18);
        });
      } catch {}

      // Mostrar la gala después de un pequeño delay dramático
      setTimeout(() => setShowGala(true), 2500);
    });

    es.onerror = () => setConnected(false);
    return () => es.close();
  }, []);

  const handleStartPause = () => {
    if (timerExpired) {
      setTimerKey(k => k + 1);
      setTimerExpired(false);
      setTimerRunning(true);
    } else {
      setTimerRunning(r => !r);
    }
  };
  const handleReset = () => {
    setTimerRunning(false);
    setTimerKey(k => k + 1);
    setTimerExpired(false);
    setClosedCount(null);
  };

  const handleTimerExpired = async () => {
    setTimerExpired(true);
    setTimerRunning(false);
    // Cerrar todas las sesiones activas en el backend
    setClosingAll(true);
    try {
      await closeAllSessions(adminToken);
    } catch (err) {
      console.error('Error cerrando sesiones:', err);
      alert('Error cerrando sesiones. Verifica el token de admin.');
    }
    setClosingAll(false);
  };

  const handleTokenChange = (val) => {
    setAdminToken(val);
    localStorage.setItem('mision_ia_admin_token', val);
  };

  const handleCloseNow = async () => {
    if (!confirm('¿Cerrar AHORA todas las sesiones activas? Los estudiantes que estén jugando perderán automáticamente.')) return;
    setTimerRunning(false);
    setTimerExpired(true);
    await handleTimerExpired();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Header */}
      <header className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/50 backdrop-blur flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="text-3xl">🤖</div>
          <div>
            <h1 className="text-2xl font-bold text-amber-400">Misión IA — En vivo</h1>
            <p className="text-xs text-slate-400">Decisiones reales, consecuencias reales</p>
          </div>
        </div>

        {/* Cronómetro global con controles */}
        <div className="flex items-center gap-3">
          <CountdownTimer
            durationMs={timerMinutes * 60 * 1000}
            resetKey={timerKey}
            paused={!timerRunning}
            onExpire={handleTimerExpired}
            variant="large"
            warnAt={60}
          />
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <button
                onClick={handleStartPause}
                className={`px-4 py-2 rounded-lg font-bold text-sm transition active:scale-95 ${
                  timerRunning
                    ? 'bg-orange-500 hover:bg-orange-400 text-slate-900'
                    : 'bg-green-500 hover:bg-green-400 text-slate-900'
                }`}
              >
                {timerExpired ? '↻ Reiniciar' : timerRunning ? '⏸ Pausar' : '▶ Iniciar'}
              </button>
              <button
                onClick={handleReset}
                className="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-sm transition active:scale-95"
              >
                ⏹
              </button>
            </div>
            <select
              value={timerMinutes}
              onChange={e => { setTimerMinutes(Number(e.target.value)); handleReset(); }}
              className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs"
              disabled={timerRunning}
            >
              <option value={5}>5 minutos</option>
              <option value={10}>10 minutos</option>
              <option value={15}>15 minutos</option>
              <option value={20}>20 minutos</option>
            </select>
            <button
              onClick={handleCloseNow}
              disabled={closingAll || stats.active === 0}
              className="px-3 py-1 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold transition active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
              title="Cerrar inmediatamente todas las sesiones activas"
            >
              ⚠ Cerrar ahora
            </button>
            <button
              onClick={() => setShowGala(true)}
              disabled={podium.length === 0}
              className="px-3 py-1 rounded-lg bg-purple-600/80 hover:bg-purple-600 text-white text-xs font-bold transition active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
              title="Abrir la pantalla de gala con los resultados actuales"
            >
              🏆 Mostrar gala
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <Stat label="Salvados" value={stats.saved} color="text-green-400" />
          <Stat label="Perdidos" value={stats.lost} color="text-red-400" />
          <Stat label="En juego" value={stats.active} color="text-amber-400" />
          <div className={`px-3 py-1 rounded-full text-xs font-bold ${
            connected ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
          }`}>
            <span className={`inline-block w-2 h-2 rounded-full mr-1 ${
              connected ? 'bg-green-400 animate-pulse' : 'bg-red-400'
            }`}></span>
            {connected ? 'EN VIVO' : 'DESCONECTADO'}
          </div>
        </div>
      </header>

      {/* Barra de configuración del admin (token) */}
      <div className="px-6 py-2 bg-slate-900/50 border-b border-slate-800 flex items-center gap-2 text-xs">
        <span className="text-slate-500">🔐 Admin token:</span>
        <input
          type="password"
          value={adminToken}
          onChange={e => handleTokenChange(e.target.value)}
          placeholder="Pega aquí el ADMIN_TOKEN del .env"
          className="flex-1 max-w-xs bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-300 outline-none focus:border-amber-400"
        />
        <span className="text-slate-600">
          {adminToken ? '✓ guardado' : 'requerido para cerrar sesiones'}
        </span>
      </div>

      {/* Banner cuando se acaba el tiempo */}
      {timerExpired && (
        <div className="bg-red-600 text-white text-center py-4 font-bold animate-pulse">
          <div className="text-2xl">⏱ ¡SE ACABÓ EL TIEMPO DE LA ACTIVIDAD!</div>
          {closingAll && <div className="text-sm mt-1 font-normal">Cerrando sesiones activas…</div>}
          {closedCount != null && (
            <div className="text-sm mt-1 font-normal">
              {closedCount === 0
                ? 'Todos terminaron a tiempo. ¡Buen trabajo!'
                : `${closedCount} ${closedCount === 1 ? 'estudiante no terminó' : 'estudiantes no terminaron'} a tiempo`}
            </div>
          )}
        </div>
      )}

      <main className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6 p-6">
        {/* Feed de decisiones */}
        <section>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <span className="text-amber-400">⚡</span> Decisiones en tiempo real
          </h2>
          {feed.length === 0 ? (
            <div className="bg-slate-900/50 border border-dashed border-slate-700 rounded-2xl p-12 text-center text-slate-500">
              <div className="text-5xl mb-3">⏳</div>
              <p>Esperando que los estudiantes empiecen a jugar…</p>
            </div>
          ) : (
            <div className="space-y-3">
              {feed.map(item => <FeedCard key={item._id} item={item} />)}
            </div>
          )}
        </section>

        {/* Podio */}
        <aside>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <span>🏆</span> Podio
          </h2>
          {podium.length === 0 ? (
            <div className="bg-slate-900/50 border border-slate-700 rounded-2xl p-6 text-center text-slate-500 text-sm">
              Aún no hay puntuaciones
            </div>
          ) : (
            <div className="space-y-2">
              {podium.slice(0, 10).map((p, idx) => <PodiumRow key={p.id} player={p} pos={idx + 1} />)}
            </div>
          )}
        </aside>
      </main>

      {/* Pantalla de gala (overlay a pantalla completa) */}
      {showGala && (
        <ResultsGala
          podium={podium}
          adminToken={adminToken}
          onClose={() => setShowGala(false)}
          onReset={() => {
            // Tras un reset, limpiar estado local y reiniciar el timer
            setPodium([]);
            setFeed([]);
            setStats({ saved: 0, lost: 0, active: 0 });
            setClosedCount(null);
            setTimerRunning(false);
            setTimerKey(k => k + 1);
            setTimerExpired(false);
          }}
        />
      )}
    </div>
  );
}

// ─── Componentes ───────────────────────────────────────────────────────

function Stat({ label, value, color }) {
  return (
    <div className="text-center">
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
      <div className="text-xs text-slate-400 uppercase tracking-wider">{label}</div>
    </div>
  );
}

function FeedCard({ item }) {
  if (item.kind === 'started') {
    return (
      <div className="bg-blue-500/10 border border-blue-500/30 rounded-2xl p-4 animate-slideIn flex items-center gap-3">
        <div className="text-2xl">{ICONOS[item.mission_type] || '🎮'}</div>
        <div className="flex-1">
          <div className="font-semibold">{item.student_name} entró al juego</div>
          <div className="text-sm text-slate-400">Misión: {item.mission_title}</div>
        </div>
        <span className="text-xs text-blue-400">NUEVO</span>
      </div>
    );
  }

  if (item.kind === 'finished') {
    const salvado = item.final_outcome === 'saved';
    return (
      <div className={`rounded-2xl p-4 animate-slideIn border ${
        salvado
          ? 'bg-green-500/10 border-green-500/40'
          : 'bg-red-500/10 border-red-500/40'
      }`}>
        <div className="flex items-center gap-3 mb-2">
          <div className="text-3xl">{salvado ? '🎉' : '💔'}</div>
          <div className="flex-1">
            <div className="font-bold text-lg">
              {item.student_name} {salvado ? 'salvó la vida' : 'no lo logró'}
            </div>
            <div className="text-xs text-slate-400">{item.mission_title}</div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-amber-400">{item.total_score}</div>
            <div className="text-xs text-slate-400">puntos finales</div>
          </div>
        </div>
        {item.lesson && (
          <p className="text-sm text-slate-300 italic mt-2 pl-12">📚 {item.lesson}</p>
        )}
      </div>
    );
  }

  // kind === 'decision'
  const correct = item.is_correct;
  return (
    <div className={`rounded-2xl p-4 animate-slideIn border ${
      correct
        ? 'bg-green-500/5 border-green-500/30'
        : 'bg-orange-500/5 border-orange-500/30'
    }`}>
      <div className="flex items-start gap-3">
        <div className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl flex-shrink-0 ${
          correct ? 'bg-green-500/20' : 'bg-orange-500/20'
        }`}>
          {correct ? '✅' : '⚠️'}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-bold">{item.student_name}</span>
            {item.team_name && (
              <span className="text-xs bg-slate-700 px-2 py-0.5 rounded">
                {item.team_name}
              </span>
            )}
            <span className="text-xs text-slate-400">
              · turno {item.turn_number} · {ICONOS[item.mission_type]}
            </span>
          </div>

          <div className="text-sm text-slate-300 mb-1">
            <span className="text-slate-500">Eligió:</span> "{item.choice_text}"
          </div>

          <div className="text-xs text-slate-400 italic">
            🤖 {item.evaluation}
          </div>
        </div>

        <div className="text-right flex-shrink-0">
          <div className={`text-xl font-bold ${
            correct ? 'text-green-400' : 'text-slate-500'
          }`}>
            {item.points_earned > 0 ? `+${item.points_earned}` : '0'}
          </div>
          {item.response_time_ms != null && (
            <div className="text-xs text-slate-500">
              {(item.response_time_ms / 1000).toFixed(1)}s
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PodiumRow({ player, pos }) {
  const medal = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : null;
  const bg = pos === 1
    ? 'bg-gradient-to-r from-amber-500/30 to-amber-500/5 border-amber-500/50'
    : pos === 2
    ? 'bg-gradient-to-r from-slate-400/20 to-slate-400/5 border-slate-400/40'
    : pos === 3
    ? 'bg-gradient-to-r from-orange-700/20 to-orange-700/5 border-orange-700/40'
    : 'bg-slate-800/50 border-slate-700';

  return (
    <div className={`rounded-xl border p-3 flex items-center gap-3 ${bg} transition-all`}>
      <div className="w-8 text-center text-lg font-bold">
        {medal || <span className="text-slate-500">{pos}</span>}
      </div>
      {player.photo_url ? (
        <img
          src={player.photo_url}
          alt={player.student_name}
          className="w-10 h-10 rounded-full object-cover border-2 border-slate-600"
        />
      ) : (
        <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-slate-400 text-sm font-bold">
          {player.student_name.charAt(0).toUpperCase()}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate">{player.student_name}</div>
        <div className="text-xs text-slate-400 flex items-center gap-2">
          {player.team_name && <span>{player.team_name}</span>}
          <span>{player.correct_count}/{player.answered_count} aciertos</span>
          {player.status === 'active' && (
            <span className="text-amber-400">· jugando</span>
          )}
        </div>
      </div>
      <div className="text-right">
        <div className="text-xl font-bold text-amber-400">{player.total_score}</div>
        <div className="text-[10px] text-slate-500 uppercase tracking-wider">pts</div>
      </div>
    </div>
  );
}
