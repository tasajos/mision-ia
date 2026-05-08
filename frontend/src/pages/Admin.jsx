import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { getResults } from '../api.js';

export default function Admin() {
  const [results, setResults] = useState([]);
  const url = window.location.origin + '/';

  useEffect(() => {
    const cargar = () => getResults().then(setResults).catch(() => {});
    cargar();
    const id = setInterval(cargar, 5000); // refrescar cada 5s
    return () => clearInterval(id);
  }, []);

  const salvados = results.filter(r => r.final_outcome === 'saved').length;
  const perdidos = results.filter(r => r.final_outcome === 'lost').length;
  const enJuego = results.filter(r => r.status === 'active').length;

  const liveUrl = window.location.origin + '/live';

  return (
    <div className="min-h-screen p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-3xl font-bold text-amber-400">Panel del Profesor</h1>
        <a
          href={liveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold px-5 py-3 rounded-xl flex items-center gap-2 transition active:scale-95 shadow-lg shadow-amber-500/20"
        >
          <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
          📺 Mostrar en pantalla (en vivo)
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-2xl text-center">
          <h2 className="text-slate-900 font-bold mb-3">Escanea para entrar</h2>
          <QRCodeSVG value={url} size={220} className="mx-auto" />
          <p className="text-slate-600 text-sm mt-3 break-all">{url}</p>
        </div>

        <div className="bg-slate-800 p-6 rounded-2xl">
          <h2 className="font-bold mb-4">Estado del juego</h2>
          <div className="space-y-3">
            <Stat label="Total partidas" value={results.length} color="text-slate-100" />
            <Stat label="Vidas salvadas" value={salvados} color="text-green-400" />
            <Stat label="Vidas perdidas" value={perdidos} color="text-red-400" />
            <Stat label="En juego ahora" value={enJuego} color="text-amber-400" />
          </div>
        </div>
      </div>

      <h2 className="font-bold text-xl mb-3">Últimos resultados</h2>
      <div className="bg-slate-800 rounded-2xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              <th className="text-left p-3">Estudiante</th>
              <th className="text-left p-3">Misión</th>
              <th className="text-left p-3">Resultado</th>
              <th className="text-left p-3">Aciertos</th>
            </tr>
          </thead>
          <tbody>
            {results.map(r => (
              <tr key={r.id} className="border-t border-slate-700">
                <td className="p-3">
                  <div>{r.student_name}</div>
                  {r.team_name && <div className="text-xs text-slate-400">{r.team_name}</div>}
                </td>
                <td className="p-3 text-slate-300">{r.mission_type}</td>
                <td className="p-3">
                  {r.status === 'active' ? (
                    <span className="text-amber-400">En juego</span>
                  ) : r.final_outcome === 'saved' ? (
                    <span className="text-green-400">✅ Salvado</span>
                  ) : (
                    <span className="text-red-400">❌ Perdido</span>
                  )}
                </td>
                <td className="p-3 text-slate-300">
                  {r.correct_count}/{r.total_decisions}
                </td>
              </tr>
            ))}
            {results.length === 0 && (
              <tr><td colSpan="4" className="p-6 text-center text-slate-500">
                Esperando jugadores…
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, color }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-slate-400">{label}</span>
      <span className={`text-2xl font-bold ${color}`}>{value}</span>
    </div>
  );
}
