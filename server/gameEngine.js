import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MAP_REGIONS, REGION_BY_ID, RECOMMENDED_BASE_TRIPLES } from '../src/data/mapData.js';
import { DEFAULT_PLAYERS, TEAM_DEFS } from '../src/data/players.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const questionsPath = path.resolve(__dirname, '../src/data/questions.json');
const QUESTION_BANK = JSON.parse(fs.readFileSync(questionsPath, 'utf8'));

export const DURATIONS = {
  EXPANSION_EST: 25,
  BATTLE_MC: 20,
  BATTLE_TIEBREAKER: 20,
};

export const POINTS = {
  BASE: 1000,
  CLAIMED: 200,
  CONQUERED: 400,
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existingRooms) {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!existingRooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
}

function generateToken() {
  return crypto.randomBytes(16).toString('hex');
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function createInitialRegions() {
  return MAP_REGIONS.map((r) => ({
    id: r.id,
    number: r.number,
    name: r.name,
    neighbors: [...r.neighbors],
    owner: null,
    isBase: false,
    baseHp: 0,
    points: 0,
  }));
}

function createInitialTeams() {
  const teams = {};
  for (const def of TEAM_DEFS) {
    teams[def.id] = {
      id: def.id,
      name: def.defaultName,
      label: def.label,
      fill: def.fill,
      fillDark: def.fillDark,
      fillSoft: def.fillSoft,
      stroke: def.stroke,
      joined: false,
      connected: false,
      socketId: null,
      sessionToken: null,
      members: [],
      score: 0,
      bonusPoints: 0,
      territoryCount: 0,
      baseRegionId: null,
      baseHp: 3,
      eliminated: false,
    };
  }
  return teams;
}

export class GameManager {
  constructor(onRoomUpdated) {
    this.rooms = new Map();
    this.globalUsedMcIds = new Set();
    this.globalUsedEstIds = new Set();
    this.onRoomUpdated = onRoomUpdated;
    this.tickInterval = setInterval(() => this.tick(), 250);
    if (this.tickInterval.unref) this.tickInterval.unref();
  }

  destroy() {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  createRoom(hostSocketId) {
    const code = generateRoomCode(this.rooms);
    const room = {
      code,
      createdAt: Date.now(),
      hostSocketId,
      hostConnected: true,
      phase: 'LOBBY',
      settings: {
        battleRoundsPerTeam: 3,
      },
      activePlayerIds: DEFAULT_PLAYERS.map((p) => p.id),
      teams: createInitialTeams(),
      regions: createInitialRegions(),
      basePickOrder: ['red', 'blue', 'green'],
      expansionState: {
        round: 0,
        pickQueue: [],
      },
      battleState: {
        order: ['red', 'blue', 'green'],
        currentRound: 1,
        currentTurnIdx: 0,
        attackerId: null,
        defenderId: null,
        targetRegionId: null,
      },
      currentQuestion: null,
      lastResult: null,
      usedMcIds: [],
      usedEstIds: [],
      timer: {
        durationSec: 0,
        remainingMs: 0,
        running: false,
        endAt: null,
      },
      pauseState: null,
      undoStack: [],
      notice: null,
      lastEventSeq: 0,
      lastEvent: null,
    };
    this.rooms.set(code, room);
    return room;
  }

  getRoom(code) {
    if (!code) return null;
    return this.rooms.get(String(code).trim().toUpperCase()) || null;
  }

  emitEvent(room, type, payload = {}) {
    room.lastEventSeq = (room.lastEventSeq || 0) + 1;
    room.lastEvent = { seq: room.lastEventSeq, type, ...payload };
  }

  setNotice(room, message) {
    room.notice = message ? { message, at: Date.now() } : null;
  }

  recalcScores(room) {
    for (const def of TEAM_DEFS) {
      const team = room.teams[def.id];
      const owned = room.regions.filter((r) => r.owner === def.id);
      team.territoryCount = owned.length;
      const regionSum = owned.reduce((acc, r) => acc + (r.points || 0), 0);
      team.score = regionSum + (team.bonusPoints || 0);
      const base = owned.find((r) => r.isBase);
      if (base) {
        team.baseRegionId = base.id;
        team.baseHp = base.baseHp;
      } else {
        team.baseRegionId = null;
        if (team.eliminated) team.baseHp = 0;
      }
    }
  }

  pushUndo(room) {
    const teamGameData = {};
    for (const def of TEAM_DEFS) {
      const t = room.teams[def.id];
      teamGameData[def.id] = {
        members: clone(t.members),
        score: t.score,
        bonusPoints: t.bonusPoints,
        territoryCount: t.territoryCount,
        baseRegionId: t.baseRegionId,
        baseHp: t.baseHp,
        eliminated: t.eliminated,
      };
    }
    const snapshot = {
      phase: room.phase,
      settings: clone(room.settings),
      activePlayerIds: clone(room.activePlayerIds),
      teamGameData,
      regions: clone(room.regions),
      basePickOrder: clone(room.basePickOrder),
      expansionState: clone(room.expansionState),
      battleState: clone(room.battleState),
      currentQuestion: clone(room.currentQuestion),
      lastResult: clone(room.lastResult),
      usedMcIds: clone(room.usedMcIds),
      usedEstIds: clone(room.usedEstIds),
      pauseState: clone(room.pauseState),
      notice: clone(room.notice),
    };
    room.undoStack.push(snapshot);
    if (room.undoStack.length > 30) {
      room.undoStack.shift();
    }
  }

  undo(room) {
    if (!room || room.undoStack.length === 0) {
      return { ok: false, error: 'Nincs visszavonható lépés.' };
    }
    const snap = room.undoStack.pop();
    room.phase = snap.phase;
    room.settings = snap.settings;
    room.activePlayerIds = snap.activePlayerIds;
    room.regions = snap.regions;
    room.basePickOrder = snap.basePickOrder;
    room.expansionState = snap.expansionState;
    room.battleState = snap.battleState;
    room.currentQuestion = snap.currentQuestion;
    room.lastResult = snap.lastResult;
    room.usedMcIds = snap.usedMcIds;
    room.usedEstIds = snap.usedEstIds;
    room.pauseState = snap.pauseState || null;
    room.notice = snap.notice;

    // Preserve live socket/connection/session fields on teams!
    for (const def of TEAM_DEFS) {
      const data = snap.teamGameData[def.id];
      const t = room.teams[def.id];
      t.members = data.members;
      t.score = data.score;
      t.bonusPoints = data.bonusPoints;
      t.territoryCount = data.territoryCount;
      t.baseRegionId = data.baseRegionId;
      t.baseHp = data.baseHp;
      t.eliminated = data.eliminated;
    }

    // Stop active timer cleanly when undoing back to a question or selection state
    if (room.currentQuestion && (room.phase === 'EXPANSION_QUESTION' || room.phase === 'BATTLE_MC_QUESTION' || room.phase === 'BATTLE_TIEBREAKER')) {
      const dur = room.timer.durationSec || (room.phase === 'EXPANSION_QUESTION' ? DURATIONS.EXPANSION_EST : DURATIONS.BATTLE_MC);
      this.startTimer(room, dur);
    } else {
      this.stopTimer(room);
    }

    this.recalcScores(room);
    this.emitEvent(room, 'undo');
    return { ok: true };
  }

  startTimer(room, durationSec) {
    const durationMs = Math.max(1, durationSec) * 1000;
    room.timer = {
      durationSec,
      remainingMs: durationMs,
      running: true,
      endAt: Date.now() + durationMs,
    };
  }

  pauseTimer(room) {
    if (!room.timer.running) return;
    const rem = Math.max(0, (room.timer.endAt || Date.now()) - Date.now());
    room.timer.remainingMs = rem;
    room.timer.running = false;
    room.timer.endAt = null;
  }

  resumeTimer(room) {
    if (room.timer.running || room.timer.remainingMs <= 0) return;
    room.timer.running = true;
    room.timer.endAt = Date.now() + room.timer.remainingMs;
  }

  restartTimer(room) {
    if (!room.timer.durationSec) return;
    if (room.currentQuestion) {
      room.currentQuestion.startedAt = Date.now();
    }
    this.startTimer(room, room.timer.durationSec);
  }

  stopTimer(room) {
    room.timer = {
      durationSec: 0,
      remainingMs: 0,
      running: false,
      endAt: null,
    };
  }

  getRemainingMs(room) {
    if (!room.timer.running) return Math.max(0, room.timer.remainingMs || 0);
    return Math.max(0, (room.timer.endAt || Date.now()) - Date.now());
  }

  tick() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.phase === 'ROUND_PAUSE' && room.pauseState && now >= room.pauseState.until) {
        this.finishPause(room);
        if (this.onRoomUpdated) this.onRoomUpdated(room);
        continue;
      }
      if (!room.timer.running || !room.timer.endAt) continue;
      if (now >= room.timer.endAt) {
        room.timer.remainingMs = 0;
        room.timer.running = false;
        room.timer.endAt = null;
        this.forceReveal(room, true);
        if (this.onRoomUpdated) this.onRoomUpdated(room);
      }
    }
  }

  enterPause(room, label, sublabel, nextAction, durationMs = 2200) {
    this.stopTimer(room);
    room.currentQuestion = null;
    room.phase = 'ROUND_PAUSE';
    room.pauseState = {
      label,
      sublabel,
      nextAction,
      durationMs,
      startedAt: Date.now(),
      until: Date.now() + durationMs,
    };
  }

  finishPause(room) {
    const ps = room.pauseState;
    room.pauseState = null;
    if (!ps) return;
    if (ps.nextAction === 'start_expansion_question') {
      this.startExpansionQuestion(room);
    } else if (ps.nextAction === 'start_battle_phase') {
      this.startBattlePhase(room);
    }
  }

  drawQuestion(room, type) {
    const isMc = type === 'mc';
    const pool = isMc ? QUESTION_BANK.multipleChoice : QUESTION_BANK.estimation;
    const roomUsed = isMc ? room.usedMcIds : room.usedEstIds;
    const globalUsed = isMc ? this.globalUsedMcIds : this.globalUsedEstIds;

    // 1. Elsőbbség: még se ebben a meccsben, se korábbi meccsekben nem volt!
    let available = pool.filter((q) => !roomUsed.includes(q.id) && !globalUsed.has(q.id));

    // 2. Ha az összes kérdést látták már korábbi meccsek során, ürítjük a globális előzményt (de az aktuális meccsben ne ismétlődjön!)
    if (available.length === 0) {
      globalUsed.clear();
      for (const id of roomUsed) globalUsed.add(id);
      available = pool.filter((q) => !roomUsed.includes(q.id));
    }

    // 3. Végső eset: egyetlen meccsen belül elfogyott a teljes bank
    if (available.length === 0) {
      if (isMc) room.usedMcIds = [];
      else room.usedEstIds = [];
      globalUsed.clear();
      available = [...pool];
      this.setNotice(
        room,
        isMc
          ? 'A feleletválasztós kérdésbank elfogyott, újrakevertük.'
          : 'A tippelős kérdésbank elfogyott, újrakevertük.'
      );
    }

    const picked = available[Math.floor(Math.random() * available.length)];
    if (isMc) room.usedMcIds.push(picked.id);
    else room.usedEstIds.push(picked.id);
    globalUsed.add(picked.id);

    return {
      ...clone(picked),
      type: isMc ? 'mc' : 'estimation',
      startedAt: Date.now(),
      answers: {},
    };
  }

  togglePlayer(room, playerId) {
    if (room.phase !== 'LOBBY') return { ok: false, error: 'Csak a lobbiban módosítható.' };
    if (!DEFAULT_PLAYERS.some((p) => p.id === playerId)) return { ok: false, error: 'Ismeretlen játékos.' };
    const idx = room.activePlayerIds.indexOf(playerId);
    if (idx === -1) {
      room.activePlayerIds.push(playerId);
    } else if (room.activePlayerIds.length > 3) {
      room.activePlayerIds.splice(idx, 1);
    } else {
      return { ok: false, error: 'Legalább 3 aktív játékos szükséges.' };
    }
    return { ok: true };
  }

  shuffleTeams(room) {
    if (room.phase !== 'LOBBY') return { ok: false, error: 'Csak a lobbiban sorsolható.' };
    const active = DEFAULT_PLAYERS.filter((p) => room.activePlayerIds.includes(p.id));
    const shuffled = shuffleArray(active);
    for (const def of TEAM_DEFS) {
      room.teams[def.id].members = [];
    }
    shuffled.forEach((player, i) => {
      const teamId = TEAM_DEFS[i % 3].id;
      room.teams[teamId].members.push({ ...player });
    });
    this.emitEvent(room, 'shuffle');
    return { ok: true };
  }

  updateSettings(room, settings = {}) {
    if (settings.battleRoundsPerTeam !== undefined) {
      const n = Number(settings.battleRoundsPerTeam);
      if ([3, 4, 5].includes(n)) {
        room.settings.battleRoundsPerTeam = n;
      }
    }
    return { ok: true };
  }

  startGame(room) {
    if (room.phase !== 'LOBBY') return { ok: false, error: 'A játék már elindult.' };
    // Auto-shuffle players into 3 teams if Host hasn't done it yet
    const hasMembers = TEAM_DEFS.some((d) => room.teams[d.id].members.length > 0);
    if (!hasMembers) {
      this.shuffleTeams(room);
    }
    this.pushUndo(room);
    room.regions = createInitialRegions();
    for (const def of TEAM_DEFS) {
      const t = room.teams[def.id];
      t.bonusPoints = 0;
      t.baseHp = 3;
      t.baseRegionId = null;
      t.eliminated = false;
    }
    this.recalcScores(room);
    room.usedMcIds = [];
    room.usedEstIds = [];
    room.expansionState = { round: 0, pickQueue: [] };
    room.battleState = {
      order: shuffleArray(TEAM_DEFS.map((d) => d.id)),
      currentRound: 1,
      currentTurnIdx: 0,
      attackerId: null,
      defenderId: null,
      targetRegionId: null,
    };
    room.basePickOrder = TEAM_DEFS.map((d) => d.id);
    room.currentQuestion = null;
    room.lastResult = null;
    room.pauseState = null;
    room.phase = 'BASE_SELECT';
    this.stopTimer(room);
    this.emitEvent(room, 'game_start');
    return { ok: true };
  }

  newGame(room) {
    this.stopTimer(room);
    room.phase = 'LOBBY';
    room.regions = createInitialRegions();
    for (const def of TEAM_DEFS) {
      const t = room.teams[def.id];
      t.score = 0;
      t.bonusPoints = 0;
      t.territoryCount = 0;
      t.baseRegionId = null;
      t.baseHp = 3;
      t.eliminated = false;
    }
    room.basePickOrder = TEAM_DEFS.map((d) => d.id);
    room.expansionState = { round: 0, pickQueue: [] };
    room.battleState = {
      order: ['red', 'blue', 'green'],
      currentRound: 1,
      currentTurnIdx: 0,
      attackerId: null,
      defenderId: null,
      targetRegionId: null,
    };
    room.currentQuestion = null;
    room.lastResult = null;
    room.usedMcIds = [];
    room.usedEstIds = [];
    room.pauseState = null;
    room.undoStack = [];
    room.notice = null;
    this.emitEvent(room, 'new_game');
    return { ok: true };
  }

  assignRandomBases(room) {
    if (room.phase !== 'BASE_SELECT') return { ok: false, error: 'Nem bázisválasztó fázisban vagyunk.' };
    this.pushUndo(room);
    // Reset any partially picked bases
    for (const r of room.regions) {
      r.owner = null;
      r.isBase = false;
      r.baseHp = 0;
      r.points = 0;
    }
    const triple = RECOMMENDED_BASE_TRIPLES[Math.floor(Math.random() * RECOMMENDED_BASE_TRIPLES.length)];
    const shuffledTriple = shuffleArray(triple);
    TEAM_DEFS.forEach((def, idx) => {
      const region = room.regions.find((r) => r.id === shuffledTriple[idx]);
      if (region) {
        region.owner = def.id;
        region.isBase = true;
        region.baseHp = 3;
        region.points = POINTS.BASE;
      }
    });
    room.basePickOrder = [];
    this.recalcScores(room);
    this.emitEvent(room, 'capture', { regionId: shuffledTriple[2], teamId: TEAM_DEFS[2].id });
    this.enterPause(room, 'Bázisok felállítva!', 'Indul a terjeszkedés…', 'start_expansion_question', 2200);
    return { ok: true };
  }

  getFreeRegions(room) {
    return room.regions.filter((r) => !r.owner);
  }

  getValidAttackTargets(room, attackerId) {
    if (!attackerId) return [];
    const ownedIds = new Set(room.regions.filter((r) => r.owner === attackerId).map((r) => r.id));
    const targets = new Set();
    for (const r of room.regions) {
      if (r.owner && r.owner !== attackerId) {
        const isAdjacent = r.neighbors.some((nId) => ownedIds.has(nId));
        if (isAdjacent) targets.add(r.id);
      }
    }
    return [...targets];
  }

  startExpansionQuestion(room) {
    const freeCount = this.getFreeRegions(room).length;
    if (freeCount === 0) {
      this.startBattlePhase(room);
      return;
    }
    room.expansionState.round = (room.expansionState.round || 0) + 1;
    const q = this.drawQuestion(room, 'estimation');
    q.eligibleTeams = TEAM_DEFS.map((d) => d.id);
    q.purpose = 'expansion';
    room.currentQuestion = q;
    room.lastResult = null;
    room.phase = 'EXPANSION_QUESTION';
    this.startTimer(room, DURATIONS.EXPANSION_EST);
    this.emitEvent(room, 'question');
  }

  startBattlePhase(room) {
    room.phase = 'BATTLE_SELECT';
    room.currentQuestion = null;
    room.lastResult = null;
    room.battleState.currentRound = 1;
    room.battleState.currentTurnIdx = 0;
    this.ensureValidAttacker(room);
    this.stopTimer(room);
    this.emitEvent(room, 'battle_phase');
  }

  getAliveTeams(room) {
    return TEAM_DEFS.map((d) => d.id).filter(
      (id) => !room.teams[id].eliminated && room.teams[id].territoryCount > 0
    );
  }

  ensureValidAttacker(room) {
    const alive = this.getAliveTeams(room);
    if (alive.length <= 1) {
      this.endGameNow(room);
      return false;
    }
    const order = room.battleState.order;
    for (let guard = 0; guard < 12; guard++) {
      if (room.battleState.currentRound > room.settings.battleRoundsPerTeam) {
        this.endGameNow(room);
        return false;
      }
      const candidateId = order[room.battleState.currentTurnIdx];
      const targets = this.getValidAttackTargets(room, candidateId);
      if (alive.includes(candidateId) && targets.length > 0) {
        room.battleState.attackerId = candidateId;
        room.battleState.defenderId = null;
        room.battleState.targetRegionId = null;
        return true;
      }
      room.battleState.currentTurnIdx++;
      if (room.battleState.currentTurnIdx >= order.length) {
        room.battleState.currentTurnIdx = 0;
        room.battleState.currentRound++;
      }
    }
    this.endGameNow(room);
    return false;
  }

  advanceBattleTurn(room) {
    const alive = this.getAliveTeams(room);
    if (alive.length <= 1) {
      this.endGameNow(room);
      return;
    }
    room.battleState.currentTurnIdx++;
    if (room.battleState.currentTurnIdx >= room.battleState.order.length) {
      room.battleState.currentTurnIdx = 0;
      room.battleState.currentRound++;
    }
    room.phase = 'BATTLE_SELECT';
    room.currentQuestion = null;
    room.lastResult = null;
    this.stopTimer(room);
    this.ensureValidAttacker(room);
  }

  clickRegion(room, regionId) {
    const region = room.regions.find((r) => r.id === String(regionId));
    if (!region) return { ok: false, error: 'Ismeretlen terület.' };

    if (room.phase === 'BASE_SELECT') {
      if (region.owner) return { ok: false, error: 'Ez a terület már foglalt.' };
      const teamId = room.basePickOrder[0];
      if (!teamId) return { ok: false, error: 'Minden bázis ki van osztva.' };
      this.pushUndo(room);
      region.owner = teamId;
      region.isBase = true;
      region.baseHp = 3;
      region.points = POINTS.BASE;
      room.basePickOrder.shift();
      this.recalcScores(room);
      this.emitEvent(room, 'capture', { regionId: region.id, teamId });

      if (room.basePickOrder.length === 0) {
        this.enterPause(room, 'Bázisok felállítva!', 'Indul a terjeszkedés…', 'start_expansion_question', 2200);
      }
      return { ok: true };
    }

    if (room.phase === 'EXPANSION_PICK') {
      if (region.owner) return { ok: false, error: 'Csak szabad terület választható.' };
      const entry = room.expansionState.pickQueue[0];
      if (!entry) return { ok: false, error: 'Nincs aktív választó csapat.' };
      this.pushUndo(room);
      region.owner = entry.teamId;
      region.isBase = false;
      region.baseHp = 0;
      region.points = POINTS.CLAIMED;
      entry.remaining -= 1;
      if (entry.remaining <= 0) {
        room.expansionState.pickQueue.shift();
      }
      this.recalcScores(room);
      this.emitEvent(room, 'capture', { regionId: region.id, teamId: entry.teamId });

      const freeLeft = this.getFreeRegions(room).length;
      if (freeLeft === 0) {
        this.enterPause(room, 'Minden terület elkelt!', 'Kezdődik a harc fázis…', 'start_battle_phase', 2200);
      } else if (room.expansionState.pickQueue.length === 0) {
        this.enterPause(room, 'Terület elfoglalva!', 'Következő tippelős kérdés indul…', 'start_expansion_question', 2000);
      }
      return { ok: true };
    }

    if (room.phase === 'BATTLE_SELECT') {
      const attackerId = room.battleState.attackerId;
      const validTargets = this.getValidAttackTargets(room, attackerId);
      if (!validTargets.includes(region.id)) {
        return { ok: false, error: 'Csak szomszédos ellenséges terület támadható!' };
      }
      this.pushUndo(room);
      room.battleState.defenderId = region.owner;
      room.battleState.targetRegionId = region.id;
      const q = this.drawQuestion(room, 'mc');
      q.eligibleTeams = [attackerId, region.owner];
      q.purpose = 'battle_mc';
      room.currentQuestion = q;
      room.lastResult = null;
      room.phase = 'BATTLE_MC_QUESTION';
      this.startTimer(room, DURATIONS.BATTLE_MC);
      this.emitEvent(room, 'attack', {
        attackerId,
        defenderId: region.owner,
        regionId: region.id,
      });
      return { ok: true };
    }

    return { ok: false, error: 'Jelenleg nem kattintható a térkép.' };
  }

  submitAnswer(room, teamId, rawValue) {
    if (!room || !room.currentQuestion) return { ok: false, error: 'Nincs aktív kérdés.' };
    if (!['EXPANSION_QUESTION', 'BATTLE_MC_QUESTION', 'BATTLE_TIEBREAKER'].includes(room.phase)) {
      return { ok: false, error: 'A válaszadás már lezárult.' };
    }
    const q = room.currentQuestion;
    if (!q.eligibleTeams.includes(teamId)) {
      return { ok: false, error: 'Ebben a körben másik csapatok harcolnak.' };
    }
    if (q.answers[teamId]) {
      return { ok: false, error: 'Már beküldted a választ.' };
    }

    const timeMs = Math.max(0, Date.now() - q.startedAt);
    if (q.type === 'mc') {
      const idx = Number(rawValue);
      if (!Number.isInteger(idx) || idx < 0 || idx > 3) {
        return { ok: false, error: 'Érvénytelen válaszlehetőség.' };
      }
      q.answers[teamId] = { value: idx, timeMs };
    } else {
      const normalized = String(rawValue ?? '').trim().replace(',', '.');
      const num = Number(normalized);
      if (normalized === '' || !Number.isFinite(num)) {
        return { ok: false, error: 'Adj meg egy érvényes számot!' };
      }
      q.answers[teamId] = { value: num, timeMs };
    }

    const allAnswered = q.eligibleTeams.every((id) => Boolean(q.answers[id]));
    if (allAnswered) {
      this.resolveCurrentQuestion(room);
    }
    return { ok: true };
  }

  forceReveal(room, fromTimer = false) {
    if (!room || !['EXPANSION_QUESTION', 'BATTLE_MC_QUESTION', 'BATTLE_TIEBREAKER'].includes(room.phase)) {
      return { ok: false, error: 'Nincs aktív kérdés.' };
    }
    this.resolveCurrentQuestion(room, fromTimer);
    return { ok: true };
  }

  skipQuestion(room) {
    if (!room || !['EXPANSION_QUESTION', 'BATTLE_MC_QUESTION', 'BATTLE_TIEBREAKER'].includes(room.phase)) {
      return { ok: false, error: 'Nincs aktív kérdés az átugráshoz.' };
    }
    const old = room.currentQuestion;
    const newQ = this.drawQuestion(room, old.type);
    newQ.eligibleTeams = [...old.eligibleTeams];
    newQ.purpose = old.purpose;
    room.currentQuestion = newQ;
    const dur = old.type === 'mc' ? DURATIONS.BATTLE_MC : (room.phase === 'EXPANSION_QUESTION' ? DURATIONS.EXPANSION_EST : DURATIONS.BATTLE_TIEBREAKER);
    this.startTimer(room, dur);
    this.emitEvent(room, 'question');
    return { ok: true };
  }

  applyBattleWin(room, attackerId, defenderId, targetRegion) {
    const defender = room.teams[defenderId];
    if (targetRegion.isBase) {
      targetRegion.baseHp = Math.max(0, targetRegion.baseHp - 1);
      defender.baseHp = targetRegion.baseHp;
      if (targetRegion.baseHp === 0) {
        defender.eliminated = true;
        targetRegion.isBase = false;
        targetRegion.owner = attackerId;
        targetRegion.points = POINTS.CONQUERED;
        let flippedCount = 1;
        for (const r of room.regions) {
          if (r.owner === defenderId) {
            r.owner = attackerId;
            r.isBase = false;
            r.baseHp = 0;
            r.points = POINTS.CONQUERED;
            flippedCount++;
          }
        }
        this.recalcScores(room);
        return {
          captured: true,
          baseDestroyed: true,
          baseHpAfter: 0,
          flippedCount,
        };
      }
      this.recalcScores(room);
      return {
        captured: false,
        baseDestroyed: false,
        baseDamaged: true,
        siegeContinues: true,
        baseHpAfter: targetRegion.baseHp,
        flippedCount: 0,
      };
    }

    targetRegion.owner = attackerId;
    targetRegion.points = POINTS.CONQUERED;
    this.recalcScores(room);
    return {
      captured: true,
      baseDestroyed: false,
      baseDamaged: false,
      siegeContinues: false,
      baseHpAfter: null,
      flippedCount: 1,
    };
  }

  startSiegeNextQuestion(room) {
    const { attackerId, defenderId, targetRegionId } = room.battleState;
    const q = this.drawQuestion(room, 'mc');
    q.eligibleTeams = [attackerId, defenderId];
    q.purpose = 'battle_mc';
    room.currentQuestion = q;
    room.lastResult = null;
    room.phase = 'BATTLE_MC_QUESTION';
    this.startTimer(room, DURATIONS.BATTLE_MC);
    this.emitEvent(room, 'attack', {
      attackerId,
      defenderId,
      regionId: targetRegionId,
      siegeContinue: true,
    });
  }

  resolveCurrentQuestion(room) {
    this.stopTimer(room);
    const q = room.currentQuestion;
    if (!q) return;

    if (room.phase === 'EXPANSION_QUESTION') {
      const ranking = q.eligibleTeams
        .map((teamId) => {
          const ans = q.answers[teamId];
          if (!ans) {
            return {
              teamId,
              answered: false,
              value: null,
              diff: Infinity,
              timeMs: Infinity,
            };
          }
          return {
            teamId,
            answered: true,
            value: ans.value,
            diff: Math.abs(ans.value - q.answer),
            timeMs: ans.timeMs,
          };
        })
        .sort((a, b) => {
          if (a.answered !== b.answered) return a.answered ? -1 : 1;
          if (a.diff !== b.diff) return a.diff - b.diff;
          return a.timeMs - b.timeMs;
        });

      const freeCount = this.getFreeRegions(room).length;
      const pickQueue = [];
      const first = ranking[0];
      const second = ranking[1];

      if (first && first.answered) {
        const firstPicks = Math.min(2, freeCount);
        if (firstPicks > 0) pickQueue.push({ teamId: first.teamId, remaining: firstPicks });
        const remainingAfterFirst = freeCount - firstPicks;
        if (second && second.answered && remainingAfterFirst > 0) {
          pickQueue.push({ teamId: second.teamId, remaining: 1 });
        }
      } else {
        // Fallback if nobody answered: team with fewest regions gets 1 pick
        const sortedByCount = [...TEAM_DEFS]
          .map((d) => room.teams[d.id])
          .sort((a, b) => a.territoryCount - b.territoryCount);
        if (sortedByCount[0] && freeCount > 0) {
          pickQueue.push({ teamId: sortedByCount[0].id, remaining: 1 });
        }
      }

      room.expansionState.pickQueue = pickQueue;
      room.lastResult = {
        kind: 'expansion',
        question: q.question,
        correctAnswer: q.answer,
        unit: q.unit || '',
        ranking,
        pickQueue: clone(pickQueue),
      };
      room.phase = 'EXPANSION_RESULT';
      this.emitEvent(room, 'result_correct');
      return;
    }

    if (room.phase === 'BATTLE_MC_QUESTION') {
      const { attackerId, defenderId, targetRegionId } = room.battleState;
      const targetRegion = room.regions.find((r) => r.id === targetRegionId);
      const attAns = q.answers[attackerId] || null;
      const defAns = q.answers[defenderId] || null;
      const attCorrect = Boolean(attAns && attAns.value === q.correctIndex);
      const defCorrect = Boolean(defAns && defAns.value === q.correctIndex);

      const result = {
        kind: 'battle_mc',
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        reference: q.reference || '',
        attackerId,
        defenderId,
        targetRegionId,
        targetRegionName: targetRegion ? `${targetRegion.number}. ${targetRegion.name}` : '',
        targetIsBase: Boolean(targetRegion && targetRegion.isBase),
        answers: {
          [attackerId]: attAns ? { ...attAns, correct: attCorrect } : { value: null, timeMs: null, correct: false },
          [defenderId]: defAns ? { ...defAns, correct: defCorrect } : { value: null, timeMs: null, correct: false },
        },
        needsTiebreaker: false,
        winnerId: null,
        impact: null,
      };

      if (attCorrect && defCorrect) {
        result.needsTiebreaker = true;
        this.emitEvent(room, 'result_correct');
      } else if (attCorrect && !defCorrect) {
        this.pushUndo(room);
        result.winnerId = attackerId;
        result.impact = this.applyBattleWin(room, attackerId, defenderId, targetRegion);
        this.emitEvent(room, 'capture', { regionId: targetRegionId, teamId: attackerId });
      } else {
        result.winnerId = defenderId;
        result.impact = { captured: false, baseDamaged: false, baseDestroyed: false };
        this.emitEvent(room, 'result_wrong');
      }

      room.lastResult = result;
      room.phase = 'BATTLE_MC_RESULT';
      return;
    }

    if (room.phase === 'BATTLE_TIEBREAKER') {
      const { attackerId, defenderId, targetRegionId } = room.battleState;
      const targetRegion = room.regions.find((r) => r.id === targetRegionId);
      const attAns = q.answers[attackerId] || null;
      const defAns = q.answers[defenderId] || null;

      const attDiff = attAns ? Math.abs(attAns.value - q.answer) : Infinity;
      const defDiff = defAns ? Math.abs(defAns.value - q.answer) : Infinity;
      const attTime = attAns ? attAns.timeMs : Infinity;
      const defTime = defAns ? defAns.timeMs : Infinity;

      let attackerWon = false;
      if (attAns && !defAns) attackerWon = true;
      else if (attAns && defAns) {
        if (attDiff < defDiff) attackerWon = true;
        else if (attDiff === defDiff && attTime < defTime) attackerWon = true;
      }

      const result = {
        kind: 'battle_tiebreaker',
        question: q.question,
        correctAnswer: q.answer,
        unit: q.unit || '',
        attackerId,
        defenderId,
        targetRegionId,
        targetRegionName: targetRegion ? `${targetRegion.number}. ${targetRegion.name}` : '',
        targetIsBase: Boolean(targetRegion && targetRegion.isBase),
        answers: {
          [attackerId]: attAns
            ? { ...attAns, diff: attDiff }
            : { value: null, timeMs: null, diff: Infinity },
          [defenderId]: defAns
            ? { ...defAns, diff: defDiff }
            : { value: null, timeMs: null, diff: Infinity },
        },
        winnerId: attackerWon ? attackerId : defenderId,
        impact: null,
      };

      if (attackerWon) {
        this.pushUndo(room);
        result.impact = this.applyBattleWin(room, attackerId, defenderId, targetRegion);
        this.emitEvent(room, 'capture', { regionId: targetRegionId, teamId: attackerId });
      } else {
        result.impact = { captured: false, baseDamaged: false, baseDestroyed: false };
        this.emitEvent(room, 'result_wrong');
      }

      room.lastResult = result;
      room.phase = 'BATTLE_RESULT';
    }
  }

  hostNext(room) {
    if (room.phase === 'ROUND_PAUSE') {
      this.finishPause(room);
      return { ok: true };
    }

    if (room.phase === 'EXPANSION_RESULT') {
      if (this.getFreeRegions(room).length === 0) {
        this.startBattlePhase(room);
      } else if (room.expansionState.pickQueue.length > 0) {
        room.phase = 'EXPANSION_PICK';
        room.currentQuestion = null;
      } else {
        this.startExpansionQuestion(room);
      }
      return { ok: true };
    }

    if (room.phase === 'EXPANSION_PICK') {
      // Allow Host to skip remaining pick if desired
      if (this.getFreeRegions(room).length === 0) {
        this.startBattlePhase(room);
      } else {
        room.expansionState.pickQueue = [];
        this.startExpansionQuestion(room);
      }
      return { ok: true };
    }

    if (room.phase === 'BATTLE_MC_RESULT') {
      if (room.lastResult && room.lastResult.needsTiebreaker) {
        const q = this.drawQuestion(room, 'estimation');
        q.eligibleTeams = [room.battleState.attackerId, room.battleState.defenderId];
        q.purpose = 'battle_tiebreaker';
        room.currentQuestion = q;
        room.lastResult = null;
        room.phase = 'BATTLE_TIEBREAKER';
        this.startTimer(room, DURATIONS.BATTLE_TIEBREAKER);
        this.emitEvent(room, 'question');
        return { ok: true };
      }
      if (room.lastResult?.impact?.siegeContinues) {
        this.startSiegeNextQuestion(room);
        return { ok: true };
      }
      this.advanceBattleTurn(room);
      return { ok: true };
    }

    if (room.phase === 'BATTLE_RESULT') {
      if (room.lastResult?.impact?.siegeContinues) {
        this.startSiegeNextQuestion(room);
        return { ok: true };
      }
      this.advanceBattleTurn(room);
      return { ok: true };
    }

    if (room.phase === 'EXPANSION_QUESTION' || room.phase === 'BATTLE_MC_QUESTION' || room.phase === 'BATTLE_TIEBREAKER') {
      this.forceReveal(room);
      return { ok: true };
    }

    return { ok: false, error: 'Nincs következő lépés.' };
  }

  adjustScore(room, teamId, delta) {
    const team = room.teams[teamId];
    if (!team) return { ok: false, error: 'Ismeretlen csapat.' };
    const n = Number(delta);
    if (!Number.isFinite(n)) return { ok: false, error: 'Érvénytelen érték.' };
    this.pushUndo(room);
    team.bonusPoints = (team.bonusPoints || 0) + Math.round(n);
    this.recalcScores(room);
    return { ok: true };
  }

  endGameNow(room) {
    this.stopTimer(room);
    room.pauseState = null;
    this.recalcScores(room);
    room.phase = 'GAME_OVER';
    room.currentQuestion = null;
    this.emitEvent(room, 'game_over');
    return { ok: true };
  }

  getRankings(room) {
    return TEAM_DEFS.map((d) => room.teams[d.id])
      .map((t) => ({
        id: t.id,
        name: t.name,
        label: t.label,
        fill: t.fill,
        fillDark: t.fillDark,
        score: t.score,
        bonusPoints: t.bonusPoints,
        territoryCount: t.territoryCount,
        baseHp: t.baseHp,
        eliminated: t.eliminated,
        members: t.members,
        connected: t.connected,
        joined: t.joined,
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.territoryCount - a.territoryCount;
      });
  }

  joinTeam(room, teamId, teamName, socketId) {
    const team = room.teams[teamId];
    if (!team) return { ok: false, error: 'Érvénytelen csapat.' };
    if (team.joined) {
      return { ok: false, error: 'Ez a csapat már foglalt. Használd az Átvétel gombot!' };
    }
    team.joined = true;
    team.connected = true;
    team.socketId = socketId;
    team.sessionToken = generateToken();
    const cleanedName = String(teamName || '').trim().slice(0, 24);
    if (cleanedName) team.name = cleanedName;
    return { ok: true, sessionToken: team.sessionToken, teamId };
  }

  rejoinTeam(room, teamId, sessionToken, socketId) {
    const team = room.teams[teamId];
    if (!team || !team.joined) return { ok: false, error: 'A csapat nem található.' };
    if (!sessionToken || team.sessionToken !== sessionToken) {
      return { ok: false, error: 'Lejárt munkamenet. Használd az Átvétel gombot!' };
    }
    const oldSocketId = team.socketId;
    team.socketId = socketId;
    team.connected = true;
    return { ok: true, oldSocketId: oldSocketId && oldSocketId !== socketId ? oldSocketId : null };
  }

  takeoverTeam(room, teamId, teamName, socketId) {
    const team = room.teams[teamId];
    if (!team) return { ok: false, error: 'Érvénytelen csapat.' };
    const oldSocketId = team.socketId;
    team.joined = true;
    team.connected = true;
    team.socketId = socketId;
    team.sessionToken = generateToken();
    const cleanedName = String(teamName || '').trim().slice(0, 24);
    if (cleanedName) team.name = cleanedName;
    return {
      ok: true,
      sessionToken: team.sessionToken,
      oldSocketId: oldSocketId && oldSocketId !== socketId ? oldSocketId : null,
    };
  }

  markDisconnected(socketId) {
    const affected = [];
    for (const room of this.rooms.values()) {
      let changed = false;
      if (room.hostSocketId === socketId) {
        room.hostConnected = false;
        changed = true;
      }
      for (const def of TEAM_DEFS) {
        const team = room.teams[def.id];
        if (team.socketId === socketId) {
          team.connected = false;
          changed = true;
        }
      }
      if (changed) affected.push(room);
    }
    return affected;
  }

  sanitizeQuestion(q, revealAnswer = false) {
    if (!q) return null;
    const base = {
      id: q.id,
      type: q.type,
      difficulty: q.difficulty || 'easy',
      question: q.question,
      unit: q.unit || '',
      purpose: q.purpose,
      eligibleTeams: q.eligibleTeams,
      startedAt: q.startedAt,
      answeredTeams: Object.keys(q.answers || {}),
    };
    if (q.type === 'mc') {
      base.options = q.options;
      if (revealAnswer) {
        base.correctIndex = q.correctIndex;
        base.reference = q.reference || '';
      }
    } else if (revealAnswer) {
      base.answer = q.answer;
    }
    return base;
  }

  getRoomSummary(room) {
    return {
      code: room.code,
      phase: room.phase,
      teams: TEAM_DEFS.map((d) => {
        const t = room.teams[d.id];
        return {
          id: t.id,
          name: t.name,
          label: t.label,
          fill: t.fill,
          joined: t.joined,
          connected: t.connected,
          members: t.members,
          score: t.score,
          territoryCount: t.territoryCount,
        };
      }),
    };
  }

  getBattleSchedule(room) {
    const totalRounds = room.settings.battleRoundsPerTeam || 3;
    const order = room.battleState.order || ['red', 'blue', 'green'];
    const inBattle = [
      'BATTLE_SELECT',
      'BATTLE_MC_QUESTION',
      'BATTLE_MC_RESULT',
      'BATTLE_TIEBREAKER',
      'BATTLE_RESULT',
    ].includes(room.phase);
    const currentRound = room.battleState.currentRound || 1;
    const currentTurnIdx = room.battleState.currentTurnIdx || 0;

    const rounds = [];
    for (let r = 1; r <= totalRounds; r++) {
      const turns = order.map((teamId, idx) => {
        const team = room.teams[teamId];
        let status = 'upcoming';
        if (room.phase === 'GAME_OVER') {
          status = 'done';
        } else if (inBattle) {
          if (r < currentRound || (r === currentRound && idx < currentTurnIdx)) {
            status = 'done';
          } else if (r === currentRound && idx === currentTurnIdx) {
            status = 'active';
          } else if (team?.eliminated) {
            status = 'skipped';
          }
        } else if (team?.eliminated) {
          status = 'skipped';
        }
        return {
          round: r,
          turnIdx: idx,
          teamId,
          status,
        };
      });
      rounds.push({ round: r, turns });
    }

    return {
      totalRounds,
      currentRound,
      currentTurnIdx,
      order,
      inBattle,
      rounds,
    };
  }

  getHostState(room) {
    const isResult = ['EXPANSION_RESULT', 'BATTLE_MC_RESULT', 'BATTLE_RESULT'].includes(room.phase);
    const validTargets =
      room.phase === 'BATTLE_SELECT'
        ? this.getValidAttackTargets(room, room.battleState.attackerId)
        : [];
    const teams = TEAM_DEFS.map((d) => {
      const t = room.teams[d.id];
      return {
        id: t.id,
        name: t.name,
        label: t.label,
        fill: t.fill,
        fillDark: t.fillDark,
        fillSoft: t.fillSoft,
        stroke: t.stroke,
        joined: t.joined,
        connected: t.connected,
        members: t.members,
        score: t.score,
        bonusPoints: t.bonusPoints,
        territoryCount: t.territoryCount,
        baseRegionId: t.baseRegionId,
        baseHp: t.baseHp,
        eliminated: t.eliminated,
      };
    });

    return {
      code: room.code,
      phase: room.phase,
      settings: room.settings,
      activePlayerIds: room.activePlayerIds,
      teams,
      regions: room.regions,
      basePickOrder: room.basePickOrder,
      expansionState: room.expansionState,
      battleState: room.battleState,
      battleSchedule: this.getBattleSchedule(room),
      validTargets,
      currentQuestion: this.sanitizeQuestion(room.currentQuestion, isResult),
      lastResult: room.lastResult,
      timer: {
        durationSec: room.timer.durationSec,
        remainingMs: this.getRemainingMs(room),
        running: room.timer.running,
      },
      pauseState: room.pauseState
        ? {
            label: room.pauseState.label,
            sublabel: room.pauseState.sublabel,
            durationMs: room.pauseState.durationMs,
            remainingMs: Math.max(0, room.pauseState.until - Date.now()),
          }
        : null,
      undoCount: room.undoStack.length,
      freeRegionCount: this.getFreeRegions(room).length,
      usedCounts: {
        mc: room.usedMcIds.length,
        mcTotal: QUESTION_BANK.multipleChoice.length,
        est: room.usedEstIds.length,
        estTotal: QUESTION_BANK.estimation.length,
      },
      rankings: room.phase === 'GAME_OVER' ? this.getRankings(room) : null,
      notice: room.notice,
      lastEvent: room.lastEvent,
    };
  }

  getPlayerState(room, teamId) {
    const team = room.teams[teamId];
    if (!team) return null;
    const q = room.currentQuestion;
    const isResult = ['EXPANSION_RESULT', 'BATTLE_MC_RESULT', 'BATTLE_RESULT'].includes(room.phase);
    const eligible = Boolean(q && q.eligibleTeams.includes(teamId));
    const myAnswer = q && q.answers[teamId] ? q.answers[teamId] : null;
    const currentPicker =
      room.phase === 'EXPANSION_PICK' && room.expansionState.pickQueue[0]
        ? room.expansionState.pickQueue[0].teamId
        : null;
    const currentBasePicker = room.phase === 'BASE_SELECT' ? room.basePickOrder[0] || null : null;
    const validTargets =
      room.phase === 'BATTLE_SELECT'
        ? this.getValidAttackTargets(room, room.battleState.attackerId)
        : [];

    return {
      code: room.code,
      phase: room.phase,
      settings: room.settings,
      team: {
        id: team.id,
        name: team.name,
        label: team.label,
        fill: team.fill,
        fillDark: team.fillDark,
        score: team.score,
        territoryCount: team.territoryCount,
        baseRegionId: team.baseRegionId,
        baseHp: team.baseHp,
        eliminated: team.eliminated,
        members: team.members,
        connected: team.connected,
      },
      allTeams: TEAM_DEFS.map((d) => ({
        id: room.teams[d.id].id,
        name: room.teams[d.id].name,
        label: room.teams[d.id].label,
        fill: room.teams[d.id].fill,
        fillDark: room.teams[d.id].fillDark,
        score: room.teams[d.id].score,
        territoryCount: room.teams[d.id].territoryCount,
        baseRegionId: room.teams[d.id].baseRegionId,
        baseHp: room.teams[d.id].baseHp,
        eliminated: room.teams[d.id].eliminated,
        connected: room.teams[d.id].connected,
        joined: room.teams[d.id].joined,
        members: room.teams[d.id].members,
      })),
      regions: room.regions,
      validTargets,
      basePickOrder: room.basePickOrder,
      expansionState: room.expansionState,
      freeRegionCount: this.getFreeRegions(room).length,
      battleState: room.battleState,
      battleSchedule: this.getBattleSchedule(room),
      currentPicker,
      currentPickerRemaining:
        room.phase === 'EXPANSION_PICK' && room.expansionState.pickQueue[0]
          ? room.expansionState.pickQueue[0].remaining
          : 0,
      currentBasePicker,
      question: q
        ? {
            id: q.id,
            type: q.type,
            difficulty: q.difficulty || 'easy',
            question: q.question,
            options: q.type === 'mc' ? q.options : undefined,
            unit: q.unit || '',
            purpose: q.purpose,
            eligible,
            eligibleTeams: q.eligibleTeams,
            answeredTeams: Object.keys(q.answers || {}),
            submitted: Boolean(myAnswer),
            submittedValue: myAnswer ? myAnswer.value : null,
            submittedTimeMs: myAnswer ? myAnswer.timeMs : null,
          }
        : null,
      lastResult: isResult ? room.lastResult : null,
      timer: {
        durationSec: room.timer.durationSec,
        remainingMs: this.getRemainingMs(room),
        running: room.timer.running,
      },
      pauseState: room.pauseState
        ? {
            label: room.pauseState.label,
            sublabel: room.pauseState.sublabel,
          }
        : null,
      rankings: room.phase === 'GAME_OVER' ? this.getRankings(room) : null,
      lastEvent: room.lastEvent,
    };
  }
}
