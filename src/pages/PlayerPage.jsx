import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Castle,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  Lock,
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
  BarChart3,
  Map as MapIcon,
  X,
  Check,
  XCircle,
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
  return `${(ms / 1000).toFixed(2).replace('.', ',')} mp`;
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
        // Ha új kérdés érkezik amiben válaszolhatunk, zárjuk be a teljes képernyős térképet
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
      <div className="min-h-[100dvh] bg-[#0e1014] text-[#f3efe6] flex flex-col p-5 max-w-md mx-auto justify-center gap-6">
        <div className="text-center">
          <div className="inline-flex w-14 h-14 rounded-xl bg-[#c9a259] items-center justify-center text-[#0e1014] mb-3">
            <Castle className="w-7 h-7 stroke-[2.4]" />
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#f3efe6]">
            Ifi Foglaló
          </h1>
          <p className="text-sm text-[#98938a] mt-1">Csatlakozz a csapatodhoz telefonról</p>
        </div>

        <div className="bg-[#15181f] border border-white/10 rounded-2xl p-4 flex flex-col gap-3">
          <label className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#98938a]">
            Szobakód
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="K7M4P"
              className="flex-1 bg-[#0e1014] border border-white/15 focus:border-[#c9a259] outline-none rounded-xl px-4 py-3 text-xl font-extrabold font-mono tracking-widest text-center uppercase"
            />
            <button
              type="button"
              onClick={() => inspectRoom(roomInput)}
              disabled={loadingRoom}
              className="bg-[#c9a259] hover:bg-[#d8b46d] text-[#0e1014] font-extrabold px-5 rounded-xl cursor-pointer active:scale-95 transition"
            >
              {loadingRoom ? '…' : 'Belépés'}
            </button>
          </div>

          {error && (
            <div className="bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-semibold rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        {inspectedRoom && (
          <div className="bg-[#15181f] border border-white/10 rounded-2xl p-4 flex flex-col gap-3 animate-pop-in">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#c9a259]">
                Szoba: {inspectedRoom.code}
              </span>
              <button
                type="button"
                onClick={() => inspectRoom(inspectedRoom.code)}
                className="text-xs font-semibold text-[#98938a] flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Frissít
              </button>
            </div>

            <input
              type="text"
              value={teamNameInput}
              onChange={(e) => setTeamNameInput(e.target.value)}
              placeholder="Egyéni csapatnév (opcionális)"
              maxLength={24}
              className="w-full bg-[#0e1014] border border-white/10 focus:border-[#c9a259] outline-none rounded-xl px-3 py-2.5 text-sm font-semibold"
            />

            <div className="flex flex-col gap-2.5">
              {inspectedRoom.teams.map((t) => (
                <div
                  key={t.id}
                  className="bg-[#0e1014] border border-white/10 rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="h-1 w-full" style={{ backgroundColor: t.fill }} />
                  <div className="p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-display font-extrabold text-base text-[#f3efe6]">{t.name}</span>
                      {t.joined && (
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                            t.connected
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-red-500/15 text-red-300'
                          }`}
                        >
                          {t.connected ? 'Foglalt' : 'Szakadt'}
                        </span>
                      )}
                    </div>

                    {t.members?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {t.members.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 bg-white/[0.04] px-2 py-0.5 rounded text-[11px] font-semibold text-[#f3efe6]/85"
                          >
                            <img src={m.avatar} alt={m.name} className="w-4 h-4 object-contain" />
                            {m.name}
                          </span>
                        ))}
                      </div>
                    )}

                    {!t.joined ? (
                      <button
                        type="button"
                        onClick={() => handleJoin(t.id)}
                        className="w-full py-2.5 rounded-lg font-extrabold text-white cursor-pointer active:scale-[0.98] transition text-sm"
                        style={{ backgroundColor: t.fill }}
                      >
                        Csatlakozás ({t.label})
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
                          Igen, átveszem
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmTakeoverTeam(t.id)}
                        className="w-full py-2 rounded-lg font-bold text-xs bg-white/[0.05] hover:bg-white/10 text-[#e2be76] border border-[#c9a259]/30 cursor-pointer"
                      >
                        Visszacsatlakozás meglévő csapathoz
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col items-center gap-2 text-xs text-[#98938a]">
          <div className="flex items-center gap-1.5">
            {socketConnected ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" /> Kapcsolódva a szerverhez
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-red-400" /> Csatlakozás folyamatban…
              </>
            )}
          </div>
          <a
            href="/host"
            className="text-[11px] font-semibold text-[#98938a]/70 hover:text-[#c9a259] transition"
          >
            Host (monitor) nézet megnyitása →
          </a>
        </div>
      </div>
    );
  }

  // ---------- 2. JÁTÉK KÖZBENI TELEFONOS NÉZET ----------
  const {
    phase,
    team,
    allTeams,
    battleState,
    battleSchedule,
    basePickOrder = [],
    expansionState,
    freeRegionCount = 0,
    question,
    lastResult,
    rankings,
    lastEvent,
    settings,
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

  const freeRegions = regions.filter((r) => !r.owner);
  const attackableRegions = validTargets.map((id) => regionMap[id]).filter(Boolean);

  return (
    <div className="min-h-[100dvh] bg-[#0e1014] text-[#f3efe6] flex flex-col">
      {/* Felső kompakt fejléc */}
      <header
        className="sticky top-0 z-30 bg-[#12141a]/95 backdrop-blur border-b-2"
        style={{ borderBottomColor: team.fill }}
      >
        <div className="px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: team.fill }} />
            <div className="min-w-0">
              <div className="font-display font-extrabold text-sm truncate leading-none flex items-center gap-1.5">
                <span>{team.name}</span>
                <span className="text-[10px] font-mono font-bold text-[#98938a] bg-white/[0.06] px-1.5 py-0.5 rounded">
                  {playerState.code}
                </span>
              </div>
              <div className="text-[11px] font-mono text-[#98938a] font-semibold mt-0.5">
                {team.score} pt • {team.territoryCount} terület
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {phase !== 'LOBBY' && (
              <button
                type="button"
                onClick={() => setMapFullscreen((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/10 text-[11px] font-bold text-[#e2be76] cursor-pointer"
                title="Teljes képernyős térkép"
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Térkép</span>
              </button>
            )}
            {wakeLock.active && (
              <span title="Képernyő ébrentartása aktív" className="text-[#c9a259] p-1">
                <Sun className="w-3.5 h-3.5" />
              </span>
            )}
            <span
              className={`w-2 h-2 rounded-full ${
                socketConnected ? 'bg-emerald-400' : 'bg-red-500 animate-pulse'
              }`}
            />
            <button
              type="button"
              onClick={handleLeaveLocal}
              title="Kilépés ezen az eszközön"
              className="p-1.5 rounded-lg bg-white/5 text-[#98938a] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Élő 3 csapatos mini ponttábla (minden játékfázisban látszik) */}
        {phase !== 'LOBBY' && (
          <div className="grid grid-cols-3 gap-1.5 px-2.5 pb-2">
            {allTeams.map((t) => {
              const isMe = t.id === team.id;
              const isTurn = activeTurnTeamId === t.id;
              return (
                <div
                  key={t.id}
                  className={`relative rounded-lg px-2 py-1 border overflow-hidden transition ${
                    isTurn
                      ? 'bg-[#1c202a] border-[#c9a259]/75'
                      : isMe
                      ? 'bg-[#15181f] border-white/20'
                      : 'bg-[#0e1014]/80 border-white/8'
                  } ${t.eliminated ? 'opacity-40 grayscale' : ''}`}
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{ backgroundColor: t.fill }}
                  />
                  <div className="pl-1 flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-[#f3efe6] truncate">
                      {t.name}
                    </span>
                    {isMe && (
                      <span className="text-[8px] font-extrabold uppercase px-1 rounded bg-white/10 text-[#e2be76] shrink-0">
                        TI
                      </span>
                    )}
                  </div>
                  <div className="pl-1 flex items-center justify-between mt-0.5">
                    <span className="font-mono text-xs font-extrabold text-[#f3efe6] tabular-nums">
                      {t.score}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] font-mono text-[#98938a]">{t.territoryCount}t</span>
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
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </header>

      {/* Fő tartalom — telefonra optimalizálva */}
      <main className="flex-1 flex flex-col p-3 gap-3 max-w-lg w-full mx-auto pb-6">
        {error && (
          <div className="bg-red-500/15 border border-red-400/40 text-red-200 rounded-xl p-2.5 text-xs font-bold text-center">
            {error}
          </div>
        )}

        {/* ---------- LOBBI ---------- */}
        {phase === 'LOBBY' && (
          <div className="flex flex-col gap-3">
            <div className="bg-[#15181f] border border-white/10 rounded-2xl p-5 text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#c9a259]/15 border border-[#c9a259]/35 flex items-center justify-center text-[#c9a259] animate-float-slow">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-xl font-extrabold">Várakozás a Hostra</h2>
                <p className="text-xs text-[#98938a] mt-1">
                  Beállított harc körök: <strong className="text-[#f3efe6]">{settings?.battleRoundsPerTeam || 3} kör / csapat</strong>
                </p>
              </div>
              {team.members?.length > 0 && (
                <div className="w-full pt-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#98938a] mb-2">
                    A ti csapatotok
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {team.members.map((m) => (
                      <div key={m.id} className="bg-[#0e1014] rounded-xl p-2 flex items-center gap-2 border border-white/8">
                        <img src={m.avatar} alt={m.name} className="w-9 h-9 object-contain shrink-0" />
                        <span className="text-xs font-bold truncate">{m.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Összes csapat állapota a lobbiban */}
            <div className="bg-[#15181f] border border-white/10 rounded-2xl p-3.5 flex flex-col gap-2">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#98938a]">
                Csapatok a szobában
              </div>
              {allTeams.map((t) => (
                <div key={t.id} className="bg-[#0e1014] border border-white/8 rounded-xl px-3 py-2 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.fill }} />
                      <span className="text-xs font-extrabold">{t.name}</span>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        t.connected
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : t.joined
                          ? 'bg-red-500/15 text-red-300'
                          : 'bg-white/5 text-[#98938a]'
                      }`}
                    >
                      {t.connected ? 'Csatlakozva' : t.joined ? 'Szakadt' : 'Várakozik'}
                    </span>
                  </div>
                  {t.members?.length > 0 && (
                    <div className="flex flex-wrap gap-1 text-[11px] text-[#98938a]">
                      {t.members.map((m) => m.name).join(' • ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ---------- TÉRKÉP & VÁLASZTÁS FÁZISOK ---------- */}
        {isMapStage && (
          <div className="flex flex-col gap-3">
            {/* Fázis akció banner */}
            <div
              className={`rounded-2xl p-3.5 border flex flex-col gap-2 animate-pop-in ${
                isMyMapTurn
                  ? 'bg-[#1c202a] border-[#c9a259]'
                  : 'bg-[#15181f] border-white/10'
              }`}
              style={isMyMapTurn ? { boxShadow: `0 0 0 1px ${team.fill}44` } : undefined}
            >
              {phase === 'ROUND_PAUSE' && (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#c9a259]/15 border border-[#c9a259]/40 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 text-[#c9a259]" />
                  </div>
                  <div>
                    <div className="font-display text-base font-extrabold text-[#f3efe6]">
                      {playerState.pauseState?.label || 'Készüljetek!'}
                    </div>
                    <div className="text-xs text-[#98938a]">
                      {playerState.pauseState?.sublabel || 'Pillanatokon belül indul a következő kör…'}
                    </div>
                  </div>
                </div>
              )}

              {phase === 'BASE_SELECT' && (
                <>
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#0e1014] border border-white/10 flex items-center justify-center shrink-0">
                      <Castle className="w-5 h-5 text-[#c9a259]" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-base font-extrabold leading-tight">
                        {isMyBaseTurn
                          ? 'Ti választotok kezdő bázist!'
                          : `${teamMap[playerState.currentBasePicker]?.name || 'Másik csapat'} választ bázist`}
                      </div>
                      <div className="text-xs text-[#98938a] mt-0.5">
                        {isMyBaseTurn
                          ? 'Nézzétek a térképet, és mondjátok be Tamásnak a terület számát!'
                          : 'Tamás teszi le a bázisokat a bemondás alapján.'}
                      </div>
                    </div>
                  </div>
                  {isMyBaseTurn && freeRegions.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {freeRegions.map((r) => (
                        <span
                          key={r.id}
                          className="text-[11px] font-semibold bg-[#0e1014] border border-[#c9a259]/35 text-[#f3efe6] px-2 py-0.5 rounded-md"
                        >
                          <strong className="font-mono text-[#e2be76]">{r.number}.</strong> {r.name}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}

              {phase === 'EXPANSION_PICK' && (
                <>
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#0e1014] border border-white/10 flex items-center justify-center shrink-0">
                      <Compass className="w-5 h-5 text-[#c9a259]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-base font-extrabold leading-tight">
                          {isMyExpPick
                            ? `Ti választotok! (+${playerState.currentPickerRemaining} terület)`
                            : `${teamMap[playerState.currentPicker]?.name || ''} választ területet`}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-[#98938a] shrink-0">
                          {freeRegionCount} szabad
                        </span>
                      </div>
                      <div className="text-xs text-[#98938a] mt-0.5">
                        {isMyExpPick
                          ? 'Mondjátok be Tamásnak, melyik szabad területet kéritek!'
                          : 'A bemondott területet Tamás jelöli ki.'}
                      </div>
                    </div>
                  </div>
                  {isMyExpPick && freeRegions.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {freeRegions.map((r) => (
                        <span
                          key={r.id}
                          className="text-[11px] font-semibold bg-[#0e1014] border border-[#c9a259]/35 text-[#f3efe6] px-2 py-0.5 rounded-md"
                        >
                          <strong className="font-mono text-[#e2be76]">{r.number}.</strong> {r.name}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}

              {phase === 'BATTLE_SELECT' && (
                <>
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#0e1014] border border-white/10 flex items-center justify-center shrink-0">
                      {isMyBattleSelect ? (
                        <Swords className="w-5 h-5 text-[#c9a259]" />
                      ) : (
                        <Shield className="w-5 h-5 text-blue-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-base font-extrabold leading-tight">
                          {isMyBattleSelect
                            ? 'Ti támadtok!'
                            : `${attacker?.name || ''} támadást választ`}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-[#c9a259] shrink-0">
                          {battleState?.currentRound}. / {settings?.battleRoundsPerTeam || 3} kör
                        </span>
                      </div>
                      <div className="text-xs text-[#98938a] mt-0.5">
                        {isMyBattleSelect
                          ? 'Mondjátok be Tamásnak, melyik szomszédos ellenséges területet támadjátok!'
                          : 'Készüljetek — nézzétek a térképen, melyik határotok van veszélyben!'}
                      </div>
                    </div>
                  </div>

                  {isMyBattleSelect && attackableRegions.length > 0 && (
                    <div className="flex flex-col gap-1 pt-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#e2be76]">
                        Támadható szomszédos területek:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {attackableRegions.map((r) => {
                          const owner = teamMap[r.owner];
                          return (
                            <span
                              key={r.id}
                              className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#0e1014] border border-[#fde047]/45 text-[#f3efe6] px-2 py-0.5 rounded-md"
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: owner?.fill || '#64748b' }}
                              />
                              <span className="font-mono text-[#fde047]">{r.number}.</span>
                              <span>{r.name}</span>
                              {r.isBase && <span className="text-[9px] text-[#e2be76]">(Bázis {r.baseHp}/3)</span>}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Élő, CSAK OLVASHATÓ térkép telefonon */}
            <div className="h-[42vh] min-h-[260px] max-h-[400px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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

            {/* Körök és sorrend (minden kör egymás után) */}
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

        {/* ---------- AKTÍV KÉRDÉSEK (MC & TIPPELŐS) ---------- */}
        {isQuestionActive && question && (
          <div className="flex flex-col gap-3 flex-1">
            {/* Visszaszámláló sáv + szerepkör */}
            <div className="bg-[#15181f] border border-white/10 rounded-2xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="flex items-center gap-1.5 text-[#c9a259] truncate">
                  {phase === 'EXPANSION_QUESTION' && (
                    <>
                      <Compass className="w-4 h-4 shrink-0" />
                      <span>Terjeszkedés — Tippelős</span>
                    </>
                  )}
                  {phase === 'BATTLE_MC_QUESTION' && (
                    <>
                      {battleState?.attackerId === team.id ? (
                        <Swords className="w-4 h-4 shrink-0" />
                      ) : battleState?.defenderId === team.id ? (
                        <Shield className="w-4 h-4 shrink-0" />
                      ) : (
                        <Eye className="w-4 h-4 shrink-0 text-[#98938a]" />
                      )}
                      <span className="truncate">
                        {battleState?.attackerId === team.id
                          ? `Támadás • ${targetRegion ? `${targetRegion.number}. ${targetRegion.name}` : ''}`
                          : battleState?.defenderId === team.id
                          ? `Védekezés • ${targetRegion ? `${targetRegion.number}. ${targetRegion.name}` : ''}`
                          : `${attacker?.name || ''} vs ${defender?.name || ''}`}
                      </span>
                    </>
                  )}
                  {phase === 'BATTLE_TIEBREAKER' && (
                    <>
                      <Zap className="w-4 h-4 shrink-0 text-purple-300" />
                      <span className="truncate text-purple-200">
                        Döntő tippelés • {targetRegion ? `${targetRegion.number}. ${targetRegion.name}` : ''}
                      </span>
                    </>
                  )}
                </span>
                <span
                  className={`font-mono text-lg font-extrabold tabular-nums shrink-0 ${
                    remSec <= 5 ? 'text-red-400 animate-pulse' : 'text-[#f3efe6]'
                  }`}
                >
                  {remSec} mp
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

              {!playerState.timer?.running && (
                <div className="text-center text-[11px] font-bold text-[#c9a259]">
                  ⏸ Időzítő szüneteltetve
                </div>
              )}

              {/* Kérdés szövege közvetlenül a telefonon is! */}
              {question.question && (
                <div className="pt-1 text-[16px] sm:text-lg font-display font-bold text-[#f3efe6] leading-snug">
                  {question.question}
                </div>
              )}
            </div>

            {/* 1. FELELETVÁLASZTÓS (MC) */}
            {phase === 'BATTLE_MC_QUESTION' && (
              !question.eligible ? (
                <SpectatorDuringBattle
                  attacker={attacker}
                  defender={defender}
                  targetRegion={targetRegion}
                  question={question}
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
                <SubmittedAndWaitPanel
                  title="Válasz elküldve"
                  valueLabel={`${ANSWER_BTNS[question.submittedValue]?.label} — ${
                    question.options?.[question.submittedValue] || ''
                  }`}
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
                <div className="flex flex-col gap-2.5 flex-1">
                  {ANSWER_BTNS.map((b) => {
                    const optText = question.options?.[b.idx];
                    return (
                      <button
                        key={b.idx}
                        type="button"
                        onClick={() => handleSubmitAnswer(b.idx)}
                        className={`${b.bg} ${b.text} border-2 rounded-2xl px-3.5 py-3.5 min-h-[68px] flex items-center gap-3.5 text-left active:scale-[0.98] transition cursor-pointer shadow-lg`}
                      >
                        <span
                          className={`${b.badge} w-11 h-11 rounded-xl flex items-center justify-center font-display text-2xl font-black shrink-0`}
                        >
                          {b.label}
                        </span>
                        <span className="font-bold text-[15px] leading-snug flex-1">
                          {optText || `${b.label} válasz`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            )}

            {/* 2. TIPPELŐS / DÖNTŐ TIPPELŐS */}
            {(phase === 'EXPANSION_QUESTION' || phase === 'BATTLE_TIEBREAKER') && (
              !question.eligible ? (
                <SpectatorDuringBattle
                  attacker={attacker}
                  defender={defender}
                  targetRegion={targetRegion}
                  question={question}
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
                <SubmittedAndWaitPanel
                  title="Tipp rögzítve"
                  valueLabel={`${question.submittedValue} ${question.unit || ''}`}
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
                  className="bg-[#15181f] border border-white/15 rounded-2xl p-4 flex flex-col gap-3.5"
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
                    className="w-full flex items-center justify-center gap-2 bg-[#c9a259] hover:bg-[#d8b46d] disabled:opacity-35 text-[#0e1014] font-display font-extrabold text-lg py-4 rounded-xl active:scale-[0.98] transition cursor-pointer"
                  >
                    <Send className="w-5 h-5" />
                    <span>Tipp küldése</span>
                  </button>
                </form>
              )
            )}
          </div>
        )}

        {/* ---------- EREDMÉNYEK TELEFONON ---------- */}
        {isResultStage && lastResult && (
          <div className="flex flex-col gap-3">
            <MobileResultCard
              lastResult={lastResult}
              team={team}
              teamMap={teamMap}
            />

            <TurnSchedulePanel
              phase={phase}
              teams={allTeams}
              basePickOrder={basePickOrder}
              expansionState={expansionState}
              battleSchedule={battleSchedule}
              myTeamId={team.id}
              compact
            />

            <div className="h-[34vh] min-h-[220px] max-h-[340px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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
                isExpanded={false}
              />
            </div>
          </div>
        )}

        {/* ---------- VÉGEREDMÉNY ---------- */}
        {phase === 'GAME_OVER' && rankings && (
          <div className="flex flex-col gap-3">
            <div className="bg-[#15181f] border border-[#c9a259]/50 rounded-2xl p-5 text-center flex flex-col items-center gap-2">
              <Trophy className="w-11 h-11 text-[#c9a259]" />
              <h2 className="font-display text-2xl font-extrabold">Vége a játéknak!</h2>
              <div className="font-mono text-3xl font-extrabold text-[#c9a259]">
                {rankings.findIndex((r) => r.id === team.id) + 1}. helyezés
              </div>
              <div className="text-xs font-mono text-[#98938a]">
                {team.score} pont • {team.territoryCount} terület
              </div>
            </div>

            <div className="bg-[#15181f] border border-white/10 rounded-2xl p-3.5 flex flex-col gap-2">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#98938a]">
                Végső rangsor
              </div>
              {rankings.map((r, idx) => (
                <div
                  key={r.id}
                  className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
                    idx === 0
                      ? 'bg-[#c9a259]/15 border-[#c9a259]/60'
                      : 'bg-[#0e1014] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-extrabold text-base text-[#c9a259] w-6">
                      {idx + 1}.
                    </span>
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: r.fill }} />
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{r.name}</div>
                      <div className="text-[11px] text-[#98938a]">{r.territoryCount} terület</div>
                    </div>
                  </div>
                  <div className="font-mono text-lg font-extrabold text-[#f3efe6]">{r.score} pt</div>
                </div>
              ))}
            </div>

            <div className="h-[36vh] min-h-[230px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
              <InteractiveMap
                regions={regions}
                teams={allTeams}
                phase={phase}
                validTargets={[]}
                lastEvent={lastEvent}
                interactive={false}
                mobileMode
                onExpandToggle={() => setMapFullscreen(true)}
                isExpanded={false}
              />
            </div>
          </div>
        )}
      </main>

      {/* ---------- TELJES KÉPERNYŐS TÉRKÉP MODAL (CSAK OLVASHATÓ) ---------- */}
      {mapFullscreen && (
        <div className="fixed inset-0 z-50 bg-[#0b0d11] flex flex-col">
          <div className="px-3.5 py-2.5 bg-[#12141a] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <MapIcon className="w-4 h-4 text-[#c9a259] shrink-0" />
              <span className="font-display font-bold text-sm truncate">
                Papos – Jármi térkép (csak megtekintés)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMapFullscreen(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#c9a259] text-[#0e1014] font-extrabold text-xs cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isAnsweringNow ? 'Vissza a kérdéshez' : 'Bezárás'}</span>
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

function SpectatorDuringBattle({
  attacker,
  defender,
  targetRegion,
  question,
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
    <div className="flex flex-col gap-3">
      <div className="bg-[#15181f] border border-white/10 rounded-2xl p-3.5 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-bold text-[#98938a]">
          <span className="flex items-center gap-1.5">
            <Eye className="w-4 h-4 text-[#c9a259]" /> Most mások harcolnak
          </span>
          {targetRegion && (
            <span className="font-mono text-[#e2be76]">
              #{targetRegion.number} {targetRegion.name}
            </span>
          )}
        </div>
        <div className="flex items-center justify-center gap-2 text-sm font-display font-extrabold">
          <span style={{ color: attacker?.fill }}>{attacker?.name}</span>
          <span className="text-[#98938a] text-xs">VS</span>
          <span style={{ color: defender?.fill }}>{defender?.name}</span>
        </div>

        {/* Olvasható opciók nézőknek is */}
        {question?.options?.length > 0 && (
          <div className="grid grid-cols-1 gap-1.5 pt-1">
            {question.options.map((opt, idx) => (
              <div
                key={idx}
                className="bg-[#0e1014] border border-white/8 rounded-lg px-2.5 py-1.5 text-xs text-[#f3efe6]/80 flex items-center gap-2"
              >
                <span className="font-mono font-extrabold text-[#c9a259]">{ANSWER_BTNS[idx]?.label}.</span>
                <span>{opt}</span>
              </div>
            ))}
          </div>
        )}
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

      <div className="h-[34vh] min-h-[210px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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

function SubmittedAndWaitPanel({
  title,
  valueLabel,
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
    <div className="flex flex-col gap-3">
      <div className="bg-emerald-500/12 border border-emerald-400/45 rounded-2xl p-4 text-center flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-2 text-emerald-300 font-display text-lg font-extrabold">
          <CheckCircle2 className="w-5 h-5" />
          <span>{title}</span>
        </div>
        <div className="text-base font-extrabold text-[#f3efe6]">{valueLabel}</div>
        <div className="text-xs font-mono text-[#98938a]">{fmtSec(timeMs)}</div>

        {eligibleTeams.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center pt-1.5">
            {eligibleTeams.map((id) => {
              const t = teamMap[id];
              const done = answeredTeams.includes(id);
              return (
                <span
                  key={id}
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                    done
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : 'bg-white/[0.04] border-white/10 text-[#98938a]'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t?.fill }} />
                  <span>{t?.name}</span>
                  <span>{done ? '✓' : '…'}</span>
                </span>
              );
            })}
          </div>
        )}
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

      <div className="h-[32vh] min-h-[200px] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0d11]">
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

function MobileResultCard({ lastResult, team, teamMap }) {
  const wonRound =
    lastResult.winnerId === team.id ||
    (lastResult.kind === 'expansion' && lastResult.pickQueue?.[0]?.teamId === team.id);

  return (
    <div className="bg-[#15181f] border border-white/15 rounded-2xl p-4 flex flex-col gap-3 animate-pop-in">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {lastResult.needsTiebreaker ? (
            <Zap className="w-5 h-5 text-purple-300" />
          ) : wonRound ? (
            <Trophy className="w-5 h-5 text-[#c9a259]" />
          ) : (
            <BarChart3 className="w-5 h-5 text-[#98938a]" />
          )}
          <span className="font-display font-extrabold text-base">
            {lastResult.needsTiebreaker
              ? 'Mindkettő jó! Döntő tippelés jön!'
              : lastResult.kind === 'expansion'
              ? 'Tippelés eredménye'
              : lastResult.winnerId === team.id
              ? 'Győztetek ebben a harcban!'
              : `${teamMap[lastResult.winnerId]?.name || ''} nyerte a harcot`}
          </span>
        </div>
      </div>

      {/* Helyes válasz */}
      <div className="bg-emerald-500/12 border border-emerald-400/35 rounded-xl px-3 py-2 flex flex-col gap-0.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
          Helyes válasz
        </div>
        {lastResult.kind === 'battle_mc' ? (
          <div className="text-sm font-extrabold text-[#f3efe6]">
            {ANSWER_BTNS[lastResult.correctIndex]?.label}. {lastResult.options?.[lastResult.correctIndex]}
            {lastResult.reference && (
              <span className="ml-1.5 text-[11px] font-semibold text-emerald-300/80">
                ({lastResult.reference})
              </span>
            )}
          </div>
        ) : (
          <div className="font-mono text-2xl font-extrabold text-[#f3efe6]">
            {lastResult.correctAnswer} {lastResult.unit || ''}
          </div>
        )}
      </div>

      {/* Terjeszkedés tippelés rangsor */}
      {lastResult.kind === 'expansion' && lastResult.ranking && (
        <div className="flex flex-col gap-1.5">
          {lastResult.ranking.map((entry, idx) => {
            const t = teamMap[entry.teamId];
            const pick = lastResult.pickQueue?.find((p) => p.teamId === entry.teamId);
            return (
              <div
                key={entry.teamId}
                className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                  idx === 0 ? 'bg-[#c9a259]/12 border-[#c9a259]/50' : 'bg-[#0e1014] border-white/8'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-extrabold text-[#c9a259]">{idx + 1}.</span>
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t?.fill }} />
                  <span className="text-xs font-bold truncate">{t?.name}</span>
                  {pick && (
                    <span className="text-[10px] font-mono font-extrabold bg-[#c9a259]/20 text-[#e2be76] px-1.5 py-0.5 rounded">
                      +{pick.remaining} ter.
                    </span>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-xs font-extrabold">
                    {entry.answered ? `${entry.value} ${lastResult.unit || ''}` : 'Nem tippelt'}
                  </div>
                  {entry.answered && (
                    <div className="text-[10px] font-mono text-[#98938a]">
                      ±{entry.diff} • {fmtSec(entry.timeMs)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Harc MC vagy Döntő tippelés összehasonlítás */}
      {(lastResult.kind === 'battle_mc' || lastResult.kind === 'battle_tiebreaker') && lastResult.answers && (
        <div className="grid grid-cols-2 gap-2">
          {[lastResult.attackerId, lastResult.defenderId].map((id, idx) => {
            const t = teamMap[id];
            const ans = lastResult.answers[id];
            const isAtt = idx === 0;
            const isWinner = lastResult.winnerId === id;
            return (
              <div
                key={id}
                className={`rounded-xl p-2.5 border flex flex-col gap-1 ${
                  isWinner
                    ? 'bg-emerald-500/10 border-emerald-400/45'
                    : 'bg-[#0e1014] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#98938a]">
                  <span>{isAtt ? 'Támadó' : 'Védő'}</span>
                  {lastResult.kind === 'battle_mc' && (
                    ans?.correct ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-red-400" />
                    )
                  )}
                </div>
                <div className="font-bold text-xs truncate" style={{ color: t?.fill }}>
                  {t?.name}
                </div>
                <div className="font-mono text-sm font-extrabold text-[#f3efe6]">
                  {lastResult.kind === 'battle_mc'
                    ? ans?.value !== null && ans?.value !== undefined
                      ? ANSWER_BTNS[ans.value]?.label
                      : 'Nem válaszolt'
                    : ans?.value !== null && ans?.value !== undefined
                    ? `${ans.value} ${lastResult.unit || ''}`
                    : 'Nem tippelt'}
                </div>
                {ans?.timeMs !== null && ans?.timeMs !== undefined && (
                  <div className="text-[10px] font-mono text-[#98938a]">
                    {lastResult.kind === 'battle_tiebreaker' ? `±${ans.diff} • ` : ''}
                    {fmtSec(ans.timeMs)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Hatás (elfoglalva / bázis sérült / megvédve) */}
      {lastResult.impact && !lastResult.needsTiebreaker && (
        <div className="text-center text-xs font-bold text-[#e2be76] bg-[#0e1014] border border-white/10 rounded-lg py-1.5 px-2">
          {lastResult.impact.baseDestroyed
            ? `💥 Bázis elesett! Minden terület átkerült (+${lastResult.impact.flippedCount} terület)`
            : lastResult.impact.baseDamaged
            ? `🏰 Bázis megsérült! Hátralévő élet: ${lastResult.impact.baseHpAfter}/3`
            : lastResult.impact.captured
            ? `🚩 ${lastResult.targetRegionName} elfoglalva!`
            : `🛡️ ${lastResult.targetRegionName} sikeresen megvédve!`}
        </div>
      )}

      <div className="text-center text-[11px] text-[#98938a]">
        Várakozás a Host „Tovább” gombjára…
      </div>
    </div>
  );
}
