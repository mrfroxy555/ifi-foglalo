import http from 'http';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { GameManager } from './gameEngine.js';
import { tuyaLights } from './tuyaLights.js';
import { TEAM_DEFS } from '../src/data/players.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');

function parsePort() {
  const arg = process.argv.find((a) => a.startsWith('--port='));
  if (arg) {
    const val = Number(arg.split('=')[1]);
    if (Number.isInteger(val) && val > 0) return val;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort > 0) return envPort;
  return 3000;
}

const PORT = parsePort();

function isVirtualAdapter(name) {
  return /vethernet|wsl|virtualbox|vmware|hyper-v|docker|loopback|tailscale|zerotier|bluetooth/i.test(name);
}

function isPrivateIpv4(ip) {
  if (/^192\.168\./.test(ip)) return 3;
  if (/^10\./.test(ip)) return 2;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return 1;
  return 0;
}

function detectLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue; // link-local
      const privScore = isPrivateIpv4(addr.address);
      const virtPenalty = isVirtualAdapter(name) ? -10 : 0;
      const wifiBonus = /wi-?fi|wlan|wireless|ethernet/i.test(name) ? 1 : 0;
      candidates.push({
        address: addr.address,
        name,
        score: privScore * 2 + wifiBonus + virtPenalty,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address || '127.0.0.1';
}

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 25000,
  pingInterval: 10000,
});

function broadcastRoom(room) {
  if (!room) return;
  tuyaLights.syncFromRoom(room);
  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit('host:state', {
      ...gameManager.getHostState(room),
      lights: tuyaLights.getStatus(),
    });
  }
  for (const def of TEAM_DEFS) {
    const team = room.teams[def.id];
    if (team.socketId) {
      io.to(team.socketId).emit('player:state', gameManager.getPlayerState(room, def.id));
    }
  }
}

const gameManager = new GameManager((room) => broadcastRoom(room));

app.get('/api/network-info', (_req, res) => {
  const lanIp = detectLanIp();
  const displayPort = PORT === 80 ? '' : `:${PORT}`;
  const defaultBaseUrl = `http://${lanIp}${displayPort}`;
  res.json({
    lanIp,
    port: PORT,
    defaultBaseUrl,
  });
});

app.get('/api/room/:code', (req, res) => {
  const room = gameManager.getRoom(req.params.code);
  if (!room) {
    return res.status(404).json({ ok: false, error: 'Nem található ilyen szobakód.' });
  }
  res.json({ ok: true, room: gameManager.getRoomSummary(room) });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: gameManager.rooms.size });
});

// Socket.io eseménykezelők
io.on('connection', (socket) => {
  // ---------- HOST ESEMÉNYEK ----------
  socket.on('host:create_room', (maybePayload, maybeAck) => {
    const ack = typeof maybePayload === 'function' ? maybePayload : maybeAck;
    const room = gameManager.createRoom(socket.id);
    socket.join(room.code);
    const state = { ...gameManager.getHostState(room), lights: tuyaLights.getStatus() };
    socket.emit('host:state', state);
    if (typeof ack === 'function') ack({ ok: true, code: room.code, state });
  });

  socket.on('host:rejoin', ({ roomCode } = {}, ack) => {
    const room = gameManager.getRoom(roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'A szoba már nem létezik.' });
      return;
    }
    room.hostSocketId = socket.id;
    room.hostConnected = true;
    socket.join(room.code);
    const state = { ...gameManager.getHostState(room), lights: tuyaLights.getStatus() };
    socket.emit('host:state', state);
    if (typeof ack === 'function') ack({ ok: true, code: room.code, state });
  });

  function requireHost(roomCode, ack) {
    const room = gameManager.getRoom(roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'A szoba nem található.' });
      return null;
    }
    if (room.hostSocketId !== socket.id) {
      // Allow reclaiming host seamlessly if same roomCode
      room.hostSocketId = socket.id;
      room.hostConnected = true;
    }
    return room;
  }

  socket.on('host:update_settings', ({ roomCode, settings } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.updateSettings(room, settings);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:toggle_player', ({ roomCode, playerId } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.togglePlayer(room, playerId);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:shuffle_teams', ({ roomCode } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.shuffleTeams(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:start_game', ({ roomCode } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.startGame(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:random_bases', ({ roomCode } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.assignRandomBases(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:click_region', ({ roomCode, regionId } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.clickRegion(room, regionId);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:next', ({ roomCode } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.hostNext(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:undo', ({ roomCode } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.undo(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:skip_question', ({ roomCode } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.skipQuestion(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:timer_action', ({ roomCode, action } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    if (action === 'pause') gameManager.pauseTimer(room);
    else if (action === 'resume') gameManager.resumeTimer(room);
    else if (action === 'restart') gameManager.restartTimer(room);
    else if (action === 'force_reveal') gameManager.forceReveal(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('host:adjust_score', ({ roomCode, teamId, delta } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.adjustScore(room, teamId, delta);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:end_game', ({ roomCode } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.endGameNow(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:new_game', ({ roomCode } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = gameManager.newGame(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('host:lights_toggle', ({ roomCode, enabled } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    tuyaLights.setEnabled(enabled);
    if (enabled) tuyaLights.syncFromRoom(room);
    broadcastRoom(room);
    if (typeof ack === 'function') ack({ ok: true, lights: tuyaLights.getStatus() });
  });

  socket.on('host:lights_test', async ({ roomCode, color } = {}, ack) => {
    const room = requireHost(roomCode, ack);
    if (!room) return;
    const res = await tuyaLights.setPreset(color || 'warm', { force: true });
    if (room.hostSocketId) {
      io.to(room.hostSocketId).emit('host:state', {
        ...gameManager.getHostState(room),
        lights: tuyaLights.getStatus(),
      });
    }
    if (typeof ack === 'function') ack(res);
  });

  // ---------- JÁTÉKOS ESEMÉNYEK ----------
  socket.on('player:inspect_room', ({ roomCode } = {}, ack) => {
    const room = gameManager.getRoom(roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Nem található ilyen szobakód.' });
      return;
    }
    if (typeof ack === 'function') ack({ ok: true, room: gameManager.getRoomSummary(room) });
  });

  socket.on('player:join', ({ roomCode, teamId, teamName } = {}, ack) => {
    const room = gameManager.getRoom(roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Nem található ilyen szobakód.' });
      return;
    }
    const res = gameManager.joinTeam(room, teamId, teamName, socket.id);
    if (!res.ok) {
      if (typeof ack === 'function') ack(res);
      return;
    }
    socket.join(room.code);
    const state = gameManager.getPlayerState(room, teamId);
    broadcastRoom(room);
    if (typeof ack === 'function') {
      ack({ ok: true, roomCode: room.code, teamId, sessionToken: res.sessionToken, state });
    }
  });

  socket.on('player:rejoin', ({ roomCode, teamId, sessionToken } = {}, ack) => {
    const room = gameManager.getRoom(roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'A szoba már nem létezik.' });
      return;
    }
    const res = gameManager.rejoinTeam(room, teamId, sessionToken, socket.id);
    if (!res.ok) {
      if (typeof ack === 'function') ack(res);
      return;
    }
    if (res.oldSocketId) {
      const oldSock = io.sockets.sockets.get(res.oldSocketId);
      if (oldSock) {
        oldSock.emit('player:kicked', { reason: 'A csapatot újracsatlakoztatták.' });
        oldSock.disconnect(true);
      }
    }
    socket.join(room.code);
    const state = gameManager.getPlayerState(room, teamId);
    broadcastRoom(room);
    if (typeof ack === 'function') ack({ ok: true, roomCode: room.code, teamId, state });
  });

  socket.on('player:takeover', ({ roomCode, teamId, teamName } = {}, ack) => {
    const room = gameManager.getRoom(roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Nem található ilyen szobakód.' });
      return;
    }
    const res = gameManager.takeoverTeam(room, teamId, teamName, socket.id);
    if (!res.ok) {
      if (typeof ack === 'function') ack(res);
      return;
    }
    if (res.oldSocketId) {
      const oldSock = io.sockets.sockets.get(res.oldSocketId);
      if (oldSock) {
        oldSock.emit('player:kicked', { reason: 'Egy másik telefon átvette a csapat irányítását.' });
        oldSock.disconnect(true);
      }
    }
    socket.join(room.code);
    const state = gameManager.getPlayerState(room, teamId);
    broadcastRoom(room);
    if (typeof ack === 'function') {
      ack({ ok: true, roomCode: room.code, teamId, sessionToken: res.sessionToken, state });
    }
  });

  socket.on('player:submit_answer', ({ roomCode, teamId, sessionToken, value } = {}, ack) => {
    const room = gameManager.getRoom(roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'A szoba nem található.' });
      return;
    }
    const team = room.teams[teamId];
    if (!team || team.sessionToken !== sessionToken) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Érvénytelen munkamenet.' });
      return;
    }
    const res = gameManager.submitAnswer(room, teamId, value);
    broadcastRoom(room);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('disconnect', () => {
    const affected = gameManager.markDisconnected(socket.id);
    for (const room of affected) {
      broadcastRoom(room);
    }
  });
});

// Produkciós build kiszolgálása
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = detectLanIp();
  console.log(`\n🏰 Ifi Foglaló szerver fut!`);
  console.log(`   Host (kivetítő): http://localhost:${PORT}/host`);
  console.log(`   Játékos (LAN):   http://${lanIp}:${PORT}/`);
  if (tuyaLights.isConfigured()) {
    tuyaLights.ensureInitialized().then((ok) => {
      if (ok) {
        const names = [...tuyaLights.deviceProfiles.values()].map((p) => p.name).join(', ');
        console.log(`   💡 Tuya okoslámpa kész: ${names}`);
      }
    });
  }
  console.log('');
});

export { app, server, io, gameManager };
