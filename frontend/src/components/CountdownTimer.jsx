import { useEffect, useRef, useState } from 'react';

/**
 * Cuenta regresiva reutilizable.
 *
 * Props:
 *   durationMs    — duración total en ms
 *   onExpire      — callback cuando llega a 0 (se llama solo una vez)
 *   resetKey      — cualquier valor; cuando cambia se reinicia el contador
 *   paused        — boolean para pausar
 *   variant       — 'compact' (móvil, en línea) | 'large' (proyector)
 *   warnAt        — segundos a partir de los cuales se pone rojo (default 10)
 */
export default function CountdownTimer({
  durationMs,
  onExpire,
  resetKey,
  paused = false,
  variant = 'compact',
  warnAt = 10,
}) {
  const [remaining, setRemaining] = useState(durationMs);
  const expiredRef = useRef(false);
  const pausedAtRef = useRef(null);

  useEffect(() => {
    setRemaining(durationMs);
    expiredRef.current = false;
    pausedAtRef.current = null;
  }, [resetKey, durationMs]);

  useEffect(() => {
    if (paused) return;
    const start = Date.now();
    const initial = remaining;
    const interval = setInterval(() => {
      const elapsed = Date.now() - start;
      const left = Math.max(0, initial - elapsed);
      setRemaining(left);
      if (left <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        clearInterval(interval);
        onExpire?.();
      }
    }, 100);
    return () => clearInterval(interval);
    // eslint-disable-next-line
  }, [resetKey, paused, durationMs]);

  const seconds = Math.ceil(remaining / 1000);
  const totalSec = Math.ceil(durationMs / 1000);
  const pct = Math.max(0, Math.min(100, (remaining / durationMs) * 100));
  const isWarn = seconds <= warnAt && seconds > 0;
  const isOut = seconds <= 0;

  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const mmss = `${minutes}:${secs.toString().padStart(2, '0')}`;

  // Variante COMPACTA (uso en móvil del estudiante)
  if (variant === 'compact') {
    return (
      <div className="w-full">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs text-slate-400 uppercase tracking-wider">Tiempo del turno</span>
          <span className={`text-xl font-bold tabular-nums transition-colors ${
            isOut ? 'text-red-500' : isWarn ? 'text-red-400 animate-pulse' : 'text-amber-400'
          }`}>
            {seconds}s
          </span>
        </div>
        <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-100 ${
              isWarn ? 'bg-red-500' : 'bg-amber-400'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  // Variante GRANDE (proyector / pantalla en vivo)
  return (
    <div className={`flex flex-col items-center justify-center rounded-2xl px-6 py-4 border transition-all ${
      isOut
        ? 'bg-red-900/40 border-red-500'
        : isWarn
        ? 'bg-red-900/20 border-red-500/50 animate-pulse'
        : 'bg-slate-800/60 border-slate-700'
    }`}>
      <div className={`text-5xl font-bold tabular-nums ${
        isOut ? 'text-red-400' : isWarn ? 'text-red-400' : 'text-amber-400'
      }`}>
        {mmss}
      </div>
      <div className="text-xs text-slate-400 uppercase tracking-wider mt-1">
        {paused ? 'Pausado' : 'Tiempo restante'}
      </div>
    </div>
  );
}
