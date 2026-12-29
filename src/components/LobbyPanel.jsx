import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowRight, Globe, Pencil, Check, Wifi, WifiOff } from 'lucide-react';
import TeamSorter from './TeamSorter.jsx';
import { MAP_IMAGE_URL } from '../data/mapData.js';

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

  const joinUrl = baseUrl ? `${baseUrl.replace(/\/+$/, '')}/?room=${state.code}` : '';

  useEffect(() => {
    if (!joinUrl) return;
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#0e1014', light: '#f8f6f0' },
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
  const hasDrawn = state.teams.some((t) => t.members.length > 0);
  const rounds = state.settings?.battleRoundsPerTeam || 3;

  return (
    <div className="relative flex-1 min-h-0 flex overflow-hidden">
      {/* Finom, elmosott Jármi–Papos műholdkép háttér, hogy a lobbi is a térkép világában éljen */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.14] scale-105 blur-[3px]"
        style={{ backgroundImage: `url(${MAP_IMAGE_URL})` }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0e1014]/92 via-[#0e1014]/82 to-[#0e1014]/95" />

      <div className="relative z-10 flex-1 min-h-0 grid grid-cols-12 gap-6 px-7 py-5">
        {/* Bal oldal (8 col): Csapatbeosztás / Játékosok */}
        <div className="col-span-8 min-h-0">
          <TeamSorter
            activePlayerIds={state.activePlayerIds}
            teams={state.teams}
            onTogglePlayer={onTogglePlayer}
            onShuffle={onShuffleTeams}
            shuffling={shuffling}
          />
        </div>

        {/* Jobb oldal (4 col): Egyetlen letisztult, tagolt vezérlőoszlop */}
        <aside className="col-span-4 min-h-0 bg-[#15181f]/95 border border-white/10 rounded-2xl flex flex-col overflow-hidden">
          {/* 1. Csatlakozás — QR + Szobakód */}
          <div className="p-5 flex flex-col items-center text-center border-b border-white/10">
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#c9a259]">
              Csatlakozás telefonnal
            </span>

            <div className="mt-3 mb-3 flex items-center gap-4">
              {qrDataUrl && (
                <div className="bg-[#f8f6f0] p-2 rounded-xl shadow-lg shrink-0">
                  <img src={qrDataUrl} alt="QR kód" className="w-36 h-36 block" />
                </div>
              )}
              <div className="text-left">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#98938a]">
                  Szobakód
                </div>
                <div className="font-mono text-4xl font-extrabold tracking-[0.12em] text-[#f3efe6] leading-tight mt-0.5">
                  {state.code}
                </div>
                <div className="text-xs text-[#98938a] mt-2 leading-snug">
                  Olvasd be a QR-t vagy írd be a kódot a böngészőben.
                </div>
              </div>
            </div>

            {/* Kompakt domain sor + szerkesztés */}
            <div className="w-full mt-1">
              {!editingUrl ? (
                <div className="flex items-center justify-between gap-2 bg-[#0e1014]/80 border border-white/10 rounded-lg px-3 py-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Globe className="w-3.5 h-3.5 text-[#c9a259] shrink-0" />
                    <span className="text-xs font-mono text-[#f3efe6]/80 truncate">
                      {baseUrl.replace(/^https?:\/\//, '')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingUrl(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#98938a] hover:text-[#f3efe6] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Átír</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="https://ifi-foglalo.onrender.com"
                    className="flex-1 bg-[#0e1014] border border-[#c9a259]/60 outline-none rounded-lg px-2.5 py-1.5 text-xs text-[#f3efe6] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingUrl(false)}
                    className="p-1.5 rounded-lg bg-[#c9a259] text-[#0e1014] cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 2. Telefonok állapota (kompakt, csak ha még nincs sorsolva, vagy összefoglalóként) */}
          <div className="px-5 py-4 border-b border-white/10 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-[#98938a]">
                Csatlakozott telefonok
              </span>
              <span className="font-mono font-bold text-[#f3efe6]">{joinedCount} / 3</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {state.teams.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-white/[0.025]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.fill }} />
                    <span className="text-sm font-bold text-[#f3efe6] truncate">{t.name}</span>
                  </div>
                  {t.joined ? (
                    t.connected ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <Wifi className="w-3.5 h-3.5" /> Kész
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
                        <WifiOff className="w-3.5 h-3.5" /> Szakadt
                      </span>
                    )
                  ) : (
                    <span className="text-xs text-[#98938a]">Várakozik</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 3. Beállítás + Indítás */}
          <div className="p-5 mt-auto flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#98938a]">
                Harc körök / csapat
              </span>
              <div className="inline-flex bg-[#0e1014] p-1 rounded-lg border border-white/10">
                {[3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onUpdateSettings({ battleRoundsPerTeam: n })}
                    className={`w-9 h-7 rounded-md font-mono font-bold text-sm transition cursor-pointer ${
                      rounds === n
                        ? 'bg-[#c9a259] text-[#0e1014]'
                        : 'text-[#98938a] hover:text-[#f3efe6]'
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
              className="w-full flex items-center justify-center gap-2.5 bg-[#f3efe6] hover:bg-white text-[#0e1014] font-display font-extrabold text-lg py-3.5 rounded-xl transition active:scale-[0.98] cursor-pointer"
            >
              <span>Játék indítása</span>
              <ArrowRight className="w-5 h-5" />
            </button>

            {!hasDrawn && (
              <div className="text-center text-[11px] text-[#98938a] -mt-2">
                Ha nem sorsolsz előre, indításkor automatikusan kiosztja a csapatokat.
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
