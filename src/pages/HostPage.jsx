import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import confetti from 'canvas-confetti';
import { Castle, Crown, Dice5, Shield, Swords, MapPin, Wifi, WifiOff } from 'lucide-react';
import InteractiveMap from '../components/InteractiveMap.jsx';
import LobbyPanel from '../components/LobbyPanel.jsx';
import QuestionOverlay from '../components/QuestionOverlay.jsx';
import HostControlBar from '../components/HostControlBar.jsx';
import GameOverView from '../components/GameOverView.jsx';
import TurnSchedulePanel from '../components/TurnSchedulePanel.jsx';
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
        else if (ev.type === 'capture') {
          playCapture();
          if (newState?.lastResult?.impact?.baseDestroyed) {
            confetti({
              particleCount: 55,
              spread: 70,
              origin: { x: 0.45, y: 0.5 },
              colors: ['#c9a259', '#d14343', '#3474d4', '#2b945d', '#f3efe6'],
            });
          }
        } else if (ev.type === 'result_correct') playCorrect();
        else if (ev.type === 'result_wrong') playWrong();
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Render free tier keep-alive ping
  useEffect(() => {
    const ping = setInterval(() => {
      fetch('/api/health').catch(() => {});
    }, 4 * 60 * 1000);
    return () => clearInterval(ping);
  }, []);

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
    setTimeout(() => setShuffling(false), 320);
  }

  if (!state) {
    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col items-center justify-center bg-[#0e1014] text-[#f3efe6] gap-4">
        <div className="w-10 h-10 rounded-full border-2 border-[#c9a259] border-t-transparent animate-spin" />
        <div className="text-sm font-semibold tracking-wider uppercase text-[#98938a]">
          Ifi Foglaló betöltése…
        </div>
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
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0e1014] text-[#f3efe6] relative">
      {/* Letisztult, keskeny stúdió fejléc */}
      <header className="h-14 bg-[#12141a] border-b border-white/10 px-5 flex items-center justify-between gap-4 shrink-0 z-20">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#c9a259] flex items-center justify-center text-[#0e1014]">
            <Castle className="w-4 h-4 stroke-[2.5]" />
          </div>
          <div className="flex items-center gap-3">
            <span className="font-display font-extrabold text-base tracking-[0.06em] uppercase text-[#f3efe6]">
              Ifi Foglaló
            </span>
            <span className="text-white/15">|</span>
            <span className="font-mono text-xs font-bold tracking-widest text-[#c9a259] bg-white/[0.04] border border-white/10 px-2 py-0.5 rounded">
              {state.code}
            </span>
            {connected ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400/90">
                <Wifi className="w-3 h-3" /> Élő
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-400">
                <WifiOff className="w-3 h-3" /> Újracsatlakozás…
              </span>
            )}
          </div>
        </div>

        {/* 3 csapat kompakt eredményjelző — csak játék közben teljes, lobbiban diszkrét */}
        {!isLobby && (
          <div className="flex items-center gap-2.5 flex-1 justify-end max-w-3xl">
            {state.teams.map((team) => {
              const isActiveTurn =
                (state.phase === 'BASE_SELECT' && basePicker?.id === team.id) ||
                (state.phase === 'EXPANSION_PICK' && expPicker?.id === team.id) ||
                (state.phase === 'BATTLE_SELECT' && attacker?.id === team.id);

              return (
                <div
                  key={team.id}
                  className={`relative flex items-center gap-3 pl-3.5 pr-3 py-1.5 rounded-lg border transition flex-1 max-w-[255px] overflow-hidden ${
                    isActiveTurn
                      ? 'bg-[#1c202a] border-[#c9a259]/70'
                      : 'bg-[#0e1014]/70 border-white/10'
                  } ${team.eliminated ? 'opacity-40 grayscale' : ''}`}
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{ backgroundColor: team.fill }}
                  />

                  <span
                    title={
                      !team.joined
                        ? 'Még nem csatlakozott'
                        : team.connected
                        ? 'Online'
                        : 'Kapcsolat megszakadt!'
                    }
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      !team.joined
                        ? 'bg-white/20'
                        : team.connected
                        ? 'bg-emerald-400'
                        : 'bg-red-500 animate-pulse'
                    }`}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs text-[#f3efe6] truncate leading-tight">
                      {team.name}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-medium text-[#98938a] mt-0.5">
                      <span>{team.territoryCount} ter.</span>
                      {!team.eliminated && (
                        <span className="flex items-center gap-0.5" title="Bázis élete">
                          {[0, 1, 2].map((i) => (
                            <span
                              key={i}
                              className={`w-1.5 h-1.5 rotate-45 ${
                                i < team.baseHp ? 'bg-[#c9a259]' : 'bg-white/15'
                              }`}
                            />
                          ))}
                        </span>
                      )}
                      {team.eliminated && <span className="text-red-400">Kiesett</span>}
                    </div>
                  </div>

                  <div className="font-mono text-lg font-extrabold text-[#f3efe6] tabular-nums shrink-0">
                    {team.score}
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
          <div className="flex-1 min-h-0 grid grid-cols-12 overflow-hidden">
            {/* Nagy 3D interaktív térkép */}
            <div className="col-span-9 min-h-0 bg-[#0b0d11] p-1.5 flex items-center justify-center relative overflow-hidden">
              <InteractiveMap
                regions={state.regions}
                teams={state.teams}
                phase={state.phase}
                validTargets={state.validTargets}
                targetRegionId={state.battleState?.targetRegionId}
                attackerId={state.battleState?.attackerId}
                lastEvent={state.lastEvent}
                onRegionClick={(regionId) => emitHost('host:click_region', { regionId })}
                interactive
              />
            </div>

            {/* Letisztult jobb oldali információs sáv (nincs doboz a dobozban!) */}
            <aside className="col-span-3 min-h-0 bg-[#12141a] border-l border-white/10 flex flex-col overflow-hidden">
              {/* Aktuális fázis blokk */}
              <div className="p-5 border-b border-white/10 flex flex-col gap-3 shrink-0">
                {state.phase === 'BASE_SELECT' && basePicker && (
                  <>
                    <div className="flex items-center gap-2 text-[#c9a259] text-[11px] font-bold uppercase tracking-[0.16em]">
                      <Crown className="w-3.5 h-3.5" />
                      <span>Bázisválasztás</span>
                    </div>
                    <div className="font-display text-2xl font-extrabold leading-tight" style={{ color: basePicker.fill }}>
                      {basePicker.name}
                    </div>
                    <p className="text-xs text-[#98938a] leading-relaxed">
                      Kattints a térképen egy szabad területre a kezdő bázishoz (3 élet, 1000 pont).
                    </p>
                    <button
                      type="button"
                      onClick={() => emitHost('host:random_bases')}
                      className="w-full flex items-center justify-center gap-2 bg-[#c9a259] hover:bg-[#d8b46d] text-[#0e1014] font-extrabold py-2.5 rounded-lg text-xs cursor-pointer transition active:scale-[0.98]"
                    >
                      <Dice5 className="w-4 h-4" />
                      <span>Véletlenszerű bázisok</span>
                    </button>
                  </>
                )}

                {state.phase === 'EXPANSION_PICK' && expPicker && (
                  <>
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.16em] text-[#c9a259]">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" /> Terjeszkedés
                      </span>
                      <span className="font-mono text-[#98938a]">{state.freeRegionCount} szabad</span>
                    </div>
                    <div className="font-display text-2xl font-extrabold leading-tight" style={{ color: expPicker.fill }}>
                      {expPicker.name}
                    </div>
                    <div className="bg-[#c9a259]/12 border border-[#c9a259]/35 rounded-lg px-3 py-2 text-[#e2be76] font-bold text-sm text-center">
                      Még {expPickerEntry.remaining} terület választható
                    </div>
                    <p className="text-xs text-[#98938a] leading-relaxed">
                      Kattints a bemondott szabad területre a térképen.
                    </p>
                  </>
                )}

                {state.phase === 'BATTLE_SELECT' && attacker && (
                  <>
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.16em]">
                      <span className="flex items-center gap-1.5 text-red-400">
                        <Swords className="w-3.5 h-3.5" /> Harc fázis
                      </span>
                      <span className="font-mono text-[#c9a259]">
                        {state.battleState.currentRound}. / {state.settings.battleRoundsPerTeam} kör
                      </span>
                    </div>
                    <div className="font-display text-2xl font-extrabold leading-tight" style={{ color: attacker.fill }}>
                      {attacker.name} támad
                    </div>
                    <p className="text-xs text-[#98938a] leading-relaxed">
                      Kérdezd meg, melyik <strong className="text-[#f3efe6]">szomszédos ellenséges</strong> területet támadják, és kattints rá.
                    </p>
                    <div className="text-[11px] text-[#98938a] font-semibold flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-[#c9a259]" />
                      <span>{state.validTargets.length} támadható célpont</span>
                    </div>
                  </>
                )}

                {state.phase === 'ROUND_PAUSE' && state.pauseState && (
                  <div className="flex flex-col gap-2 py-1 animate-pop-in">
                    <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c9a259]">
                      Következő lépés
                    </div>
                    <div className="font-display text-2xl font-extrabold text-[#f3efe6] leading-tight">
                      {state.pauseState.label}
                    </div>
                    <p className="text-xs text-[#98938a]">{state.pauseState.sublabel}</p>
                    <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden mt-1">
                      <div
                        className="h-full bg-[#c9a259] rounded-full"
                        style={{
                          width: '100%',
                          animation: `pause-drain ${state.pauseState.durationMs || 2000}ms linear forwards`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {['EXPANSION_QUESTION', 'EXPANSION_RESULT', 'BATTLE_MC_QUESTION', 'BATTLE_MC_RESULT', 'BATTLE_TIEBREAKER', 'BATTLE_RESULT'].includes(state.phase) && (
                  <div className="text-xs font-bold uppercase tracking-wider text-[#98938a] text-center py-1">
                    {defender ? `${attacker?.name} vs ${defender?.name}` : 'Tippelős kör folyamatban'}
                  </div>
                )}

                <TurnSchedulePanel
                  phase={state.phase}
                  teams={state.teams}
                  basePickOrder={state.basePickOrder}
                  expansionState={state.expansionState}
                  battleSchedule={state.battleSchedule}
                  compact
                />
              </div>

              {/* Csapatlisták tiszta elválasztóvonalakkal */}
              <div className="flex-1 min-h-0 flex flex-col divide-y divide-white/10 overflow-hidden">
                {state.teams.map((t) => (
                  <div
                    key={t.id}
                    className={`px-5 py-3.5 flex flex-col gap-2 ${t.eliminated ? 'opacity-35' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.fill }} />
                        <span className="text-xs font-extrabold text-[#f3efe6] truncate">
                          {t.name}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#98938a]">{t.territoryCount} ter.</span>
                    </div>
                    {t.members.length > 0 && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {t.members.map((m) => (
                          <div key={m.id} className="flex items-center gap-2 py-0.5">
                            <img src={m.avatar} alt={m.name} className="w-6 h-6 object-contain shrink-0" />
                            <span className="text-xs font-semibold text-[#f3efe6]/85 truncate">{m.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </aside>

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

        {toast && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-[#c43c3c] text-white font-bold px-5 py-2 rounded-lg shadow-xl animate-pop-in text-sm">
            {toast}
          </div>
        )}
      </main>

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
        onToggleLights={(enabled) => emitHost('host:lights_toggle', { enabled })}
        onTestLight={(color) => emitHost('host:lights_test', { color })}
      />
    </div>
  );
}
