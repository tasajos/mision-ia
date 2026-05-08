import { useEffect, useRef } from 'react';

/**
 * Confeti animado con canvas. Sin dependencias.
 * Props:
 *   active   — boolean: si está cayendo confeti
 *   duration — ms; tras este tiempo deja de generar nuevas piezas
 */
export default function Confetti({ active = true, duration = 8000 }) {
  const canvasRef = useRef(null);
  const piecesRef = useRef([]);
  const rafRef = useRef(null);
  const startedAtRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const COLORS = ['#fbbf24', '#22c55e', '#ef4444', '#3b82f6', '#a855f7', '#ec4899', '#f97316'];

    const spawn = (count) => {
      for (let i = 0; i < count; i++) {
        piecesRef.current.push({
          x: Math.random() * canvas.width,
          y: -20,
          vx: (Math.random() - 0.5) * 6,
          vy: Math.random() * 3 + 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.2,
          size: Math.random() * 8 + 4,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          shape: Math.random() > 0.5 ? 'rect' : 'circle',
        });
      }
    };

    // Ráfaga inicial fuerte
    spawn(150);
    startedAtRef.current = Date.now();

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const elapsed = Date.now() - startedAtRef.current;

      // Spawn continuo durante la duración
      if (active && elapsed < duration && Math.random() < 0.3) {
        spawn(3);
      }

      const pieces = piecesRef.current;
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08; // gravedad
        p.rot += p.vrot;

        if (p.y > canvas.height + 30) {
          pieces.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafRef.current = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(rafRef.current);
      piecesRef.current = [];
    };
  }, [active, duration]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[100]"
    />
  );
}
