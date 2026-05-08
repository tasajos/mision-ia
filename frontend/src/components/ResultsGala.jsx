import { useEffect, useRef, useState } from 'react';
import Confetti from './Confetti.jsx';
import { resetGame } from '../api.js';

const ICONOS = {
  incendio: '🔥',
  inundacion: '🌊',
  paro_cardiaco: '❤️',
  accidente: '🚗',
};

/**
 * Pantalla de resultados finales tipo "gala".
 * Reveal animado: 3º → 2º → 1º, luego el resto.
 */
export default function ResultsGala({ podium, onClose, adminToken, onReset }) {
  const [stage, setStage] = useState(0);
  // 0 = "Resultados finales"
  // 1 = revelando 3er lugar
  // 2 = revelando 2do lugar
  // 3 = revelando 1er lugar (con confeti)
  // 4 = mostrar todo + resto de la lista
  const audioCtxRef = useRef(null);
  const [sharing, setSharing] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Top 3 con datos defensivos por si hay menos
  const top1 = podium[0];
  const top2 = podium[1];
  const top3 = podium[2];
  const resto = podium.slice(3, 10);

  // Sonido de "ta-da"
  const playReveal = (note) => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = note;
      osc.type = 'triangle';
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch {}
  };

  // Fanfarria para el primer lugar
  const playFanfare = () => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      const notes = [523, 659, 784, 1047]; // do, mi, sol, do alto
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.value = freq;
        osc.type = 'triangle';
        const t = ctx.currentTime + i * 0.2;
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    } catch {}
  };

  // Avanzar las etapas con timers
  useEffect(() => {
    const timers = [];
    timers.push(setTimeout(() => { setStage(1); if (top3) playReveal(440); }, 1500));
    timers.push(setTimeout(() => { setStage(2); if (top2) playReveal(550); }, 3500));
    timers.push(setTimeout(() => { setStage(3); if (top1) playFanfare(); }, 5500));
    timers.push(setTimeout(() => setStage(4), 8000));
    return () => timers.forEach(clearTimeout);
  }, []);

  // Generar imagen PNG del podio con Canvas API
  const generarImagenPodio = async () => {
    const W = 1080, H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Fondo gradiente
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e1b4b');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Título
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🏆 Misión IA — Podio', W / 2, 100);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText('Resultados de la actividad', W / 2, 145);

    // Cargar fotos como Promesas
    const cargarImg = (src) => new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

    const [img1, img2, img3] = await Promise.all([
      cargarImg(top1?.photo_url),
      cargarImg(top2?.photo_url),
      cargarImg(top3?.photo_url),
    ]);

    // Función auxiliar para dibujar avatar circular
    const dibujarAvatar = (img, cx, cy, radius, borderColor, name) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      if (img) {
        ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
      } else {
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${radius}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((name || '?').charAt(0).toUpperCase(), cx, cy);
      }
      ctx.restore();
      // Borde
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    };

    // Función auxiliar para dibujar pilar + datos
    const dibujarPilar = (player, img, x, pilarH, color, posLabel, medal, isWinner) => {
      const pilarW = 240;
      const pilarTop = H - 100 - pilarH;
      const cx = x + pilarW / 2;

      // Pilar
      const pgrad = ctx.createLinearGradient(0, pilarTop, 0, H - 100);
      pgrad.addColorStop(0, color[0]);
      pgrad.addColorStop(1, color[1]);
      ctx.fillStyle = pgrad;
      ctx.beginPath();
      ctx.roundRect(x, pilarTop, pilarW, pilarH, [16, 16, 0, 0]);
      ctx.fill();

      // Número en el pilar
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = 'bold 80px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(posLabel, cx, pilarTop + 30);

      if (!player) return;

      // Avatar arriba del pilar
      const avatarY = pilarTop - 90;
      dibujarAvatar(img, cx, avatarY, 70, color[0], player.student_name);

      // Medalla
      ctx.font = '60px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(medal, cx, avatarY - 110);

      // Nombre
      ctx.fillStyle = isWinner ? '#fcd34d' : '#fff';
      ctx.font = `bold ${isWinner ? 38 : 32}px system-ui, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(player.student_name, cx, avatarY + 75);

      // Equipo
      if (player.team_name) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '22px system-ui';
        ctx.fillText(player.team_name, cx, avatarY + 115);
      }

      // Puntos
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText(`${player.total_score} pts`, cx, avatarY + 145);
    };

    // Posiciones: 2º a la izquierda, 1º al centro (más alto), 3º a la derecha
    dibujarPilar(top2, img2, W / 2 - 360, 280, ['#cbd5e1', '#64748b'], '2', '🥈', false);
    dibujarPilar(top1, img1, W / 2 - 120, 380, ['#fbbf24', '#d97706'], '1', '🥇', true);
    dibujarPilar(top3, img3, W / 2 + 120, 220, ['#c2410c', '#7c2d12'], '3', '🥉', false);

    // Footer
    ctx.fillStyle = '#475569';
    ctx.font = '20px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(new Date().toLocaleDateString('es-ES', { dateStyle: 'long' }), W / 2, H - 40);

    return new Promise((resolve) => {
      canvas.toBlob(blob => resolve(blob), 'image/png');
    });
  };

  const compartirPodio = async () => {
    setSharing(true);
    try {
      const blob = await generarImagenPodio();
      const file = new File([blob], 'podio_mision_ia.png', { type: 'image/png' });

      // Web Share API (en móviles modernos)
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Podio Misión IA',
          text: '🏆 Resultados de la actividad Misión IA',
        });
      } else {
        // Fallback: descargar
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'podio_mision_ia.png';
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Error compartiendo:', err);
    }
    setSharing(false);
  };

  const nuevaRonda = async () => {
    if (!confirm('¿Borrar TODOS los resultados y empezar una nueva ronda?\n\nLos estudiantes que estén jugando perderán su progreso. Esta acción no se puede deshacer.')) {
      return;
    }
    if (!confirm('Confirma una vez más: ¿BORRAR TODO?')) return;

    setResetting(true);
    try {
      await resetGame(adminToken);
      onReset?.();
      onClose();
    } catch (err) {
      alert('Error al reiniciar. Verifica el token de admin.');
    }
    setResetting(false);
  };

  // Descargar CSV con resultados
  const descargarCSV = () => {
    const header = 'Posicion,Estudiante,Equipo,Mision,Aciertos,Total decisiones,Estado,Puntos\n';
    const rows = podium.map((p, i) => {
      const estado = p.final_outcome === 'saved' ? 'Salvado' : p.final_outcome === 'lost' ? 'Perdido' : 'Sin terminar';
      const team = p.team_name || '';
      return `${i + 1},"${p.student_name}","${team}",${p.mission_type},${p.correct_count},${p.answered_count},${estado},${p.total_score}`;
    }).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resultados_mision_ia_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-gradient-to-br from-slate-950 via-purple-950/30 to-slate-950 overflow-y-auto">
      {/* Confeti se activa al revelar el 1er lugar */}
      {stage >= 3 && top1 && <Confetti active={stage === 3} duration={6000} />}

      {/* Botón cerrar */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 z-20 bg-slate-800/80 hover:bg-slate-700 text-white rounded-full w-10 h-10 flex items-center justify-center text-xl transition"
        title="Cerrar gala y volver al feed"
      >
        ✕
      </button>

      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        {/* Etapa 0: anuncio */}
        <div className={`transition-all duration-1000 ${stage >= 1 ? 'opacity-50 scale-90 -translate-y-8' : 'opacity-100 scale-100'}`}>
          <h1 className="text-6xl md:text-8xl font-black text-center bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 bg-clip-text text-transparent">
            🏆 Resultados finales
          </h1>
          <p className="text-center text-slate-400 mt-3 text-lg">Misión IA — Gala de cierre</p>
        </div>

        {/* Si no hay nadie en el podio */}
        {podium.length === 0 && (
          <div className="text-center mt-12">
            <div className="text-6xl mb-4">🤷</div>
            <p className="text-xl text-slate-400">No hay resultados para mostrar.</p>
          </div>
        )}

        {/* Podio principal: 2 - 1 - 3 */}
        {podium.length > 0 && stage >= 1 && (
          <div className="mt-12 flex items-end justify-center gap-4 md:gap-6 w-full max-w-4xl">
            {/* 2do lugar */}
            <PodiumPillar
              player={top2}
              position={2}
              visible={stage >= 2}
              isWinner={false}
            />
            {/* 1er lugar */}
            <PodiumPillar
              player={top1}
              position={1}
              visible={stage >= 3}
              isWinner={stage >= 3}
            />
            {/* 3er lugar */}
            <PodiumPillar
              player={top3}
              position={3}
              visible={stage >= 1}
              isWinner={false}
            />
          </div>
        )}

        {/* Resto del ranking */}
        {stage >= 4 && resto.length > 0 && (
          <div className="mt-12 w-full max-w-2xl animate-fadeIn">
            <h3 className="text-slate-400 text-sm uppercase tracking-wider text-center mb-4">
              Resto del ranking
            </h3>
            <div className="space-y-2">
              {resto.map((p, i) => (
                <RestoRow key={p.id} player={p} pos={i + 4} />
              ))}
            </div>
          </div>
        )}

        {/* Botones finales */}
        {stage >= 4 && (
          <div className="mt-10 flex flex-wrap gap-3 justify-center animate-fadeIn max-w-2xl">
            <button
              onClick={compartirPodio}
              disabled={sharing || podium.length === 0}
              className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-3 rounded-xl font-bold text-sm transition active:scale-95 disabled:opacity-50"
            >
              {sharing ? 'Generando…' : '📤 Compartir podio (PNG)'}
            </button>
            <button
              onClick={descargarCSV}
              className="bg-slate-800 hover:bg-slate-700 px-5 py-3 rounded-xl font-medium text-sm transition active:scale-95"
            >
              📥 Descargar CSV
            </button>
            <button
              onClick={nuevaRonda}
              disabled={resetting}
              className="bg-red-600/80 hover:bg-red-600 text-white px-5 py-3 rounded-xl font-bold text-sm transition active:scale-95 disabled:opacity-50"
            >
              {resetting ? 'Reiniciando…' : '🔄 Nueva ronda'}
            </button>
            <button
              onClick={onClose}
              className="bg-amber-500 hover:bg-amber-400 text-slate-900 px-5 py-3 rounded-xl font-bold text-sm transition active:scale-95"
            >
              Volver al feed
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function PodiumPillar({ player, position, visible, isWinner }) {
  const heights = { 1: 'h-72 md:h-80', 2: 'h-56 md:h-64', 3: 'h-44 md:h-52' };
  const medals = { 1: '🥇', 2: '🥈', 3: '🥉' };
  const colors = {
    1: 'from-amber-400 to-amber-600 border-amber-300',
    2: 'from-slate-300 to-slate-500 border-slate-200',
    3: 'from-orange-700 to-orange-900 border-orange-600',
  };
  const labels = { 1: '1er lugar', 2: '2do lugar', 3: '3er lugar' };

  if (!player) {
    return (
      <div className={`flex flex-col items-center w-1/3 transition-all duration-700 ${
        visible ? 'opacity-30 translate-y-0' : 'opacity-0 translate-y-12'
      }`}>
        <div className="text-3xl mb-2 grayscale">{medals[position]}</div>
        <div className={`${heights[position]} w-full rounded-t-2xl bg-slate-800/50 border-2 border-slate-700 flex items-end justify-center pb-3`}>
          <span className="text-slate-600 text-xs">—</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center w-1/3 transition-all duration-700 ${
      visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-12'
    }`}>
      {/* Datos del estudiante encima del pilar */}
      <div className={`mb-3 text-center transition-all ${isWinner ? 'animate-bounce' : ''}`}>
        <div className={`text-4xl md:text-5xl mb-1 ${isWinner ? 'animate-pulse' : ''}`}>
          {medals[position]}
        </div>
        {/* Foto */}
        {player.photo_url ? (
          <img
            src={player.photo_url}
            alt={player.student_name}
            className={`mx-auto rounded-full object-cover border-4 mb-2 ${
              position === 1
                ? 'w-24 h-24 md:w-28 md:h-28 border-amber-300 shadow-lg shadow-amber-500/40'
                : position === 2
                ? 'w-20 h-20 md:w-24 md:h-24 border-slate-300'
                : 'w-20 h-20 md:w-24 md:h-24 border-orange-600'
            }`}
          />
        ) : (
          <div className={`mx-auto rounded-full bg-slate-700 flex items-center justify-center font-bold text-white border-4 mb-2 ${
            position === 1
              ? 'w-24 h-24 md:w-28 md:h-28 border-amber-300 text-3xl'
              : position === 2
              ? 'w-20 h-20 md:w-24 md:h-24 border-slate-300 text-2xl'
              : 'w-20 h-20 md:w-24 md:h-24 border-orange-600 text-2xl'
          }`}>
            {player.student_name.charAt(0).toUpperCase()}
          </div>
        )}
        <div className={`font-bold ${position === 1 ? 'text-2xl md:text-3xl text-amber-300' : 'text-lg md:text-xl text-white'}`}>
          {player.student_name}
        </div>
        {player.team_name && (
          <div className="text-xs text-slate-400 mt-0.5">{player.team_name}</div>
        )}
        <div className={`text-2xl md:text-4xl font-black mt-2 ${
          position === 1 ? 'text-amber-300 drop-shadow-[0_0_15px_rgba(251,191,36,0.6)]' : 'text-amber-400'
        }`}>
          {player.total_score} pts
        </div>
        <div className="text-[10px] text-slate-400 mt-1">
          {player.correct_count}/{player.answered_count} aciertos · {ICONOS[player.mission_type]}
        </div>
      </div>

      {/* Pilar del podio */}
      <div className={`${heights[position]} w-full rounded-t-2xl bg-gradient-to-b ${colors[position]} border-2 flex items-start justify-center pt-4 shadow-2xl ${
        isWinner ? 'shadow-amber-500/50' : ''
      }`}>
        <span className="text-white/80 font-black text-3xl md:text-4xl">{position}</span>
      </div>
      <div className="text-xs text-slate-400 mt-2 uppercase tracking-wider">{labels[position]}</div>
    </div>
  );
}

function RestoRow({ player, pos }) {
  return (
    <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-3 flex items-center gap-3">
      <div className="w-8 text-center text-slate-400 font-bold">{pos}</div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-white truncate">{player.student_name}</div>
        <div className="text-xs text-slate-400">
          {player.team_name && <span>{player.team_name} · </span>}
          {player.correct_count}/{player.answered_count} aciertos
        </div>
      </div>
      <div className="text-right">
        <div className="text-lg font-bold text-amber-400">{player.total_score}</div>
        <div className="text-[10px] text-slate-500 uppercase">pts</div>
      </div>
    </div>
  );
}