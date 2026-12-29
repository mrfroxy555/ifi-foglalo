import { useMemo, useState } from 'react';
import { Layers, Compass } from 'lucide-react';
import {
  MAP_HEIGHT,
  MAP_IMAGE_URL,
  MAP_OUTLINE_PATH,
  MAP_REGIONS,
  MAP_VIEWBOX,
  MAP_WIDTH,
  REGION_BY_ID,
} from '../data/mapData.js';

const TEAM_PALETTES = {
  red: {
    tint: '#dc2626',
    wall: '#7f1d1d',
    wallDeep: '#450a0a',
    border: '#fca5a5',
    glow: 'rgba(239, 68, 68, 0.72)',
    pillAccent: '#ef4444',
    flag: '#f87171',
  },
  blue: {
    tint: '#2563eb',
    wall: '#1e3a8a',
    wallDeep: '#172554',
    border: '#93c5fd',
    glow: 'rgba(59, 130, 246, 0.72)',
    pillAccent: '#3b82f6',
    flag: '#60a5fa',
  },
  green: {
    tint: '#16a34a',
    wall: '#14532d',
    wallDeep: '#052e16',
    border: '#86efac',
    glow: 'rgba(34, 197, 94, 0.72)',
    pillAccent: '#22c55e',
    flag: '#4ade80',
  },
  neutral: {
    tint: '#1e293b',
    wall: '#1e293b',
    wallDeep: '#090e1a',
    border: 'rgba(226, 232, 240, 0.55)',
    glow: 'rgba(212, 162, 76, 0.45)',
    pillAccent: '#94a3b8',
    flag: '#cbd5e1',
  },
};

function IsometricFortress({ x, y, palette, hp }) {
  return (
    <g transform={`translate(${x}, ${y})`} className="pointer-events-none">
      {/* Talaj árnyék */}
      <ellipse cx="0" cy="14" rx="26" ry="9" fill="rgba(2, 6, 23, 0.65)" />
      {/* Bal megvilágított várfal (izometrikus 3D) */}
      <polygon
        points="-18,10 -18,-12 0,-4 0,18"
        fill="#e2e8f0"
        stroke="#0f172a"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Jobb árnyékos várfal */}
      <polygon
        points="0,18 0,-4 18,-12 18,10"
        fill="#94a3b8"
        stroke="#0f172a"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Tető sík */}
      <polygon
        points="0,-20 18,-12 0,-4 -18,-12"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Középső bástyatorony */}
      <polygon
        points="-8,-10 -8,-28 0,-24 0,-6"
        fill="#f1f5f9"
        stroke="#0f172a"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <polygon
        points="0,-6 0,-24 8,-28 8,-10"
        fill="#cbd5e1"
        stroke="#0f172a"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <polygon
        points="0,-32 8,-28 0,-24 -8,-28"
        fill="#fef08a"
        stroke="#78350f"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Kapu */}
      <path d="M -11,13 L -11,3 Q -8,0 -5,4 L -5,15 Z" fill="#1e293b" />
      {/* Csapatzászló */}
      <line x1="0" y1="-30" x2="0" y2="-50" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M 0,-50 L 18,-45 L 13,-40 L 18,-36 L 0,-38 Z"
        fill={palette.flag}
        stroke="#0f172a"
        strokeWidth="1"
      />
      {/* 3 bázis-élet pajzskristály */}
      <g transform="translate(0, 27)">
        <rect x="-25" y="-6" width="50" height="12" rx="6" fill="rgba(2, 6, 23, 0.85)" stroke="rgba(251, 191, 36, 0.55)" strokeWidth="1" />
        {[0, 1, 2].map((i) => (
          <polygon
            key={i}
            points={`${(i - 1) * 14},-4 ${(i - 1) * 14 + 4},0 ${(i - 1) * 14},4 ${(i - 1) * 14 - 4},0`}
            fill={i < hp ? '#fbbf24' : '#334155'}
            stroke={i < hp ? '#fef08a' : '#475569'}
            strokeWidth="0.9"
          />
        ))}
      </g>
    </g>
  );
}

export default function InteractiveMap({
  regions = [],
  teams = [],
  phase,
  validTargets = [],
  targetRegionId = null,
  attackerId = null,
  onRegionClick,
  interactive = true,
}) {
  const [is3D, setIs3D] = useState(true);
  const [hoveredId, setHoveredId] = useState(null);

  const regionStateMap = useMemo(() => {
    const map = {};
    for (const r of regions) map[r.id] = r;
    return map;
  }, [regions]);

  const isPickPhase = phase === 'BASE_SELECT' || phase === 'EXPANSION_PICK';
  const isBattleSelect = phase === 'BATTLE_SELECT';

  function canClick(regionState) {
    if (!interactive || !onRegionClick) return false;
    if (isPickPhase) return !regionState.owner;
    if (isBattleSelect) return validTargets.includes(regionState.id);
    return false;
  }

  // Támadási ív (a támadó legközelebbi szomszédos területéről a célpontra)
  const attackArc = useMemo(() => {
    if (!targetRegionId || !attackerId) return null;
    const targetGeo = REGION_BY_ID[targetRegionId];
    if (!targetGeo) return null;
    const sourceCandidates = targetGeo.neighbors
      .filter((nId) => regionStateMap[nId]?.owner === attackerId)
      .map((nId) => REGION_BY_ID[nId])
      .filter(Boolean);
    const srcGeo = sourceCandidates[0];
    if (!srcGeo) return null;

    const sx = srcGeo.labelX;
    const sy = srcGeo.labelY;
    const tx = targetGeo.labelX;
    const ty = targetGeo.labelY;
    const mx = (sx + tx) / 2;
    const my = Math.min(sy, ty) - 78;
    return {
      path: `M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`,
      sx,
      sy,
      tx,
      ty,
      color: TEAM_PALETTES[attackerId]?.flag || '#fbbf24',
    };
  }, [targetRegionId, attackerId, regionStateMap]);

  return (
    <div className="relative w-full h-full flex items-center justify-center select-none overflow-hidden">
      {/* Háttér atmoszféra és finom térképrács */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(212,162,76,0.10)_0%,rgba(6,10,20,0.92)_72%)]" />

      {/* 3D / 2D nézet kapcsoló */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
        <div className="hidden xl:flex items-center gap-1.5 bg-slate-950/80 border border-amber-400/25 rounded-xl px-3 py-1.5 text-[11px] font-bold tracking-wider uppercase text-amber-200/80 backdrop-blur">
          <Compass className="w-3.5 h-3.5 text-amber-400" />
          <span>Papos — Jármi</span>
        </div>
        <button
          type="button"
          onClick={() => setIs3D((v) => !v)}
          className="flex items-center gap-1.5 bg-slate-950/85 hover:bg-slate-900 border border-slate-700 hover:border-amber-400/60 text-slate-200 text-xs font-extrabold px-3 py-1.5 rounded-xl shadow-lg backdrop-blur transition cursor-pointer"
          title="3D térbeli / 2D felülnézet váltása"
        >
          <Layers className="w-3.5 h-3.5 text-amber-400" />
          <span>{is3D ? '3D Nézet' : '2D Nézet'}</span>
        </button>
      </div>

      {/* 3D perspektíva színpad */}
      <div className={`map-stage-3d w-full h-full flex items-center justify-center ${is3D ? 'p-3' : 'p-2'}`}>
        <div
          className={`map-board-3d relative w-full h-full max-w-[1060px] max-h-full rounded-[24px] overflow-hidden border border-amber-400/30 ${
            is3D ? 'is-tilted' : 'is-flat'
          }`}
        >
          <svg
            viewBox={MAP_VIEWBOX}
            className="w-full h-full block"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              {/* Területek vágómaszkjai a valós műholdképhez */}
              {MAP_REGIONS.map((geo) => (
                <clipPath key={`clip-${geo.id}`} id={`clip-region-${geo.id}`}>
                  <path d={geo.svgPath} />
                </clipPath>
              ))}

              {/* Külső vidék sötétítő fordított maszk (a 10 terület világosan kiemelkedik!) */}
              <mask id="outsideMask">
                <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="white" />
                <path d={MAP_OUTLINE_PATH} fill="black" />
              </mask>

              {/* Térbeli napsugár / fényesítés gradiens a domborzathoz */}
              <linearGradient id="topSheen" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(255, 255, 255, 0.24)" />
                <stop offset="45%" stopColor="rgba(255, 255, 255, 0.03)" />
                <stop offset="100%" stopColor="rgba(2, 6, 23, 0.34)" />
              </linearGradient>

              {/* Szélső vignette */}
              <radialGradient id="boardVignette" cx="50%" cy="50%" r="65%">
                <stop offset="55%" stopColor="rgba(2, 6, 23, 0)" />
                <stop offset="100%" stopColor="rgba(2, 6, 23, 0.72)" />
              </radialGradient>

              {/* Vetett árnyék szűrő */}
              <filter id="territoryShadow" x="-15%" y="-15%" width="130%" height="145%">
                <feDropShadow dx="0" dy="10" stdDeviation="6" floodColor="#020617" floodOpacity="0.72" />
              </filter>

              <filter id="liftedShadow" x="-20%" y="-20%" width="140%" height="160%">
                <feDropShadow dx="0" dy="18" stdDeviation="10" floodColor="#020617" floodOpacity="0.88" />
              </filter>

              {/* Nyílhegy a támadási ívhez */}
              <marker id="attackArrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#fde047" />
              </marker>
            </defs>

            {/* 1. RÉTEG: Valós HD Jármi–Papos műholdfelvétel */}
            <image
              href={MAP_IMAGE_URL}
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              preserveAspectRatio="xMidYMid slice"
            />

            {/* Környező vidék finom sötétítése, hogy a 10 játszható régió térben kiemelkedjen */}
            <rect
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              fill="rgba(5, 10, 22, 0.58)"
              mask="url(#outsideMask)"
            />

            {/* 2. RÉTEG: Az egész Jármi–Papos régiócsoport 3D talapzat-árnyéka */}
            <path
              d={MAP_OUTLINE_PATH}
              transform="translate(0, 16)"
              fill="rgba(2, 6, 23, 0.78)"
              filter="url(#territoryShadow)"
            />

            {/* 3. RÉTEG: 3D extrudált oldalfalak minden régió alatt */}
            {MAP_REGIONS.map((geo) => {
              const state = regionStateMap[geo.id] || {};
              const palette = TEAM_PALETTES[state.owner] || TEAM_PALETTES.neutral;
              const isTarget = targetRegionId === geo.id;
              const isHovered = hoveredId === geo.id && canClick(state);
              const wallDepth = isTarget ? 16 : isHovered ? 14 : state.owner ? 10 : 7;

              return (
                <g key={`wall-${geo.id}`} className="pointer-events-none">
                  <path
                    d={geo.svgPath}
                    transform={`translate(0, ${wallDepth})`}
                    fill={palette.wallDeep}
                    stroke="#020617"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d={geo.svgPath}
                    transform={`translate(0, ${Math.round(wallDepth * 0.55)})`}
                    fill={palette.wall}
                    stroke={palette.wallDeep}
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </g>
              );
            })}

            {/* 4. RÉTEG: Játszható régiók felső 3D domborzati felülete (valós műhold + színezés + kiemelkedés) */}
            {MAP_REGIONS.map((geo) => {
              const state = regionStateMap[geo.id] || {
                id: geo.id,
                number: geo.number,
                name: geo.name,
                owner: null,
                isBase: false,
                baseHp: 0,
                points: 0,
              };
              const palette = TEAM_PALETTES[state.owner] || TEAM_PALETTES.neutral;
              const clickable = canClick(state);
              const isTarget = targetRegionId === geo.id;
              const isHovered = hoveredId === geo.id && clickable;
              const liftY = isTarget ? -9 : isHovered ? -7 : state.owner ? -3 : 0;

              let borderStroke = state.owner ? palette.border : 'rgba(226, 232, 240, 0.58)';
              let borderWidth = state.owner ? 2.6 : 1.8;
              let pulseCls = '';

              if (isTarget) {
                borderStroke = '#fde047';
                borderWidth = 4.5;
                pulseCls = 'region-selectable-attack';
              } else if (clickable && isBattleSelect) {
                borderStroke = '#fde047';
                borderWidth = 3.5;
                pulseCls = 'region-selectable-attack';
              } else if (clickable && isPickPhase) {
                borderStroke = '#fbbf24';
                borderWidth = 3.2;
                pulseCls = 'region-selectable-pick';
              }

              return (
                <g
                  key={geo.id}
                  transform={`translate(0, ${liftY})`}
                  style={{ transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                  className={clickable ? 'cursor-pointer' : ''}
                  filter={isTarget || isHovered ? 'url(#liftedShadow)' : undefined}
                  onMouseEnter={() => setHoveredId(geo.id)}
                  onMouseLeave={() => setHoveredId((cur) => (cur === geo.id ? null : cur))}
                  onClick={() => clickable && onRegionClick(state.id)}
                >
                  {/* Valós műholdtextúra a kiemelkedett területen belül is! */}
                  <g clipPath={`url(#clip-region-${geo.id})`}>
                    <image
                      href={MAP_IMAGE_URL}
                      x="0"
                      y="0"
                      width={MAP_WIDTH}
                      height={MAP_HEIGHT}
                      preserveAspectRatio="xMidYMid slice"
                    />
                    {/* Csapat színréteg áttetszően, hogy az utcák és házak látszódjanak */}
                    <path
                      d={geo.svgPath}
                      fill={palette.tint}
                      fillOpacity={state.owner ? (isHovered ? 0.54 : 0.44) : isHovered ? 0.36 : 0.22}
                      className="map-region-path"
                    />
                    {/* Domborzati fény-árnyék csillogás */}
                    <path d={geo.svgPath} fill="url(#topSheen)" />
                  </g>

                  {/* Külső sötét határvonal a tiszta elválasztáshoz */}
                  <path
                    d={geo.svgPath}
                    fill="none"
                    stroke="rgba(2, 6, 23, 0.85)"
                    strokeWidth={borderWidth + 2.4}
                    strokeLinejoin="round"
                  />
                  {/* Fényes csapat / kijelölés szegély */}
                  <path
                    d={geo.svgPath}
                    fill="none"
                    stroke={borderStroke}
                    strokeWidth={borderWidth}
                    strokeLinejoin="round"
                    className={pulseCls}
                  />
                </g>
              );
            })}

            {/* 5. RÉTEG: 3D izometrikus báziserődök és taktikai felirat-kártyák */}
            {MAP_REGIONS.map((geo) => {
              const state = regionStateMap[geo.id] || {
                id: geo.id,
                number: geo.number,
                name: geo.name,
                owner: null,
                isBase: false,
                baseHp: 0,
                points: 0,
              };
              const palette = TEAM_PALETTES[state.owner] || TEAM_PALETTES.neutral;
              const clickable = canClick(state);
              const isTarget = targetRegionId === geo.id;
              const isHovered = hoveredId === geo.id && clickable;
              const liftY = isTarget ? -9 : isHovered ? -7 : state.owner ? -3 : 0;

              const pillW = Math.max(122, Math.min(182, state.name.length * 7.6 + 44));
              const pillH = state.owner && !state.isBase ? 38 : 28;
              const pillY = state.isBase ? geo.labelY + 26 : geo.labelY - pillH / 2;

              return (
                <g
                  key={`label-${geo.id}`}
                  transform={`translate(0, ${liftY})`}
                  style={{ transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                  className="pointer-events-none"
                >
                  {/* 3D Erőd ha bázis */}
                  {state.isBase && (
                    <IsometricFortress
                      x={geo.labelX}
                      y={geo.labelY - 12}
                      palette={palette}
                      hp={state.baseHp}
                    />
                  )}

                  {/* Letisztult térképészeti névtábla */}
                  <g transform={`translate(${geo.labelX - pillW / 2}, ${pillY})`}>
                    <rect
                      x="0"
                      y="0"
                      width={pillW}
                      height={pillH}
                      rx="9"
                      fill="rgba(6, 11, 23, 0.86)"
                      stroke={isTarget ? '#fde047' : state.owner ? palette.border : 'rgba(212, 162, 76, 0.45)'}
                      strokeWidth={isTarget ? '2' : '1.2'}
                    />
                    {/* Bal oldali színsáv */}
                    <rect
                      x="0"
                      y="0"
                      width="26"
                      height={pillH}
                      rx="8"
                      fill={palette.pillAccent}
                      fillOpacity="0.92"
                    />
                    <rect
                      x="18"
                      y="0"
                      width="8"
                      height={pillH}
                      fill={palette.pillAccent}
                      fillOpacity="0.92"
                    />
                    {/* Sorszám */}
                    <text
                      x="13"
                      y={pillH / 2 + 5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="13.5"
                      fontWeight="900"
                    >
                      {state.number}
                    </text>
                    {/* Régió neve */}
                    <text
                      x="34"
                      y={state.owner && !state.isBase ? 16 : 19}
                      fill="#f8fafc"
                      fontSize="12.5"
                      fontWeight="800"
                    >
                      {state.name}
                    </text>
                    {/* Pontszám sor */}
                    {state.owner && !state.isBase && (
                      <text
                        x="34"
                        y="31"
                        fill="#fbbf24"
                        fontSize="10.5"
                        fontWeight="800"
                        letterSpacing="0.5"
                      >
                        {state.points} PONT
                      </text>
                    )}
                  </g>
                </g>
              );
            })}

            {/* 6. RÉTEG: Ívelt 3D támadási röppálya aktív csata közben */}
            {attackArc && (
              <g className="pointer-events-none">
                <path
                  d={attackArc.path}
                  fill="none"
                  stroke="rgba(2, 6, 23, 0.75)"
                  strokeWidth="9"
                  strokeLinecap="round"
                />
                <path
                  d={attackArc.path}
                  fill="none"
                  stroke={attackArc.color}
                  strokeWidth="4.5"
                  strokeDasharray="12 8"
                  strokeLinecap="round"
                  markerEnd="url(#attackArrow)"
                  className="attack-arc-dash"
                />
                <circle cx={attackArc.sx} cy={attackArc.sy} r="7" fill={attackArc.color} stroke="#ffffff" strokeWidth="2.5" />
                <circle cx={attackArc.tx} cy={attackArc.ty} r="13" fill="none" stroke="#fde047" strokeWidth="3" className="region-selectable-attack" />
              </g>
            )}

            {/* Finom külső vignette */}
            <rect
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              fill="url(#boardVignette)"
              className="pointer-events-none"
            />

            {/* Fő település-feliratok: Papos (észak) és Jármi (dél) */}
            <g className="pointer-events-none">
              <text
                x="468"
                y="62"
                textAnchor="middle"
                fill="#f3efe6"
                fontSize="42"
                fontWeight="800"
                letterSpacing="2"
                style={{
                  fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                  paintOrder: 'stroke',
                  stroke: 'rgba(10, 12, 16, 0.88)',
                  strokeWidth: '8px',
                  strokeLinejoin: 'round',
                  filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.75))',
                }}
              >
                Papos
              </text>
              <text
                x="568"
                y="766"
                textAnchor="middle"
                fill="#f3efe6"
                fontSize="42"
                fontWeight="800"
                letterSpacing="2"
                style={{
                  fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                  paintOrder: 'stroke',
                  stroke: 'rgba(10, 12, 16, 0.88)',
                  strokeWidth: '8px',
                  strokeLinejoin: 'round',
                  filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.75))',
                }}
              >
                Jármi
              </text>
            </g>

            {/* Diszkrét térképészeti iránytű a bal felső sarokban */}
            <g transform="translate(64, 68)" className="pointer-events-none" opacity="0.82">
              <circle cx="0" cy="0" r="28" fill="rgba(6, 11, 23, 0.72)" stroke="rgba(212, 162, 76, 0.55)" strokeWidth="1.4" />
              <polygon points="0,-20 5,0 0,-5 -5,0" fill="#fbbf24" />
              <polygon points="0,20 5,0 0,5 -5,0" fill="#94a3b8" />
              <text x="0" y="-33" textAnchor="middle" fill="#fbbf24" fontSize="12" fontWeight="900" letterSpacing="1">
                É
              </text>
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
