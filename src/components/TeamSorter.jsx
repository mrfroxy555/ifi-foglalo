import { Shuffle, Crown } from 'lucide-react';
import { DEFAULT_PLAYERS, HOST_PROFILE } from '../data/players.js';

export default function TeamSorter({
  activePlayerIds = [],
  teams = [],
  onTogglePlayer,
  onShuffle,
  shuffling = false,
}) {
  return (
    <div className="flex flex-col gap-3 h-full min-h-0">
      {/* Fejléc: Host Tamás + Sorsolás gomb */}
      <div className="flex items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center overflow-hidden shrink-0">
            <img src={HOST_PROFILE.avatar} alt={HOST_PROFILE.name} className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-amber-300 font-bold text-sm">
              <Crown className="w-4 h-4 shrink-0" />
              <span>Host: {HOST_PROFILE.name}</span>
            </div>
            <div className="text-xs text-slate-400 truncate">
              {activePlayerIds.length} aktív játékos (kattints a ki/bekapcsoláshoz)
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onShuffle}
          disabled={shuffling}
          className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-60 text-slate-950 font-extrabold px-4 py-2.5 rounded-xl shadow-lg shadow-amber-500/20 transition active:scale-95 cursor-pointer shrink-0 text-sm"
        >
          <Shuffle className={`w-4 h-4 ${shuffling ? 'animate-spin' : ''}`} />
          <span>{teams.some((t) => t.members.length > 0) ? 'Újrasorsolás' : 'Csapatok kisorsolása'}</span>
        </button>
      </div>

      {/* 12 játékos rács (kattintható jelenlét-jelző) */}
      <div className="grid grid-cols-6 gap-2 bg-slate-900/70 border border-slate-800 rounded-2xl p-2.5 shrink-0">
        {DEFAULT_PLAYERS.map((p) => {
          const isActive = activePlayerIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onTogglePlayer(p.id)}
              title={isActive ? `${p.name} — jelen van (kattints a kivételhez)` : `${p.name} — nincs jelen (kattints a visszarakáshoz)`}
              className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl border transition cursor-pointer ${
                isActive
                  ? 'bg-slate-800/80 border-slate-700 hover:border-amber-400/60'
                  : 'bg-slate-950/60 border-slate-800/50 opacity-35 grayscale hover:opacity-60'
              }`}
            >
              <img src={p.avatar} alt={p.name} className="w-11 h-11 object-contain drop-shadow" />
              <span className="text-xs font-bold text-slate-100 leading-none">{p.name}</span>
            </button>
          );
        })}
      </div>

      {/* 3 kisorsolt csapat kártya */}
      <div className="grid grid-cols-3 gap-3 flex-1 min-h-0">
        {teams.map((team) => (
          <div
            key={team.id}
            className={`rounded-2xl border-2 p-3 flex flex-col min-h-0 transition ${
              shuffling ? 'scale-[0.98] opacity-80' : 'scale-100 opacity-100'
            }`}
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              borderColor: team.fill,
              boxShadow: `0 0 24px ${team.fillSoft}`,
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: team.fill }} />
                <span className="font-extrabold text-sm truncate">{team.name}</span>
              </div>
              <span className="text-xs font-bold text-slate-400 shrink-0">{team.members.length} fő</span>
            </div>
            {team.members.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-center text-xs text-slate-500 px-2">
                Kattints a „Csapatok kisorsolása” gombra!
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 flex-1 content-start">
                {team.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col items-center justify-center gap-1 bg-slate-800/70 border border-slate-700/70 rounded-xl p-2 animate-pop-in"
                  >
                    <img src={m.avatar} alt={m.name} className="w-14 h-14 object-contain drop-shadow" />
                    <span className="text-xs font-extrabold text-white">{m.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
