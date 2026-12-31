import { Check, Crown, Compass, Swords, X } from 'lucide-react';

/**
 * Letisztult, vizuális kör- és sorrendjelző (minimális szöveg, színes jelvények + ikonok).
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

  // 1. Bázisválasztás sorrendje (3 színes jelvény)
  if (phase === 'BASE_SELECT') {
    return (
      <div className="bg-[#15181f] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
        <Crown className="w-4 h-4 text-[#c9a259] shrink-0" />
        <div className="flex items-center gap-1.5 flex-1 justify-center">
          {teams.map((t, idx) => {
            const idxInOrder = basePickOrder.indexOf(t.id);
            const done = idxInOrder === -1;
            const active = idxInOrder === 0;
            const isMe = myTeamId === t.id;
            return (
              <div key={t.id} className="flex items-center gap-1.5">
                <TeamNode
                  team={t}
                  status={done ? 'done' : active ? 'active' : 'upcoming'}
                  isMe={isMe}
                  icon={<Crown className="w-3 h-3" />}
                />
                {idx < teams.length - 1 && <span className="w-4 h-[2px] bg-white/15 rounded-full" />}
              </div>
            );
          })}
        </div>
        <span className="font-mono text-[10px] font-bold text-[#98938a] shrink-0">
          {3 - basePickOrder.length}/3
        </span>
      </div>
    );
  }

  // 2. Terjeszkedés választási sor (+2 / +1)
  if ((phase === 'EXPANSION_PICK' || phase === 'EXPANSION_RESULT') && pickQueue.length > 0) {
    return (
      <div className="bg-[#15181f] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
        <Compass className="w-4 h-4 text-[#c9a259] shrink-0" />
        <div className="flex items-center gap-2 flex-1 justify-center">
          {pickQueue.map((entry, idx) => {
            const t = teamMap[entry.teamId];
            if (!t) return null;
            return (
              <div key={`${entry.teamId}-${idx}`} className="flex items-center gap-2">
                <TeamNode
                  team={t}
                  status={idx === 0 ? 'active' : 'upcoming'}
                  isMe={myTeamId === t.id}
                  badge={`+${entry.remaining}`}
                />
                {idx < pickQueue.length - 1 && <span className="w-4 h-[2px] bg-white/15 rounded-full" />}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (!battleSchedule?.rounds?.length) return null;

  // 3. Kompakt sorrend (pl. Host oldalsáv / kérdés alatti sáv): csak az aktuális kör
  if (compact) {
    const activeRoundObj =
      battleSchedule.rounds.find((r) => r.round === battleSchedule.currentRound) || battleSchedule.rounds[0];
    return (
      <div className="bg-[#15181f] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <Swords className="w-3.5 h-3.5 text-[#c9a259]" />
          <span className="font-mono text-[11px] font-extrabold text-[#c9a259]">
            {activeRoundObj.round}/{battleSchedule.totalRounds}
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-1 justify-center">
          {activeRoundObj.turns.map((turn, idx) => {
            const t = teamMap[turn.teamId];
            if (!t) return null;
            return (
              <div key={`${turn.round}-${turn.teamId}`} className="flex items-center gap-1.5">
                <TeamNode
                  team={t}
                  status={turn.status}
                  isMe={myTeamId === turn.teamId}
                  icon={<Swords className="w-3 h-3" />}
                />
                {idx < activeRoundObj.turns.length - 1 && (
                  <span className="w-3.5 h-[2px] bg-white/15 rounded-full" />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 4. Teljes vizuális kör-mátrix (1., 2., 3. ... kör) — csak színes jelvények + nyilak!
  return (
    <div className="bg-[#15181f] border border-white/10 rounded-2xl p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#c9a259]">
          <Swords className="w-3.5 h-3.5" />
          <span>Sorrend</span>
        </div>
        {/* Apró színkód legenda */}
        <div className="flex items-center gap-2.5">
          {teams.map((t) => (
            <span key={t.id} className="inline-flex items-center gap-1 text-[10px] font-bold text-[#98938a]">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.fill }} />
              <span className={myTeamId === t.id ? 'text-[#f3efe6]' : ''}>{t.label}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {battleSchedule.rounds.map((rObj) => {
          const isCurrent = inBattle && rObj.round === battleSchedule.currentRound;
          const isPast = inBattle && rObj.round < battleSchedule.currentRound;
          return (
            <div
              key={rObj.round}
              className={`rounded-xl px-2.5 py-1.5 border flex items-center gap-2.5 ${
                isCurrent
                  ? 'bg-[#0e1014] border-[#c9a259]/55'
                  : isPast
                  ? 'bg-[#0e1014]/40 border-white/5 opacity-55'
                  : 'bg-[#0e1014]/70 border-white/8'
              }`}
            >
              <span
                className={`font-mono text-xs font-extrabold w-8 shrink-0 ${
                  isCurrent ? 'text-[#e2be76]' : 'text-[#98938a]'
                }`}
              >
                #{rObj.round}
              </span>

              <div className="flex-1 flex items-center justify-around">
                {rObj.turns.map((turn, idx) => {
                  const t = teamMap[turn.teamId];
                  if (!t) return null;
                  return (
                    <div key={`${rObj.round}-${turn.teamId}`} className="flex items-center flex-1 justify-center">
                      <TeamNode
                        team={t}
                        status={turn.status}
                        isMe={myTeamId === turn.teamId}
                        icon={<Swords className="w-3 h-3" />}
                      />
                      {idx < rObj.turns.length - 1 && (
                        <span className="flex-1 max-w-[32px] h-[2px] bg-white/15 rounded-full mx-1.5" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TeamNode({ team, status, isMe, icon, badge }) {
  const isActive = status === 'active';
  const isDone = status === 'done';
  const isSkipped = status === 'skipped';

  return (
    <div className="relative inline-flex items-center">
      <div
        title={team.name}
        className={`relative h-7 rounded-full flex items-center justify-center gap-1 px-2 border-2 transition ${
          isActive
            ? 'scale-105 shadow-md'
            : isDone || isSkipped
            ? 'opacity-45'
            : 'opacity-90'
        }`}
        style={{
          backgroundColor: isDone || isSkipped ? 'rgba(255,255,255,0.05)' : `${team.fill}28`,
          borderColor: isActive ? '#e2be76' : isDone || isSkipped ? 'rgba(255,255,255,0.12)' : team.fill,
        }}
      >
        {isDone ? (
          <Check className="w-3.5 h-3.5 text-emerald-400" />
        ) : isSkipped ? (
          <X className="w-3.5 h-3.5 text-red-400" />
        ) : (
          <span
            className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-white ${
              isActive ? 'animate-pulse' : ''
            }`}
            style={{ backgroundColor: team.fill }}
          >
            {isActive && icon ? <span className="scale-75">{icon}</span> : null}
          </span>
        )}

        {badge && (
          <span className="font-mono text-[11px] font-extrabold text-[#f3efe6] leading-none">
            {badge}
          </span>
        )}

        {isMe && !isDone && !isSkipped && (
          <span className="text-[9px] font-extrabold text-[#e2be76] leading-none">TI</span>
        )}
      </div>
    </div>
  );
}
