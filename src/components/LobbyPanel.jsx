import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Rocket, Wifi, WifiOff, Link2, Swords, Globe, Pencil } from 'lucide-react';
import TeamSorter from './TeamSorter.jsx';

export default function LobbyPanel({
  state,
  onTogglePlayer,
  onShuffleTeams,
  onUpdateSettings,
  onStartGame,
  shuffling,
}) {
  const [baseUrl, setBaseUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [editingUrl, setEditingUrl] = useState(false);

  const isPublicHost =
    window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';

  useEffect(() => {
    let active = true;

    if (isPublicHost) {
      setBaseUrl(window.location.origin);
      return;
    }

    fetch('/api/network-info')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const port = window.location.port || data.port;
        const displayPort = String(port) === '80' || String(port) === '443' ? '' : `:${port}`;
        setBaseUrl(`http://${data.lanIp}${displayPort}`);
      })
      .catch(() => {
        if (active) setBaseUrl(window.location.origin);
      });

    return () => {
      active = false;
    };
  }, [isPublicHost]);

  const joinUrl = baseUrl
    ? `${baseUrl.replace(/\/+$/, '')}/?room=${state.code}`
    : '';

  useEffect(() => {
    if (!joinUrl) return;
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#020617', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [joinUrl]);

  const joinedCount = state.teams.filter((t) => t.joined).length;
  const rounds = state.settings?.battleRoundsPerTeam || 3;

  return (
    <div className="flex-1 min-h-0 grid grid-cols-12 gap-4 p-4">
      {/* Bal oldal: Véletlenszerű csapatbeosztás */}
      <div className="col-span-8 min-h-0">
        <TeamSorter
          activePlayerIds={state.activePlayerIds}
          teams={state.teams}
          onTogglePlayer={onTogglePlayer}
          onShuffle={onShuffleTeams}
          shuffling={shuffling}
        />
      </div>

      {/* Jobb oldal: Szobakód, QR, Telefon státuszok, Indítás */}
      <div className="col-span-4 flex flex-col gap-3 min-h-0">
        {/* QR + szobakód */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col items-center gap-2.5 shrink-0">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">
            Csatlakozás telefonról
          </div>
          <div className="text-4xl font-black tracking-[0.18em] text-white bg-slate-950 border border-amber-400/40 px-5 py-1.5 rounded-xl font-mono">
            {state.code}
          </div>
          {qrDataUrl && (
            <div className="bg-white p-2 rounded-2xl shadow-xl">
              <img src={qrDataUrl} alt="QR kód" className="w-40 h-40 block" />
            </div>
          )}
          <div className="w-full">
            {!editingUrl ? (
              <div className="flex items-center justify-between gap-2 bg-slate-950/90 border border-slate-800 rounded-xl px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="text-xs font-mono text-slate-200 truncate">
                    {baseUrl.replace(/^https?:\/\//, '')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUrl(true)}
                  className="flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-amber-300 shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Szerkeszt</span>
                </button>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Egyéni URL a QR-kódhoz:</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditingUrl(false)}
                    className="text-[11px] font-bold text-amber-400 cursor-pointer"
                  >
                    Kész
                  </button>
                </div>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://ifi-foglalo.onrender.com"
                  className="w-full bg-slate-950 border border-amber-400/60 outline-none rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono"
                />
              </div>
            )}
          </div>
        </div>

        {/* 3 telefon kapcsolat státusza */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2 shrink-0">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
            <span>Telefonok ({joinedCount}/3)</span>
            <span>Állapot</span>
          </div>
          {state.teams.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: t.fill }} />
                <span className="font-bold text-sm truncate">{t.name}</span>
              </div>
              {t.joined ? (
                t.connected ? (
                  <span className="flex items-center gap-1 text-xs font-bold text-emerald-400 shrink-0">
                    <Wifi className="w-3.5 h-3.5" /> Online
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-bold text-red-400 shrink-0">
                    <WifiOff className="w-3.5 h-3.5" /> Szakadt
                  </span>
                )
              ) : (
                <span className="text-xs text-slate-500 font-semibold shrink-0">Várakozás...</span>
              )}
            </div>
          ))}
        </div>

        {/* Harc körök + Indítás */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2.5 mt-auto shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <Swords className="w-4 h-4 text-amber-400" />
              Harc körök / csapat:
            </span>
            <div className="flex gap-1.5">
              {[3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onUpdateSettings({ battleRoundsPerTeam: n })}
                  className={`w-9 h-8 rounded-lg font-extrabold text-sm transition cursor-pointer ${
                    rounds === n
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onStartGame}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-base py-3 rounded-xl shadow-lg shadow-emerald-500/20 transition active:scale-[0.98] cursor-pointer"
          >
            <Rocket className="w-5 h-5" />
            <span>Játék indítása {joinedCount < 3 ? `(${joinedCount}/3 kész)` : ''}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
