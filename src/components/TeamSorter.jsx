import { useState } from 'react';
import { Shuffle, Users, Check, Wifi, WifiOff } from 'lucide-react';
import { DEFAULT_PLAYERS, HOST_PROFILE } from '../data/players.js';

export default function TeamSorter({
  activePlayerIds = [],
  teams = [],
  onTogglePlayer,
  onShuffle,
  shuffling = false,
}) {
  const hasDrawn = teams.some((t) => t.members.length > 0);
  const [showPoolEditor, setShowPoolEditor] = useState(false);

  return (
    <div className="flex flex-col h-full min-h-0 gap-5">
      {/* Felső szerkesztőségi fejléc — nincs felesleges doboz */}
      <div className="flex items-end justify-between gap-4 pb-3 border-b border-white/10 shrink-0">
        <div>
          <div className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#c9a259]">
            <span>Papos – Jármi • Stratégiai Kvíz</span>
            <span className="text-white/20">•</span>
            <span className="inline-flex items-center gap-1.5 text-[#f3efe6]/75 normal-case tracking-normal">
              <img src={HOST_PROFILE.avatar} alt={HOST_PROFILE.name} className="w-5 h-5 object-contain" />
              Játékvezető: <strong className="text-[#f3efe6]">{HOST_PROFILE.name}</strong>
            </span>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#f3efe6] mt-1">
            {hasDrawn ? 'Kisorsolt csapatok' : 'Játékosok és csapatsorsolás'}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {hasDrawn && (
            <button
              type="button"
              onClick={() => setShowPoolEditor((v) => !v)}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                showPoolEditor
                  ? 'bg-white/10 border-[#c9a259]/60 text-[#f3efe6]'
                  : 'bg-[#15181f] border-white/10 text-[#98938a] hover:text-[#f3efe6] hover:border-white/25'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Jelenlévők ({activePlayerIds.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowPoolEditor(false);
              onShuffle();
            }}
            disabled={shuffling}
            className="flex items-center gap-2 bg-[#c9a259] hover:bg-[#d8b46d] disabled:opacity-60 text-[#0e1014] font-extrabold px-5 py-2.5 rounded-lg transition active:scale-[0.98] cursor-pointer text-sm"
          >
            <Shuffle className={`w-4 h-4 ${shuffling ? 'animate-spin' : ''}`} />
            <span>{hasDrawn ? 'Újrasorsolás' : 'Csapatok sorsolása'}</span>
          </button>
        </div>
      </div>

      {/* Sorsolás ELŐTT vagy ha a Host megnyitotta a jelenlévők szerkesztését */}
      {(!hasDrawn || showPoolEditor) && (
        <div className={`${hasDrawn ? 'shrink-0 bg-[#15181f] border border-white/10 rounded-xl p-3' : 'flex-1 min-h-0 flex flex-col justify-start pt-3'}`}>
          {!hasDrawn && (
            <div className="flex items-center justify-between mb-4 px-1">
              <span className="text-sm font-semibold text-[#98938a]">
                Kattints bárkire a ki- vagy bekapcsoláshoz, majd nyomd meg a <strong className="text-[#f3efe6]">Csapatok sorsolása</strong> gombot.
              </span>
              <span className="text-xs font-mono font-bold text-[#c9a259] bg-[#c9a259]/10 px-2.5 py-1 rounded">
                {activePlayerIds.length} / {DEFAULT_PLAYERS.length} fő
              </span>
            </div>
          )}

          <div className={`grid ${hasDrawn ? 'grid-cols-6 gap-2' : 'grid-cols-4 gap-3.5 flex-1 content-start'}`}>
            {DEFAULT_PLAYERS.map((p) => {
              const isActive = activePlayerIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onTogglePlayer(p.id)}
                  className={`group relative flex ${
                    hasDrawn ? 'items-center gap-2 px-2.5 py-1.5' : 'items-center gap-4 px-4 py-4'
                  } rounded-xl border text-left transition cursor-pointer ${
                    isActive
                      ? 'bg-[#15181f]/90 border-white/10 hover:border-[#c9a259]/50'
                      : 'bg-[#0e1014]/60 border-white/5 opacity-35 grayscale hover:opacity-65'
                  }`}
                >
                  <img
                    src={p.avatar}
                    alt={p.name}
                    className={`${hasDrawn ? 'w-8 h-8' : 'w-16 h-16'} object-contain shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)]`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={`${hasDrawn ? 'text-xs' : 'text-base'} font-bold text-[#f3efe6] truncate`}>
                      {p.name}
                    </div>
                    {!hasDrawn && (
                      <div className="text-[11px] font-medium text-[#98938a]">
                        {isActive ? 'Játékban' : 'Kimarad'}
                      </div>
                    )}
                  </div>
                  {isActive && !hasDrawn && (
                    <span className="w-5 h-5 rounded-full bg-[#c9a259]/15 text-[#c9a259] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sorsolás UTÁN: 3 letisztult, tágas heraldikai csapatsáv (telefon státusz is itt van!) */}
      {hasDrawn && (
        <div className="grid grid-cols-3 gap-4 flex-1 min-h-0">
          {teams.map((team) => (
            <div
              key={team.id}
              className={`bg-[#15181f]/95 border border-white/10 rounded-xl overflow-hidden flex flex-col min-h-0 transition ${
                shuffling ? 'opacity-65 scale-[0.985]' : 'opacity-100 scale-100'
              }`}
            >
              {/* Felső heraldikai színsáv */}
              <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: team.fill }} />

              {/* Csapat fejléc + telefon kapcsolatjelző integrálva */}
              <div
                className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0"
                style={{ backgroundColor: team.fillSoft }}
              >
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-lg text-[#f3efe6] truncate leading-tight">
                    {team.name}
                  </div>
                  <div className="text-xs font-medium text-[#98938a] mt-0.5">
                    {team.members.length} játékos
                  </div>
                </div>

                {team.joined ? (
                  team.connected ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-md shrink-0">
                      <Wifi className="w-3.5 h-3.5" /> Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-red-300 bg-red-500/15 border border-red-500/30 px-2.5 py-1 rounded-md shrink-0">
                      <WifiOff className="w-3.5 h-3.5" /> Szakadt
                    </span>
                  )
                ) : (
                  <span className="text-[11px] font-semibold text-[#98938a] bg-white/5 border border-white/10 px-2.5 py-1 rounded-md shrink-0">
                    Telefon vár
                  </span>
                )}
              </div>

              {/* Csapattagok tágas, jól arányosított sorokban */}
              <div className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-2.5">
                {team.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex-1 flex items-center gap-4 px-4 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] animate-pop-in"
                  >
                    <img
                      src={m.avatar}
                      alt={m.name}
                      className="w-16 h-16 object-contain shrink-0 drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)]"
                    />
                    <span className="font-display text-xl font-bold text-[#f3efe6]">{m.name}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
