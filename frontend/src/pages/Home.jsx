import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMissions, startSession } from '../api.js';
import PhotoCapture from '../components/PhotoCapture.jsx';

const ICONOS = {
  incendio: '🔥',
  inundacion: '🌊',
  paro_cardiaco: '❤️',
  accidente: '🚗',
};

export default function Home() {
  const [missions, setMissions] = useState([]);
  const [name, setName] = useState('');
  const [team, setTeam] = useState('');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPhoto, setShowPhoto] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    getMissions().then(setMissions).catch(() => {
      setError('No se pudieron cargar las misiones. ¿El backend está corriendo?');
    });
  }, []);

  const irAFoto = () => {
    if (!name.trim() || !selected) {
      setError('Pon tu nombre y elige una misión');
      return;
    }
    setError('');
    setShowPhoto(true);
  };

  const empezar = async (photoUrl) => {
    setShowPhoto(false);
    setLoading(true);
    setError('');
    try {
      const data = await startSession({
        student_name: name.trim(),
        team_name: team.trim() || null,
        mission_type: selected,
        photo_url: photoUrl || null,
      });
      navigate('/jugar', { state: data });
    } catch (err) {
      setError('Error iniciando la misión. Intenta de nuevo.');
      setLoading(false);
    }
  };

  // Si está en la pantalla de foto, renderizamos solo eso
  if (showPhoto) {
    return (
      <PhotoCapture
        onCapture={(dataUrl) => empezar(dataUrl)}
        onSkip={() => empezar(null)}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col p-5 max-w-md mx-auto">
      <header className="text-center pt-6 pb-4">
        <h1 className="text-3xl font-bold text-amber-400">Misión IA</h1>
        <p className="text-slate-300 mt-1">Salva una vida</p>
        <p className="text-xs text-slate-500 mt-3">
          La IA será tu única ayuda. Cada decisión cuenta.
        </p>
      </header>

      <div className="bg-slate-800 rounded-2xl p-5 mb-5">
        <label className="block text-sm font-medium mb-1">Tu nombre</label>
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Ej: María Pérez"
          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 mb-3 outline-none focus:border-amber-400"
        />

        <label className="block text-sm font-medium mb-1">Equipo (opcional)</label>
        <input
          type="text"
          value={team}
          onChange={e => setTeam(e.target.value)}
          placeholder="Ej: Equipo Águilas"
          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 outline-none focus:border-amber-400"
        />
      </div>

      <h2 className="text-lg font-semibold mb-3">Elige tu misión</h2>
      <div className="grid grid-cols-2 gap-3 mb-5">
        {missions.map(m => (
          <button
            key={m.type}
            onClick={() => setSelected(m.type)}
            className={`rounded-2xl p-4 text-left transition active:scale-95 ${
              selected === m.type
                ? 'bg-amber-500 text-slate-900 ring-2 ring-amber-300'
                : 'bg-slate-800 hover:bg-slate-700'
            }`}
          >
            <div className="text-3xl mb-2">{ICONOS[m.type] || '⚠️'}</div>
            <div className="font-medium text-sm leading-tight">{m.title}</div>
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-red-900/50 border border-red-700 text-red-200 rounded-lg p-3 mb-3 text-sm">
          {error}
        </div>
      )}

      <button
        onClick={irAFoto}
        disabled={loading || !name || !selected}
        className="bg-amber-500 text-slate-900 font-bold py-4 rounded-2xl text-lg disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition"
      >
        {loading ? 'La IA está preparando tu misión…' : 'Continuar →'}
      </button>

      <p className="text-center text-xs text-slate-500 mt-6">
        Tienes 4 turnos. Salva la vida.
      </p>
    </div>
  );
}
