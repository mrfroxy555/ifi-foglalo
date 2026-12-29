import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Award, RotateCcw } from 'lucide-react';
import { playVictory } from '../utils/sound.js';

export default function GameOverView({ rankings = [], onNewGame }) {
  useEffect(() => {
    playVictory();
    const fire = (originX) =>
      confetti({
        particleCount: 65,
        spread: 70,
        origin: { x: originX, y: 0.6 },
        colors: ['#c9a259', '#d14343', '#3474d4', '#2b945d', '#f3efe6'],
      });
    fire(0.22);
    const t1 = setTimeout(() => fire(0.78), 320);
    const t2 = setTimeout(() => fire(0.5), 680);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const podiumIndices = [1, 0, 2];

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 gap-7">
      <div className="text-center animate-pop-in">
        <div className="inline-flex items-center gap-2 text-[#c9a259] font-bold text-xs uppercase tracking-[0.22em] mb-2">
          <Trophy className="w-4 h-4" />
          <span>Végeredmény</span>
        </div>
        <h1 className="font-display text-5xl font-extrabold text-[#f3efe6] tracking-tight">
          Győztes: {rankings[0]?.name}
        </h1>
      </div>

      <div className="grid grid-cols-3 items-end gap-5 w-full max-w-5xl">
        {podiumIndices.map((rankIdx) => {
          const team = rankings[rankIdx];
          if (!team) return null;
          const isFirst = rankIdx === 0;
          const isSecond = rankIdx === 1;

          const riseDelay = isFirst ? '320ms' : isSecond ? '160ms' : '0ms';
          return (
            <div key={team.id} style={{ animationDelay: riseDelay }} className="flex flex-col animate-podium-rise">
              <div
                className={`border p-5 flex flex-col items-center gap-2.5 text-center ${
                  isFirst
                    ? 'rounded-t-2xl border-b-0 bg-[#1a1e28] border-[#c9a259]'
                    : isSecond
                    ? 'rounded-t-2xl border-b-0 bg-[#15181f] border-white/25'
                    : 'rounded-2xl bg-[#12141a] border-white/10 opacity-85'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#98938a]">
                  {isFirst ? (
                    <Trophy className="w-5 h-5 text-[#c9a259]" />
                  ) : (
                    <Award className={`w-5 h-5 ${isSecond ? 'text-slate-300' : 'text-amber-700'}`} />
                  )}
                  <span>{rankIdx + 1}. hely</span>
                </div>
                <div className="font-display text-2xl font-extrabold" style={{ color: team.fill }}>
                  {team.name}
                </div>
                <div className="font-mono text-4xl font-extrabold text-[#f3efe6]">{team.score} pt</div>
                <div className="text-xs font-semibold text-[#98938a]">
                  {team.territoryCount} terület {team.eliminated ? '• Kiesett' : ''}
                </div>
                {team.members?.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {team.members.map((m, mIdx) => (
                      <div key={m.id} className="flex flex-col items-center">
                        <img
                          src={m.avatar}
                          alt={m.name}
                          style={{ animationDelay: `${mIdx * 110}ms` }}
                          className={`w-12 h-12 object-contain ${
                            isFirst ? 'animate-sticker-celebrate' : isSecond ? 'animate-sticker-bob' : ''
                          }`}
                        />
                        <span className="text-[11px] font-semibold text-[#f3efe6]/85">{m.name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {isFirst && (
                <div className="h-16 rounded-b-2xl border border-t border-[#c9a259] bg-[#c9a259]/18 flex items-center justify-center">
                  <span className="font-display text-3xl font-black text-[#e2be76]">1.</span>
                </div>
              )}
              {isSecond && (
                <div className="h-8 rounded-b-2xl border border-t border-white/25 bg-white/[0.06] flex items-center justify-center">
                  <span className="font-display text-base font-extrabold text-slate-300">2.</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onNewGame}
        className="flex items-center gap-2 bg-[#f3efe6] hover:bg-white text-[#0e1014] font-display font-extrabold text-base px-8 py-3 rounded-xl cursor-pointer transition active:scale-[0.98]"
      >
        <RotateCcw className="w-4 h-4" />
        <span>Új játék (vissza a lobbiba)</span>
      </button>
    </div>
  );
}
