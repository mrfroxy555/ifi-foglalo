import { useEffect, useRef, useState } from 'react';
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

function StickerSquad({ members = [], mode = 'bob', size = 'w-12 h-12', flip = false }) {
  if (!members || members.length === 0) return null;
  return (
    <div className={`flex items-center ${flip ? 'flex-row-reverse' : ''} -space-x-2`}>
      {members.map((m, idx) => {
        let animCls = 'animate-sticker-bob';
        if (mode === 'celebrate') animCls = 'animate-sticker-celebrate';
        else if (mode === 'slump') animCls = 'animate-sticker-slump';
        else if (mode === 'charge-left') animCls = 'animate-charge-left';
        else if (mode === 'charge-right') animCls = 'animate-charge-right';
        return (
          <img
            key={m.id}
            src={m.avatar}
            alt={m.name}
            title={m.name}
            style={{ animationDelay: `${idx * 90}ms` }}
            className={`${size} object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] ${animCls}`}
          />
        );
      })}
    </div>
  );
}

export default function QuestionOverlay({
  state,
  remainingMs,
  onNext,
}) {
  const { phase, currentQuestion: q, lastResult: res, teams, timer, battleState } = state;
  const teamMap = Object.fromEntries(teams.map((t) => [t.id, t]));

  const [showClash, setShowClash] = useState(false);
  const lastClashQIdRef = useRef(null);

  // Támadás indításakor látványos VS sticker összecsapás animáció (ostrom folytatásánál pörgősebb)!
  useEffect(() => {
    if (phase === 'BATTLE_MC_QUESTION' && q?.id && q.id !== lastClashQIdRef.current) {
      lastClashQIdRef.current = q.id;
      setShowClash(true);
      const dur = state.lastEvent?.siegeContinue ? 950 : 1400;
      const t = setTimeout(() => setShowClash(false), dur);
      return () => clearTimeout(t);
    }
    if (phase !== 'BATTLE_MC_QUESTION') {
      setShowClash(false);
    }
  }, [phase, q?.id, state.lastEvent?.siegeContinue]);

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

  // ---------- 1.4 mp-es TÁMADÁS VS ÖSSZECSAPÁS SPLASH ----------
  if (showClash && attacker && defender) {
    return (
      <div
        onClick={() => setShowClash(false)}
        className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-[#0a0c10]/88 backdrop-blur-md cursor-pointer animate-stage-shake"
      >
        <div className="w-full max-w-5xl flex flex-col items-center gap-6">
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-[#c9a259] animate-pop-in">
            {state.lastEvent?.siegeContinue
              ? `Várostrom folytatódik! (${targetRegion?.baseHp ?? 0}/3 élet)`
              : targetRegion?.isBase
              ? `Bázis ostrom (${targetRegion.baseHp}/3 élet)`
              : 'Területi csata'}
          </div>

          <div className="w-full grid grid-cols-11 items-center gap-3">
            {/* Támadó csapat rohamoz balról */}
            <div className="col-span-4 flex flex-col items-center gap-3">
              <div className="grid grid-cols-2 gap-2">
                {(attacker.members || []).map((m, i) => (
                  <img
                    key={m.id}
                    src={m.avatar}
                    alt={m.name}
                    style={{ animationDelay: `${i * 75}ms` }}
                    className="w-24 h-24 object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.75)] animate-charge-left"
                  />
                ))}
              </div>
              <div
                className="font-display text-2xl font-extrabold px-4 py-1 rounded-lg border bg-[#15181f]"
                style={{ color: attacker.fill, borderColor: attacker.fill }}
              >
                {attacker.name}
              </div>
            </div>

            {/* Középső VS csattanás */}
            <div className="col-span-3 flex flex-col items-center justify-center gap-2 text-center animate-clash-burst">
              <div className="w-20 h-20 rounded-2xl bg-[#c9a259] text-[#0e1014] flex items-center justify-center shadow-[0_0_45px_rgba(201,162,89,0.5)]">
                <Swords className="w-10 h-10 stroke-[2.5]" />
              </div>
              {targetRegion && (
                <div className="font-display text-xl font-extrabold text-[#f3efe6] mt-1 leading-tight">
                  {targetRegion.number}. {targetRegion.name}
                </div>
              )}
            </div>

            {/* Védő csapat feláll jobbról */}
            <div className="col-span-4 flex flex-col items-center gap-3">
              <div className="grid grid-cols-2 gap-2">
                {(defender.members || []).map((m, i) => (
                  <img
                    key={m.id}
                    src={m.avatar}
                    alt={m.name}
                    style={{ animationDelay: `${i * 75}ms` }}
                    className="w-24 h-24 object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.75)] animate-charge-right"
                  />
                ))}
              </div>
              <div
                className="font-display text-2xl font-extrabold px-4 py-1 rounded-lg border bg-[#15181f]"
                style={{ color: defender.fill, borderColor: defender.fill }}
              >
                {defender.name}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-5 bg-[#0a0c10]/82 backdrop-blur-md animate-pop-in">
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

        <div className="p-6 flex flex-col gap-4">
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
                      {targetRegion.isBase && (
                        <span className="inline-flex items-center gap-1 text-[#c9a259]">
                          <Castle className="w-3.5 h-3.5" />
                          <span className="font-mono text-xs">{targetRegion.baseHp}/3</span>
                        </span>
                      )}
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
              <h2 className="font-display text-3xl lg:text-4xl font-extrabold text-[#f3efe6] leading-tight text-center py-1">
                {q.question}
              </h2>

              {q.type === 'mc' ? (
                <div className="grid grid-cols-2 gap-3.5">
                  {q.options.map((opt, idx) => {
                    const st = OPTION_STYLES[idx];
                    return (
                      <div
                        key={idx}
                        style={{ animationDelay: `${idx * 55}ms` }}
                        className={`${st.bg} border ${st.border} rounded-xl p-5 flex items-center gap-4 animate-pop-in`}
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
                <div className="text-center py-3">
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

              {/* Mozgó csapat-stickerek + beküldött státuszok */}
              <div className="flex items-center justify-center gap-5 pt-1 flex-wrap">
                {q.eligibleTeams.map((tid) => {
                  const t = teamMap[tid];
                  const answered = q.answeredTeams.includes(tid);
                  return (
                    <div
                      key={tid}
                      className={`flex items-center gap-3 px-4 py-2 rounded-xl border transition ${
                        answered
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200 scale-[1.03]'
                          : 'bg-[#0e1014] border-white/10 text-[#98938a]'
                      }`}
                    >
                      <StickerSquad
                        members={t?.members}
                        mode={answered ? 'celebrate' : 'bob'}
                        size="w-10 h-10"
                      />
                      <div className="flex flex-col">
                        <span className="font-bold text-sm text-[#f3efe6] leading-tight">{t?.name}</span>
                        <span className="text-[11px] font-mono">
                          {answered ? '✓ Válasz beküldve' : 'Gondolkodnak…'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* EREDMÉNY NÉZET — Terjeszkedés (Lépcsős felemelkedő dobogó + ünneplő stickerek) */}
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

              <div className="grid grid-cols-3 gap-4 items-end pt-1">
                {[1, 0, 2].map((rankIdx) => {
                  const entry = res.ranking[rankIdx];
                  if (!entry) return null;
                  const t = teamMap[entry.teamId];
                  const pickEntry = res.pickQueue.find((p) => p.teamId === entry.teamId);
                  const isFirst = rankIdx === 0;
                  const isSecond = rankIdx === 1;
                  const riseDelay = isFirst ? '280ms' : isSecond ? '140ms' : '0ms';

                  return (
                    <div
                      key={entry.teamId}
                      style={{ animationDelay: riseDelay }}
                      className="flex flex-col animate-podium-rise"
                    >
                      <div
                        className={`border p-3.5 flex flex-col items-center gap-1.5 text-center transition ${
                          isFirst
                            ? 'rounded-t-xl border-b-0 bg-[#1c202a] border-[#c9a259]'
                            : isSecond
                            ? 'rounded-t-xl border-b-0 bg-[#181b23] border-white/25'
                            : 'rounded-xl bg-[#0e1014]/80 border-white/10 opacity-85'
                        }`}
                      >
                        {t?.members?.length > 0 && (
                          <div className="mb-0.5">
                            <StickerSquad
                              members={t.members}
                              mode={isFirst ? 'celebrate' : isSecond ? 'bob' : 'slump'}
                              size={isFirst ? 'w-11 h-11' : 'w-9 h-9'}
                            />
                          </div>
                        )}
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
                        <div className="h-14 rounded-b-xl border border-t border-[#c9a259] bg-[#c9a259]/18 flex items-center justify-center">
                          <span className="font-display text-2xl font-black tracking-widest text-[#e2be76]">1.</span>
                        </div>
                      )}
                      {isSecond && (
                        <div className="h-7 rounded-b-xl border border-t border-white/25 bg-white/[0.06] flex items-center justify-center">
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
                  className={`flex items-center gap-2 font-display font-extrabold text-lg px-9 py-3 rounded-xl cursor-pointer transition active:scale-[0.98] ${
                    res.impact?.siegeContinues
                      ? 'bg-[#c9a259] hover:bg-[#d8b46d] text-[#0e1014]'
                      : 'bg-[#f3efe6] hover:bg-white text-[#0e1014]'
                  }`}
                >
                  {res.impact?.siegeContinues && <Flame className="w-5 h-5" />}
                  <span>
                    {res.needsTiebreaker
                      ? 'Döntő tippelés indítása'
                      : res.impact?.siegeContinues
                      ? `Ostrom folytatása (${res.impact.baseHpAfter}/3 élet)`
                      : 'Tovább'}
                  </span>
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
                      className={`rounded-xl border p-4 flex flex-col items-center gap-2 text-center ${
                        won ? 'bg-[#1c202a] border-[#c9a259]' : 'bg-[#0e1014]/75 border-white/10 opacity-80'
                      }`}
                    >
                      <StickerSquad
                        members={t?.members}
                        mode={won ? 'celebrate' : 'slump'}
                        size="w-12 h-12"
                      />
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
                  className={`flex items-center gap-2 font-display font-extrabold text-lg px-9 py-3 rounded-xl cursor-pointer transition active:scale-[0.98] ${
                    res.impact?.siegeContinues
                      ? 'bg-[#c9a259] hover:bg-[#d8b46d] text-[#0e1014]'
                      : 'bg-[#f3efe6] hover:bg-white text-[#0e1014]'
                  }`}
                >
                  {res.impact?.siegeContinues && <Flame className="w-5 h-5" />}
                  <span>
                    {res.impact?.siegeContinues
                      ? `Ostrom folytatása (${res.impact.baseHpAfter}/3 élet)`
                      : 'Tovább'}
                  </span>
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
  const attacker = teamMap[res.attackerId];
  const defender = teamMap[res.defenderId];

  if (res.needsTiebreaker) {
    return (
      <div className="bg-[#c9a259]/15 border border-[#c9a259]/50 text-[#e2be76] rounded-xl p-3.5 flex items-center justify-between gap-4">
        <StickerSquad members={attacker?.members} mode="bob" size="w-10 h-10" />
        <div className="font-display font-extrabold text-xl flex items-center gap-2 text-center">
          <Zap className="w-5 h-5 shrink-0" />
          <span>Mindketten jól válaszoltak — döntő tippelés!</span>
        </div>
        <StickerSquad members={defender?.members} mode="bob" size="w-10 h-10" flip />
      </div>
    );
  }

  const winner = teamMap[res.winnerId];
  const attWon = res.winnerId === res.attackerId;

  let text = `${defender?.name} megvédte a(z) ${res.targetRegionName} területet!`;
  let boxCls = 'bg-white/[0.04] border-white/15';
  let IconEl = <Shield className="w-5 h-5 text-blue-400 shrink-0" />;

  if (attWon) {
    if (res.impact?.baseDestroyed) {
      text = `${defender?.name} bázisa elesett — ${attacker?.name} ${res.impact.flippedCount} területet szerzett!`;
      boxCls = 'bg-red-500/20 border-red-400/60';
      IconEl = <Flame className="w-5 h-5 text-red-400 shrink-0" />;
    } else if (res.impact?.baseDamaged) {
      text = `Találat a várra! Ostrom folytatódik (${res.impact.baseHpAfter} / 3 élet maradt)`;
      boxCls = 'bg-[#c9a259]/15 border-[#c9a259]/50';
      IconEl = <Flame className="w-5 h-5 text-[#c9a259] shrink-0" />;
    } else {
      text = `${winner?.name} elfoglalta a(z) ${res.targetRegionName} területet!`;
      boxCls = 'bg-emerald-500/15 border-emerald-500/45';
      IconEl = <Trophy className="w-5 h-5 text-emerald-400 shrink-0" />;
    }
  }

  return (
    <div className={`border rounded-xl px-4 py-3 flex items-center justify-between gap-3 ${boxCls}`}>
      <StickerSquad members={attacker?.members} mode={attWon ? 'celebrate' : 'slump'} size="w-10 h-10" />
      <div className="font-display font-extrabold text-lg lg:text-xl text-[#f3efe6] flex items-center gap-2 text-center">
        {IconEl}
        <span>{text}</span>
      </div>
      <StickerSquad members={defender?.members} mode={attWon ? 'slump' : 'celebrate'} size="w-10 h-10" flip />
    </div>
  );
}
