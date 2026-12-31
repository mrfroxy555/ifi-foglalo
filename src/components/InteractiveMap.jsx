import { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Compass, ZoomIn, ZoomOut, RotateCcw, Maximize2, Minimize2, Eye } from 'lucide-react';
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
    tint: '#d14343',
    wall: '#7f1d1d',
    wallDeep: '#450a0a',
    border: '#fca5a5',
    pillAccent: '#d14343',
    flag: '#f87171',
  },
  blue: {
    tint: '#2d68c4',
    wall: '#1e3a8a',
    wallDeep: '#172554',
    border: '#93c5fd',
    pillAccent: '#3474d4',
    flag: '#60a5fa',
  },
  green: {
    tint: '#238a54',
    wall: '#14532d',
    wallDeep: '#052e16',
    border: '#86efac',
    pillAccent: '#2b945d',
    flag: '#4ade80',
  },
  neutral: {
    tint: '#1e293b',
    wall: '#1c202a',
    wallDeep: '#090b10',
    border: 'rgba(243, 239, 230, 0.45)',
    pillAccent: '#64748b',
    flag: '#cbd5e1',
  },
};

function IsometricFortress({ x, y, palette, hp }) {
  return (
    <g transform={`translate(${x}, ${y})`} className="pointer-events-none">
      <ellipse cx="0" cy="14" rx="26" ry="9" fill="rgba(2, 6, 23, 0.65)" />
      <polygon points="-18,10 -18,-12 0,-4 0,18" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
      <polygon points="0,18 0,-4 18,-12 18,10" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
      <polygon points="0,-20 18,-12 0,-4 -18,-12" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
      <polygon points="-8,-10 -8,-28 0,-24 0,-6" fill="#f1f5f9" stroke="#0f172a" strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points="0,-6 0,-24 8,-28 8,-10" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points="0,-32 8,-28 0,-24 -8,-28" fill="#fef08a" stroke="#78350f" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M -11,13 L -11,3 Q -8,0 -5,4 L -5,15 Z" fill="#1e293b" />
      <line x1="0" y1="-30" x2="0" y2="-50" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M 0,-50 L 18,-45 L 13,-40 L 18,-36 L 0,-38 Z"
        fill={palette.flag}
        stroke="#0f172a"
        strokeWidth="1"
        className="fortress-flag"
      />
      <g transform="translate(0, 27)">
        <rect x="-25" y="-6" width="50" height="12" rx="6" fill="rgba(10, 12, 16, 0.88)" stroke="rgba(201, 162, 89, 0.6)" strokeWidth="1" />
        {[0, 1, 2].map((i) => (
          <polygon
            key={i}
            points={`${(i - 1) * 14},-4 ${(i - 1) * 14 + 4},0 ${(i - 1) * 14},4 ${(i - 1) * 14 - 4},0`}
            fill={i < hp ? '#e2be76' : '#334155'}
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
  lastEvent = null,
  onRegionClick,
  interactive = true,
  mobileMode = false,
  highlightValidForViewer = false,
  onExpandToggle = null,
  isExpanded = false,
}) {
  const [is3D, setIs3D] = useState(!mobileMode);
  const [hoveredId, setHoveredId] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [ripple, setRipple] = useState(null);

  const stageRef = useRef(null);
  const boardRef = useRef(null);
  const dragStartRef = useRef(null);
  const pinchStartRef = useRef(null);
  const lastRippleSeqRef = useRef(0);

  const regionStateMap = useMemo(() => {
    const map = {};
    for (const r of regions) map[r.id] = r;
    return map;
  }, [regions]);

  const teamMap = useMemo(() => {
    const map = {};
    for (const t of teams) map[t.id] = t;
    return map;
  }, [teams]);

  // Foglalás / bázis-elhelyezés hullám-effekt
  useEffect(() => {
    if (!lastEvent || lastEvent.seq <= lastRippleSeqRef.current) return;
    if (lastEvent.type === 'capture' && lastEvent.regionId) {
      lastRippleSeqRef.current = lastEvent.seq;
      const geo = REGION_BY_ID[lastEvent.regionId];
      if (geo) {
        const pal = TEAM_PALETTES[lastEvent.teamId] || TEAM_PALETTES.neutral;
        setRipple({ seq: lastEvent.seq, x: geo.labelX, y: geo.labelY, color: pal.border });
        const t = setTimeout(() => {
          setRipple((curr) => (curr && curr.seq === lastEvent.seq ? null : curr));
        }, 1050);
        return () => clearTimeout(t);
      }
    }
  }, [lastEvent]);

  const isPickPhase = phase === 'BASE_SELECT' || phase === 'EXPANSION_PICK';
  const isBattleSelect = phase === 'BATTLE_SELECT';

  function isValidOption(regionState) {
    if (isPickPhase) return !regionState.owner;
    if (isBattleSelect) return validTargets.includes(regionState.id);
    return false;
  }

  function canClick(regionState) {
    if (!interactive || !onRegionClick) return false;
    return isValidOption(regionState);
  }

  function shouldHighlight(regionState) {
    if (!interactive && !highlightValidForViewer) return false;
    return isValidOption(regionState);
  }

  // Aktív támadási ív VAGY élő előnézeti ív rámutatáskor / mobilon megérintéskor BATTLE_SELECT fázisban!
  const previewTargetId = targetRegionId || (isBattleSelect && hoveredId && validTargets.includes(hoveredId) ? hoveredId : null);

  const attackArc = useMemo(() => {
    if (!previewTargetId || !attackerId) return null;
    const targetGeo = REGION_BY_ID[previewTargetId];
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
      color: TEAM_PALETTES[attackerId]?.flag || '#e2be76',
      isPreview: !targetRegionId,
    };
  }, [previewTargetId, attackerId, regionStateMap, targetRegionId]);

  // 3D egér-követő finom perspektíva dőlés + zoom húzás
  function handleStageMouseMove(e) {
    if (dragging && dragStartRef.current && zoom > 1) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const maxPan = (zoom - 1) * 320;
      setPan({
        x: Math.max(-maxPan, Math.min(maxPan, dragStartRef.current.px + dx)),
        y: Math.max(-maxPan, Math.min(maxPan, dragStartRef.current.py + dy)),
      });
      return;
    }
    if (!is3D || mobileMode || !stageRef.current || !boardRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    boardRef.current.style.setProperty('--tilt-y', `${(nx * 6).toFixed(2)}deg`);
    boardRef.current.style.setProperty('--tilt-x', `${(-ny * 4.5).toFixed(2)}deg`);
  }

  function handleStageMouseLeave() {
    setDragging(false);
    if (!mobileMode) setHoveredId(null);
    if (boardRef.current) {
      boardRef.current.style.setProperty('--tilt-y', '0deg');
      boardRef.current.style.setProperty('--tilt-x', '0deg');
    }
  }

  function handleTouchStart(e) {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { dist: Math.hypot(dx, dy), zoom };
      setDragging(false);
    } else if (e.touches.length === 1 && zoom > 1) {
      setDragging(true);
      dragStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        px: pan.x,
        py: pan.y,
      };
    }
  }

  function handleTouchMove(e) {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const ratio = Math.hypot(dx, dy) / Math.max(1, pinchStartRef.current.dist);
      const next = Math.max(1, Math.min(2.4, Math.round(pinchStartRef.current.zoom * ratio * 100) / 100));
      setZoom(next);
      if (next === 1) setPan({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && dragging && dragStartRef.current && zoom > 1) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      const maxPan = (zoom - 1) * 260;
      setPan({
        x: Math.max(-maxPan, Math.min(maxPan, dragStartRef.current.px + dx)),
        y: Math.max(-maxPan, Math.min(maxPan, dragStartRef.current.py + dy)),
      });
    }
  }

  function handleTouchEnd() {
    setDragging(false);
    pinchStartRef.current = null;
  }

  function handleWheel(e) {
    if (mobileMode) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.16 : -0.16;
    setZoom((z) => {
      const next = Math.max(1, Math.min(1.85, Math.round((z + delta) * 100) / 100));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }

  function adjustZoom(delta) {
    setZoom((z) => {
      const maxZ = mobileMode ? 2.4 : 1.85;
      const next = Math.max(1, Math.min(maxZ, Math.round((z + delta) * 100) / 100));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }

  function resetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  const hoveredState = hoveredId ? regionStateMap[hoveredId] : null;
  const hoveredOwner = hoveredState?.owner ? teamMap[hoveredState.owner] : null;

  return (
    <div
      ref={stageRef}
      onMouseMove={handleStageMouseMove}
      onMouseLeave={handleStageMouseLeave}
      onMouseDown={(e) => {
        if (zoom > 1 && e.button === 0) {
          setDragging(true);
          dragStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
        }
      }}
      onMouseUp={() => setDragging(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheel}
      style={{ touchAction: zoom > 1 ? 'none' : 'pan-y' }}
      className={`relative w-full h-full flex items-center justify-center select-none overflow-hidden ${
        zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''
      }`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(201,162,89,0.08)_0%,rgba(11,13,17,0.94)_74%)]" />

      {/* Mobil read-only apró ikon jelző bal felül */}
      {mobileMode && !interactive && (
        <div
          title="Csak megtekintés"
          className="absolute top-2 left-2 z-20 w-7 h-7 flex items-center justify-center bg-[#12141a]/85 border border-white/10 rounded-lg text-[#c9a259] backdrop-blur pointer-events-none"
        >
          <Eye className="w-3.5 h-3.5" />
        </div>
      )}

      {/* Felső interaktív vezérlősáv: Zoom + 3D/2D nézet + opcionális nagyítás */}
      <div className={`absolute ${mobileMode ? 'top-2 right-2' : 'top-3 right-3'} z-20 flex items-center gap-1.5`}>
        {!mobileMode && (
          <div className="hidden xl:flex items-center gap-1.5 bg-[#12141a]/90 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] font-bold tracking-wider uppercase text-[#c9a259] backdrop-blur">
            <Compass className="w-3.5 h-3.5" />
            <span>Papos — Jármi</span>
          </div>
        )}
        <div className="flex items-center bg-[#12141a]/90 border border-white/10 rounded-lg overflow-hidden backdrop-blur">
          <button
            type="button"
            onClick={() => adjustZoom(0.25)}
            className="p-1.5 text-[#f3efe6]/80 hover:text-white hover:bg-white/10 cursor-pointer"
            title="Nagyítás"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(-0.25)}
            className="p-1.5 text-[#f3efe6]/80 hover:text-white hover:bg-white/10 cursor-pointer border-l border-white/10"
            title="Kicsinyítés"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={resetView}
              className="p-1.5 text-[#c9a259] hover:bg-white/10 cursor-pointer border-l border-white/10"
              title="Alapnézet"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {!mobileMode && (
          <button
            type="button"
            onClick={() => setIs3D((v) => !v)}
            className="flex items-center gap-1.5 bg-[#12141a]/90 hover:bg-[#1c202a] border border-white/15 hover:border-[#c9a259]/60 text-[#f3efe6] text-xs font-bold px-3 py-1.5 rounded-lg shadow-lg backdrop-blur transition cursor-pointer"
            title="3D térbeli / 2D felülnézet váltása"
          >
            <Layers className="w-3.5 h-3.5 text-[#c9a259]" />
            <span>{is3D ? '3D Nézet' : '2D Nézet'}</span>
          </button>
        )}
        {onExpandToggle && (
          <button
            type="button"
            onClick={onExpandToggle}
            className="flex items-center gap-1 bg-[#12141a]/90 hover:bg-[#1c202a] border border-white/15 text-[#f3efe6] text-[11px] font-bold px-2 py-1.5 rounded-lg shadow-lg backdrop-blur cursor-pointer"
            title={isExpanded ? 'Bezárás' : 'Teljes képernyős térkép'}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5 text-[#c9a259]" /> : <Maximize2 className="w-3.5 h-3.5 text-[#c9a259]" />}
          </button>
        )}
      </div>

      {/* Hover / Tap infó chip a bal alsó sarokban */}
      {hoveredState && (
        <div
          onClick={() => mobileMode && setHoveredId(null)}
          className={`${mobileMode ? 'cursor-pointer bottom-2 left-2 right-2' : 'pointer-events-none bottom-3 left-3'} absolute z-20 bg-[#12141a]/92 border border-white/15 rounded-xl px-3 py-2 shadow-2xl backdrop-blur flex items-center gap-2.5 animate-pop-in`}
        >
          <span
            className="w-7 h-7 rounded-lg flex items-center justify-center font-mono font-extrabold text-xs text-white shrink-0"
            style={{ backgroundColor: hoveredOwner?.fill || '#475569' }}
          >
            {hoveredState.number}
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-display font-bold text-xs sm:text-sm text-[#f3efe6] leading-tight truncate">
              {hoveredState.name}
            </div>
            {!mobileMode && (
              <div className="text-[11px] font-semibold text-[#98938a] mt-0.5 truncate">
                {hoveredOwner
                  ? `${hoveredOwner.name} • ${hoveredState.isBase ? `Bázis (${hoveredState.baseHp}/3)` : `${hoveredState.points} pt`}`
                  : 'Szabad'}
                {canClick(hoveredState) && (
                  <span className="text-[#e2be76] ml-1.5">
                    • {isBattleSelect ? 'Támadás' : 'Foglalás'}
                  </span>
                )}
              </div>
            )}
          </div>
          {mobileMode && hoveredState.isBase && (
            <span className="flex items-center gap-0.5 shrink-0">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`w-2 h-2 rotate-45 ${i < hoveredState.baseHp ? 'bg-[#c9a259]' : 'bg-white/15'}`}
                />
              ))}
            </span>
          )}
          {hoveredOwner?.members?.length > 0 && (
            <div className="hidden sm:flex items-center -space-x-2 pl-2 border-l border-white/10">
              {hoveredOwner.members.map((m) => (
                <img
                  key={m.id}
                  src={m.avatar}
                  alt={m.name}
                  className="w-7 h-7 object-contain drop-shadow"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3D perspektíva színpad — teljes szélességben kitölti a rendelkezésre álló teret */}
      <div className={`map-stage-3d w-full h-full flex items-center justify-center ${mobileMode ? 'p-0' : is3D ? 'p-2.5' : 'p-1.5'}`}>
        <div
          ref={boardRef}
          className={`map-board-3d relative w-full h-full ${mobileMode ? 'rounded-xl' : 'rounded-[18px]'} overflow-hidden border border-[#c9a259]/35 bg-[#0b0d11] ${
            is3D ? 'is-tilted' : 'is-flat'
          }`}
        >
          {/* Szélessávú műhold-háttér, hogy ultrawide / fullscreen képernyőn se legyen üres fekete sáv */}
          <img
            src={MAP_IMAGE_URL}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35 blur-[3px] scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(11,13,17,0.12)_35%,rgba(8,10,14,0.82)_100%)]" />

          <div
            className="relative w-full h-full"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <svg
              viewBox={MAP_VIEWBOX}
              className="w-full h-full block"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                {MAP_REGIONS.map((geo) => (
                  <clipPath key={`clip-${geo.id}`} id={`clip-region-${geo.id}`}>
                    <path d={geo.svgPath} />
                  </clipPath>
                ))}

                <mask id="outsideMask">
                  <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="white" />
                  <path d={MAP_OUTLINE_PATH} fill="black" />
                </mask>

                <linearGradient id="topSheen" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255, 255, 255, 0.22)" />
                  <stop offset="45%" stopColor="rgba(255, 255, 255, 0.02)" />
                  <stop offset="100%" stopColor="rgba(2, 6, 23, 0.34)" />
                </linearGradient>

                <radialGradient id="boardVignette" cx="50%" cy="50%" r="65%">
                  <stop offset="55%" stopColor="rgba(10, 12, 16, 0)" />
                  <stop offset="100%" stopColor="rgba(10, 12, 16, 0.72)" />
                </radialGradient>

                <linearGradient id="edgeFadeX" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0b0d11" stopOpacity="0.88" />
                  <stop offset="6%" stopColor="#0b0d11" stopOpacity="0" />
                  <stop offset="94%" stopColor="#0b0d11" stopOpacity="0" />
                  <stop offset="100%" stopColor="#0b0d11" stopOpacity="0.88" />
                </linearGradient>

                <filter id="territoryShadow" x="-15%" y="-15%" width="130%" height="145%">
                  <feDropShadow dx="0" dy="10" stdDeviation="6" floodColor="#020617" floodOpacity="0.72" />
                </filter>

                <filter id="liftedShadow" x="-20%" y="-20%" width="140%" height="160%">
                  <feDropShadow dx="0" dy="18" stdDeviation="10" floodColor="#020617" floodOpacity="0.88" />
                </filter>

                <marker id="attackArrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 1 L 9 5 L 0 9 z" fill="#fde047" />
                </marker>
              </defs>

              {/* 1. Valós HD Jármi–Papos műholdfelvétel */}
              <image
                href={MAP_IMAGE_URL}
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                preserveAspectRatio="xMidYMid slice"
              />

              <rect
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                fill="rgba(8, 11, 18, 0.58)"
                mask="url(#outsideMask)"
              />

              {/* 2. 3D talapzat árnyék */}
              <path
                d={MAP_OUTLINE_PATH}
                transform="translate(0, 16)"
                fill="rgba(2, 6, 23, 0.78)"
                filter="url(#territoryShadow)"
              />

              {/* 3. 3D extrudált oldalfalak */}
              {MAP_REGIONS.map((geo) => {
                const state = regionStateMap[geo.id] || {};
                const palette = TEAM_PALETTES[state.owner] || TEAM_PALETTES.neutral;
                const isTarget = targetRegionId === geo.id;
                const isHovered = hoveredId === geo.id;
                const wallDepth = isTarget ? 18 : isHovered && canClick(state) ? 16 : isHovered ? 12 : state.owner ? 10 : 7;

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

              {/* 4. Régiók felső 3D domborzati felülete */}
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
                const highlighted = shouldHighlight(state);
                const isTarget = targetRegionId === geo.id;
                const isHovered = hoveredId === geo.id;
                const liftY = isTarget ? -11 : isHovered && (clickable || highlighted) ? -9 : isHovered ? -5 : state.owner ? -3 : 0;

                let borderStroke = state.owner ? palette.border : 'rgba(243, 239, 230, 0.52)';
                let borderWidth = state.owner ? 2.5 : 1.7;
                let pulseCls = '';

                if (isTarget) {
                  borderStroke = '#fde047';
                  borderWidth = 4.5;
                  pulseCls = 'region-selectable-attack';
                } else if (highlighted && isBattleSelect) {
                  borderStroke = '#fde047';
                  borderWidth = isHovered ? 4.4 : 3.3;
                  pulseCls = 'region-selectable-attack';
                } else if (highlighted && isPickPhase) {
                  borderStroke = '#e2be76';
                  borderWidth = isHovered ? 4.2 : 3;
                  pulseCls = 'region-selectable-pick';
                } else if (isHovered) {
                  borderStroke = '#f3efe6';
                  borderWidth = 2.8;
                }

                return (
                  <g
                    key={geo.id}
                    transform={`translate(0, ${liftY})`}
                    style={{ transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                    className={clickable || mobileMode ? 'cursor-pointer' : 'cursor-default'}
                    filter={isTarget || (isHovered && clickable) ? 'url(#liftedShadow)' : undefined}
                    onMouseEnter={() => !mobileMode && setHoveredId(geo.id)}
                    onMouseLeave={() => !mobileMode && setHoveredId((cur) => (cur === geo.id ? null : cur))}
                    onClick={() => {
                      if (clickable) {
                        onRegionClick(state.id);
                      } else if (mobileMode) {
                        setHoveredId((cur) => (cur === geo.id ? null : geo.id));
                      }
                    }}
                  >
                    <g clipPath={`url(#clip-region-${geo.id})`}>
                      <image
                        href={MAP_IMAGE_URL}
                        x="0"
                        y="0"
                        width={MAP_WIDTH}
                        height={MAP_HEIGHT}
                        preserveAspectRatio="xMidYMid slice"
                      />
                      <path
                        d={geo.svgPath}
                        fill={palette.tint}
                        fillOpacity={state.owner ? (isHovered ? 0.56 : 0.44) : isHovered ? 0.34 : 0.2}
                        className="map-region-path"
                      />
                      <path d={geo.svgPath} fill="url(#topSheen)" />
                    </g>

                    <path
                      d={geo.svgPath}
                      fill="none"
                      stroke="rgba(6, 9, 14, 0.85)"
                      strokeWidth={borderWidth + 2.2}
                      strokeLinejoin="round"
                    />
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

              {/* 5. Foglalás hullám-effekt (shockwave) */}
              {ripple && (
                <g key={ripple.seq} className="pointer-events-none">
                  <circle
                    cx={ripple.x}
                    cy={ripple.y}
                    r="14"
                    fill="none"
                    stroke={ripple.color}
                    className="capture-ripple-ring"
                  />
                  <circle
                    cx={ripple.x}
                    cy={ripple.y}
                    r="14"
                    fill="none"
                    stroke="#fef08a"
                    style={{ animationDelay: '110ms' }}
                    className="capture-ripple-ring"
                  />
                </g>
              )}

              {/* 6. 3D erődök & névtáblák */}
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
                const isHovered = hoveredId === geo.id;
                const liftY = isTarget ? -11 : isHovered && clickable ? -9 : isHovered ? -5 : state.owner ? -3 : 0;

                const pillW = Math.max(122, Math.min(182, state.name.length * 7.6 + 44));
                const pillH = state.owner && !state.isBase ? 38 : 28;
                const pillY = state.isBase ? geo.labelY + 26 : geo.labelY - pillH / 2;

                return (
                  <g
                    key={`label-${geo.id}`}
                    transform={`translate(0, ${liftY})`}
                    style={{ transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                    className="pointer-events-none"
                  >
                    {state.isBase && (
                      <IsometricFortress
                        x={geo.labelX}
                        y={geo.labelY - 12}
                        palette={palette}
                        hp={state.baseHp}
                      />
                    )}

                    <g transform={`translate(${geo.labelX - pillW / 2}, ${pillY})`}>
                      <rect
                        x="0"
                        y="0"
                        width={pillW}
                        height={pillH}
                        rx="8"
                        fill="rgba(10, 12, 16, 0.88)"
                        stroke={isTarget ? '#fde047' : state.owner ? palette.border : 'rgba(201, 162, 89, 0.45)'}
                        strokeWidth={isTarget ? '2' : '1.15'}
                      />
                      <rect x="0" y="0" width="26" height={pillH} rx="7" fill={palette.pillAccent} fillOpacity="0.94" />
                      <rect x="18" y="0" width="8" height={pillH} fill={palette.pillAccent} fillOpacity="0.94" />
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
                      <text
                        x="34"
                        y={state.owner && !state.isBase ? 16 : 19}
                        fill="#f3efe6"
                        fontSize="12.5"
                        fontWeight="800"
                      >
                        {state.name}
                      </text>
                      {state.owner && !state.isBase && (
                        <text
                          x="34"
                          y="31"
                          fill="#e2be76"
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

              {/* 7. Ívelt 3D támadási röppálya (aktív csatánál VAGY célpontra mutatáskor!) */}
              {attackArc && (
                <g className="pointer-events-none" opacity={attackArc.isPreview ? 0.82 : 1}>
                  <path
                    d={attackArc.path}
                    fill="none"
                    stroke="rgba(10, 12, 16, 0.72)"
                    strokeWidth="8.5"
                    strokeLinecap="round"
                  />
                  <path
                    d={attackArc.path}
                    fill="none"
                    stroke={attackArc.color}
                    strokeWidth="4.2"
                    strokeDasharray="12 8"
                    strokeLinecap="round"
                    markerEnd="url(#attackArrow)"
                    className="attack-arc-dash"
                  />
                  <circle cx={attackArc.sx} cy={attackArc.sy} r="6.5" fill={attackArc.color} stroke="#ffffff" strokeWidth="2.2" />
                  <circle cx={attackArc.tx} cy={attackArc.ty} r="13" fill="none" stroke="#fde047" strokeWidth="2.8" className="region-selectable-attack" />
                </g>
              )}

              {/* Finom külső vignette + oldalsó illesztés-átmenet */}
              <rect
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                fill="url(#boardVignette)"
                className="pointer-events-none"
              />
              <rect
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                fill="url(#edgeFadeX)"
                className="pointer-events-none"
              />

              {/* Kisebb, letisztult Papos és Jármi település-feliratok */}
              <g className="pointer-events-none">
                <text
                  x="482"
                  y="30"
                  textAnchor="middle"
                  fill="#f3efe6"
                  fontSize="24"
                  fontWeight="800"
                  letterSpacing="2.5"
                  style={{
                    fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                    paintOrder: 'stroke',
                    stroke: 'rgba(10, 12, 16, 0.9)',
                    strokeWidth: '5px',
                    strokeLinejoin: 'round',
                    filter: 'drop-shadow(0 3px 6px rgba(0, 0, 0, 0.8))',
                  }}
                >
                  Papos
                </text>
                <text
                  x="602"
                  y="768"
                  textAnchor="middle"
                  fill="#f3efe6"
                  fontSize="24"
                  fontWeight="800"
                  letterSpacing="2.5"
                  style={{
                    fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                    paintOrder: 'stroke',
                    stroke: 'rgba(10, 12, 16, 0.9)',
                    strokeWidth: '5px',
                    strokeLinejoin: 'round',
                    filter: 'drop-shadow(0 3px 6px rgba(0, 0, 0, 0.8))',
                  }}
                >
                  Jármi
                </text>
              </g>

              {/* Diszkrét térképészeti iránytű */}
              <g transform="translate(64, 68)" className="pointer-events-none" opacity="0.82">
                <circle cx="0" cy="0" r="28" fill="rgba(10, 12, 16, 0.72)" stroke="rgba(201, 162, 89, 0.55)" strokeWidth="1.4" />
                <polygon points="0,-20 5,0 0,-5 -5,0" fill="#c9a259" />
                <polygon points="0,20 5,0 0,5 -5,0" fill="#94a3b8" />
                <text x="0" y="-33" textAnchor="middle" fill="#c9a259" fontSize="12" fontWeight="900" letterSpacing="1">
                  É
                </text>
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
