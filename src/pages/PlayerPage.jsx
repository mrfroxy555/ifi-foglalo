import { useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import { useWakeLock } from '../hooks/useWakeLock.js';

const SESSION_KEY = 'ifi-foglalo-player-session';

const ANSWER_BTNS = [
  { idx: 0, label: 'A', bg: 'bg-red-600 active:bg-red-500 border-red-400' },
  { idx: 1, label: 'B', bg: 'bg-blue-600 active:bg-blue-500 border-blue-400' },
  { idx: 2, label: 'C', bg: 'bg-amber-500 active:bg-amber-400 border-amber-300 text-slate-950' },
  { idx: 3, label: 'D', bg: 'bg-emerald-600 active:bg-emerald-500 border-emerald-400' },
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
            // Invalid/expired session -> clear and stay on join screen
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
      }
    });

    socket.on('player:kicked', ({ reason } = {}) => {
      saveSession(null);
      setSession(null);
      setPlayerState(null);
      setError(reason || 'A munkamenet megszakadt.');
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Auto-inspect room from URL ?room=XXXX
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
  }

  // ---------- 1. CSATLAKOZÁSI / ÁTVÉTELI KÉPERNYŐ ----------
  if (!playerState) {
    return (
      <div className="min-h-[100dvh] bg-slate-950 text-white flex flex-col p-4 max-w-md mx-auto justify-center gap-5">
        <div className="text-center">
          <div className="inline-flex w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 items-center justify-center text-slate-950 shadow-lg shadow-amber-500/20 mb-3">
            <Castle className="w-8 h-8 stroke-[2.3]" />
          </div>
          <h1 className="text-3xl font-black text-amber-300 tracking-tight">Ifi Foglaló</h1>
          <p className="text-sm text-slate-400 mt-1">Csatlakozz a csapatodhoz telefonról</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 flex flex-col gap-3">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Szobakód
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="Pl. K7M4P"
              className="flex-1 bg-slate-950 border-2 border-slate-700 focus:border-amber-400 outline-none rounded-xl px-4 py-3 text-xl font-black font-mono tracking-widest text-center uppercase"
            />
            <button
              type="button"
              onClick={() => inspectRoom(roomInput)}
              disabled={loadingRoom}
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black px-5 rounded-xl cursor-pointer active:scale-95 transition"
            >
              {loadingRoom ? '...' : 'Keres'}
            </button>
          </div>

          {error && (
            <div className="bg-red-500/20 border border-red-500/50 text-red-200 text-xs font-bold rounded-xl px-3 py-2">
              {error}
            </div>
          )}
        </div>

        {inspectedRoom && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 flex flex-col gap-3 animate-pop-in">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Szoba: {inspectedRoom.code}
              </span>
              <button
                type="button"
                onClick={() => inspectRoom(inspectedRoom.code)}
                className="text-xs font-bold text-slate-400 flex items-center gap-1 cursor-pointer"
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
              className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 outline-none rounded-xl px-3 py-2.5 text-sm font-bold"
            />

            <div className="flex flex-col gap-2.5">
              {inspectedRoom.teams.map((t) => (
                <div
                  key={t.id}
                  className="bg-slate-950 border-2 rounded-2xl p-3 flex flex-col gap-2"
                  style={{ borderColor: t.fill }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: t.fill }} />
                      <span className="font-black text-base">{t.name}</span>
                    </div>
                    {t.joined && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          t.connected
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-red-500/20 text-red-300'
                        }`}
                      >
                        {t.connected ? 'Foglalt (online)' : 'Szakadt'}
                      </span>
                    )}
                  </div>

                  {t.members?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {t.members.map((m) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1 bg-slate-900 px-2 py-0.5 rounded-lg text-[11px] font-bold text-slate-200"
                        >
                          <img src={m.avatar} alt={m.name} className="w-5 h-5 object-contain" />
                          {m.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {!t.joined ? (
                    <button
                      type="button"
                      onClick={() => handleJoin(t.id)}
                      className="w-full py-2.5 rounded-xl font-black text-white cursor-pointer active:scale-95 transition"
                      style={{ backgroundColor: t.fill }}
                    >
                      Csatlakozás ({t.label})
                    </button>
                  ) : confirmTakeoverTeam === t.id ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmTakeoverTeam(null)}
                        className="flex-1 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300 cursor-pointer"
                      >
                        Mégsem
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTakeover(t.id)}
                        className="flex-1 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
                      >
                        Igen, átveszem!
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmTakeoverTeam(t.id)}
                      className="w-full py-2 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/40 cursor-pointer"
                    >
                      Visszacsatlakozás meglévő csapathoz
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
          {socketConnected ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-emerald-400" /> Kapcsolódva a szerverhez
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-red-400" /> Csatlakozás folyamatban...
            </>
          )}
        </div>
      </div>
    );
  }

  // ---------- 2. JÁTÉK KÖZBENI MOBILNÉZET ----------
  const { phase, team, allTeams, battleState, question, lastResult, rankings } = playerState;
  const teamMap = Object.fromEntries(allTeams.map((t) => [t.id, t]));
  const remSec = Math.ceil(remainingMs / 1000);
  const isQuestionActive = ['EXPANSION_QUESTION', 'BATTLE_MC_QUESTION', 'BATTLE_TIEBREAKER'].includes(phase);
  const attacker = battleState?.attackerId ? teamMap[battleState.attackerId] : null;
  const defender = battleState?.defenderId ? teamMap[battleState.defenderId] : null;

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-white flex flex-col">
      {/* Kompakt fejléc */}
      <header
        className="sticky top-0 z-20 px-3 py-2.5 border-b-2 flex items-center justify-between gap-2 bg-slate-900/95 backdrop-blur"
        style={{ borderBottomColor: team.fill }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-4 h-4 rounded-full shrink-0"
            style={{ backgroundColor: team.fill }}
          />
          <div className="min-w-0">
            <div className="font-black text-sm truncate leading-none">{team.name}</div>
            <div className="text-[11px] text-slate-400 font-bold mt-0.5">
              {team.score} pt • {team.territoryCount} ter.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {wakeLock.active && (
            <span title="Képernyő ébrentartása aktív" className="text-amber-300">
              <Sun className="w-4 h-4" />
            </span>
          )}
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              socketConnected ? 'bg-emerald-400' : 'bg-red-500 animate-pulse'
            }`}
          />
          <button
            type="button"
            onClick={handleLeaveLocal}
            title="Kilépés ezen az eszközön"
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Fő zóna */}
      <main className="flex-1 flex flex-col p-4 gap-4 justify-center">
        {error && (
          <div className="bg-red-500/20 border border-red-400/50 text-red-200 rounded-xl p-3 text-xs font-bold text-center">
            {error}
          </div>
        )}

        {/* LOBBI */}
        {phase === 'LOBBY' && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 animate-float-slow">
              <Clock className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-black">Várakozás a Hostra</h2>
            <p className="text-sm text-slate-400">
              Készen álltok! A kivetítőn követhetitek a sorsolást és a játék indítását.
            </p>
            {team.members?.length > 0 && (
              <div className="grid grid-cols-2 gap-2 w-full pt-2">
                {team.members.map((m) => (
                  <div key={m.id} className="bg-slate-950 rounded-xl p-2 flex flex-col items-center gap-1">
                    <img src={m.avatar} alt={m.name} className="w-12 h-12 object-contain" />
                    <span className="text-xs font-bold">{m.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* BÁZIS / TERJESZKEDÉS VÁLASZTÁS / HARC VÁLASZTÁS */}
        {phase === 'BASE_SELECT' && (
          <StatusCard
            icon={<Castle className="w-9 h-9 text-amber-300" />}
            title={playerState.currentBasePicker === team.id ? 'Ti választotok bázist!' : 'Bázisválasztás...'}
            desc={
              playerState.currentBasePicker === team.id
                ? 'Mondjátok be Tamásnak (Host), melyik legyen a kezdő bázisotok a térképen!'
                : 'A kivetítőn kiosztják a kezdő bázisokat.'
            }
            accent={playerState.currentBasePicker === team.id ? team.fill : undefined}
          />
        )}

        {phase === 'EXPANSION_PICK' && (
          <StatusCard
            icon={playerState.currentPicker === team.id ? <Compass className="w-9 h-9 text-amber-300" /> : <Eye className="w-9 h-9 text-slate-300" />}
            title={
              playerState.currentPicker === team.id
                ? `Még ${playerState.currentPickerRemaining} területet választhattok!`
                : 'Másik csapat választ...'
            }
            desc={
              playerState.currentPicker === team.id
                ? 'Nézzétek a kivetítőt, és mondjátok be a kívánt szabad terület számát/nevét!'
                : `${teamMap[playerState.currentPicker]?.name || ''} éppen területet választ.`
            }
            accent={playerState.currentPicker === team.id ? team.fill : undefined}
          />
        )}

        {phase === 'BATTLE_SELECT' && (
          <StatusCard
            icon={battleState?.attackerId === team.id ? <Swords className="w-9 h-9 text-amber-300" /> : <Shield className="w-9 h-9 text-blue-300" />}
            title={
              battleState?.attackerId === team.id
                ? 'A ti körötök! Támadjatok!'
                : `${attacker?.name || ''} támadást választ`
            }
            desc={
              battleState?.attackerId === team.id
                ? 'Mondjátok be a Hostnak, melyik szomszédos ellenséges területet támadjátok!'
                : 'Készüljetek a védekezésre!'
            }
            accent={battleState?.attackerId === team.id ? team.fill : undefined}
          />
        )}

        {/* 4 VÁLASZLEHETŐSÉGES KÉRDÉS — CSAK A, B, C, D GOMBOK! */}
        {phase === 'BATTLE_MC_QUESTION' && question && (
          !question.eligible ? (
            <StatusCard
              icon={<Eye className="w-9 h-9 text-slate-300" />}
              title="Most mások harcolnak..."
              desc={`${attacker?.name || ''} vs ${defender?.name || ''}`}
            />
          ) : question.submitted ? (
            <div className="bg-emerald-500/20 border-2 border-emerald-400 rounded-3xl p-8 text-center flex flex-col items-center gap-3">
              <CheckCircle2 className="w-16 h-16 text-emerald-400" />
              <h2 className="text-2xl font-black text-emerald-200">Válasz elküldve!</h2>
              <div className="text-lg font-bold text-white">
                Tippelt betű: {ANSWER_BTNS[question.submittedValue]?.label}
              </div>
              <div className="text-xs font-mono text-slate-300">
                Idő: {(question.submittedTimeMs / 1000).toFixed(2).replace('.', ',')} mp
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider px-1">
                <span className="flex items-center gap-1.5 text-amber-300">
                  {battleState?.attackerId === team.id ? (
                    <>
                      <Swords className="w-4 h-4" /> Támadó vagy
                    </>
                  ) : (
                    <>
                      <Shield className="w-4 h-4" /> Védekezel
                    </>
                  )}
                </span>
                <span className={`font-mono text-lg ${remSec <= 5 ? 'text-red-400' : 'text-amber-300'}`}>
                  {remSec} mp
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 flex-1 min-h-[380px]">
                {ANSWER_BTNS.map((b) => (
                  <button
                    key={b.idx}
                    type="button"
                    onClick={() => handleSubmitAnswer(b.idx)}
                    className={`${b.bg} border-4 rounded-3xl flex items-center justify-center text-7xl font-black shadow-xl active:scale-95 transition cursor-pointer`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          )
        )}

        {/* TIPPELŐS KÉRDÉS (TERJESZKEDÉS VAGY DÖNTŐ) */}
        {(phase === 'EXPANSION_QUESTION' || phase === 'BATTLE_TIEBREAKER') && question && (
          !question.eligible ? (
            <StatusCard
              icon={<Eye className="w-9 h-9 text-slate-300" />}
              title="Most mások harcolnak..."
              desc={`Döntő tippelés: ${attacker?.name || ''} vs ${defender?.name || ''}`}
            />
          ) : question.submitted ? (
            <div className="bg-emerald-500/20 border-2 border-emerald-400 rounded-3xl p-8 text-center flex flex-col items-center gap-3">
              <Lock className="w-14 h-14 text-emerald-400" />
              <h2 className="text-2xl font-black text-emerald-200">Tipp rögzítve!</h2>
              <div className="text-4xl font-black text-white">
                {question.submittedValue} {question.unit}
              </div>
              <div className="text-xs font-mono text-slate-300">
                Idő: {(question.submittedTimeMs / 1000).toFixed(2).replace('.', ',')} mp
              </div>
            </div>
          ) : (
            <form
              className="bg-slate-900 border-2 border-amber-400/50 rounded-3xl p-5 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (guessInput.trim() !== '') handleSubmitAnswer(guessInput);
              }}
            >
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider">
                <span className="text-amber-300">
                  {phase === 'BATTLE_TIEBREAKER' ? '⚡ Döntő tippelés!' : '🎯 Tippelős kérdés'}
                </span>
                <span className={`font-mono text-lg ${remSec <= 5 ? 'text-red-400' : 'text-amber-300'}`}>
                  {remSec} mp
                </span>
              </div>

              <div className="text-center text-sm text-slate-300 font-semibold">
                Nézzétek a kérdést a kivetítőn!
              </div>

              <div className="relative">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={guessInput}
                  onChange={(e) => setGuessInput(e.target.value)}
                  placeholder="Írd be a számot..."
                  autoFocus
                  className="w-full bg-slate-950 border-2 border-slate-700 focus:border-amber-400 outline-none rounded-2xl px-4 py-5 text-4xl font-black text-center font-mono"
                />
                {question.unit && (
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                    {question.unit}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={guessInput.trim() === ''}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-amber-400 to-orange-500 disabled:opacity-40 text-slate-950 font-black text-xl py-4 rounded-2xl shadow-lg active:scale-95 transition cursor-pointer"
              >
                <Send className="w-5 h-5" />
                <span>Küldés</span>
              </button>
            </form>
          )
        )}

        {/* EREDMÉNY KÉPERNYŐK */}
        {['EXPANSION_RESULT', 'BATTLE_MC_RESULT', 'BATTLE_RESULT'].includes(phase) && lastResult && (
          <StatusCard
            icon={
              lastResult.needsTiebreaker
                ? <Zap className="w-9 h-9 text-amber-300" />
                : lastResult.winnerId === team.id ||
                  (lastResult.kind === 'expansion' && lastResult.pickQueue?.some((p) => p.teamId === team.id))
                ? <Trophy className="w-9 h-9 text-amber-300" />
                : <BarChart3 className="w-9 h-9 text-slate-300" />
            }
            title={
              lastResult.needsTiebreaker
                ? 'Döntő tippelés következik!'
                : lastResult.kind === 'expansion'
                ? 'Eredmény a kivetítőn!'
                : lastResult.winnerId === team.id
                ? 'Győztetek ebben a körben!'
                : 'Nézzétek a kivetítőt!'
            }
            desc={
              lastResult.correctAnswer !== undefined
                ? `Helyes válasz: ${lastResult.correctAnswer} ${lastResult.unit || ''}`
                : lastResult.correctIndex !== undefined
                ? `Helyes betű: ${ANSWER_BTNS[lastResult.correctIndex]?.label}`
                : 'Várakozás a Host „Tovább” gombjára.'
            }
            accent={team.fill}
          />
        )}

        {/* VÉGEREDMÉNY */}
        {phase === 'GAME_OVER' && rankings && (
          <div className="bg-slate-900 border-2 border-amber-400/60 rounded-3xl p-6 text-center flex flex-col items-center gap-3">
            <Trophy className="w-14 h-14 text-amber-400" />
            <h2 className="text-2xl font-black">Vége a játéknak!</h2>
            <div className="text-4xl font-black text-amber-300">
              {rankings.findIndex((r) => r.id === team.id) + 1}. hely
            </div>
            <div className="text-lg font-bold text-slate-300">
              {team.score} pont • {team.territoryCount} terület
            </div>
          </div>
        )}

        {isQuestionActive && !playerState.timer?.running && (
          <div className="text-center text-xs font-bold text-amber-300">⏸ Időzítő szüneteltetve</div>
        )}
      </main>
    </div>
  );
}

function StatusCard({ icon, title, desc, accent }) {
  return (
    <div
      className="bg-slate-900 border-2 rounded-3xl p-7 text-center flex flex-col items-center gap-3 animate-pop-in"
      style={{ borderColor: accent || '#1e293b' }}
    >
      <div className="w-16 h-16 rounded-2xl bg-slate-950/90 border border-slate-800 flex items-center justify-center">
        {icon}
      </div>
      <h2 className="text-2xl font-black text-white leading-tight">{title}</h2>
      <p className="text-sm text-slate-300 leading-relaxed">{desc}</p>
    </div>
  );
}
