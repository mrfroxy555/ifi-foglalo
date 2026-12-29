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
}) {
  const [scoreOpen, setScoreOpen] = useState(false);
  const [endConfirm, setEndConfirm] = useState(false);

  const isQuestion = ['EXPANSION_QUESTION', 'BATTLE_MC_QUESTION', 'BATTLE_TIEBREAKER'].includes(state.phase);
  const canNext = ['EXPANSION_RESULT', 'BATTLE_MC_RESULT', 'BATTLE_RESULT'].includes(state.phase);
  const isBaseSelect = state.phase === 'BASE_SELECT';
  const isLobby = state.phase === 'LOBBY';
  const isGameOver = state.phase === 'GAME_OVER';

  return (
    <footer className="relative h-14 bg-slate-900/95 border-t border-slate-800 px-4 flex items-center justify-between gap-3 shrink-0 z-40">
      {/* Bal oldal: Undo + Bázis sorsolás + Pont korrekció */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onUndo}
          disabled={state.undoCount === 0}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-xs font-bold text-slate-200 transition cursor-pointer"
          title="Utolsó lépés visszavonása"
        >
          <Undo2 className="w-4 h-4" />
          <span>Visszavonás</span>
          {state.undoCount > 0 && (
            <span className="bg-slate-950 text-amber-300 px-1.5 py-0.5 rounded text-[11px]">
              {state.undoCount}
            </span>
          )}
        </button>

        {isBaseSelect && (
          <button
            type="button"
            onClick={onRandomBases}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-bold text-amber-200 transition cursor-pointer"
          >
            <Dice5 className="w-4 h-4" />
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
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Pont korrekció</span>
            </button>

            {scoreOpen && (
              <div className="absolute bottom-12 left-0 w-72 bg-slate-900 border border-slate-700 rounded-2xl p-3 shadow-2xl flex flex-col gap-2">
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
                  Manuális pont módosítás
                </div>
                {state.teams.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 bg-slate-950 px-2.5 py-1.5 rounded-xl">
                    <span className="font-bold text-xs truncate" style={{ color: t.fill }}>
                      {t.name} ({t.score})
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAdjustScore(t.id, -100)}
                        className="px-2 py-1 rounded-md bg-red-500/20 hover:bg-red-500/35 text-red-300 text-xs font-black cursor-pointer"
                      >
                        -100
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdjustScore(t.id, 100)}
                        className="px-2 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 text-xs font-black cursor-pointer"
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

      {/* Közép: Időzítő / Kérdés vezérlés / Tovább */}
      <div className="flex items-center gap-2">
        {isQuestion && (
          <>
            <button
              type="button"
              onClick={() => onTimerAction(state.timer.running ? 'pause' : 'resume')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 cursor-pointer"
            >
              {state.timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{state.timer.running ? 'Szünet' : 'Folytatás'}</span>
            </button>
            <button
              type="button"
              onClick={() => onTimerAction('restart')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 cursor-pointer"
              title="Időzítő újraindítása"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Újraindít</span>
            </button>
            <button
              type="button"
              onClick={onSkipQuestion}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
              <span>Átugrás</span>
            </button>
            <button
              type="button"
              onClick={() => onTimerAction('force_reveal')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-black text-slate-950 cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>Eredmény</span>
            </button>
          </>
        )}

        {canNext && (
          <button
            type="button"
            onClick={onNext}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-black text-slate-950 cursor-pointer"
          >
            <span>Tovább</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}

        {state.phase === 'EXPANSION_PICK' && (
          <button
            type="button"
            onClick={onNext}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            <span>Kör átugrása</span>
          </button>
        )}

        {state.usedCounts && !isLobby && (
          <span className="text-[11px] text-slate-500 font-mono hidden lg:inline ml-2">
            Kérdések: {state.usedCounts.mc}/{state.usedCounts.mcTotal} MC • {state.usedCounts.est}/{state.usedCounts.estTotal} tipp
          </span>
        )}
      </div>

      {/* Jobb oldal: Hang + Játék lezárása */}
      <div className="flex items-center gap-2 relative">
        <button
          type="button"
          onClick={onToggleMute}
          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          title={muted ? 'Hang bekapcsolása' : 'Némítás'}
        >
          {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
        </button>

        {!isLobby && !isGameOver && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setEndConfirm((v) => !v);
                setScoreOpen(false);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-500/40 text-xs font-bold text-red-300 transition cursor-pointer"
            >
              <Flag className="w-4 h-4" />
              <span>Játék lezárása most</span>
            </button>
            {endConfirm && (
              <div className="absolute bottom-12 right-0 w-60 bg-slate-900 border border-red-500/50 rounded-2xl p-3 shadow-2xl flex flex-col gap-2">
                <div className="text-xs font-bold text-white">
                  Biztosan lezárod most a játékot és az eredményhirdetésre ugrasz?
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEndConfirm(false)}
                    className="flex-1 py-1.5 rounded-lg bg-slate-800 text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    Mégsem
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEndConfirm(false);
                      onEndGame();
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-black text-white cursor-pointer"
                  >
                    Igen, lezárom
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
