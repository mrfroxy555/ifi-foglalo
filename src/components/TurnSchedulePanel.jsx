import { Check, Crown, Compass, Swords, Clock, ArrowRight } from 'lucide-react';

/**
 * Megjeleníti a játékosok és a Host számára, hogy melyik körben ki következik sorban.
 * - BASE_SELECT: bázisválasztási sorrend
 * - EXPANSION_*: aktuális választási sor (ha van) + közelgő harc sorrend
 * - BATTLE_*: minden harc kör (1., 2., 3. ...) csapatonkénti sorrendje élő státusszal
 */
export default function TurnSchedulePanel({
  phase,
  teams = [],
  basePickOrder = [],
  expansionState = null,
  battleSchedule = null,
  myTeamId = null,
  compact = false,
}) {
  const teamMap = Object.fromEntries(teams.map((t) => [t.id, t]));
  const inBattle = Boolean(battleSchedule?.inBattle);
  const pickQueue = expansionState?.pickQueue || [];

  // Következő 3 aktív/közelgő lépés rövid előnézete (telefon tetejére vagy Host oldalsávba)
  if (compact) {
    if (phase === 'BASE_SELECT' && basePickOrder.length > 0) {
      return (
        <div className="bg-[#15181f] border border-white/10 rounded-xl px-3 py-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9a259]">
            <span className="flex items-center gap-1">
              <Crown className="w-3 h-3" /> Bázis sorrend
            </span>
            <span className="text-[#98938a]">{basePickOrder.length} hátra</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {basePickOrder.map((id, idx) => {
              const t = teamMap[id];
              if (!t) return null;
              return (
                <div key={id} className="flex items-center gap-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                      idx === 0
                        ? 'bg-[#c9a259]/15 border-[#c9a259]/70 text-[#f3efe6]'
                        : 'bg-white/[0.04] border-white/10 text-[#98938a]'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.fill }} />
                    <span className="truncate max-w-[92px]">{t.name}</span>
                    {idx === 0 && <span className="text-[9px] text-[#e2be76] uppercase">most</span>}
                  </span>
                  {idx < basePickOrder.length - 1 && <ArrowRight className="w-3 h-3 text-white/25" />}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if ((phase === 'EXPANSION_PICK' || phase === 'EXPANSION_RESULT') && pickQueue.length > 0) {
      return (
        <div className="bg-[#15181f] border border-white/10 rounded-xl px-3 py-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9a259]">
            <span className="flex items-center gap-1">
              <Compass className="w-3 h-3" /> Területválasztási sorrend
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {pickQueue.map((entry, idx) => {
              const t = teamMap[entry.teamId];
              if (!t) return null;
              return (
                <div key={`${entry.teamId}-${idx}`} className="flex items-center gap-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                      idx === 0
                        ? 'bg-[#c9a259]/15 border-[#c9a259]/70 text-[#f3efe6]'
                        : 'bg-white/[0.04] border-white/10 text-[#98938a]'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.fill }} />
                    <span className="truncate max-w-[95px]">{t.name}</span>
                    <span className="font-mono text-[10px] text-[#e2be76]">+{entry.remaining}</span>
                  </span>
                  {idx < pickQueue.length - 1 && <ArrowRight className="w-3 h-3 text-white/25" />}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (battleSchedule?.rounds?.length > 0) {
      const activeRoundObj =
        battleSchedule.rounds.find((r) => r.round === battleSchedule.currentRound) || battleSchedule.rounds[0];
      return (
        <div className="bg-[#15181f] border border-white/10 rounded-xl px-3 py-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9a259]">
            <span className="flex items-center gap-1">
              <Swords className="w-3 h-3" />
              {inBattle
                ? `${battleSchedule.currentRound}. / ${battleSchedule.totalRounds} harc kör`
                : `Harc körsorrend (${battleSchedule.totalRounds} kör)`}
            </span>
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {activeRoundObj.turns.map((turn, idx) => {
              const t = teamMap[turn.teamId];
              if (!t) return null;
              const isMe = myTeamId && turn.teamId === myTeamId;
              return (
                <div key={`${turn.round}-${turn.teamId}`} className="flex items-center gap-1">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition ${
                      turn.status === 'active'
                        ? 'bg-[#c9a259]/20 border-[#c9a259] text-[#f3efe6] shadow-sm'
                        : turn.status === 'done'
                        ? 'bg-white/[0.02] border-white/5 text-[#98938a]/50 line-through'
                        : turn.status === 'skipped'
                        ? 'bg-red-950/20 border-red-500/20 text-red-300/40 line-through'
                        : 'bg-white/[0.04] border-white/10 text-[#f3efe6]/80'
                    }`}
                  >
                    {turn.status === 'done' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.fill }} />
                    )}
                    <span className="truncate max-w-[82px]">{t.name}</span>
                    {turn.status === 'active' && (
                      <span className="text-[9px] font-extrabold uppercase text-[#e2be76]">
                        {isMe ? 'TI' : 'MOST'}
                      </span>
                    )}
                  </span>
                  {idx < activeRoundObj.turns.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-white/25 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    return null;
  }

  // Teljes, körökre bontott ütemterv (játékos telefonra)
  return (
    <div className="bg-[#15181f] border border-white/10 rounded-2xl p-3.5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[#c9a259]">
          <Clock className="w-3.5 h-3.5" />
          <span>Körök és sorrend</span>
        </div>
        {battleSchedule && (
          <span className="text-[11px] font-mono font-bold text-[#98938a]">
            {inBattle
              ? `${battleSchedule.currentRound}. / ${battleSchedule.totalRounds}. harc kör`
              : `${battleSchedule.totalRounds} harc kör lesz`}
          </span>
        )}
      </div>

      {/* Aktuális bázis- vagy terjeszkedés választási sor */}
      {phase === 'BASE_SELECT' && (
        <div className="bg-[#0e1014] border border-[#c9a259]/30 rounded-xl p-2.5 flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#e2be76] flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5" /> Bázisválasztás sorrendje
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {teams.map((t) => {
              const idxInOrder = basePickOrder.indexOf(t.id);
              const done = idxInOrder === -1;
              const active = idxInOrder === 0;
              return (
                <span
                  key={t.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                    active
                      ? 'bg-[#c9a259]/20 border-[#c9a259] text-[#f3efe6]'
                      : done
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-white/[0.04] border-white/10 text-[#98938a]'
                  }`}
                >
                  {done ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.fill }} />
                  )}
                  <span>{t.name}</span>
                  {active && (
                    <span className="text-[10px] font-extrabold uppercase text-[#e2be76]">
                      {myTeamId === t.id ? '• TI' : '• MOST'}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {(phase === 'EXPANSION_PICK' || phase === 'EXPANSION_RESULT') && pickQueue.length > 0 && (
        <div className="bg-[#0e1014] border border-[#c9a259]/30 rounded-xl p-2.5 flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#e2be76] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" /> Aktuális területválasztási sorrend
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {pickQueue.map((entry, idx) => {
              const t = teamMap[entry.teamId];
              if (!t) return null;
              return (
                <div key={`${entry.teamId}-${idx}`} className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      idx === 0
                        ? 'bg-[#c9a259]/20 border-[#c9a259] text-[#f3efe6]'
                        : 'bg-white/[0.04] border-white/10 text-[#f3efe6]/80'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.fill }} />
                    <span>{t.name}</span>
                    <span className="font-mono text-[11px] text-[#e2be76]">+{entry.remaining} ter.</span>
                    {idx === 0 && (
                      <span className="text-[10px] uppercase font-extrabold text-[#e2be76]">
                        {myTeamId === t.id ? 'TI' : 'MOST'}
                      </span>
                    )}
                  </span>
                  {idx < pickQueue.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-white/30" />}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Teljes harc körsorrend (minden kör egymás alatt) */}
      {battleSchedule?.rounds?.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {!inBattle && (
            <div className="text-[11px] font-semibold text-[#98938a]">
              Harc fázis sorrendje (miután minden terület elkelt):
            </div>
          )}
          {battleSchedule.rounds.map((rObj) => {
            const isCurrentRound = inBattle && rObj.round === battleSchedule.currentRound;
            const isPastRound = inBattle && rObj.round < battleSchedule.currentRound;
            return (
              <div
                key={rObj.round}
                className={`rounded-xl px-2.5 py-2 border flex items-center gap-2 ${
                  isCurrentRound
                    ? 'bg-[#0e1014] border-[#c9a259]/55'
                    : isPastRound
                    ? 'bg-[#0e1014]/45 border-white/5 opacity-60'
                    : 'bg-[#0e1014]/75 border-white/8'
                }`}
              >
                <span
                  className={`font-mono text-[11px] font-extrabold shrink-0 w-12 ${
                    isCurrentRound ? 'text-[#e2be76]' : 'text-[#98938a]'
                  }`}
                >
                  {rObj.round}. kör
                </span>

                <div className="flex-1 flex items-center gap-1 flex-wrap">
                  {rObj.turns.map((turn, idx) => {
                    const t = teamMap[turn.teamId];
                    if (!t) return null;
                    const isMe = myTeamId && turn.teamId === myTeamId;
                    return (
                      <div key={`${rObj.round}-${turn.teamId}`} className="flex items-center gap-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                            turn.status === 'active'
                              ? 'bg-[#c9a259]/20 border-[#c9a259] text-[#f3efe6]'
                              : turn.status === 'done'
                              ? 'bg-white/[0.02] border-white/5 text-[#98938a]/60 line-through'
                              : turn.status === 'skipped'
                              ? 'bg-red-950/20 border-red-500/20 text-red-300/50 line-through'
                              : isMe
                              ? 'bg-white/[0.06] border-white/25 text-[#f3efe6]'
                              : 'bg-white/[0.03] border-white/8 text-[#f3efe6]/80'
                          }`}
                        >
                          {turn.status === 'done' ? (
                            <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : (
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: t.fill }}
                            />
                          )}
                          <span className="truncate max-w-[78px]">{t.name}</span>
                          {turn.status === 'active' && (
                            <span className="text-[9px] font-extrabold uppercase px-1 rounded bg-[#c9a259] text-[#0e1014]">
                              {isMe ? 'TI' : 'MOST'}
                            </span>
                          )}
                        </span>
                        {idx < rObj.turns.length - 1 && (
                          <span className="text-white/25 text-[10px]">→</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
