import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Castle,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  RefreshCw,
  Send,
  Shield,
  Swords,
  Wifi,
  WifiOff,
  Sun,
  LogOut,
  Trophy,
  Zap,
  Map as MapIcon,
  X,
  Check,
  XCircle,
  Flag,
  Flame,
  Smartphone,
} from 'lucide-react';
import { useWakeLock } from '../hooks/useWakeLock.js';
import InteractiveMap from '../components/InteractiveMap.jsx';
import TurnSchedulePanel from '../components/TurnSchedulePanel.jsx';

const SESSION_KEY = 'ifi-foglalo-player-session';

const ANSWER_BTNS = [
  { idx: 0, label: 'A', bg: 'bg-[#b83232] active:bg-[#d14343] border-[#e06666]/70', badge: 'bg-black/25 text-white', text: 'text-white' },
  { idx: 1, label: 'B', bg: 'bg-[#2559ad] active:bg-[#3474d4] border-[#6da0f0]/70', badge: 'bg-black/25 text-white', text: 'text-white' },
  { idx: 2, label: 'C', bg: 'bg-[#c9962c] active:bg-[#d9a83c] border-[#ebd08a]/80', badge: 'bg-black/20 text-[#0e1014]', text: 'text-[#0e1014]' },
  { idx: 3, label: 'D', bg: 'bg-[#217a4b] active:bg-[#2b945d] border-[#67cc96]/70', badge: 'bg-black/25 text-white', text: 'text-white' },
];

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(session) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {}
}

function fmtSec(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  return `${(ms / 1000).toFixed(1).replace('.', ',')}s`;
}

function useOrientation() {
  const get = () => ({
    isLandscape: window.innerWidth > window.innerHeight,
    isPortraitPhone: window.innerHeight > window.innerWidth && window.innerWidth < 768,
  });
  const [ori, setOri] = useState(get);
  useEffect(() => {
    const onResize = () => setOri(get());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  return ori;
}

export default function PlayerPage() {
  const [socketConnected, setSocketConnected] = useState(false);
  const [session, setSession] = useState(() => loadSession());
  const [playerState, setPlayerState] = useState(null);

  const [roomInput, setRoomInput] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase();
  });
  const [inspectedRoom, setInspectedRoom] = useState(null);
  const [teamNameInput, setTeamNameInput] = useState('');
  const [error, setError] = useState('');
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [confirmTakeoverTeam, setConfirmTakeoverTeam] = useState(null);

  const [guessInput, setGuessInput] = useState('');
  const [remainingMs, setRemainingMs] = useState(0);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const [dismissedRotateHint, setDismissedRotateHint] = useState(false);

  const socketRef = useRef(null);
  const lastQIdRef = useRef(null);
  const timerBaseRef = useRef({ remainingMs: 0, running: false, syncedAt: 0 });

  const wakeLock = useWakeLock(Boolean(playerState));
  const { isLandscape, isPortraitPhone } = useOrientation();

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      const saved = loadSession();
      if (saved?.roomCode && saved?.teamId && saved?.sessionToken) {
        socket.emit('player:rejoin', saved, (res) => {
          if (res?.ok && res.state) {
            setSession(saved);
            setPlayerState(res.state);
            setError('');
          } else {
            saveSession(null);
            setSession(null);
            setPlayerState(null);
            if (res?.error) setError(res.error);
          }
        });
      }
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('player:state', (state) => {
      setPlayerState(state);
      if (state?.timer) {
        timerBaseRef.current = {
          remainingMs: state.timer.remainingMs,
          running: state.timer.running,
          syncedAt: Date.now(),
        };
        setRemainingMs(state.timer.remainingMs);
      }
      const qId = state?.question?.id || null;
      if (qId !== lastQIdRef.current) {
        lastQIdRef.current = qId;
        setGuessInput('');
        if (qId && state?.question?.eligible && !state?.question?.submitted) {
          setMapFullscreen(false);
        }
      }
    });

    socket.on('player:kicked', ({ reason } = {}) => {
      saveSession(null);
      setSession(null);
      setPlayerState(null);
      setMapFullscreen(false);
      setError(reason || 'A munkamenet megszakadt.');
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code && !session) {
      inspectRoom(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const base = timerBaseRef.current;
      if (!base.running) {
        setRemainingMs(base.remainingMs);
        return;
      }
      const rem = Math.max(0, base.remainingMs - (Date.now() - base.syncedAt));
      setRemainingMs(rem);
    }, 150);
    return () => clearInterval(interval);
  }, []);

  async function inspectRoom(codeRaw) {
    const code = String(codeRaw || roomInput).trim().toUpperCase();
    if (code.length < 4) {
      setError('Adj meg egy érvényes szobakódot!');
      return;
    }
    setLoadingRoom(true);
    setError('');
    try {
      const resp = await fetch(`/api/room/${encodeURIComponent(code)}`);
      const data = await resp.json();
      if (!data.ok) {
        setInspectedRoom(null);
        setError(data.error || 'Nem található ilyen szoba.');
      } else {
        setInspectedRoom(data.room);
      }
    } catch {
      setError('Nem sikerült elérni a szervert.');
    } finally {
      setLoadingRoom(false);
    }
  }

  function handleJoin(teamId) {
    const socket = socketRef.current;
    if (!socket || !inspectedRoom) return;
    setError('');
    socket.emit(
      'player:join',
      {
        roomCode: inspectedRoom.code,
        teamId,
        teamName: teamNameInput.trim(),
      },
      (res) => {
        if (!res?.ok) {
          setError(res?.error || 'Sikertelen csatlakozás.');
          inspectRoom(inspectedRoom.code);
          return;
        }
        const nextSession = {
          roomCode: res.roomCode,
          teamId: res.teamId,
          sessionToken: res.sessionToken,
        };
        saveSession(nextSession);
        setSession(nextSession);
        setPlayerState(res.state);
      }
    );
  }

  function handleTakeover(teamId) {
    const socket = socketRef.current;
    if (!socket || !inspectedRoom) return;
    setError('');
    socket.emit(
      'player:takeover',
      {
        roomCode: inspectedRoom.code,
        teamId,
        teamName: teamNameInput.trim(),
      },
      (res) => {
        if (!res?.ok) {
          setError(res?.error || 'Sikertelen átvétel.');
          return;
        }
        const nextSession = {
          roomCode: res.roomCode,
          teamId: res.teamId,
          sessionToken: res.sessionToken,
        };
        saveSession(nextSession);
        setSession(nextSession);
        setPlayerState(res.state);
        setConfirmTakeoverTeam(null);
      }
    );
  }

  function handleSubmitAnswer(value) {
    const socket = socketRef.current;
    if (!socket || !session) return;
    setError('');
    socket.emit(
      'player:submit_answer',
      {
        roomCode: session.roomCode,
        teamId: session.teamId,
        sessionToken: session.sessionToken,
        value,
      },
      (res) => {
        if (res && !res.ok && res.error) setError(res.error);
      }
    );
  }

  function handleLeaveLocal() {
    saveSession(null);
    setSession(null);
    setPlayerState(null);
    setConfirmTakeoverTeam(null);
    setMapFullscreen(false);
  }

  const regions = playerState?.regions || [];
  const validTargets = playerState?.validTargets || [];
  const regionMap = useMemo(() => {
    const m = {};
    for (const r of regions) m[r.id] = r;
    return m;
  }, [regions]);

  // ---------- 1. CSATLAKOZÁSI KÉPERNYŐ (fekvőben 2 oszlopos, állóban 1 oszlopos) ----------
  if (!playerState) {
    return (
      <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#0e1014] text-[#f3efe6] flex flex-col justify-center safe-x py-4">
        <div
          className={`w-full mx-auto ${
            isLandscape && inspectedRoom
              ? 'max-w-3xl grid grid-cols-12 gap-4 items-center'
              : 'max-w-sm flex flex-col gap-4'
          }`}
        >
          {/* Bal / Felső: Logó + Szobakód */}
          <div className={`${isLandscape && inspectedRoom ? 'col-span-5' : 'w-full'} flex flex-col gap-3`}>
            <div className="flex items-center justify-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#c9a259] flex items-center justify-center text-[#0e1014] shrink-0">
                <Castle className="w-6 h-6 stroke-[2.4]" />
              </div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight">Ifi Foglaló</h1>
            </div>

            <div className="w-full bg-[#15181f] border border-white/10 rounded-2xl p-3 flex flex-col gap-2">
              <div className="flex items-stretch gap-2 w-full">
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  placeholder="KÓD"
                  className="min-w-0 flex-1 w-full bg-[#0e1014] border border-white/15 focus:border-[#c9a259] outline-none rounded-xl px-3 py-2.5 text-lg font-extrabold font-mono tracking-[0.18em] text-center uppercase"
                />
                <button
                  type="button"
                  onClick={() => inspectRoom(roomInput)}
                  disabled={loadingRoom}
                  className="shrink-0 bg-[#c9a259] hover:bg-[#d8b46d] text-[#0e1014] font-extrabold px-4 py-2.5 rounded-xl cursor-pointer active:scale-95 transition"
                >
                  {loadingRoom ? '…' : 'OK'}
                </button>
              </div>

              {error && (
                <div className="bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-semibold rounded-lg px-2.5 py-1.5 text-center">
                  {error}
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-3 text-xs text-[#98938a]">
              {socketConnected ? (
                <Wifi className="w-4 h-4 text-emerald-400" />
              ) : (
                <WifiOff className="w-4 h-4 text-red-400" />
              )}
              <a href="/host" className="text-[11px] font-semibold text-[#98938a]/70 hover:text-[#c9a259]">
                Host →
              </a>
            </div>
          </div>

          {/* Jobb / Alsó: Csapatválasztó */}
          {inspectedRoom && (
            <div
              className={`${
                isLandscape ? 'col-span-7' : 'w-full'
              } bg-[#15181f] border border-white/10 rounded-2xl p-3 flex flex-col gap-2.5 animate-pop-in`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={teamNameInput}
                  onChange={(e) => setTeamNameInput(e.target.value)}
                  placeholder="Csapatnév (opcionális)"
                  maxLength={24}
                  className="min-w-0 flex-1 bg-[#0e1014] border border-white/10 focus:border-[#c9a259] outline-none rounded-xl px-3 py-2 text-xs font-semibold"
                />
                <button
                  type="button"
                  onClick={() => inspectRoom(inspectedRoom.code)}
                  className="shrink-0 p-2 rounded-xl bg-white/5 text-[#98938a] cursor-pointer"
                  title="Frissít"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className={`grid gap-2 ${isLandscape ? 'grid-cols-3' : 'grid-cols-1'}`}>
                {inspectedRoom.teams.map((t) => (
                  <div
                    key={t.id}
                    className="w-full bg-[#0e1014] border border-white/10 rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="h-1 w-full" style={{ backgroundColor: t.fill }} />
                    <div className="p-2 flex flex-col gap-2 flex-1 justify-between">
                      <div className={`flex ${isLandscape ? 'flex-col items-center gap-1.5 text-center' : 'items-center justify-between gap-2'} min-w-0`}>
                        <span className="font-display font-extrabold text-xs sm:text-sm truncate max-w-full">
                          {t.name}
                        </span>
                        {t.members?.length > 0 && (
                          <div className="flex items-center -space-x-1.5 shrink-0">
                            {t.members.map((m) => (
                              <img key={m.id} src={m.avatar} alt={m.name} className="w-6 h-6 object-contain" />
                            ))}
                          </div>
                        )}
                      </div>

                      {!t.joined ? (
                        <button
                          type="button"
                          onClick={() => handleJoin(t.id)}
                          className="w-full py-2 rounded-lg font-extrabold text-white cursor-pointer active:scale-[0.98] transition text-xs"
                          style={{ backgroundColor: t.fill }}
                        >
                          {t.label}
                        </button>
                      ) : confirmTakeoverTeam === t.id ? (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setConfirmTakeoverTeam(null)}
                            className="flex-1 py-1.5 rounded-lg bg-white/5 text-[11px] font-bold text-[#98938a] cursor-pointer"
                          >
                            ✕
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTakeover(t.id)}
                            className="flex-1 py-1.5 rounded-lg bg-[#c9a259] text-[#0e1014] text-[11px] font-extrabold cursor-pointer"
                          >
                            OK
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmTakeoverTeam(t.id)}
                          className="w-full py-1.5 rounded-lg font-bold text-[11px] bg-white/[0.05] text-[#e2be76] border border-[#c9a259]/30 cursor-pointer flex items-center justify-center gap-1"
                        >
                          <span className={`w-2 h-2 rounded-full ${t.connected ? 'bg-emerald-400' : 'bg-red-400'}`} />
                          <span>Átvétel</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------- 2. JÁTÉK KÖZBENI FEKVŐ (LANDSCAPE) HANDHELD HUD ----------
  const {
    phase,
    team,
    allTeams,
    battleState,
    battleSchedule,
    basePickOrder = [],
    expansionState,
    question,
    lastResult,
    rankings,
    lastEvent,
  } = playerState;

  const teamMap = Object.fromEntries(allTeams.map((t) => [t.id, t]));
  const remSec = Math.ceil(remainingMs / 1000);
  const totalMs = (playerState.timer?.durationSec || 20) * 1000;
  const timerPct = totalMs > 0 ? Math.max(0, Math.min(100, (remainingMs / totalMs) * 100)) : 0;

  const isQuestionActive = ['EXPANSION_QUESTION', 'BATTLE_MC_QUESTION', 'BATTLE_TIEBREAKER'].includes(phase);
  const isAnsweringNow = isQuestionActive && Boolean(question?.eligible) && !question?.submitted;
  const isMapStage = ['BASE_SELECT', 'EXPANSION_PICK', 'BATTLE_SELECT', 'ROUND_PAUSE'].includes(phase);
  const isResultStage = ['EXPANSION_RESULT', 'BATTLE_MC_RESULT', 'BATTLE_RESULT'].includes(phase);

  const attacker = battleState?.attackerId ? teamMap[battleState.attackerId] : null;
  const defender = battleState?.defenderId ? teamMap[battleState.defenderId] : null;
  const targetRegion = battleState?.targetRegionId ? regionMap[battleState.targetRegionId] : null;

  const isMyBaseTurn = phase === 'BASE_SELECT' && playerState.currentBasePicker === team.id;
  const isMyExpPick = phase === 'EXPANSION_PICK' && playerState.currentPicker === team.id;
  const isMyBattleSelect = phase === 'BATTLE_SELECT' && battleState?.attackerId === team.id;
  const isMyMapTurn = isMyBaseTurn || isMyExpPick || isMyBattleSelect;

  const activeTurnTeamId =
    phase === 'BASE_SELECT'
      ? playerState.currentBasePicker
      : phase === 'EXPANSION_PICK'
      ? playerState.currentPicker
      : ['BATTLE_SELECT', 'BATTLE_MC_QUESTION', 'BATTLE_MC_RESULT', 'BATTLE_TIEBREAKER', 'BATTLE_RESULT'].includes(phase)
      ? battleState?.attackerId
      : null;

  const showRotatePrompt = isPortraitPhone && !dismissedRotateHint;

  return (
    <div
      className={`${
        isLandscape ? 'h-[100dvh] overflow-hidden' : 'min-h-[100dvh]'
      } w-full overflow-x-hidden bg-[#0e1014] text-[#f3efe6] flex flex-col`}
    >
      {/* Ultra-keskeny felső HUD sáv: csapat + 3 ponttábla egyetlen sorban (fekvőben 42px!) */}
      <header
        className="shrink-0 z-30 bg-[#12141a]/95 backdrop-blur border-b-2 safe-x py-1.5 flex items-center justify-between gap-2"
        style={{ borderBottomColor: team.fill }}
      >
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: team.fill }} />
          <span className="font-display font-extrabold text-xs sm:text-sm truncate max-w-[110px] sm:max-w-[150px]">
            {team.name}
          </span>
        </div>

        {/* Középen: 3 csapat pont + bázis-gyémántok */}
        {phase !== 'LOBBY' && (
          <div className="flex items-center gap-1.5 flex-1 justify-center max-w-md min-w-0">
            {allTeams.map((t) => {
              const isMe = t.id === team.id;
              const isTurn = activeTurnTeamId === t.id;
              return (
                <div
                  key={t.id}
                  className={`relative rounded-lg px-2 py-0.5 border overflow-hidden flex items-center justify-between gap-1.5 flex-1 min-w-0 ${
                    isTurn
                      ? 'bg-[#1c202a] border-[#c9a259]'
                      : isMe
                      ? 'bg-[#15181f] border-white/20'
                      : 'bg-[#0e1014]/80 border-white/8'
                  } ${t.eliminated ? 'opacity-35 grayscale' : ''}`}
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{ backgroundColor: t.fill }}
                  />
                  <span className="pl-1 font-mono text-[11px] font-extrabold tabular-nums truncate">
                    {t.score}
                  </span>
                  {!t.eliminated && (
                    <span className="hidden xs:flex sm:flex items-center gap-0.5 shrink-0">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className={`w-1.5 h-1.5 rotate-45 ${
                            i < t.baseHp ? 'bg-[#c9a259]' : 'bg-white/15'
                          }`}
                        />
                      ))}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Jobb oldal: Térkép modal + WakeLock + Online + Kilépés */}
        <div className="flex items-center gap-1.5 shrink-0">
          {phase !== 'LOBBY' && (
            <button
              type="button"
              onClick={() => setMapFullscreen((v) => !v)}
              className="p-1.5 rounded-lg bg-white/[0.07] border border-white/10 text-[#e2be76] cursor-pointer"
              title="Teljes térkép"
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>
          )}
          {wakeLock.active && <Sun className="w-3.5 h-3.5 text-[#c9a259]" />}
          <span
            className={`w-2 h-2 rounded-full ${
              socketConnected ? 'bg-emerald-400' : 'bg-red-500 animate-pulse'
            }`}
          />
          <button
            type="button"
            onClick={handleLeaveLocal}
            className="p-1.5 rounded-lg bg-white/5 text-[#98938a] cursor-pointer"
            title="Kilépés"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* FŐ JÁTÉKTÉR — Fekvő nézetben 100% görgetésmentes 2 oszlopos HUD! */}
      <main className={`flex-1 min-h-0 flex flex-col safe-x py-2 gap-2 ${isLandscape ? 'overflow-hidden' : ''}`}>
        {error && (
          <div className="bg-red-500/15 border border-red-400/40 text-red-200 rounded-xl px-3 py-1.5 text-xs font-bold text-center shrink-0">
            {error}
          </div>
        )}

        {/* ---------- LOBBI ---------- */}
        {phase === 'LOBBY' && (
          <div
            className={`flex-1 min-h-0 ${
              isLandscape ? 'grid grid-cols-12 gap-2.5 items-center' : 'flex flex-col justify-center gap-3'
            }`}
          >
            <div
              className={`${
                isLandscape ? 'col-span-6 h-full justify-center' : ''
              } bg-[#15181f] border border-white/10 rounded-2xl p-3.5 flex flex-col items-center gap-2.5`}
            >
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-[#c9a259] animate-float-slow" />
                <span className="font-mono text-sm font-extrabold text-[#c9a259] tracking-widest">
                  {playerState.code}
                </span>
                <span className="font-mono text-xs text-[#98938a]">
                  {allTeams.filter((t) => t.connected).length}/3
                </span>
              </div>
              {team.members?.length > 0 && (
                <div className="grid grid-cols-4 gap-2 w-full">
                  {team.members.map((m) => (
                    <div key={m.id} className="bg-[#0e1014] rounded-xl p-1.5 flex flex-col items-center gap-1 border border-white/8">
                      <img src={m.avatar} alt={m.name} className="w-9 h-9 object-contain" />
                      <span className="text-[10px] font-bold truncate w-full text-center">{m.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${isLandscape ? 'col-span-6 flex flex-col gap-2' : 'grid grid-cols-3 gap-2'}`}>
              {allTeams.map((t) => (
                <div
                  key={t.id}
                  className={`bg-[#15181f] border border-white/10 rounded-xl px-3 py-2 flex ${
                    isLandscape ? 'items-center justify-between gap-2' : 'flex-col items-center gap-1.5'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.fill }} />
                    <span className="text-xs font-extrabold truncate">{t.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {t.members?.length > 0 && (
                      <div className="flex items-center -space-x-2">
                        {t.members.map((m) => (
                          <img key={m.id} src={m.avatar} alt={m.name} className="w-6 h-6 object-contain" />
                        ))}
                      </div>
                    )}
                    <span
                      className={`w-2 h-2 rounded-full ${t.connected ? 'bg-emerald-400' : 'bg-white/15'}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ---------- TÉRKÉP & VÁLASZTÁS FÁZISOK (Fekvő: Bal 65% térkép | Jobb 35% infó+sorrend) ---------- */}
        {isMapStage && (
          <div
            className={`flex-1 min-h-0 ${
              isLandscape ? 'grid grid-cols-12 gap-2.5' : 'flex flex-col gap-2.5'
            }`}
          >
            {/* Nagy, éles, csak megtekinthető térkép */}
            <div
              className={`${
                isLandscape
                  ? 'col-span-8 h-full min-h-0'
                  : 'h-[48vh] min-h-[260px] w-full'
              } rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]`}
            >
              <InteractiveMap
                regions={regions}
                teams={allTeams}
                phase={phase}
                validTargets={validTargets}
                targetRegionId={battleState?.targetRegionId}
                attackerId={battleState?.attackerId}
                lastEvent={lastEvent}
                interactive={false}
                mobileMode
                highlightValidForViewer={isMyMapTurn}
                onExpandToggle={() => setMapFullscreen(true)}
                isExpanded={false}
              />
            </div>

            {/* Jobb oldali kompakt HUD sáv: Aktuális lépés + Körsorrend */}
            <div
              className={`${
                isLandscape
                  ? 'col-span-4 h-full min-h-0 flex flex-col gap-2 overflow-y-auto justify-center'
                  : 'flex flex-col gap-2'
              }`}
            >
              {/* Egysoros, ikonikus fázisjelző */}
              <div
                className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 shrink-0 animate-pop-in ${
                  isMyMapTurn ? 'bg-[#1c202a] border-[#c9a259]' : 'bg-[#15181f] border-white/10'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {phase === 'BASE_SELECT' && <Castle className="w-4 h-4 text-[#c9a259] shrink-0" />}
                  {phase === 'EXPANSION_PICK' && <Compass className="w-4 h-4 text-[#c9a259] shrink-0" />}
                  {phase === 'BATTLE_SELECT' &&
                    (isMyBattleSelect ? (
                      <Swords className="w-4 h-4 text-[#c9a259] shrink-0" />
                    ) : (
                      <Shield className="w-4 h-4 text-blue-400 shrink-0" />
                    ))}
                  {phase === 'ROUND_PAUSE' && <Clock className="w-4 h-4 text-[#c9a259] shrink-0" />}

                  <span className="font-display font-extrabold text-xs sm:text-sm truncate">
                    {phase === 'ROUND_PAUSE' && (playerState.pauseState?.label || 'Következő…')}
                    {phase === 'BASE_SELECT' && (isMyBaseTurn ? 'Bázis — TI!' : 'Bázis')}
                    {phase === 'EXPANSION_PICK' &&
                      (isMyExpPick
                        ? `+${playerState.currentPickerRemaining} ter. — TI!`
                        : `+${playerState.currentPickerRemaining} ter.`)}
                    {phase === 'BATTLE_SELECT' && (isMyBattleSelect ? 'Támadás — TI!' : 'Támadás')}
                  </span>
                </div>

                {activeTurnTeamId && teamMap[activeTurnTeamId] && (
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold text-white shrink-0"
                    style={{ backgroundColor: teamMap[activeTurnTeamId].fill }}
                  >
                    {teamMap[activeTurnTeamId].label}
                  </span>
                )}
              </div>

              {/* Vizuális körsorrend */}
              <TurnSchedulePanel
                phase={phase}
                teams={allTeams}
                basePickOrder={basePickOrder}
                expansionState={expansionState}
                battleSchedule={battleSchedule}
                myTeamId={team.id}
              />
            </div>
          </div>
        )}

        {/* ---------- AKTÍV KÉRDÉSEK ---------- */}
        {isQuestionActive && question && (
          isAnsweringNow ? (
            phase === 'BATTLE_MC_QUESTION' ? (
              /* FELELETVÁLASZTÓS — Fekvő: felül kérdés+időzítő, alatta 2×2 nagy A/B/C/D gomb! */
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                <QuestionHeaderBar
                  phase={phase}
                  teamId={team.id}
                  battleState={battleState}
                  targetRegion={targetRegion}
                  remSec={remSec}
                  timerPct={timerPct}
                  questionText={question.question}
                />

                <div
                  className={`flex-1 min-h-0 grid gap-2 ${
                    isLandscape ? 'grid-cols-2 grid-rows-2' : 'grid-cols-1'
                  }`}
                >
                  {ANSWER_BTNS.map((b) => (
                    <button
                      key={b.idx}
                      type="button"
                      onClick={() => handleSubmitAnswer(b.idx)}
                      className={`${b.bg} ${b.text} border-2 rounded-xl px-3 py-2 flex items-center gap-2.5 text-left active:scale-[0.98] transition cursor-pointer shadow-lg min-h-[54px]`}
                    >
                      <span
                        className={`${b.badge} w-9 h-9 rounded-lg flex items-center justify-center font-display text-xl font-black shrink-0`}
                      >
                        {b.label}
                      </span>
                      <span className="font-bold text-sm leading-tight flex-1 line-clamp-3">
                        {question.options?.[b.idx] || b.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              /* TIPPELŐS — Fekvő: Bal oldalon kérdés+időzítő, Jobb oldalon nagy számmező + Küldés! */
              <div
                className={`flex-1 min-h-0 ${
                  isLandscape ? 'grid grid-cols-12 gap-2.5 items-stretch' : 'flex flex-col gap-2.5'
                }`}
              >
                <div className={`${isLandscape ? 'col-span-7 flex flex-col justify-center' : ''}`}>
                  <QuestionHeaderBar
                    phase={phase}
                    teamId={team.id}
                    battleState={battleState}
                    targetRegion={targetRegion}
                    remSec={remSec}
                    timerPct={timerPct}
                    questionText={question.question}
                    large={isLandscape}
                  />
                </div>

                <form
                  className={`${
                    isLandscape ? 'col-span-5 justify-center' : ''
                  } bg-[#15181f] border border-white/15 rounded-2xl p-3 flex flex-col gap-2.5`}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (guessInput.trim() !== '') handleSubmitAnswer(guessInput);
                  }}
                >
                  <div className="relative">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={guessInput}
                      onChange={(e) => setGuessInput(e.target.value)}
                      placeholder="0"
                      autoFocus
                      className="w-full bg-[#0e1014] border border-white/15 focus:border-[#c9a259] outline-none rounded-xl px-3 py-3 text-3xl font-extrabold text-center font-mono"
                    />
                    {question.unit && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#98938a] font-bold text-xs">
                        {question.unit}
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={guessInput.trim() === ''}
                    className="w-full flex items-center justify-center gap-2 bg-[#c9a259] hover:bg-[#d8b46d] disabled:opacity-35 text-[#0e1014] font-display font-extrabold text-base py-3 rounded-xl active:scale-[0.98] transition cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Küldés</span>
                  </button>
                </form>
              </div>
            )
          ) : (
            /* NÉZŐ MÓD VAGY BEKÜLDÖTT VÁLASZ — Fekvő: Bal térkép | Jobb státusz+kérdés+sorrend */
            <div
              className={`flex-1 min-h-0 ${
                isLandscape ? 'grid grid-cols-12 gap-2.5' : 'flex flex-col gap-2.5'
              }`}
            >
              <div
                className={`${
                  isLandscape ? 'col-span-7 h-full min-h-0 order-1' : 'h-[36vh] min-h-[210px] order-2'
                } rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]`}
              >
                <InteractiveMap
                  regions={regions}
                  teams={allTeams}
                  phase={phase}
                  validTargets={validTargets}
                  targetRegionId={battleState?.targetRegionId}
                  attackerId={battleState?.attackerId}
                  lastEvent={lastEvent}
                  interactive={false}
                  mobileMode
                  onExpandToggle={() => setMapFullscreen(true)}
                />
              </div>

              <div
                className={`${
                  isLandscape
                    ? 'col-span-5 h-full min-h-0 flex flex-col gap-2 justify-center overflow-y-auto order-2'
                    : 'flex flex-col gap-2 order-1'
                }`}
              >
                <QuestionHeaderBar
                  phase={phase}
                  teamId={team.id}
                  battleState={battleState}
                  targetRegion={targetRegion}
                  remSec={remSec}
                  timerPct={timerPct}
                  questionText={question.question}
                />

                {!question.eligible ? (
                  <div className="bg-[#15181f] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: attacker?.fill }} />
                      <div className="flex -space-x-2">
                        {(attacker?.members || []).slice(0, 3).map((m) => (
                          <img key={m.id} src={m.avatar} alt={m.name} className="w-7 h-7 object-contain" />
                        ))}
                      </div>
                    </div>
                    <Swords className="w-4 h-4 text-[#c9a259] shrink-0" />
                    <div className="flex items-center gap-1.5">
                      <div className="flex -space-x-2">
                        {(defender?.members || []).slice(0, 3).map((m) => (
                          <img key={m.id} src={m.avatar} alt={m.name} className="w-7 h-7 object-contain" />
                        ))}
                      </div>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: defender?.fill }} />
                    </div>
                  </div>
                ) : (
                  <div className="bg-emerald-500/12 border border-emerald-400/45 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      <span className="font-mono text-base font-extrabold text-[#f3efe6]">
                        {question.type === 'mc'
                          ? ANSWER_BTNS[question.submittedValue]?.label
                          : `${question.submittedValue} ${question.unit || ''}`}
                      </span>
                      <span className="font-mono text-[11px] text-[#98938a]">
                        {fmtSec(question.submittedTimeMs)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {(question.eligibleTeams || []).map((id) => {
                        const t = teamMap[id];
                        const done = (question.answeredTeams || []).includes(id);
                        return (
                          <span
                            key={id}
                            className={`w-5 h-5 rounded-full flex items-center justify-center border-2 ${
                              done ? 'opacity-100' : 'opacity-35'
                            }`}
                            style={{ backgroundColor: `${t?.fill}33`, borderColor: t?.fill }}
                          >
                            {done ? (
                              <Check className="w-3 h-3 text-white" />
                            ) : (
                              <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                <TurnSchedulePanel
                  phase={phase}
                  teams={allTeams}
                  basePickOrder={basePickOrder}
                  expansionState={expansionState}
                  battleSchedule={battleSchedule}
                  myTeamId={team.id}
                  compact
                />
              </div>
            </div>
          )
        )}

        {/* ---------- EREDMÉNYEK (Fekvő: Bal térkép | Jobb eredmény + sorrend) ---------- */}
        {isResultStage && lastResult && (
          <div
            className={`flex-1 min-h-0 ${
              isLandscape ? 'grid grid-cols-12 gap-2.5' : 'flex flex-col gap-2.5'
            }`}
          >
            <div
              className={`${
                isLandscape ? 'col-span-7 h-full min-h-0 order-1' : 'h-[36vh] min-h-[210px] order-2'
              } rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]`}
            >
              <InteractiveMap
                regions={regions}
                teams={allTeams}
                phase={phase}
                validTargets={[]}
                targetRegionId={battleState?.targetRegionId}
                attackerId={battleState?.attackerId}
                lastEvent={lastEvent}
                interactive={false}
                mobileMode
                onExpandToggle={() => setMapFullscreen(true)}
              />
            </div>

            <div
              className={`${
                isLandscape
                  ? 'col-span-5 h-full min-h-0 flex flex-col gap-2 justify-center overflow-y-auto order-2'
                  : 'flex flex-col gap-2 order-1'
              }`}
            >
              <CompactResultCard lastResult={lastResult} teamMap={teamMap} />
              <TurnSchedulePanel
                phase={phase}
                teams={allTeams}
                basePickOrder={basePickOrder}
                expansionState={expansionState}
                battleSchedule={battleSchedule}
                myTeamId={team.id}
                compact
              />
            </div>
          </div>
        )}

        {/* ---------- VÉGEREDMÉNY ---------- */}
        {phase === 'GAME_OVER' && rankings && (
          <div
            className={`flex-1 min-h-0 ${
              isLandscape ? 'grid grid-cols-12 gap-2.5' : 'flex flex-col gap-2.5'
            }`}
          >
            <div
              className={`${
                isLandscape ? 'col-span-7 h-full min-h-0' : 'h-[38vh] min-h-[220px]'
              } rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]`}
            >
              <InteractiveMap
                regions={regions}
                teams={allTeams}
                phase={phase}
                validTargets={[]}
                lastEvent={lastEvent}
                interactive={false}
                mobileMode
                onExpandToggle={() => setMapFullscreen(true)}
              />
            </div>

            <div
              className={`${
                isLandscape ? 'col-span-5 justify-center' : ''
              } bg-[#15181f] border border-[#c9a259]/50 rounded-2xl p-3.5 flex flex-col gap-2`}
            >
              <div className="flex items-center justify-center gap-2 text-[#c9a259]">
                <Trophy className="w-5 h-5" />
                <span className="font-mono text-xl font-extrabold">
                  {rankings.findIndex((r) => r.id === team.id) + 1}. hely
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                {rankings.map((r, idx) => (
                  <div
                    key={r.id}
                    className={`rounded-xl px-3 py-1.5 border flex items-center justify-between ${
                      idx === 0 ? 'bg-[#c9a259]/15 border-[#c9a259]/60' : 'bg-[#0e1014] border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-extrabold text-xs text-[#c9a259] w-4">{idx + 1}.</span>
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.fill }} />
                      <span className="font-bold text-xs truncate">{r.name}</span>
                    </div>
                    <span className="font-mono text-xs font-extrabold">{r.score}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ---------- FEKVŐ NÉZET JAVASLAT (csak álló telefonon, 1 koppintással bezárható) ---------- */}
      {showRotatePrompt && (
        <div className="fixed inset-0 z-40 bg-[#0a0c10]/92 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center gap-5 animate-pop-in">
          <div className="w-20 h-20 rounded-2xl bg-[#c9a259]/15 border border-[#c9a259]/45 flex items-center justify-center text-[#c9a259]">
            <Smartphone className="w-10 h-10 animate-phone-rotate" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-2xl font-extrabold text-[#f3efe6]">Fordítsd fekvőbe!</h2>
            <p className="text-xs text-[#98938a]">Fekvő nézetben sokkal jobban látszik a térkép</p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedRotateHint(true)}
            className="text-xs font-bold text-[#98938a] border border-white/15 bg-white/[0.04] px-4 py-2 rounded-xl cursor-pointer"
          >
            Maradok állóban
          </button>
        </div>
      )}

      {/* ---------- TELJES KÉPERNYŐS TÉRKÉP MODAL ---------- */}
      {mapFullscreen && (
        <div className="fixed inset-0 z-50 bg-[#0b0d11] flex flex-col">
          <div className="safe-x py-1.5 bg-[#12141a] border-b border-white/10 flex items-center justify-between shrink-0">
            <span className="font-display font-bold text-xs text-[#c9a259] flex items-center gap-1.5">
              <MapIcon className="w-4 h-4" /> Papos – Jármi
            </span>
            <button
              type="button"
              onClick={() => setMapFullscreen(false)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#c9a259] text-[#0e1014] font-extrabold text-xs cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isAnsweringNow ? 'Válasz' : 'Bezár'}</span>
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <InteractiveMap
              regions={regions}
              teams={allTeams}
              phase={phase}
              validTargets={validTargets}
              targetRegionId={battleState?.targetRegionId}
              attackerId={battleState?.attackerId}
              lastEvent={lastEvent}
              interactive={false}
              mobileMode
              highlightValidForViewer={isMyMapTurn}
              onExpandToggle={() => setMapFullscreen(false)}
              isExpanded
            />
          </div>
        </div>
      )}
    </div>
  );
}

function QuestionHeaderBar({
  phase,
  teamId,
  battleState,
  targetRegion,
  remSec,
  timerPct,
  questionText,
  large = false,
}) {
  return (
    <div className="bg-[#15181f] border border-white/10 rounded-xl p-2.5 flex flex-col gap-1.5 shrink-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#c9a259] min-w-0">
          {phase === 'EXPANSION_QUESTION' && <Compass className="w-3.5 h-3.5 shrink-0" />}
          {phase === 'BATTLE_MC_QUESTION' &&
            (battleState?.attackerId === teamId ? (
              <Swords className="w-3.5 h-3.5 shrink-0" />
            ) : battleState?.defenderId === teamId ? (
              <Shield className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Eye className="w-3.5 h-3.5 shrink-0 text-[#98938a]" />
            ))}
          {phase === 'BATTLE_TIEBREAKER' && <Zap className="w-3.5 h-3.5 shrink-0 text-purple-300" />}
          {targetRegion && (
            <span className="font-mono text-[11px] bg-white/5 px-1.5 py-0.5 rounded text-[#f3efe6] truncate">
              #{targetRegion.number} {targetRegion.name}
            </span>
          )}
        </div>
        <span
          className={`font-mono text-sm font-extrabold tabular-nums shrink-0 ${
            remSec <= 5 ? 'text-red-400 animate-pulse' : 'text-[#f3efe6]'
          }`}
        >
          {remSec}s
        </span>
      </div>

      <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-150 ${
            remSec <= 5 ? 'bg-red-500' : 'bg-[#c9a259]'
          }`}
          style={{ width: `${timerPct}%` }}
        />
      </div>

      {questionText && (
        <div
          className={`font-display font-bold text-[#f3efe6] leading-snug ${
            large ? 'text-lg sm:text-xl py-1' : 'text-sm sm:text-[15px]'
          }`}
        >
          {questionText}
        </div>
      )}
    </div>
  );
}

function CompactResultCard({ lastResult, teamMap }) {
  return (
    <div className="bg-[#15181f] border border-white/15 rounded-xl p-2.5 flex flex-col gap-2 animate-pop-in">
      <div className="flex items-center justify-between gap-2 bg-emerald-500/12 border border-emerald-400/35 rounded-lg px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-mono text-xs sm:text-sm font-extrabold text-[#f3efe6] truncate">
            {lastResult.kind === 'battle_mc'
              ? `${ANSWER_BTNS[lastResult.correctIndex]?.label} • ${lastResult.options?.[lastResult.correctIndex] || ''}`
              : `${lastResult.correctAnswer} ${lastResult.unit || ''}`}
          </span>
        </div>

        {lastResult.needsTiebreaker ? (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 text-[11px] font-extrabold shrink-0">
            <Zap className="w-3 h-3" /> Döntő!
          </span>
        ) : lastResult.impact ? (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#c9a259]/20 text-[#e2be76] text-[11px] font-extrabold shrink-0">
            {lastResult.impact.baseDestroyed ? (
              <>
                <Flame className="w-3 h-3 text-red-400" />
                <Flag className="w-3 h-3" />
              </>
            ) : lastResult.impact.captured ? (
              <Flag className="w-3 h-3" />
            ) : lastResult.impact.baseDamaged ? (
              <>
                <Flame className="w-3 h-3 text-amber-300 animate-pulse" />
                <Castle className="w-3 h-3" /> {lastResult.impact.baseHpAfter}/3
              </>
            ) : (
              <Shield className="w-3 h-3" />
            )}
          </span>
        ) : null}
      </div>

      {lastResult.kind === 'expansion' && lastResult.ranking && (
        <div className="grid grid-cols-3 gap-1.5">
          {lastResult.ranking.map((entry, idx) => {
            const t = teamMap[entry.teamId];
            const pick = lastResult.pickQueue?.find((p) => p.teamId === entry.teamId);
            return (
              <div
                key={entry.teamId}
                className={`rounded-lg p-1.5 border flex flex-col items-center gap-0.5 ${
                  idx === 0 ? 'bg-[#c9a259]/12 border-[#c9a259]/55' : 'bg-[#0e1014] border-white/8'
                }`}
              >
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t?.fill }} />
                  {pick && (
                    <span className="font-mono text-[10px] font-extrabold text-[#e2be76]">
                      +{pick.remaining}
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs font-extrabold">
                  {entry.answered ? entry.value : '—'}
                </span>
                <span className="font-mono text-[9px] text-[#98938a]">
                  {entry.answered ? fmtSec(entry.timeMs) : ''}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {(lastResult.kind === 'battle_mc' || lastResult.kind === 'battle_tiebreaker') && lastResult.answers && (
        <div className="grid grid-cols-2 gap-1.5">
          {[lastResult.attackerId, lastResult.defenderId].map((id, idx) => {
            const t = teamMap[id];
            const ans = lastResult.answers[id];
            const isWinner = lastResult.winnerId === id;
            return (
              <div
                key={id}
                className={`rounded-lg px-2.5 py-1.5 border flex items-center justify-between gap-1.5 ${
                  isWinner ? 'bg-emerald-500/12 border-emerald-400/50' : 'bg-[#0e1014] border-white/10'
                }`}
              >
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t?.fill }} />
                  {idx === 0 ? (
                    <Swords className="w-3 h-3 text-[#98938a]" />
                  ) : (
                    <Shield className="w-3 h-3 text-[#98938a]" />
                  )}
                </div>
                <span className="font-mono text-sm font-extrabold">
                  {lastResult.kind === 'battle_mc'
                    ? ans?.value !== null && ans?.value !== undefined
                      ? ANSWER_BTNS[ans.value]?.label
                      : '—'
                    : ans?.value !== null && ans?.value !== undefined
                    ? ans.value
                    : '—'}
                </span>
                {lastResult.kind === 'battle_mc' ? (
                  ans?.correct ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-red-400" />
                  )
                ) : (
                  <span className="font-mono text-[10px] text-[#98938a]">{fmtSec(ans?.timeMs)}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
