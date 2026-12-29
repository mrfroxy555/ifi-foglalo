import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, RotateCcw } from 'lucide-react';
import { playVictory } from '../utils/sound.js';

const MEDALS = ['🥇', '🥈', '🥉'];

export default function GameOverView({ rankings = [], onNewGame }) {
  useEffect(() => {
    playVictory();
    const fire = (originX) =>
      confetti({
        particleCount: 70,
        spread: 75,
        origin: { x: originX, y: 0.6 },
        colors: ['#fbbf24', '#ef4444', '#3b82f6', '#22c55e', '#ffffff'],
      });
    fire(0.2);
    const t1 = setTimeout(() => fire(0.8), 320);
    const t2 = setTimeout(() => fire(0.5), 700);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const ordered = [rankings[1], rankings[0], rankings[2]].filter(Boolean);

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 gap-6">
      <div className="text-center animate-pop-in">
        <div className="inline-flex items-center gap-2 bg-amber-400/20 border border-amber-400/50 text-amber-300 px-5 py-1.5 rounded-full font-extrabold text-sm uppercase tracking-[0.2em] mb-3">
          <Trophy className="w-4 h-4" />
          <span>Végeredmény</span>
        </div>
        <h1 className="text-5xl font-black text-white">
          Gratulálunk, {rankings[0]?.name}!
        </h1>
      </div>

      <div className="grid grid-cols-3 items-end gap-5 w-full max-w-5xl">
        {ordered.map((team) => {
          const rankIdx = rankings.findIndex((r) => r.id === team.id);
          const isWinner = rankIdx === 0;
          return (
            <div
              key={team.id}
              className={`rounded-3xl border-2 p-5 flex flex-col items-center gap-3 text-center animate-pop-in ${
                isWinner ? 'pb-8 bg-slate-900 shadow-2xl scale-105' : 'bg-slate-900/85'
              }`}
              style={{
                borderColor: team.fill,
                boxShadow: isWinner ? `0 0 42px ${team.fill}55` : undefined,
              }}
            >
              <div className={isWinner ? 'text-6xl' : 'text-5xl'}>{MEDALS[rankIdx]}</div>
              <div className="text-2xl font-black" style={{ color: team.fill }}>
                {team.name}
              </div>
              <div className="text-4xl font-black text-white">{team.score} pt</div>
              <div className="text-sm font-bold text-slate-300 bg-slate-950/70 px-3 py-1 rounded-full">
                {team.territoryCount} terület {team.eliminated ? '• Kiesett' : ''}
              </div>
              {team.members?.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {team.members.map((m) => (
                    <div key={m.id} className="flex flex-col items-center">
                      <img src={m.avatar} alt={m.name} className="w-12 h-12 object-contain" />
                      <span className="text-[11px] font-bold text-slate-200">{m.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onNewGame}
        className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-lg px-8 py-3 rounded-2xl shadow-lg cursor-pointer transition active:scale-95"
      >
        <RotateCcw className="w-5 h-5" />
        <span>Új játék (vissza a lobbiba)</span>
      </button>
    </div>
  );
}
