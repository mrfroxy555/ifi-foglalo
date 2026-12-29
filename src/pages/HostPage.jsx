import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Castle, Crown, Dice5, Shield, Swords, MapPin, Wifi, WifiOff } from 'lucide-react';
import InteractiveMap from '../components/InteractiveMap.jsx';
import LobbyPanel from '../components/LobbyPanel.jsx';
import QuestionOverlay from '../components/QuestionOverlay.jsx';
import HostControlBar from '../components/HostControlBar.jsx';
import GameOverView from '../components/GameOverView.jsx';
import {
  isMuted,
  setMuted as saveMuted,
  playAttack,
  playCapture,
  playCorrect,
  playShuffle,
  playUrgentTick,
  playWrong,
} from '../utils/sound.js';

const HOST_ROOM_KEY = 'ifi-foglalo-host-room';

export default function HostPage() {
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(() => isMuted());
  const [shuffling, setShuffling] = useState(false);
  const [toast, setToast] = useState(null);
  const [remainingMs, setRemainingMs] = useState(0);

  const socketRef = useRef(null);
  const lastEventSeqRef = useRef(0);
  const lastTickSecRef = useRef(null);
  const timerBaseRef = useRef({ remainingMs: 0, running: false, syncedAt: 0 });

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    const connectToRoom = () => {
      const urlCode = new URLSearchParams(window.location.search).get('room');
      const savedCode = (urlCode || localStorage.getItem(HOST_ROOM_KEY) || '').trim().toUpperCase();
      if (savedCode) {
        socket.emit('host:rejoin', { roomCode: savedCode }, (res) => {
          if (res?.ok && res.state) {
            setState(res.state);
          } else {
            socket.emit('host:create_room', (createRes) => {
              if (createRes?.ok) {
                localStorage.setItem(HOST_ROOM_KEY, createRes.code);
                setState(createRes.state);
              }
            });
          }
        });
      } else {
        socket.emit('host:create_room', (res) => {
          if (res?.ok) {
            localStorage.setItem(HOST_ROOM_KEY, res.code);
            setState(res.state);
          }
        });
      }
    };

    socket.on('connect', () => {
      setConnected(true);
      connectToRoom();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('host:state', (newState) => {
      setState(newState);
      if (newState?.code) {
        localStorage.setItem(HOST_ROOM_KEY, newState.code);
      }
      if (newState?.timer) {
        timerBaseRef.current = {
          remainingMs: newState.timer.remainingMs,
          running: newState.timer.running,
          syncedAt: Date.now(),
        };
        setRemainingMs(newState.timer.remainingMs);
      }
      const ev = newState?.lastEvent;
      if (ev && ev.seq > lastEventSeqRef.current) {
        lastEventSeqRef.current = ev.seq;
        if (ev.type === 'shuffle') playShuffle();
        else if (ev.type === 'attack') playAttack();
        else if (ev.type === 'capture') playCapture();
        else if (ev.type === 'result_correct') playCorrect();
        else if (ev.type === 'result_wrong') playWrong();
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Render free tier keep-alive ping (4 percenként, hogy a játék alatt ne aludjon el a szerver)
  useEffect(() => {
    const ping = setInterval(() => {
      fetch('/api/health').catch(() => {});
    }, 4 * 60 * 1000);
    return () => clearInterval(ping);
  }, []);

  // Simább helyi visszaszámláló + figyelmeztető csipogás az utolsó 5 mp-ben
  useEffect(() => {
    const interval = setInterval(() => {
      const base = timerBaseRef.current;
      if (!base.running) {
        setRemainingMs(base.remainingMs);
        lastTickSecRef.current = null;
        return;
      }
      const elapsed = Date.now() - base.syncedAt;
      const rem = Math.max(0, base.remainingMs - elapsed);
      setRemainingMs(rem);
      const sec = Math.ceil(rem / 1000);
      if (sec >= 1 && sec <= 5 && sec !== lastTickSecRef.current) {
        lastTickSecRef.current = sec;
        playUrgentTick();
      }
    }, 100);
    return () => clearInterval(interval);
  }, []);

  function emitHost(event, payload = {}, onDone) {
    const socket = socketRef.current;
    if (!socket || !state?.code) return;
    socket.emit(event, { roomCode: state.code, ...payload }, (res) => {
      if (res && !res.ok && res.error) showToast(res.error);
      if (onDone) onDone(res);
    });
  }

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    saveMuted(next);
  }

  function handleShuffleTeams() {
    setShuffling(true);
    emitHost('host:shuffle_teams');
    setTimeout(() => setShuffling(false), 380);
  }

  if (!state) {
    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col items-center justify-center bg-slate-950 text-white gap-4">
        <div className="w-12 h-12 rounded-full border-4 border-amber-400 border-t-transparent animate-spin" />
        <div className="text-xl font-bold text-slate-300">Ifi Foglaló betöltése...</div>
      </div>
    );
  }

  const teamMap = Object.fromEntries(state.teams.map((t) => [t.id, t]));
  const isLobby = state.phase === 'LOBBY';
  const isGameOver = state.phase === 'GAME_OVER';
  const isBoardPhase = !isLobby && !isGameOver;

  const basePicker = state.phase === 'BASE_SELECT' && state.basePickOrder[0]
    ? teamMap[state.basePickOrder[0]]
    : null;
  const expPickerEntry = state.phase === 'EXPANSION_PICK' ? state.expansionState.pickQueue[0] : null;
  const expPicker = expPickerEntry ? teamMap[expPickerEntry.teamId] : null;
  const attacker = state.battleState?.attackerId ? teamMap[state.battleState.attackerId] : null;
  const defender = state.battleState?.defenderId ? teamMap[state.battleState.defenderId] : null;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-950 text-white relative">
      {/* Háttér fény */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.08),transparent_55%)]" />

      {/* Felső sáv: Cím + 3 csapat eredményjelző és kapcsolatjelző */}
      <header className="h-16 bg-slate-900/90 border-b border-slate-800 px-4 flex items-center justify-between gap-4 shrink-0 z-20">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/20">
            <Castle className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div>
            <div className="font-black text-lg leading-none tracking-tight text-amber-300">
              Ifi Foglaló
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400 mt-0.5">
              <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded">
                {state.code}
              </span>
              {connected ? (
                <span className="flex items-center gap-1 text-emerald-400">
                  <Wifi className="w-3 h-3" /> Szerver OK
                </span>
              ) : (
                <span className="flex items-center gap-1 text-red-400">
                  <WifiOff className="w-3 h-3" /> Újracsatlakozás...
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 3 Csapat eredményjelző */}
        <div className="flex items-center gap-3 flex-1 justify-end max-w-4xl">
          {state.teams.map((team) => {
            const isActiveTurn =
              (state.phase === 'BASE_SELECT' && basePicker?.id === team.id) ||
              (state.phase === 'EXPANSION_PICK' && expPicker?.id === team.id) ||
              (state.phase === 'BATTLE_SELECT' && attacker?.id === team.id);

            return (
              <div
                key={team.id}
                className={`flex items-center gap-3 px-3 py-1.5 rounded-2xl border-2 transition flex-1 max-w-[270px] ${
                  isActiveTurn
                    ? 'bg-slate-800 shadow-lg scale-[1.02]'
                    : 'bg-slate-950/80 border-slate-800'
                } ${team.eliminated ? 'opacity-45 grayscale' : ''}`}
                style={{
                  borderColor: isActiveTurn ? team.fill : undefined,
                  boxShadow: isActiveTurn ? `0 0 18px ${team.fillSoft}` : undefined,
                }}
              >
                {/* Státusz pötty (zöld = online, piros = megszakadt) */}
                <span
                  title={
                    !team.joined
                      ? 'Még nem csatlakozott'
                      : team.connected
                      ? 'Online'
                      : 'Kapcsolat megszakadt!'
                  }
                  className={`w-3 h-3 rounded-full shrink-0 ${
                    !team.joined
                      ? 'bg-slate-600'
                      : team.connected
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                      : 'bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.9)]'
                  }`}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-sm truncate" style={{ color: team.fill }}>
                      {team.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-slate-300">
                    <span>{team.territoryCount} ter.</span>
                    {isBoardPhase && !team.eliminated && (
                      <span className="flex items-center gap-0.5" title="Bázis élet">
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            className={`w-2 h-2 rounded-full ${
                              i < team.baseHp ? 'bg-amber-300' : 'bg-slate-700'
                            }`}
                          />
                        ))}
                      </span>
                    )}
                    {team.eliminated && <span className="text-red-400">Kiesett</span>}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xl font-black text-white leading-none">{team.score}</div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase">pont</div>
                </div>
              </div>
            );
          })}
        </div>
      </header>

      {/* Fő tartalom */}
      <main className="flex-1 min-h-0 flex relative overflow-hidden">
        {isLobby && (
          <LobbyPanel
            state={state}
            onTogglePlayer={(playerId) => emitHost('host:toggle_player', { playerId })}
            onShuffleTeams={handleShuffleTeams}
            onUpdateSettings={(settings) => emitHost('host:update_settings', { settings })}
            onStartGame={() => emitHost('host:start_game')}
            shuffling={shuffling}
          />
        )}

        {isBoardPhase && (
          <div className="flex-1 min-h-0 grid grid-cols-12 gap-3 p-3">
            {/* Nagy interaktív SVG térkép */}
            <div className="col-span-9 min-h-0 bg-slate-900/60 border border-slate-800/80 rounded-3xl p-2 flex items-center justify-center relative overflow-hidden">
              <InteractiveMap
                regions={state.regions}
                teams={state.teams}
                phase={state.phase}
                validTargets={state.validTargets}
                targetRegionId={state.battleState?.targetRegionId}
                attackerId={state.battleState?.attackerId}
                onRegionClick={(regionId) => emitHost('host:click_region', { regionId })}
                interactive
              />
            </div>

            {/* Jobb oldali dinamikus információs panel */}
            <aside className="col-span-3 flex flex-col gap-3 min-h-0">
              {/* Aktuális fázis / utasítás kártya */}
              <div className="bg-slate-900/95 border-2 border-slate-800 rounded-3xl p-4 flex flex-col gap-3 shrink-0">
                {state.phase === 'BASE_SELECT' && basePicker && (
                  <>
                    <div className="flex items-center gap-2 text-amber-300 text-xs font-black uppercase tracking-wider">
                      <Crown className="w-4 h-4" />
                      <span>Bázisválasztás</span>
                    </div>
                    <div className="text-2xl font-black leading-tight" style={{ color: basePicker.fill }}>
                      {basePicker.name}
                    </div>
                    <p className="text-sm text-slate-300 leading-snug">
                      Kattints a térképen egy szabad területre a kezdő bázishoz (3 élet, 1000 pt)!
                    </p>
                    <button
                      type="button"
                      onClick={() => emitHost('host:random_bases')}
                      className="w-full flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black py-2.5 rounded-xl text-sm cursor-pointer transition active:scale-95"
                    >
                      <Dice5 className="w-4 h-4" />
                      <span>Véletlenszerű bázisok</span>
                    </button>
                  </>
                )}

                {state.phase === 'EXPANSION_PICK' && expPicker && (
                  <>
                    <div className="flex items-center gap-2 text-amber-300 text-xs font-black uppercase tracking-wider">
                      <MapPin className="w-4 h-4" />
                      <span>Terjeszkedés — {state.freeRegionCount} szabad</span>
                    </div>
                    <div className="text-2xl font-black leading-tight" style={{ color: expPicker.fill }}>
                      {expPicker.name}
                    </div>
                    <div className="bg-amber-400/15 border border-amber-400/40 rounded-xl px-3 py-2 text-amber-200 font-extrabold text-base text-center">
                      Még {expPickerEntry.remaining} területet választhat!
                    </div>
                    <p className="text-xs text-slate-400">
                      Kattints a bemondott sárga keretes szabad területre a térképen.
                    </p>
                  </>
                )}

                {state.phase === 'BATTLE_SELECT' && attacker && (
                  <>
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-red-300">
                      <span className="flex items-center gap-1.5">
                        <Swords className="w-4 h-4" /> Harc fázis
                      </span>
                      <span className="bg-slate-950 px-2 py-0.5 rounded-full text-amber-300">
                        {state.battleState.currentRound}. / {state.settings.battleRoundsPerTeam} kör
                      </span>
                    </div>
                    <div className="text-2xl font-black leading-tight" style={{ color: attacker.fill }}>
                      {attacker.name} támad!
                    </div>
                    <p className="text-sm text-slate-300 leading-snug">
                      Kérdezd meg, melyik <strong className="text-amber-300">szomszédos ellenséges</strong> területet támadják, és kattints rá a térképen!
                    </p>
                    <div className="text-xs text-slate-400 font-semibold flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-slate-400" />
                      <span>{state.validTargets.length} támadható célpont</span>
                    </div>
                  </>
                )}

                {['EXPANSION_QUESTION', 'EXPANSION_RESULT', 'BATTLE_MC_QUESTION', 'BATTLE_MC_RESULT', 'BATTLE_TIEBREAKER', 'BATTLE_RESULT'].includes(state.phase) && (
                  <div className="text-sm font-bold text-slate-300 text-center py-2">
                    {defender ? `${attacker?.name} vs ${defender?.name}` : 'Tippelős kör folyamatban...'}
                  </div>
                )}
              </div>

              {/* Csapatok taglistája kisképekkel */}
              <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
                {state.teams.map((t) => (
                  <div
                    key={t.id}
                    className={`bg-slate-900/80 border rounded-2xl p-2.5 flex flex-col gap-1.5 ${
                      t.eliminated ? 'opacity-40 border-slate-800' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.fill }} />
                        <span className="text-xs font-extrabold truncate" style={{ color: t.fill }}>
                          {t.name}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-400">{t.territoryCount} ter.</span>
                    </div>
                    {t.members.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {t.members.map((m) => (
                          <div key={m.id} className="flex items-center gap-1 bg-slate-950/70 rounded-lg px-1.5 py-0.5">
                            <img src={m.avatar} alt={m.name} className="w-6 h-6 object-contain" />
                            <span className="text-[11px] font-semibold text-slate-200">{m.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </aside>

            {/* Kérdés & eredmény overlay */}
            <QuestionOverlay
              state={state}
              remainingMs={remainingMs}
              onNext={() => emitHost('host:next')}
            />
          </div>
        )}

        {isGameOver && (
          <GameOverView
            rankings={state.rankings || []}
            onNewGame={() => emitHost('host:new_game')}
          />
        )}

        {/* Értesítés toast */}
        {toast && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-red-600/95 text-white font-bold px-5 py-2.5 rounded-2xl shadow-xl animate-pop-in text-sm">
            {toast}
          </div>
        )}
      </main>

      {/* Diszkrét Host vezérlőpult */}
      <HostControlBar
        state={state}
        muted={muted}
        onToggleMute={handleToggleMute}
        onUndo={() => emitHost('host:undo')}
        onNext={() => emitHost('host:next')}
        onSkipQuestion={() => emitHost('host:skip_question')}
        onTimerAction={(action) => emitHost('host:timer_action', { action })}
        onAdjustScore={(teamId, delta) => emitHost('host:adjust_score', { teamId, delta })}
        onEndGame={() => emitHost('host:end_game')}
        onRandomBases={() => emitHost('host:random_bases')}
      />
    </div>
  );
}
