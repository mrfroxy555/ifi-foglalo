import {
  CheckCircle2,
  XCircle,
  Swords,
  ArrowRight,
  Clock,
  Shield,
  Crown,
  Zap,
  Compass,
  Flame,
  Trophy,
  BookOpen,
  Castle,
  Award,
} from 'lucide-react';

const OPTION_STYLES = [
  { label: 'A', bg: 'bg-[#b83232]', border: 'border-[#e06666]/60' },
  { label: 'B', bg: 'bg-[#2559ad]', border: 'border-[#6da0f0]/60' },
  { label: 'C', bg: 'bg-[#c9962c] text-[#0e1014]', border: 'border-[#ebd08a]/70' },
  { label: 'D', bg: 'bg-[#217a4b]', border: 'border-[#67cc96]/60' },
];

function fmtSec(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  return `${(ms / 1000).toFixed(2).replace('.', ',')} mp`;
}

export default function QuestionOverlay({
  state,
  remainingMs,
  onNext,
}) {
  const { phase, currentQuestion: q, lastResult: res, teams, timer, battleState } = state;
  const teamMap = Object.fromEntries(teams.map((t) => [t.id, t]));

  const isQuestionPhase = ['EXPANSION_QUESTION', 'BATTLE_MC_QUESTION', 'BATTLE_TIEBREAKER'].includes(phase);
  const isResultPhase = ['EXPANSION_RESULT', 'BATTLE_MC_RESULT', 'BATTLE_RESULT'].includes(phase);

  if (!isQuestionPhase && !isResultPhase) return null;

  const durationMs = (timer.durationSec || 1) * 1000;
  const pct = Math.max(0, Math.min(100, (remainingMs / durationMs) * 100));
  const remSec = Math.ceil(remainingMs / 1000);
  const isUrgent = isQuestionPhase && timer.running && remSec <= 5;
  const isWarn = isQuestionPhase && timer.running && remSec <= 8 && !isUrgent;

  const attacker = battleState?.attackerId ? teamMap[battleState.attackerId] : null;
  const defender = battleState?.defenderId ? teamMap[battleState.defenderId] : null;
  const targetRegion = battleState?.targetRegionId
    ? state.regions.find((r) => r.id === battleState.targetRegionId)
    : null;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-[#0a0c10]/82 backdrop-blur-md animate-pop-in">
      <div
        className={`w-full max-w-5xl bg-[#15181f] border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-full ${
          isUrgent ? 'border-red-500/80' : 'border-white/15'
        }`}
      >
        {/* Visszaszámláló sáv */}
        {isQuestionPhase && (
          <div className="h-2 w-full bg-white/5 relative overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                isUrgent ? 'bg-red-500' : isWarn ? 'bg-[#c9a259]' : 'bg-emerald-500'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        )}

        <div className="p-7 flex flex-col gap-5">
          {/* Felső fejléc */}
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
            <div className="flex items-center gap-3 flex-wrap">
              {phase.startsWith('EXPANSION') ? (
                <span className="inline-flex items-center gap-2 text-[#c9a259] font-bold text-xs uppercase tracking-[0.18em]">
                  <Compass className="w-4 h-4" />
                  <span>Terjeszkedés — Tippelős kérdés</span>
                </span>
              ) : (
                <div className="flex items-center gap-2.5 text-sm font-extrabold">
                  <span style={{ color: attacker?.fill }}>{attacker?.name}</span>
                  <Swords className="w-4 h-4 text-[#c9a259]" />
                  <span style={{ color: defender?.fill }}>{defender?.name}</span>
                  {targetRegion && (
                    <span className="text-[#98938a] font-semibold inline-flex items-center gap-1.5">
                      <span>•</span>
                      <span>{targetRegion.number}. {targetRegion.name}</span>
                      {targetRegion.isBase && <Castle className="w-3.5 h-3.5 text-[#c9a259]" />}
                    </span>
                  )}
                </div>
              )}
              {(phase === 'BATTLE_TIEBREAKER' || res?.kind === 'battle_tiebreaker') && (
                <span className="bg-[#c9a259]/15 border border-[#c9a259]/50 text-[#e2be76] font-bold px-2.5 py-0.5 rounded text-xs flex items-center gap-1 uppercase tracking-wider">
                  <Zap className="w-3.5 h-3.5" /> Döntő tippelés
                </span>
              )}
              {q?.type === 'mc' && q?.difficulty && (
                <span
                  className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider border ${
                    q.difficulty === 'hard'
                      ? 'bg-red-500/15 border-red-400/50 text-red-300'
                      : q.difficulty === 'medium'
                      ? 'bg-[#c9a259]/15 border-[#c9a259]/45 text-[#e2be76]'
                      : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                  }`}
                >
                  {q.difficulty === 'hard' ? 'Nehéz' : q.difficulty === 'medium' ? 'Közepes' : 'Könnyű'}
                </span>
              )}
            </div>

            {isQuestionPhase && (
              <div
                className={`flex items-center gap-2 font-mono font-extrabold text-2xl tabular-nums px-3.5 py-1 rounded-lg border ${
                  isUrgent
                    ? 'bg-red-500/15 border-red-500/60 text-red-300'
                    : timer.running
                    ? 'bg-[#0e1014] border-white/10 text-[#f3efe6]'
                    : 'bg-[#c9a259]/15 border-[#c9a259]/40 text-[#e2be76]'
                }`}
              >
                <Clock className="w-5 h-5 text-[#c9a259]" />
                <span>{timer.running ? remSec : `⏸ ${remSec}`}</span>
              </div>
            )}
          </div>

          {/* KÉRDÉS NÉZET */}
          {isQuestionPhase && q && (
            <>
              <h2 className="font-display text-3xl lg:text-4xl font-extrabold text-[#f3efe6] leading-tight text-center py-2">
                {q.question}
              </h2>

              {q.type === 'mc' ? (
                <div className="grid grid-cols-2 gap-3.5">
                  {q.options.map((opt, idx) => {
                    const st = OPTION_STYLES[idx];
                    return (
                      <div
                        key={idx}
                        className={`${st.bg} border ${st.border} rounded-xl p-5 flex items-center gap-4`}
                      >
                        <div className="w-11 h-11 rounded-lg bg-black/25 flex items-center justify-center font-display font-black text-2xl shrink-0">
                          {st.label}
                        </div>
                        <div className="text-2xl font-bold leading-snug">{opt}</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-4">
                  <div className="inline-flex items-center gap-3 bg-[#0e1014] border border-white/10 rounded-xl px-7 py-3.5 text-lg text-[#f3efe6]/90 font-semibold">
                    <span>Írjátok be a tippet a telefonon</span>
                    {q.unit && (
                      <span className="font-mono bg-[#c9a259]/15 text-[#e2be76] px-2.5 py-0.5 rounded text-base font-bold">
                        {q.unit}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Beküldött státuszok */}
              <div className="flex items-center justify-center gap-3 pt-1">
                {q.eligibleTeams.map((tid) => {
                  const t = teamMap[tid];
                  const answered = q.answeredTeams.includes(tid);
                  return (
                    <div
                      key={tid}
                      className={`flex items-center gap-2.5 px-4 py-2 rounded-lg border font-bold text-sm transition ${
                        answered
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                          : 'bg-[#0e1014] border-white/10 text-[#98938a]'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t?.fill }} />
                      <span>{t?.name}</span>
                      <span className="text-xs font-mono">{answered ? '✓ Kész' : '…'}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* EREDMÉNY NÉZET — Terjeszkedés (Lépcsős dobogó: 2. balra +1, 1. középen +2, 3. jobbra 0) */}
          {phase === 'EXPANSION_RESULT' && res && (
            <>
              <div className="text-center">
                <div className="text-lg text-[#98938a] font-semibold mb-2">{res.question}</div>
                <div className="inline-flex items-baseline gap-2.5 bg-[#0e1014] border border-emerald-500/40 rounded-xl px-7 py-2.5">
                  <span className="text-emerald-400 text-sm font-bold uppercase tracking-wider">Helyes válasz</span>
                  <span className="font-mono text-4xl font-extrabold text-[#f3efe6]">{res.correctAnswer}</span>
                  {res.unit && <span className="text-xl font-bold text-emerald-300">{res.unit}</span>}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 items-end pt-2">
                {[1, 0, 2].map((rankIdx) => {
                  const entry = res.ranking[rankIdx];
                  if (!entry) return null;
                  const t = teamMap[entry.teamId];
                  const pickEntry = res.pickQueue.find((p) => p.teamId === entry.teamId);
                  const isFirst = rankIdx === 0;
                  const isSecond = rankIdx === 1;

                  return (
                    <div key={entry.teamId} className="flex flex-col">
                      <div
                        className={`border p-4 flex flex-col items-center gap-1.5 text-center transition ${
                          isFirst
                            ? 'rounded-t-xl border-b-0 bg-[#1c202a] border-[#c9a259]'
                            : isSecond
                            ? 'rounded-t-xl border-b-0 bg-[#181b23] border-white/25'
                            : 'rounded-xl bg-[#0e1014]/80 border-white/10 opacity-85'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#98938a]">
                          {isFirst ? (
                            <Trophy className="w-4 h-4 text-[#c9a259]" />
                          ) : isSecond ? (
                            <Award className="w-4 h-4 text-slate-300" />
                          ) : (
                            <Award className="w-4 h-4 text-amber-700" />
                          )}
                          <span>{rankIdx + 1}. hely</span>
                        </div>
                        <div className="font-display font-extrabold text-xl" style={{ color: t?.fill }}>
                          {t?.name}
                        </div>
                        <div className={`font-mono font-extrabold text-[#f3efe6] ${isFirst ? 'text-4xl' : 'text-3xl'}`}>
                          {entry.answered ? `${entry.value} ${res.unit}` : 'Nem tippelt'}
                        </div>
                        {entry.answered && (
                          <div className="text-xs text-[#98938a] font-mono">
                            Eltérés: <strong className="text-[#f3efe6]">{entry.diff}</strong> • {fmtSec(entry.timeMs)}
                          </div>
                        )}
                        {pickEntry ? (
                          <div className="mt-1 bg-[#c9a259] text-[#0e1014] font-extrabold px-3 py-0.5 rounded text-xs uppercase tracking-wide">
                            +{pickEntry.remaining} terület
                          </div>
                        ) : (
                          <div className="mt-1 text-xs text-[#98938a] font-medium">Most nem választ</div>
                        )}
                      </div>

                      {isFirst && (
                        <div className="h-16 rounded-b-xl border border-t border-[#c9a259] bg-[#c9a259]/18 flex items-center justify-center">
                          <span className="font-display text-2xl font-black tracking-widest text-[#e2be76]">1.</span>
                        </div>
                      )}
                      {isSecond && (
                        <div className="h-8 rounded-b-xl border border-t border-white/25 bg-white/[0.06] flex items-center justify-center">
                          <span className="font-display text-sm font-extrabold tracking-widest text-slate-300">2.</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={onNext}
                  className="flex items-center gap-2 bg-[#f3efe6] hover:bg-white text-[#0e1014] font-display font-extrabold text-lg px-9 py-3 rounded-xl cursor-pointer transition active:scale-[0.98]"
                >
                  <span>Tovább a területválasztáshoz</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </>
          )}

          {/* EREDMÉNY NÉZET — Harc (4 válaszos) */}
          {phase === 'BATTLE_MC_RESULT' && res && (
            <>
              <div className="text-center">
                <div className="font-display text-2xl font-extrabold text-[#f3efe6]">{res.question}</div>
                {res.reference && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c9a259] mt-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{res.reference}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {res.options.map((opt, idx) => {
                  const isCorrect = idx === res.correctIndex;
                  const attPicked = res.answers[res.attackerId]?.value === idx;
                  const defPicked = res.answers[res.defenderId]?.value === idx;
                  const attT = teamMap[res.attackerId];
                  const defT = teamMap[res.defenderId];

                  return (
                    <div
                      key={idx}
                      className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
                        isCorrect
                          ? 'bg-emerald-500/18 border-emerald-400/70'
                          : 'bg-[#0e1014]/70 border-white/10 opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center font-display font-black text-lg shrink-0">
                          {OPTION_STYLES[idx].label}
                        </span>
                        <span className="text-lg font-bold">{opt}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {attPicked && (
                          <span
                            className="px-2 py-0.5 rounded text-xs font-extrabold text-white"
                            style={{ backgroundColor: attT?.fill }}
                          >
                            {attT?.label}
                          </span>
                        )}
                        {defPicked && (
                          <span
                            className="px-2 py-0.5 rounded text-xs font-extrabold text-white"
                            style={{ backgroundColor: defT?.fill }}
                          >
                            {defT?.label}
                          </span>
                        )}
                        {isCorrect && <CheckCircle2 className="w-6 h-6 text-emerald-400" />}
                      </div>
                    </div>
                  );
                })}
              </div>

              <OutcomeBanner res={res} teamMap={teamMap} />

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={onNext}
                  className="flex items-center gap-2 bg-[#f3efe6] hover:bg-white text-[#0e1014] font-display font-extrabold text-lg px-9 py-3 rounded-xl cursor-pointer transition active:scale-[0.98]"
                >
                  <span>{res.needsTiebreaker ? 'Döntő tippelés indítása' : 'Tovább'}</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </>
          )}

          {/* EREDMÉNY NÉZET — Döntő tippelés */}
          {phase === 'BATTLE_RESULT' && res && (
            <>
              <div className="text-center">
                <div className="text-lg text-[#98938a] font-semibold mb-2">{res.question}</div>
                <div className="inline-flex items-baseline gap-2.5 bg-[#0e1014] border border-emerald-500/40 rounded-xl px-7 py-2.5">
                  <span className="text-emerald-400 text-sm font-bold uppercase tracking-wider">Helyes válasz</span>
                  <span className="font-mono text-4xl font-extrabold text-[#f3efe6]">{res.correctAnswer}</span>
                  {res.unit && <span className="text-xl font-bold text-emerald-300">{res.unit}</span>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {[res.attackerId, res.defenderId].map((tid) => {
                  const t = teamMap[tid];
                  const ans = res.answers[tid];
                  const won = res.winnerId === tid;
                  return (
                    <div
                      key={tid}
                      className={`rounded-xl border p-5 flex flex-col items-center gap-2 text-center ${
                        won ? 'bg-[#1c202a] border-[#c9a259]' : 'bg-[#0e1014]/75 border-white/10 opacity-75'
                      }`}
                    >
                      <div className="text-[11px] font-bold uppercase tracking-widest text-[#98938a]">
                        {tid === res.attackerId ? 'Támadó' : 'Védő'}
                      </div>
                      <div className="font-display text-2xl font-extrabold" style={{ color: t?.fill }}>
                        {t?.name}
                      </div>
                      <div className="font-mono text-4xl font-extrabold text-[#f3efe6]">
                        {ans?.value !== null && ans?.value !== undefined ? `${ans.value} ${res.unit}` : 'Nem tippelt'}
                      </div>
                      {ans?.value !== null && ans?.value !== undefined && (
                        <div className="text-xs text-[#98938a] font-mono">
                          Eltérés: <strong className="text-[#f3efe6]">{ans.diff}</strong> • {fmtSec(ans.timeMs)}
                        </div>
                      )}
                      {won ? (
                        <span className="inline-flex items-center gap-1 text-[#c9a259] font-bold text-sm">
                          <Crown className="w-4 h-4" /> Győztes
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#98938a] font-semibold text-sm">
                          <XCircle className="w-4 h-4" /> Vesztett
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <OutcomeBanner res={res} teamMap={teamMap} />

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={onNext}
                  className="flex items-center gap-2 bg-[#f3efe6] hover:bg-white text-[#0e1014] font-display font-extrabold text-lg px-9 py-3 rounded-xl cursor-pointer transition active:scale-[0.98]"
                >
                  <span>Tovább</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function OutcomeBanner({ res, teamMap }) {
  if (res.needsTiebreaker) {
    return (
      <div className="bg-[#c9a259]/15 border border-[#c9a259]/50 text-[#e2be76] rounded-xl p-3.5 text-center font-display font-extrabold text-xl flex items-center justify-center gap-2.5">
        <Zap className="w-5 h-5" />
        <span>Mindketten jól válaszoltak — döntő tippelős kérdés következik!</span>
      </div>
    );
  }
  const winner = teamMap[res.winnerId];
  const attacker = teamMap[res.attackerId];
  const defender = teamMap[res.defenderId];

  if (res.winnerId === res.attackerId) {
    if (res.impact?.baseDestroyed) {
      return (
        <div className="bg-red-500/20 border border-red-400/60 rounded-xl p-3.5 text-center font-display font-extrabold text-xl text-[#f3efe6] flex items-center justify-center gap-2.5">
          <Flame className="w-5 h-5 text-red-400" />
          <span>{defender?.name} bázisa elesett — {attacker?.name} {res.impact.flippedCount} területet szerzett!</span>
        </div>
      );
    }
    if (res.impact?.baseDamaged) {
      return (
        <div className="bg-[#c9a259]/15 border border-[#c9a259]/50 rounded-xl p-3.5 text-center font-display font-extrabold text-xl text-[#f3efe6] flex items-center justify-center gap-2.5">
          <Flame className="w-5 h-5 text-[#c9a259]" />
          <span>Találat a bázisra! {defender?.name} bázisának élete: {res.impact.baseHpAfter} / 3</span>
        </div>
      );
    }
    return (
      <div className="bg-emerald-500/15 border border-emerald-500/45 rounded-xl p-3.5 text-center font-display font-extrabold text-xl text-[#f3efe6] flex items-center justify-center gap-2.5">
        <Trophy className="w-5 h-5 text-emerald-400" />
        <span>{winner?.name} elfoglalta a(z) {res.targetRegionName} területet!</span>
      </div>
    );
  }

  return (
    <div className="bg-white/[0.04] border border-white/15 rounded-xl p-3.5 text-center font-display font-extrabold text-xl text-[#f3efe6] flex items-center justify-center gap-2.5">
      <Shield className="w-5 h-5 text-blue-400" />
      <span>{defender?.name} megvédte a(z) {res.targetRegionName} területet!</span>
    </div>
  );
}
