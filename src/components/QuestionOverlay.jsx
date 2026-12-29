import { CheckCircle2, XCircle, Swords, ArrowRight, Clock, Shield, Crown, Zap, Compass, Flame, Trophy, BookOpen, Castle } from 'lucide-react';

const OPTION_STYLES = [
  { label: 'A', bg: 'bg-red-600', border: 'border-red-400' },
  { label: 'B', bg: 'bg-blue-600', border: 'border-blue-400' },
  { label: 'C', bg: 'bg-amber-500 text-slate-950', border: 'border-amber-300' },
  { label: 'D', bg: 'bg-emerald-600', border: 'border-emerald-400' },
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
    <div className="absolute inset-0 z-30 flex items-center justify-center p-5 bg-slate-950/75 backdrop-blur-md animate-pop-in">
      <div
        className={`w-full max-w-5xl bg-slate-900 border-2 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-full ${
          isUrgent ? 'border-red-500 animate-urgent' : 'border-amber-400/50'
        }`}
      >
        {/* Visszaszámláló sáv */}
        {isQuestionPhase && (
          <div className="h-3.5 w-full bg-slate-800 relative overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                isUrgent ? 'bg-red-500' : isWarn ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        )}

        <div className="p-6 flex flex-col gap-5">
          {/* Felső fejléc */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              {phase.startsWith('EXPANSION') ? (
                <span className="inline-flex items-center gap-2 bg-amber-400/15 border border-amber-400/50 text-amber-300 font-extrabold px-4 py-1.5 rounded-full text-sm uppercase tracking-wider">
                  <Compass className="w-4 h-4" />
                  <span>Terjeszkedés — Tippelős kérdés</span>
                </span>
              ) : (
                <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 px-4 py-1.5 rounded-full text-sm font-extrabold">
                  <span style={{ color: attacker?.fill }}>{attacker?.name}</span>
                  <Swords className="w-4 h-4 text-amber-400" />
                  <span style={{ color: defender?.fill }}>{defender?.name}</span>
                  {targetRegion && (
                    <span className="text-slate-400 font-semibold ml-1 inline-flex items-center gap-1">
                      • {targetRegion.number}. {targetRegion.name} {targetRegion.isBase && <Castle className="w-3.5 h-3.5 text-amber-400" />}
                    </span>
                  )}
                </div>
              )}
              {(phase === 'BATTLE_TIEBREAKER' || res?.kind === 'battle_tiebreaker') && (
                <span className="bg-yellow-400/20 border border-yellow-400 text-yellow-300 font-black px-3 py-1 rounded-full text-sm flex items-center gap-1">
                  <Zap className="w-4 h-4" /> Döntő tippelés!
                </span>
              )}
            </div>

            {isQuestionPhase && (
              <div
                className={`flex items-center gap-2 font-black text-3xl font-mono px-4 py-1 rounded-2xl border ${
                  isUrgent
                    ? 'bg-red-500/20 border-red-400 text-red-300'
                    : timer.running
                    ? 'bg-slate-950 border-slate-700 text-amber-300'
                    : 'bg-amber-500/20 border-amber-400 text-amber-200'
                }`}
              >
                <Clock className="w-6 h-6" />
                <span>{timer.running ? remSec : `⏸ ${remSec}`}</span>
              </div>
            )}
          </div>

          {/* KÉRDÉS NÉZET */}
          {isQuestionPhase && q && (
            <>
              <h2 className="text-3xl lg:text-4xl font-black text-white leading-tight text-center py-2">
                {q.question}
              </h2>

              {q.type === 'mc' ? (
                <div className="grid grid-cols-2 gap-4">
                  {q.options.map((opt, idx) => {
                    const st = OPTION_STYLES[idx];
                    return (
                      <div
                        key={idx}
                        className={`${st.bg} border-2 ${st.border} rounded-2xl p-5 flex items-center gap-4 shadow-lg`}
                      >
                        <div className="w-12 h-12 rounded-xl bg-black/25 flex items-center justify-center font-black text-2xl shrink-0">
                          {st.label}
                        </div>
                        <div className="text-2xl font-extrabold leading-snug">{opt}</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-4">
                  <div className="inline-flex items-center gap-3 bg-slate-950 border-2 border-dashed border-amber-400/50 rounded-2xl px-8 py-4 text-xl text-amber-200 font-bold">
                    <span>Írjátok be a tippet a telefonon!</span>
                    {q.unit && (
                      <span className="bg-amber-400/20 text-amber-300 px-3 py-0.5 rounded-lg text-lg">
                        Mértékegység: {q.unit}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Ki küldte már be? */}
              <div className="flex items-center justify-center gap-4 pt-1">
                {q.eligibleTeams.map((tid) => {
                  const t = teamMap[tid];
                  const answered = q.answeredTeams.includes(tid);
                  return (
                    <div
                      key={tid}
                      className={`flex items-center gap-2.5 px-5 py-2.5 rounded-2xl border-2 font-extrabold text-base transition ${
                        answered
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 scale-105'
                          : 'bg-slate-950/70 border-slate-700 text-slate-400'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: t?.fill }} />
                      <span>{t?.name}</span>
                      <span className="text-sm">{answered ? '✓ Beérkezett' : '…'}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* EREDMÉNY NÉZET — Terjeszkedés */}
          {phase === 'EXPANSION_RESULT' && res && (
            <>
              <div className="text-center">
                <div className="text-xl text-slate-300 font-bold mb-2">{res.question}</div>
                <div className="inline-flex items-baseline gap-2 bg-emerald-500/20 border-2 border-emerald-400 rounded-2xl px-8 py-3">
                  <span className="text-emerald-300 text-lg font-bold">Helyes válasz:</span>
                  <span className="text-5xl font-black text-white">{res.correctAnswer}</span>
                  {res.unit && <span className="text-2xl font-bold text-emerald-200">{res.unit}</span>}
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
                        className={`border-2 p-4 flex flex-col items-center gap-1.5 text-center transition ${
                          isFirst
                            ? 'rounded-t-2xl border-b-0 bg-amber-500/15 border-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.18)]'
                            : isSecond
                            ? 'rounded-t-2xl border-b-0 bg-slate-800/85 border-slate-400/70'
                            : 'rounded-2xl bg-slate-950/75 border-slate-800 opacity-85'
                        }`}
                      >
                        <div className="text-2xl font-black">
                          {isFirst ? '🥇' : isSecond ? '🥈' : '🥉'}
                        </div>
                        <div className="font-extrabold text-xl" style={{ color: t?.fill }}>
                          {t?.name}
                        </div>
                        <div className={`font-black text-white ${isFirst ? 'text-4xl' : 'text-3xl'}`}>
                          {entry.answered ? `${entry.value} ${res.unit}` : 'Nem tippelt'}
                        </div>
                        {entry.answered && (
                          <div className="text-xs text-slate-300 font-mono">
                            Eltérés: <strong>{entry.diff}</strong> • Idő: <strong>{fmtSec(entry.timeMs)}</strong>
                          </div>
                        )}
                        {pickEntry ? (
                          <div className="mt-1 bg-amber-400 text-slate-950 font-black px-3 py-1 rounded-full text-sm">
                            +{pickEntry.remaining} terület választható!
                          </div>
                        ) : (
                          <div className="mt-1 text-xs text-slate-500 font-semibold">Most nem választ</div>
                        )}
                      </div>

                      {/* Dobogó emelvény: 1. hely = 2 egység (h-16), 2. hely = 1 egység (h-8), 3. hely = 0 (legalul) */}
                      {isFirst && (
                        <div className="h-16 rounded-b-2xl border-2 border-t border-amber-400 bg-gradient-to-b from-amber-400/35 to-amber-600/20 flex items-center justify-center">
                          <span className="text-2xl font-black tracking-widest text-amber-300">1. HELY</span>
                        </div>
                      )}
                      {isSecond && (
                        <div className="h-8 rounded-b-2xl border-2 border-t border-slate-400/70 bg-gradient-to-b from-slate-500/30 to-slate-800/40 flex items-center justify-center">
                          <span className="text-xs font-black tracking-widest text-slate-300">2. HELY</span>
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
                  className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-xl px-10 py-3.5 rounded-2xl shadow-lg cursor-pointer transition active:scale-95"
                >
                  <span>Tovább a területválasztáshoz</span>
                  <ArrowRight className="w-6 h-6" />
                </button>
              </div>
            </>
          )}

          {/* EREDMÉNY NÉZET — Harc (4 válaszos) */}
          {phase === 'BATTLE_MC_RESULT' && res && (
            <>
              <div className="text-center">
                <div className="text-2xl font-black text-white">{res.question}</div>
                {res.reference && (
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-300 mt-1">
                    <BookOpen className="w-4 h-4" />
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
                      className={`rounded-2xl border-2 p-4 flex items-center justify-between gap-3 ${
                        isCorrect
                          ? 'bg-emerald-500/25 border-emerald-400 shadow-lg shadow-emerald-500/20'
                          : 'bg-slate-950/70 border-slate-800 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-black/30 flex items-center justify-center font-black text-xl shrink-0">
                          {OPTION_STYLES[idx].label}
                        </span>
                        <span className="text-xl font-extrabold">{opt}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {attPicked && (
                          <span
                            className="px-2.5 py-1 rounded-full text-xs font-black text-white border border-white/40"
                            style={{ backgroundColor: attT?.fill }}
                          >
                            {attT?.label}
                          </span>
                        )}
                        {defPicked && (
                          <span
                            className="px-2.5 py-1 rounded-full text-xs font-black text-white border border-white/40"
                            style={{ backgroundColor: defT?.fill }}
                          >
                            {defT?.label}
                          </span>
                        )}
                        {isCorrect && <CheckCircle2 className="w-7 h-7 text-emerald-300" />}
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
                  className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-xl px-10 py-3.5 rounded-2xl shadow-lg cursor-pointer transition active:scale-95"
                >
                  <span>{res.needsTiebreaker ? 'Döntő tippelés indítása' : 'Tovább'}</span>
                  <ArrowRight className="w-6 h-6" />
                </button>
              </div>
            </>
          )}

          {/* EREDMÉNY NÉZET — Döntő tippelés */}
          {phase === 'BATTLE_RESULT' && res && (
            <>
              <div className="text-center">
                <div className="text-xl text-slate-300 font-bold mb-2">{res.question}</div>
                <div className="inline-flex items-baseline gap-2 bg-emerald-500/20 border-2 border-emerald-400 rounded-2xl px-8 py-3">
                  <span className="text-emerald-300 text-lg font-bold">Helyes válasz:</span>
                  <span className="text-5xl font-black text-white">{res.correctAnswer}</span>
                  {res.unit && <span className="text-2xl font-bold text-emerald-200">{res.unit}</span>}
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
                      className={`rounded-2xl border-2 p-5 flex flex-col items-center gap-2 text-center ${
                        won ? 'bg-amber-500/15 border-amber-400' : 'bg-slate-950/70 border-slate-800 opacity-80'
                      }`}
                    >
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        {tid === res.attackerId ? '⚔️ Támadó' : '🛡️ Védő'}
                      </div>
                      <div className="text-2xl font-black" style={{ color: t?.fill }}>
                        {t?.name}
                      </div>
                      <div className="text-4xl font-black text-white">
                        {ans?.value !== null && ans?.value !== undefined ? `${ans.value} ${res.unit}` : 'Nem tippelt'}
                      </div>
                      {ans?.value !== null && ans?.value !== undefined && (
                        <div className="text-sm text-slate-300 font-mono">
                          Eltérés: <strong>{ans.diff}</strong> • Idő: <strong>{fmtSec(ans.timeMs)}</strong>
                        </div>
                      )}
                      {won ? (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-black">
                          <Crown className="w-4 h-4" /> Győztes!
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500 font-bold">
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
                  className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-xl px-10 py-3.5 rounded-2xl shadow-lg cursor-pointer transition active:scale-95"
                >
                  <span>Tovább</span>
                  <ArrowRight className="w-6 h-6" />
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
      <div className="bg-amber-500/20 border-2 border-amber-400 text-amber-200 rounded-2xl p-4 text-center font-black text-2xl flex items-center justify-center gap-3">
        <Zap className="w-7 h-7 text-amber-300" />
        <span>Mindketten jól válaszoltak! Döntő tippelős kérdés következik!</span>
      </div>
    );
  }
  const winner = teamMap[res.winnerId];
  const attacker = teamMap[res.attackerId];
  const defender = teamMap[res.defenderId];

  if (res.winnerId === res.attackerId) {
    if (res.impact?.baseDestroyed) {
      return (
        <div className="bg-red-500/25 border-2 border-red-400 rounded-2xl p-4 text-center font-black text-2xl text-white flex items-center justify-center gap-3">
          <Flame className="w-7 h-7 text-red-300" />
          <span>{defender?.name} bázisa ELESETT! {attacker?.name} {res.impact.flippedCount} területet megszerzett!</span>
        </div>
      );
    }
    if (res.impact?.baseDamaged) {
      return (
        <div className="bg-amber-500/20 border-2 border-amber-400 rounded-2xl p-4 text-center font-black text-2xl text-white flex items-center justify-center gap-3">
          <Flame className="w-7 h-7 text-amber-300" />
          <span>Találat a bázisra! {defender?.name} bázisának élete: {res.impact.baseHpAfter} / 3</span>
        </div>
      );
    }
    return (
      <div className="bg-emerald-500/20 border-2 border-emerald-400 rounded-2xl p-4 text-center font-black text-2xl text-white flex items-center justify-center gap-3">
        <Trophy className="w-7 h-7 text-emerald-300" />
        <span>{winner?.name} elfoglalta a(z) {res.targetRegionName} területet!</span>
      </div>
    );
  }

  return (
    <div className="bg-slate-800 border-2 border-slate-600 rounded-2xl p-4 text-center font-black text-2xl text-slate-100 flex items-center justify-center gap-3">
      <Shield className="w-7 h-7 text-blue-300" />
      <span>{defender?.name} megvédte a(z) {res.targetRegionName} területet!</span>
    </div>
  );
}
