import { useState } from 'react';
import {
  Undo2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
  Flag,
  SlidersHorizontal,
  ArrowRight,
  Eye,
  Dice5,
  Lightbulb,
} from 'lucide-react';

export default function HostControlBar({
  state,
  muted,
  onToggleMute,
  onUndo,
  onNext,
  onSkipQuestion,
  onTimerAction,
  onAdjustScore,
  onEndGame,
  onRandomBases,
  onToggleLights,
  onTestLight,
}) {
  const [scoreOpen, setScoreOpen] = useState(false);
  const [endConfirm, setEndConfirm] = useState(false);
  const [lightsOpen, setLightsOpen] = useState(false);

  const lights = state.lights || { configured: false, enabled: false, lastColor: null };
  const LIGHT_DOTS = {
    red: '#d14343',
    blue: '#3474d4',
    green: '#2b945d',
    gold: '#c9a259',
    purple: '#a855f7',
    warm: '#f3efe6',
  };

  const isQuestion = ['EXPANSION_QUESTION', 'BATTLE_MC_QUESTION', 'BATTLE_TIEBREAKER'].includes(state.phase);
  const canNext = ['ROUND_PAUSE', 'EXPANSION_RESULT', 'BATTLE_MC_RESULT', 'BATTLE_RESULT'].includes(state.phase);
  const isBaseSelect = state.phase === 'BASE_SELECT';
  const isLobby = state.phase === 'LOBBY';
  const isGameOver = state.phase === 'GAME_OVER';

  return (
    <footer className="relative h-12 bg-[#0e1014] border-t border-white/10 px-5 flex items-center justify-between gap-3 shrink-0 z-40">
      {/* Bal oldal */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onUndo}
          disabled={state.undoCount === 0}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 disabled:opacity-30 text-xs font-bold text-[#f3efe6] transition cursor-pointer"
          title="Utolsó lépés visszavonása"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>Visszavonás</span>
          {state.undoCount > 0 && (
            <span className="font-mono text-[#c9a259] text-[11px]">({state.undoCount})</span>
          )}
        </button>

        {isBaseSelect && (
          <button
            type="button"
            onClick={onRandomBases}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#c9a259]/15 hover:bg-[#c9a259]/25 border border-[#c9a259]/40 text-xs font-bold text-[#e2be76] transition cursor-pointer"
          >
            <Dice5 className="w-3.5 h-3.5" />
            <span>Véletlen bázisok</span>
          </button>
        )}

        {!isLobby && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setScoreOpen((v) => !v);
                setEndConfirm(false);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs font-bold text-[#f3efe6] transition cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Pont korrekció</span>
            </button>

            {scoreOpen && (
              <div className="absolute bottom-11 left-0 w-72 bg-[#15181f] border border-white/15 rounded-xl p-3 shadow-2xl flex flex-col gap-2">
                <div className="text-[11px] font-bold text-[#98938a] uppercase tracking-wider px-1">
                  Manuális pont módosítás
                </div>
                {state.teams.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 bg-[#0e1014] px-2.5 py-1.5 rounded-lg border border-white/5">
                    <span className="font-bold text-xs truncate" style={{ color: t.fill }}>
                      {t.name} ({t.score})
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAdjustScore(t.id, -100)}
                        className="px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/30 text-red-300 text-xs font-mono font-bold cursor-pointer"
                      >
                        -100
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdjustScore(t.id, 100)}
                        className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 text-xs font-mono font-bold cursor-pointer"
                      >
                        +100
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Közép */}
      <div className="flex items-center gap-2">
        {isQuestion && (
          <>
            <button
              type="button"
              onClick={() => onTimerAction(state.timer.running ? 'pause' : 'resume')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-bold text-[#f3efe6] cursor-pointer"
            >
              {state.timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{state.timer.running ? 'Szünet' : 'Folytatás'}</span>
            </button>
            <button
              type="button"
              onClick={() => onTimerAction('restart')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-bold text-[#f3efe6] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Újraindít</span>
            </button>
            <button
              type="button"
              onClick={onSkipQuestion}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-bold text-[#e2be76] cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Átugrás</span>
            </button>
            <button
              type="button"
              onClick={() => onTimerAction('force_reveal')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#c9a259] hover:bg-[#d8b46d] text-xs font-extrabold text-[#0e1014] cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Eredmény</span>
            </button>
          </>
        )}

        {canNext && (
          <button
            type="button"
            onClick={onNext}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#c9a259] hover:bg-[#d8b46d] text-xs font-extrabold text-[#0e1014] cursor-pointer"
          >
            <span>Tovább</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}

        {state.phase === 'EXPANSION_PICK' && (
          <button
            type="button"
            onClick={onNext}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-bold text-[#98938a] hover:text-[#f3efe6] cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>Kör átugrása</span>
          </button>
        )}

        {state.usedCounts && !isLobby && (
          <span className="text-[11px] text-[#98938a]/70 font-mono hidden lg:inline ml-2">
            {state.usedCounts.mc}/{state.usedCounts.mcTotal} MC • {state.usedCounts.est}/{state.usedCounts.estTotal} tipp
          </span>
        )}
      </div>

      {/* Jobb oldal */}
      <div className="flex items-center gap-2 relative">
        {/* Okoslámpa vezérlő gomb + teszt popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setLightsOpen((v) => !v);
              setScoreOpen(false);
              setEndConfirm(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs font-bold text-[#f3efe6] cursor-pointer"
            title="Okoslámpa (Tuya) vezérlés"
          >
            <Lightbulb
              className={`w-4 h-4 ${
                lights.configured && lights.enabled ? 'text-[#c9a259]' : 'text-[#98938a]'
              }`}
            />
            {lights.configured && lights.enabled && lights.lastColor && (
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: LIGHT_DOTS[lights.lastColor] || '#c9a259' }}
              />
            )}
          </button>

          {lightsOpen && (
            <div className="absolute bottom-11 right-0 w-64 bg-[#15181f] border border-white/15 rounded-xl p-3 shadow-2xl flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#98938a]">
                  Okoslámpa (Tuya)
                </span>
                {lights.configured && (
                  <button
                    type="button"
                    onClick={() => onToggleLights(!lights.enabled)}
                    className={`px-2 py-0.5 rounded text-[11px] font-extrabold cursor-pointer ${
                      lights.enabled
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-white/5 text-[#98938a] border border-white/10'
                    }`}
                  >
                    {lights.enabled ? 'BE' : 'KI'}
                  </button>
                )}
              </div>

              {lights.configured ? (
                <>
                  <div className="text-[11px] text-[#98938a]">
                    Eszköz: <strong className="text-[#f3efe6]">{lights.deviceNames?.join(', ') || 'Lamp'}</strong>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[
                      ['red', 'Piros', '#d14343'],
                      ['blue', 'Kék', '#3474d4'],
                      ['green', 'Zöld', '#2b945d'],
                      ['gold', 'Arany', '#c9a259'],
                      ['warm', 'Alap', '#f3efe6'],
                    ].map(([key, label, col]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onTestLight(key)}
                        title={label}
                        className="flex flex-col items-center gap-1 py-1.5 rounded-lg bg-[#0e1014] hover:bg-white/10 border border-white/10 cursor-pointer"
                      >
                        <span className="w-4 h-4 rounded-full border border-white/25" style={{ backgroundColor: col }} />
                        <span className="text-[10px] font-semibold text-[#98938a]">{label}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#98938a] leading-snug">
                  Nincs beállítva. Add meg a Render Environment Variables között a <code className="text-[#c9a259]">TUYA_ACCESS_ID</code>, <code className="text-[#c9a259]">TUYA_ACCESS_SECRET</code> és <code className="text-[#c9a259]">TUYA_DEVICE_ID</code> értékeket.
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 text-[#f3efe6] cursor-pointer"
          title={muted ? 'Hang bekapcsolása' : 'Némítás'}
        >
          {muted ? <VolumeX className="w-4 h-4 text-[#98938a]" /> : <Volume2 className="w-4 h-4 text-[#c9a259]" />}
        </button>

        {!isLobby && !isGameOver && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setEndConfirm((v) => !v);
                setScoreOpen(false);
                setLightsOpen(false);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-bold text-red-300 transition cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Játék lezárása</span>
            </button>
            {endConfirm && (
              <div className="absolute bottom-11 right-0 w-60 bg-[#15181f] border border-red-500/40 rounded-xl p-3 shadow-2xl flex flex-col gap-2.5">
                <div className="text-xs font-semibold text-[#f3efe6]">
                  Biztosan lezárod most a játékot és az eredményhirdetésre ugrasz?
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEndConfirm(false)}
                    className="flex-1 py-1.5 rounded-lg bg-white/5 text-xs font-bold text-[#98938a] cursor-pointer"
                  >
                    Mégsem
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEndConfirm(false);
                      onEndGame();
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-[#c43c3c] hover:bg-[#d64545] text-xs font-bold text-white cursor-pointer"
                  >
                    Lezárom
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </footer>
  );
}
