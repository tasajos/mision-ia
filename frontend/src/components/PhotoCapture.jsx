import { useEffect, useRef, useState } from 'react';

/**
 * Captura una selfie con la cámara frontal del celular.
 * Devuelve la foto como base64 (data URL) vía onCapture(dataUrl).
 * El estudiante puede saltarse el paso con onSkip().
 */
export default function PhotoCapture({ onCapture, onSkip }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    iniciarCamara();
    return () => detenerCamara();
    // eslint-disable-next-line
  }, []);

  const iniciarCamara = async () => {
    setError('');
    setStarting(true);
    try {
      // Pedir cámara frontal preferente
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error('Error cámara:', err);
      setError('No se pudo acceder a la cámara. Puedes saltar este paso.');
    }
    setStarting(false);
  };

  const detenerCamara = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const tomarFoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    // Recortar a cuadrado 256x256
    const size = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    // Espejo horizontal para que se vea natural (selfie)
    ctx.translate(256, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 256, 256);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    setPreview(dataUrl);
    detenerCamara();
  };

  const reintentar = () => {
    setPreview(null);
    iniciarCamara();
  };

  const confirmar = () => {
    detenerCamara();
    onCapture(preview);
  };

  const saltar = () => {
    detenerCamara();
    onSkip();
  };

  return (
    <div className="min-h-screen flex flex-col p-5 max-w-md mx-auto">
      <header className="text-center pt-4 pb-3">
        <h1 className="text-2xl font-bold text-amber-400">📸 Tu foto de equipo</h1>
        <p className="text-slate-400 text-sm mt-1">
          Aparecerás en el podio si quedas entre los mejores
        </p>
      </header>

      <div className="bg-slate-800 rounded-3xl overflow-hidden aspect-square my-4 relative">
        {preview ? (
          <img src={preview} alt="preview" className="w-full h-full object-cover" />
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-x-[-1]"
            />
            {starting && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80">
                <p className="text-slate-300 text-sm">Activando cámara…</p>
              </div>
            )}
            {error && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/90 p-6 text-center">
                <p className="text-slate-300 text-sm">{error}</p>
              </div>
            )}
          </>
        )}
      </div>

      {!preview ? (
        <>
          <button
            onClick={tomarFoto}
            disabled={starting || !!error}
            className="bg-amber-500 text-slate-900 font-bold py-4 rounded-2xl text-lg disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition mb-3"
          >
            📷 Tomar foto
          </button>
          <button
            onClick={saltar}
            className="text-slate-400 text-sm py-2 hover:text-white transition"
          >
            Saltar este paso
          </button>
        </>
      ) : (
        <>
          <button
            onClick={confirmar}
            className="bg-green-500 text-slate-900 font-bold py-4 rounded-2xl text-lg active:scale-95 transition mb-3"
          >
            ✓ Usar esta foto
          </button>
          <button
            onClick={reintentar}
            className="bg-slate-800 text-slate-300 font-medium py-3 rounded-2xl active:scale-95 transition"
          >
            🔄 Tomar otra
          </button>
        </>
      )}
    </div>
  );
}
