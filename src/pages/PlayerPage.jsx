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

  const socketRef = useRef(null);
  const lastQIdRef = useRef(null);
  const timerBaseRef = useRef({ remainingMs: 0, running: false, syncedAt: 0 });

  const wakeLock = useWakeLock(Boolean(playerState));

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

  // ---------- 1. CSATLAKOZÁSI KÉPERNYŐ ----------
  if (!playerState) {
    return (
      <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#0e1014] text-[#f3efe6] flex flex-col px-4 py-6 justify-center">
        <div className="w-full max-w-sm mx-auto flex flex-col gap-4">
          <div className="text-center">
            <div className="inline-flex w-13 h-13 rounded-2xl bg-[#c9a259] items-center justify-center text-[#0e1014] mb-2">
              <Castle className="w-7 h-7 stroke-[2.4]" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Ifi Foglaló</h1>
          </div>

          <div className="w-full bg-[#15181f] border border-white/10 rounded-2xl p-3.5 flex flex-col gap-2.5">
            <div className="flex items-stretch gap-2 w-full">
              <input
                type="text"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                placeholder="KÓD"
                className="min-w-0 flex-1 w-full bg-[#0e1014] border border-white/15 focus:border-[#c9a259] outline-none rounded-xl px-3 py-3 text-lg font-extrabold font-mono tracking-[0.18em] text-center uppercase"
              />
              <button
                type="button"
                onClick={() => inspectRoom(roomInput)}
                disabled={loadingRoom}
                className="shrink-0 bg-[#c9a259] hover:bg-[#d8b46d] text-[#0e1014] font-extrabold px-5 py-3 rounded-xl cursor-pointer active:scale-95 transition"
              >
                {loadingRoom ? '…' : 'OK'}
              </button>
            </div>

            {error && (
              <div className="bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-semibold rounded-lg px-3 py-2 text-center">
                {error}
              </div>
            )}
          </div>

          {inspectedRoom && (
            <div className="w-full bg-[#15181f] border border-white/10 rounded-2xl p-3.5 flex flex-col gap-3 animate-pop-in">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-[#c9a259] tracking-widest">
                  {inspectedRoom.code}
                </span>
                <button
                  type="button"
                  onClick={() => inspectRoom(inspectedRoom.code)}
                  className="p-1.5 rounded-lg bg-white/5 text-[#98938a] cursor-pointer"
                  title="Frissít"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <input
                type="text"
                value={teamNameInput}
                onChange={(e) => setTeamNameInput(e.target.value)}
                placeholder="Csapatnév (opcionális)"
                maxLength={24}
                className="min-w-0 w-full bg-[#0e1014] border border-white/10 focus:border-[#c9a259] outline-none rounded-xl px-3 py-2.5 text-sm font-semibold"
              />

              <div className="flex flex-col gap-2">
                {inspectedRoom.teams.map((t) => (
                  <div
                    key={t.id}
                    className="w-full bg-[#0e1014] border border-white/10 rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="h-1 w-full" style={{ backgroundColor: t.fill }} />
                    <div className="p-2.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="font-display font-extrabold text-sm truncate min-w-0">{t.name}</span>
                        {t.members?.length > 0 && (
                          <div className="flex items-center -space-x-1.5 shrink-0">
                            {t.members.map((m) => (
                              <img key={m.id} src={m.avatar} alt={m.name} className="w-7 h-7 object-contain" />
                            ))}
                          </div>
                        )}
                      </div>

                      {!t.joined ? (
                        <button
                          type="button"
                          onClick={() => handleJoin(t.id)}
                          className="w-full py-2.5 rounded-lg font-extrabold text-white cursor-pointer active:scale-[0.98] transition text-sm"
                          style={{ backgroundColor: t.fill }}
                        >
                          {t.label}
                        </button>
                      ) : confirmTakeoverTeam === t.id ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmTakeoverTeam(null)}
                            className="flex-1 py-2 rounded-lg bg-white/5 text-xs font-bold text-[#98938a] cursor-pointer"
                          >
                            Mégsem
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTakeover(t.id)}
                            className="flex-1 py-2 rounded-lg bg-[#c9a259] text-[#0e1014] text-xs font-extrabold cursor-pointer"
                          >
                            Átvétel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmTakeoverTeam(t.id)}
                          className="w-full py-2 rounded-lg font-bold text-xs bg-white/[0.05] text-[#e2be76] border border-[#c9a259]/30 cursor-pointer flex items-center justify-center gap-1.5"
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

          <div className="flex items-center justify-center gap-3 text-xs text-[#98938a] pt-1">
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
      </div>
    );
  }

  // ---------- 2. JÁTÉK KÖZBENI VIZUÁLIS MOBILNÉZET ----------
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

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#0e1014] text-[#f3efe6] flex flex-col">
      {/* Kompakt fejléc + 3 csapatos vizuális sáv */}
      <header
        className="sticky top-0 z-30 bg-[#12141a]/95 backdrop-blur border-b-2"
        style={{ borderBottomColor: team.fill }}
      >
        <div className="px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: team.fill }} />
            <span className="font-display font-extrabold text-sm truncate">{team.name}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {phase !== 'LOBBY' && (
              <button
                type="button"
                onClick={() => setMapFullscreen((v) => !v)}
                className="p-1.5 rounded-lg bg-white/[0.07] border border-white/10 text-[#e2be76] cursor-pointer"
                title="Teljes térkép"
              >
                <MapIcon className="w-4 h-4" />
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
        </div>

        {/* Minimalista 3 csapatos pont + bázis-élet sáv */}
        {phase !== 'LOBBY' && (
          <div className="grid grid-cols-3 gap-1.5 px-2.5 pb-2">
            {allTeams.map((t) => {
              const isMe = t.id === team.id;
              const isTurn = activeTurnTeamId === t.id;
              return (
                <div
                  key={t.id}
                  className={`relative rounded-lg px-2 py-1 border overflow-hidden flex items-center justify-between gap-1 ${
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
                  <span className="pl-1 font-mono text-xs font-extrabold tabular-nums">
                    {t.score}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {!t.eliminated && (
                      <span className="flex items-center gap-0.5">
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
                    {isMe && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#e2be76]" title="Ti" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </header>

      {/* Fő tartalom */}
      <main className="flex-1 flex flex-col p-3 gap-2.5 max-w-lg w-full mx-auto pb-5">
        {error && (
          <div className="bg-red-500/15 border border-red-400/40 text-red-200 rounded-xl p-2 text-xs font-bold text-center">
            {error}
          </div>
        )}

        {/* ---------- LOBBI (csak stickerek + státuszpontok) ---------- */}
        {phase === 'LOBBY' && (
          <div className="flex flex-col gap-3 flex-1 justify-center">
            <div className="bg-[#15181f] border border-white/10 rounded-2xl p-4 flex flex-col items-center gap-3">
              <Clock className="w-7 h-7 text-[#c9a259] animate-float-slow" />
              <div className="flex items-center gap-2 font-mono text-xs text-[#98938a]">
                <span className="px-2 py-0.5 rounded bg-white/5 text-[#c9a259] font-bold">{playerState.code}</span>
                <span>•</span>
                <span>{allTeams.filter((t) => t.connected).length}/3</span>
              </div>
              {team.members?.length > 0 && (
                <div className="grid grid-cols-4 gap-2 w-full pt-1">
                  {team.members.map((m) => (
                    <div key={m.id} className="bg-[#0e1014] rounded-xl p-1.5 flex flex-col items-center gap-1 border border-white/8">
                      <img src={m.avatar} alt={m.name} className="w-10 h-10 object-contain" />
                      <span className="text-[10px] font-bold truncate w-full text-center">{m.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {allTeams.map((t) => (
                <div
                  key={t.id}
                  className="bg-[#15181f] border border-white/10 rounded-xl p-2.5 flex flex-col items-center gap-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.fill }} />
                    <span
                      className={`w-2 h-2 rounded-full ${
                        t.connected ? 'bg-emerald-400' : 'bg-white/15'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] font-extrabold truncate max-w-full">{t.label}</span>
                  {t.members?.length > 0 && (
                    <div className="flex items-center -space-x-2">
                      {t.members.map((m) => (
                        <img key={m.id} src={m.avatar} alt={m.name} className="w-6 h-6 object-contain" />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ---------- TÉRKÉP & VÁLASZTÁS FÁZISOK ---------- */}
        {isMapStage && (
          <div className="flex flex-col gap-2.5">
            {/* Egysoros, ikonikus fázis-sáv (nincs hosszú szöveg!) */}
            <div
              className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 animate-pop-in ${
                isMyMapTurn ? 'bg-[#1c202a] border-[#c9a259]' : 'bg-[#15181f] border-white/10'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {phase === 'BASE_SELECT' && <Castle className="w-5 h-5 text-[#c9a259] shrink-0" />}
                {phase === 'EXPANSION_PICK' && <Compass className="w-5 h-5 text-[#c9a259] shrink-0" />}
                {phase === 'BATTLE_SELECT' && (
                  isMyBattleSelect ? (
                    <Swords className="w-5 h-5 text-[#c9a259] shrink-0" />
                  ) : (
                    <Shield className="w-5 h-5 text-blue-400 shrink-0" />
                  )
                )}
                {phase === 'ROUND_PAUSE' && <Clock className="w-5 h-5 text-[#c9a259] shrink-0" />}

                <span className="font-display font-extrabold text-sm truncate">
                  {phase === 'ROUND_PAUSE' && (playerState.pauseState?.label || 'Következő kör…')}
                  {phase === 'BASE_SELECT' && (isMyBaseTurn ? 'Bázis — TI!' : 'Bázis')}
                  {phase === 'EXPANSION_PICK' &&
                    (isMyExpPick
                      ? `+${playerState.currentPickerRemaining} terület — TI!`
                      : `+${playerState.currentPickerRemaining} terület`)}
                  {phase === 'BATTLE_SELECT' && (isMyBattleSelect ? 'Támadás — TI!' : 'Támadás')}
                </span>
              </div>

              {activeTurnTeamId && teamMap[activeTurnTeamId] && (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold text-white shrink-0"
                  style={{ backgroundColor: teamMap[activeTurnTeamId].fill }}
                >
                  {teamMap[activeTurnTeamId].label}
                </span>
              )}
            </div>

            {/* Nagy, éles, csak megtekinthető térkép */}
            <div className="h-[48vh] min-h-[290px] max-h-[450px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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

            {/* Vizuális körsorrend (színes jelvények + nyilak) */}
            <TurnSchedulePanel
              phase={phase}
              teams={allTeams}
              basePickOrder={basePickOrder}
              expansionState={expansionState}
              battleSchedule={battleSchedule}
              myTeamId={team.id}
            />
          </div>
        )}

        {/* ---------- AKTÍV KÉRDÉSEK ---------- */}
        {isQuestionActive && question && (
          <div className="flex flex-col gap-2.5 flex-1">
            {/* Vékony időzítő + kérdés */}
            <div className="bg-[#15181f] border border-white/10 rounded-2xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#c9a259]">
                  {phase === 'EXPANSION_QUESTION' && <Compass className="w-4 h-4" />}
                  {phase === 'BATTLE_MC_QUESTION' &&
                    (battleState?.attackerId === team.id ? (
                      <Swords className="w-4 h-4" />
                    ) : battleState?.defenderId === team.id ? (
                      <Shield className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4 text-[#98938a]" />
                    ))}
                  {phase === 'BATTLE_TIEBREAKER' && <Zap className="w-4 h-4 text-purple-300" />}
                  {targetRegion && (
                    <span className="font-mono text-xs bg-white/5 px-2 py-0.5 rounded text-[#f3efe6]">
                      #{targetRegion.number} {targetRegion.name}
                    </span>
                  )}
                </div>

                <span
                  className={`font-mono text-base font-extrabold tabular-nums ${
                    remSec <= 5 ? 'text-red-400 animate-pulse' : 'text-[#f3efe6]'
                  }`}
                >
                  {remSec}s
                </span>
              </div>

              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    remSec <= 5 ? 'bg-red-500' : 'bg-[#c9a259]'
                  }`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>

              {question.question && (
                <div className="text-[15px] sm:text-base font-display font-bold text-[#f3efe6] leading-snug pt-0.5">
                  {question.question}
                </div>
              )}
            </div>

            {/* MC válaszgombok */}
            {phase === 'BATTLE_MC_QUESTION' && (
              !question.eligible ? (
                <BattleSpectatorView
                  attacker={attacker}
                  defender={defender}
                  regions={regions}
                  allTeams={allTeams}
                  phase={phase}
                  validTargets={validTargets}
                  battleState={battleState}
                  battleSchedule={battleSchedule}
                  basePickOrder={basePickOrder}
                  expansionState={expansionState}
                  lastEvent={lastEvent}
                  myTeamId={team.id}
                  onExpandMap={() => setMapFullscreen(true)}
                />
              ) : question.submitted ? (
                <SubmittedView
                  badge={ANSWER_BTNS[question.submittedValue]?.label}
                  timeMs={question.submittedTimeMs}
                  answeredTeams={question.answeredTeams || []}
                  eligibleTeams={question.eligibleTeams || []}
                  teamMap={teamMap}
                  regions={regions}
                  allTeams={allTeams}
                  phase={phase}
                  validTargets={validTargets}
                  battleState={battleState}
                  battleSchedule={battleSchedule}
                  basePickOrder={basePickOrder}
                  expansionState={expansionState}
                  lastEvent={lastEvent}
                  myTeamId={team.id}
                  onExpandMap={() => setMapFullscreen(true)}
                />
              ) : (
                <div className="flex flex-col gap-2 flex-1">
                  {ANSWER_BTNS.map((b) => (
                    <button
                      key={b.idx}
                      type="button"
                      onClick={() => handleSubmitAnswer(b.idx)}
                      className={`${b.bg} ${b.text} border-2 rounded-2xl px-3.5 py-3 min-h-[64px] flex items-center gap-3 text-left active:scale-[0.98] transition cursor-pointer shadow-lg`}
                    >
                      <span
                        className={`${b.badge} w-10 h-10 rounded-xl flex items-center justify-center font-display text-2xl font-black shrink-0`}
                      >
                        {b.label}
                      </span>
                      <span className="font-bold text-[15px] leading-snug flex-1">
                        {question.options?.[b.idx] || b.label}
                      </span>
                    </button>
                  ))}
                </div>
              )
            )}

            {/* Tippelős bevitel */}
            {(phase === 'EXPANSION_QUESTION' || phase === 'BATTLE_TIEBREAKER') && (
              !question.eligible ? (
                <BattleSpectatorView
                  attacker={attacker}
                  defender={defender}
                  regions={regions}
                  allTeams={allTeams}
                  phase={phase}
                  validTargets={validTargets}
                  battleState={battleState}
                  battleSchedule={battleSchedule}
                  basePickOrder={basePickOrder}
                  expansionState={expansionState}
                  lastEvent={lastEvent}
                  myTeamId={team.id}
                  onExpandMap={() => setMapFullscreen(true)}
                />
              ) : question.submitted ? (
                <SubmittedView
                  badge={`${question.submittedValue} ${question.unit || ''}`}
                  timeMs={question.submittedTimeMs}
                  answeredTeams={question.answeredTeams || []}
                  eligibleTeams={question.eligibleTeams || []}
                  teamMap={teamMap}
                  regions={regions}
                  allTeams={allTeams}
                  phase={phase}
                  validTargets={validTargets}
                  battleState={battleState}
                  battleSchedule={battleSchedule}
                  basePickOrder={basePickOrder}
                  expansionState={expansionState}
                  lastEvent={lastEvent}
                  myTeamId={team.id}
                  onExpandMap={() => setMapFullscreen(true)}
                />
              ) : (
                <form
                  className="bg-[#15181f] border border-white/15 rounded-2xl p-4 flex flex-col gap-3"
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
                      className="w-full bg-[#0e1014] border border-white/15 focus:border-[#c9a259] outline-none rounded-xl px-4 py-4 text-4xl font-extrabold text-center font-mono"
                    />
                    {question.unit && (
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[#98938a] font-bold text-sm">
                        {question.unit}
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={guessInput.trim() === ''}
                    className="w-full flex items-center justify-center gap-2 bg-[#c9a259] hover:bg-[#d8b46d] disabled:opacity-35 text-[#0e1014] font-display font-extrabold text-lg py-3.5 rounded-xl active:scale-[0.98] transition cursor-pointer"
                  >
                    <Send className="w-5 h-5" />
                    <span>Küldés</span>
                  </button>
                </form>
              )
            )}
          </div>
        )}

        {/* ---------- EREDMÉNYEK (tömör, vizuális) ---------- */}
        {isResultStage && lastResult && (
          <div className="flex flex-col gap-2.5">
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

            <div className="h-[36vh] min-h-[220px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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
          </div>
        )}

        {/* ---------- VÉGEREDMÉNY ---------- */}
        {phase === 'GAME_OVER' && rankings && (
          <div className="flex flex-col gap-3">
            <div className="bg-[#15181f] border border-[#c9a259]/50 rounded-2xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-center gap-2 text-[#c9a259]">
                <Trophy className="w-6 h-6" />
                <span className="font-mono text-2xl font-extrabold">
                  {rankings.findIndex((r) => r.id === team.id) + 1}. hely
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                {rankings.map((r, idx) => (
                  <div
                    key={r.id}
                    className={`rounded-xl px-3 py-2 border flex items-center justify-between ${
                      idx === 0 ? 'bg-[#c9a259]/15 border-[#c9a259]/60' : 'bg-[#0e1014] border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-extrabold text-sm text-[#c9a259] w-5">{idx + 1}.</span>
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.fill }} />
                      <span className="font-bold text-xs truncate">{r.name}</span>
                    </div>
                    <span className="font-mono text-sm font-extrabold">{r.score}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="h-[40vh] min-h-[240px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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
          </div>
        )}
      </main>

      {/* ---------- TELJES KÉPERNYŐS TÉRKÉP MODAL ---------- */}
      {mapFullscreen && (
        <div className="fixed inset-0 z-50 bg-[#0b0d11] flex flex-col">
          <div className="px-3 py-2 bg-[#12141a] border-b border-white/10 flex items-center justify-between shrink-0">
            <span className="font-display font-bold text-sm text-[#c9a259] flex items-center gap-1.5">
              <MapIcon className="w-4 h-4" /> Papos – Jármi
            </span>
            <button
              type="button"
              onClick={() => setMapFullscreen(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#c9a259] text-[#0e1014] font-extrabold text-xs cursor-pointer"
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

function BattleSpectatorView({
  attacker,
  defender,
  regions,
  allTeams,
  phase,
  validTargets,
  battleState,
  battleSchedule,
  basePickOrder,
  expansionState,
  lastEvent,
  myTeamId,
  onExpandMap,
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {/* Vizuális VS sáv stickerekkel */}
      <div className="bg-[#15181f] border border-white/10 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: attacker?.fill }} />
          <div className="flex -space-x-2">
            {(attacker?.members || []).slice(0, 3).map((m) => (
              <img key={m.id} src={m.avatar} alt={m.name} className="w-7 h-7 object-contain" />
            ))}
          </div>
        </div>
        <Swords className="w-5 h-5 text-[#c9a259] shrink-0" />
        <div className="flex items-center gap-1.5">
          <div className="flex -space-x-2">
            {(defender?.members || []).slice(0, 3).map((m) => (
              <img key={m.id} src={m.avatar} alt={m.name} className="w-7 h-7 object-contain" />
            ))}
          </div>
          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: defender?.fill }} />
        </div>
      </div>

      <TurnSchedulePanel
        phase={phase}
        teams={allTeams}
        basePickOrder={basePickOrder}
        expansionState={expansionState}
        battleSchedule={battleSchedule}
        myTeamId={myTeamId}
        compact
      />

      <div className="h-[38vh] min-h-[220px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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
          onExpandToggle={onExpandMap}
        />
      </div>
    </div>
  );
}

function SubmittedView({
  badge,
  timeMs,
  answeredTeams,
  eligibleTeams,
  teamMap,
  regions,
  allTeams,
  phase,
  validTargets,
  battleState,
  battleSchedule,
  basePickOrder,
  expansionState,
  lastEvent,
  myTeamId,
  onExpandMap,
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="bg-emerald-500/12 border border-emerald-400/45 rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
          <span className="font-mono text-xl font-extrabold text-[#f3efe6]">{badge}</span>
          <span className="font-mono text-xs text-[#98938a]">{fmtSec(timeMs)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {eligibleTeams.map((id) => {
            const t = teamMap[id];
            const done = answeredTeams.includes(id);
            return (
              <span
                key={id}
                className={`w-6 h-6 rounded-full flex items-center justify-center border-2 ${
                  done ? 'opacity-100' : 'opacity-35'
                }`}
                style={{
                  backgroundColor: `${t?.fill}33`,
                  borderColor: t?.fill,
                }}
              >
                {done ? <Check className="w-3.5 h-3.5 text-white" /> : <span className="w-1.5 h-1.5 rounded-full bg-white/60" />}
              </span>
            );
          })}
        </div>
      </div>

      <TurnSchedulePanel
        phase={phase}
        teams={allTeams}
        basePickOrder={basePickOrder}
        expansionState={expansionState}
        battleSchedule={battleSchedule}
        myTeamId={myTeamId}
        compact
      />

      <div className="h-[36vh] min-h-[210px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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
          onExpandToggle={onExpandMap}
        />
      </div>
    </div>
  );
}

function CompactResultCard({ lastResult, teamMap }) {
  return (
    <div className="bg-[#15181f] border border-white/15 rounded-2xl p-3.5 flex flex-col gap-2.5 animate-pop-in">
      {/* Helyes válasz + hatás ikon */}
      <div className="flex items-center justify-between gap-2 bg-emerald-500/12 border border-emerald-400/35 rounded-xl px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Check className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="font-mono text-base font-extrabold text-[#f3efe6] truncate">
            {lastResult.kind === 'battle_mc'
              ? `${ANSWER_BTNS[lastResult.correctIndex]?.label} • ${lastResult.options?.[lastResult.correctIndex] || ''}`
              : `${lastResult.correctAnswer} ${lastResult.unit || ''}`}
          </span>
        </div>

        {lastResult.needsTiebreaker ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/25 text-purple-200 text-xs font-extrabold shrink-0">
            <Zap className="w-3.5 h-3.5" /> Döntő!
          </span>
        ) : lastResult.impact ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#c9a259]/20 text-[#e2be76] text-xs font-extrabold shrink-0">
            {lastResult.impact.baseDestroyed ? (
              <>
                <Flame className="w-3.5 h-3.5 text-red-400" />
                <Flag className="w-3.5 h-3.5" />
              </>
            ) : lastResult.impact.captured ? (
              <Flag className="w-3.5 h-3.5" />
            ) : lastResult.impact.baseDamaged ? (
              <>
                <Flame className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
                <Castle className="w-3.5 h-3.5" /> {lastResult.impact.baseHpAfter}/3
              </>
            ) : (
              <Shield className="w-3.5 h-3.5" />
            )}
          </span>
        ) : null}
      </div>

      {/* Terjeszkedés tippelés: 3 vizuális oszlop */}
      {lastResult.kind === 'expansion' && lastResult.ranking && (
        <div className="grid grid-cols-3 gap-1.5">
          {lastResult.ranking.map((entry, idx) => {
            const t = teamMap[entry.teamId];
            const pick = lastResult.pickQueue?.find((p) => p.teamId === entry.teamId);
            return (
              <div
                key={entry.teamId}
                className={`rounded-xl p-2 border flex flex-col items-center gap-1 ${
                  idx === 0 ? 'bg-[#c9a259]/12 border-[#c9a259]/55' : 'bg-[#0e1014] border-white/8'
                }`}
              >
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t?.fill }} />
                  {pick && (
                    <span className="font-mono text-[10px] font-extrabold text-[#e2be76]">
                      +{pick.remaining}
                    </span>
                  )}
                </div>
                <span className="font-mono text-sm font-extrabold">
                  {entry.answered ? entry.value : '—'}
                </span>
                <span className="font-mono text-[10px] text-[#98938a]">
                  {entry.answered ? fmtSec(entry.timeMs) : ''}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Harc 2 oszlopos összehasonlítás */}
      {(lastResult.kind === 'battle_mc' || lastResult.kind === 'battle_tiebreaker') && lastResult.answers && (
        <div className="grid grid-cols-2 gap-2">
          {[lastResult.attackerId, lastResult.defenderId].map((id, idx) => {
            const t = teamMap[id];
            const ans = lastResult.answers[id];
            const isWinner = lastResult.winnerId === id;
            return (
              <div
                key={id}
                className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                  isWinner ? 'bg-emerald-500/12 border-emerald-400/50' : 'bg-[#0e1014] border-white/10'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t?.fill }} />
                  {idx === 0 ? (
                    <Swords className="w-3.5 h-3.5 text-[#98938a]" />
                  ) : (
                    <Shield className="w-3.5 h-3.5 text-[#98938a]" />
                  )}
                </div>
                <span className="font-mono text-base font-extrabold">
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
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-400" />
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
