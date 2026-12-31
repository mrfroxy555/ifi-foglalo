import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import { io as ioClient } from 'socket.io-client';
import { MAP_REGIONS } from '../src/data/mapData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = 39871;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function parseVertices(svgPath) {
  const nums = svgPath.match(/-?\d+(\.\d+)?/g).map(Number);
  const pts = [];
  for (let i = 0; i < nums.length; i += 2) {
    pts.push(`${nums[i]},${nums[i + 1]}`);
  }
  return pts;
}

function getEdges(pts) {
  const edges = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    edges.push([a, b].sort().join('|'));
  }
  return edges;
}

function verifyMapData() {
  assert.strictEqual(MAP_REGIONS.length, 14, 'Expected 14 map regions');
  const byId = new Map(MAP_REGIONS.map((r) => [r.id, r]));
  const edgeMap = new Map();

  for (const r of MAP_REGIONS) {
    const verts = parseVertices(r.svgPath);
    for (const e of getEdges(verts)) {
      if (!edgeMap.has(e)) edgeMap.set(e, []);
      edgeMap.get(e).push(r.id);
    }
    for (const nId of r.neighbors) {
      assert.ok(byId.has(nId), `Region ${r.id} references missing neighbor ${nId}`);
      assert.ok(byId.get(nId).neighbors.includes(r.id), `Asymmetric neighbor: ${r.id} <-> ${nId}`);
    }
  }

  // Every declared neighbor pair must share at least 1 exact edge!
  for (const r of MAP_REGIONS) {
    for (const nId of r.neighbors) {
      const sharesEdge = [...edgeMap.values()].some(
        (owners) => owners.length === 2 && owners.includes(r.id) && owners.includes(nId)
      );
      assert.ok(sharesEdge, `Neighbor pair ${r.id}-${nId} does not share an exact SVG edge`);
    }
  }

  // Every shared edge must be declared in neighbors!
  for (const [edge, owners] of edgeMap.entries()) {
    assert.ok(owners.length <= 2, `Edge ${edge} shared by >2 regions: ${owners}`);
    if (owners.length === 2) {
      const [a, b] = owners;
      assert.ok(byId.get(a).neighbors.includes(b), `Shared edge ${edge} missing neighbor ${a}-${b}`);
    }
  }

  // BFS connectivity
  const visited = new Set();
  const q = [MAP_REGIONS[0].id];
  visited.add(q[0]);
  while (q.length) {
    const cur = q.shift();
    for (const n of byId.get(cur).neighbors) {
      if (!visited.has(n)) {
        visited.add(n);
        q.push(n);
      }
    }
  }
  assert.strictEqual(visited.size, MAP_REGIONS.length, 'Map graph must be connected');
  console.log('✅ Map integrity: 14 flush regions, exact shared borders, symmetric neighbors, connected graph');
}

function verifyQuestions() {
  const qPath = path.join(ROOT, 'src/data/questions.json');
  const data = JSON.parse(fs.readFileSync(qPath, 'utf8'));
  assert.ok(data.multipleChoice.length >= 150, 'Need >= 150 MC questions');
  assert.ok(data.estimation.length >= 60, 'Need >= 60 estimation questions');
  const mcIds = new Set(data.multipleChoice.map((q) => q.id));
  const estIds = new Set(data.estimation.map((q) => q.id));
  assert.strictEqual(mcIds.size, data.multipleChoice.length, 'Duplicate MC IDs found');
  assert.strictEqual(estIds.size, data.estimation.length, 'Duplicate estimation IDs found');
  for (const q of data.multipleChoice) {
    assert.strictEqual(q.options.length, 4, `MC ${q.id} must have 4 options`);
    assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3, `MC ${q.id} invalid correctIndex`);
  }
  const required = [
    ['Hány szék van az ifiteremben?', 11],
    ['Mennyi ideig tartott a leghosszabb istentisztelet (percben)?', 74],
    ['Hány helyszínen volt eddig istentisztelet?', 5],
    ['Mennyi Papos lakossága?', 800],
    ['Hány kilométer a Papos–Terény távolság?', 279],
  ];
  for (const [text, ans] of required) {
    const found = data.estimation.find((q) => q.question === text);
    assert.ok(found, `Missing required estimation question: ${text}`);
    assert.strictEqual(found.answer, ans, `Wrong answer for "${text}": got ${found.answer}`);
  }
  console.log(`✅ Questions integrity: ${data.multipleChoice.length} MC, ${data.estimation.length} estimation (all 5 custom verified)`);
  return data;
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ack: ${event}`)), 5000);
    socket.emit(event, payload, (res) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

function waitForConnect(socket) {
  return new Promise((resolve, reject) => {
    if (socket.connected) return resolve();
    const timer = setTimeout(() => reject(new Error('Socket connect timeout')), 5000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function waitForDisconnect(socket) {
  return new Promise((resolve) => {
    if (!socket.connected) return resolve();
    socket.once('disconnect', resolve);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  verifyMapData();
  const qBank = verifyQuestions();
  const mcById = Object.fromEntries(qBank.multipleChoice.map((q) => [q.id, q]));
  const estById = Object.fromEntries(qBank.estimation.map((q) => [q.id, q]));

  const serverProc = spawn(process.execPath, ['server/index.js', `--port=${PORT}`], {
    cwd: ROOT,
    env: { ...process.env, TUYA_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverErr = '';
  serverProc.stderr.on('data', (d) => { serverErr += d.toString(); });
  serverProc.stdout.on('data', (d) => { /* keep pipe drained */ });

  try {
    // Wait for health endpoint
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(`${BASE_URL}/api/health`);
        if (r.ok) {
          ready = true;
          break;
        }
      } catch {}
      await sleep(150);
    }
    assert.ok(ready, `Server did not start in time. stderr: ${serverErr}`);

    // Network info check
    const netResp = await fetch(`${BASE_URL}/api/network-info`).then((r) => r.json());
    assert.ok(netResp.lanIp && netResp.lanIp !== 'localhost', `Invalid LAN IP: ${netResp.lanIp}`);
    console.log(`✅ /api/network-info -> ${netResp.defaultBaseUrl}`);

    // Connect Host
    let host = ioClient(BASE_URL, { transports: ['websocket'] });
    await waitForConnect(host);
    let lastHostState = null;
    host.on('host:state', (s) => { lastHostState = s; });

    const created = await emitAck(host, 'host:create_room');
    assert.ok(created.ok && created.code.length === 5, 'Failed to create room');
    const code = created.code;

    // Shuffle 12 players into 3x4 teams
    const shuf = await emitAck(host, 'host:shuffle_teams', { roomCode: code });
    assert.ok(shuf.ok);
    await sleep(50);
    assert.deepStrictEqual(
      lastHostState.teams.map((t) => t.members.length),
      [4, 4, 4],
      'Expected 4 players per team'
    );
    console.log('✅ Random 3×4 team shuffle verified');

    // Host refresh / rejoin test
    host.disconnect();
    await sleep(50);
    host = ioClient(BASE_URL, { transports: ['websocket'] });
    await waitForConnect(host);
    host.on('host:state', (s) => { lastHostState = s; });
    const hostRejoin = await emitAck(host, 'host:rejoin', { roomCode: code });
    assert.ok(hostRejoin.ok && hostRejoin.state.code === code, 'Host rejoin failed');
    console.log('✅ Host refresh / rejoin preserved room state');

    // Join 3 players
    const redSock = ioClient(BASE_URL, { transports: ['websocket'] });
    const blueSock = ioClient(BASE_URL, { transports: ['websocket'] });
    const greenSock = ioClient(BASE_URL, { transports: ['websocket'] });
    await Promise.all([waitForConnect(redSock), waitForConnect(blueSock), waitForConnect(greenSock)]);

    const redJoin = await emitAck(redSock, 'player:join', { roomCode: code, teamId: 'red', teamName: 'Pirosok' });
    const blueJoin = await emitAck(blueSock, 'player:join', { roomCode: code, teamId: 'blue', teamName: 'Kékek' });
    const greenJoin = await emitAck(greenSock, 'player:join', { roomCode: code, teamId: 'green', teamName: 'Zöldek' });
    assert.ok(redJoin.ok && blueJoin.ok && greenJoin.ok, 'All 3 teams should join');

    const tokens = {
      red: redJoin.sessionToken,
      blue: blueJoin.sessionToken,
      green: greenJoin.sessionToken,
    };
    const sockets = { red: redSock, blue: blueSock, green: greenSock };
    const playerStates = {};
    for (const id of ['red', 'blue', 'green']) {
      sockets[id].on('player:state', (s) => { playerStates[id] = s; });
    }

    // Disconnect Red -> stays in room with connected: false -> rejoin
    sockets.red.disconnect();
    await sleep(120);
    assert.strictEqual(lastHostState.teams[0].joined, true, 'Red should remain joined after disconnect');
    assert.strictEqual(lastHostState.teams[0].connected, false, 'Red should show disconnected');

    sockets.red = ioClient(BASE_URL, { transports: ['websocket'] });
    await waitForConnect(sockets.red);
    sockets.red.on('player:state', (s) => { playerStates.red = s; });
    const redRejoin = await emitAck(sockets.red, 'player:rejoin', {
      roomCode: code,
      teamId: 'red',
      sessionToken: tokens.red,
    });
    assert.ok(redRejoin.ok, 'Red auto-rejoin should succeed');
    console.log('✅ Player disconnect persistence & auto-rejoin verified');

    // Takeover Blue from a new phone
    let blueKicked = false;
    sockets.blue.on('player:kicked', () => { blueKicked = true; });
    const blueDisconnectProm = waitForDisconnect(sockets.blue);
    const blueNew = ioClient(BASE_URL, { transports: ['websocket'] });
    await waitForConnect(blueNew);
    const takeRes = await emitAck(blueNew, 'player:takeover', {
      roomCode: code,
      teamId: 'blue',
      teamName: 'Kékek 2',
    });
    assert.ok(takeRes.ok && takeRes.sessionToken !== tokens.blue, 'Takeover should issue new token');
    await blueDisconnectProm;
    await sleep(60);
    assert.ok(blueKicked, 'Old Blue socket must be notified/kicked');
    sockets.blue = blueNew;
    tokens.blue = takeRes.sessionToken;
    sockets.blue.on('player:state', (s) => { playerStates.blue = s; });
    console.log('✅ Phone takeover verified (old socket disconnected, new token active)');

    // Start game -> BASE_SELECT -> test Undo -> random bases
    await emitAck(host, 'host:start_game', { roomCode: code });
    assert.strictEqual(lastHostState.phase, 'BASE_SELECT');
    await emitAck(host, 'host:click_region', { roomCode: code, regionId: '1' });
    assert.strictEqual(lastHostState.regions.find((r) => r.id === '1').owner, 'red');
    const undoRes = await emitAck(host, 'host:undo', { roomCode: code });
    assert.ok(undoRes.ok);
    assert.strictEqual(lastHostState.regions.find((r) => r.id === '1').owner, null, 'Undo should revert base click');
    await emitAck(host, 'host:random_bases', { roomCode: code });
    assert.strictEqual(lastHostState.phase, 'ROUND_PAUSE', 'Random bases should enter brief ROUND_PAUSE before expansion');
    await emitAck(host, 'host:next', { roomCode: code });
    assert.strictEqual(lastHostState.phase, 'EXPANSION_QUESTION', 'After pause should enter expansion');
    console.log('✅ Base select, Undo, Random bases, and ROUND_PAUSE verified');

    // Track used question IDs (zero repeats!)
    const seenEstIds = new Set();
    const seenMcIds = new Set();

    // Play full expansion phase until BATTLE_SELECT
    while (lastHostState.phase !== 'BATTLE_SELECT') {
      if (lastHostState.phase === 'ROUND_PAUSE') {
        await emitAck(host, 'host:next', { roomCode: code });
      } else if (lastHostState.phase === 'EXPANSION_QUESTION') {
        const q = lastHostState.currentQuestion;
        assert.ok(!seenEstIds.has(q.id), `Repeated estimation question: ${q.id}`);
        seenEstIds.add(q.id);
        const exact = estById[q.id].answer;
        // Red submits exact answer FIRST, Blue submits exact answer slightly later -> Red must win tie-break!
        await emitAck(sockets.red, 'player:submit_answer', { roomCode: code, teamId: 'red', sessionToken: tokens.red, value: exact });
        await sleep(30);
        await emitAck(sockets.blue, 'player:submit_answer', { roomCode: code, teamId: 'blue', sessionToken: tokens.blue, value: exact });
        await emitAck(sockets.green, 'player:submit_answer', { roomCode: code, teamId: 'green', sessionToken: tokens.green, value: exact + 50 });
        await sleep(50);
        // Must HOLD in EXPANSION_RESULT until Host clicks Next!
        assert.strictEqual(lastHostState.phase, 'EXPANSION_RESULT', 'Must hold on EXPANSION_RESULT');
        assert.strictEqual(lastHostState.lastResult.ranking[0].teamId, 'red', 'Faster exact guess should rank 1st');
        await emitAck(host, 'host:next', { roomCode: code });
      } else if (lastHostState.phase === 'EXPANSION_PICK') {
        const free = lastHostState.regions.find((r) => !r.owner);
        await emitAck(host, 'host:click_region', { roomCode: code, regionId: free.id });
      }
      await sleep(20);
    }
    console.log(`✅ Expansion phase completed (${seenEstIds.size} unique estimation Qs, ms tie-break & result hold verified)`);

    // Battle 1: Verify 3rd team is spectator, player state includes map + schedule + readable question (without answer leak!), & tie-breaker triggers!
    const attacker1 = lastHostState.battleState.attackerId;
    const targetId1 = lastHostState.validTargets[0];
    const target1 = lastHostState.regions.find((r) => r.id === targetId1);
    const defender1 = target1.owner;
    const spectator1 = ['red', 'blue', 'green'].find((id) => id !== attacker1 && id !== defender1);

    // Check player:state map + turn schedule during BATTLE_SELECT
    assert.strictEqual(playerStates[attacker1].regions.length, 14, 'Player state must include live 14 regions for read-only map');
    assert.ok(playerStates[attacker1].validTargets.includes(targetId1), 'Player state must include valid attack targets');
    assert.strictEqual(playerStates[attacker1].battleSchedule.rounds.length, 3, 'Player state must include full battle round schedule');
    assert.strictEqual(playerStates[attacker1].battleSchedule.rounds[0].turns[0].status, 'active', 'First battle turn must be active');

    await emitAck(host, 'host:click_region', { roomCode: code, regionId: targetId1 });
    assert.strictEqual(lastHostState.phase, 'BATTLE_MC_QUESTION');
    await sleep(50);
    assert.strictEqual(playerStates[spectator1].question.eligible, false, '3rd team must be spectator');
    assert.ok(playerStates[attacker1].question.question && playerStates[attacker1].question.options?.length === 4, 'Player phone must receive question text & 4 options');
    assert.strictEqual(playerStates[attacker1].question.correctIndex, undefined, 'Player phone must NEVER receive correctIndex before reveal');
    assert.strictEqual(playerStates[attacker1].question.answer, undefined, 'Player phone must NEVER receive answer before reveal');
    const mcQ1 = lastHostState.currentQuestion;
    assert.ok(!seenMcIds.has(mcQ1.id), `Repeated MC question: ${mcQ1.id}`);
    seenMcIds.add(mcQ1.id);
    const correctIdx1 = mcById[mcQ1.id].correctIndex;

    // Both correct -> tiebreaker!
    await emitAck(sockets[attacker1], 'player:submit_answer', { roomCode: code, teamId: attacker1, sessionToken: tokens[attacker1], value: correctIdx1 });
    await emitAck(sockets[defender1], 'player:submit_answer', { roomCode: code, teamId: defender1, sessionToken: tokens[defender1], value: correctIdx1 });
    await sleep(50);
    assert.strictEqual(lastHostState.phase, 'BATTLE_MC_RESULT');
    assert.strictEqual(lastHostState.lastResult.needsTiebreaker, true, 'Both correct must trigger tie-breaker');
    await emitAck(host, 'host:next', { roomCode: code });
    assert.strictEqual(lastHostState.phase, 'BATTLE_TIEBREAKER');

    const tbQ = lastHostState.currentQuestion;
    assert.ok(!seenEstIds.has(tbQ.id), `Repeated estimation question in tiebreaker: ${tbQ.id}`);
    seenEstIds.add(tbQ.id);
    const tbAns = estById[tbQ.id].answer;
    await emitAck(sockets[attacker1], 'player:submit_answer', { roomCode: code, teamId: attacker1, sessionToken: tokens[attacker1], value: tbAns });
    await emitAck(sockets[defender1], 'player:submit_answer', { roomCode: code, teamId: defender1, sessionToken: tokens[defender1], value: tbAns + 999 });
    await sleep(50);
    assert.strictEqual(lastHostState.phase, 'BATTLE_RESULT');
    assert.strictEqual(lastHostState.lastResult.winnerId, attacker1);
    await emitAck(host, 'host:next', { roomCode: code });
    console.log('✅ Battle MC spectator view + both-correct tie-breaker verified');

    // Test manual score correction +100
    const beforeScore = lastHostState.teams.find((t) => t.id === 'red').score;
    await emitAck(host, 'host:adjust_score', { roomCode: code, teamId: 'red', delta: 100 });
    await sleep(30);
    const afterScore = lastHostState.teams.find((t) => t.id === 'red').score;
    assert.strictEqual(afterScore, beforeScore + 100, 'Manual score adjustment failed');
    console.log('✅ Manual score adjustment (+100) verified');

    // Test Continuous Base Siege Streak (3-HP elimination in one attack + stopping on miss)
    const { GameManager } = await import('../server/gameEngine.js');
    const gm = new GameManager();
    const r2 = gm.createRoom('host2');
    gm.startGame(r2);
    // Manually assign bases & fill map so Red attacks Blue's base directly
    r2.regions.forEach((reg, idx) => {
      if (idx === 0) { reg.owner = 'red'; reg.isBase = true; reg.baseHp = 3; reg.points = 1000; }
      else if (idx === 1) { reg.owner = 'blue'; reg.isBase = true; reg.baseHp = 3; reg.points = 1000; }
      else if (idx === 2) { reg.owner = 'blue'; reg.isBase = false; reg.baseHp = 0; reg.points = 200; }
      else { reg.owner = 'green'; reg.isBase = reg.id === '10'; reg.baseHp = reg.isBase ? 3 : 0; reg.points = reg.isBase ? 1000 : 200; }
    });
    gm.recalcScores(r2);
    r2.battleState = { order: ['red', 'blue', 'green'], currentRound: 1, currentTurnIdx: 0, attackerId: 'red', defenderId: null, targetRegionId: null };
    r2.phase = 'BATTLE_SELECT';

    // Click Blue's base ONCE!
    gm.clickRegion(r2, '2');
    assert.strictEqual(r2.phase, 'BATTLE_MC_QUESTION');

    // Hit 1: Red wins MC -> siege continues automatically on hostNext()!
    const sq1 = r2.currentQuestion;
    gm.submitAnswer(r2, 'red', sq1.correctIndex);
    gm.submitAnswer(r2, 'blue', (sq1.correctIndex + 1) % 4);
    assert.strictEqual(r2.phase, 'BATTLE_MC_RESULT');
    assert.strictEqual(r2.regions.find((x) => x.id === '2').baseHp, 2);
    assert.strictEqual(r2.lastResult.impact.siegeContinues, true, 'Siege must continue after 1st hit');
    gm.hostNext(r2);
    assert.strictEqual(r2.phase, 'BATTLE_MC_QUESTION', 'hostNext must immediately start 2nd siege MC question');
    assert.strictEqual(r2.battleState.attackerId, 'red', 'Same attacker stays active during siege');

    // Hit 2: Both correct -> tiebreaker -> Red wins tiebreaker -> siege STILL continues!
    const sq2 = r2.currentQuestion;
    gm.submitAnswer(r2, 'red', sq2.correctIndex);
    gm.submitAnswer(r2, 'blue', sq2.correctIndex);
    assert.strictEqual(r2.lastResult.needsTiebreaker, true);
    gm.hostNext(r2);
    assert.strictEqual(r2.phase, 'BATTLE_TIEBREAKER');
    const stb = r2.currentQuestion;
    gm.submitAnswer(r2, 'red', stb.answer);
    gm.submitAnswer(r2, 'blue', stb.answer + 999);
    assert.strictEqual(r2.phase, 'BATTLE_RESULT');
    assert.strictEqual(r2.regions.find((x) => x.id === '2').baseHp, 1);
    assert.strictEqual(r2.lastResult.impact.siegeContinues, true, 'Siege must continue after tiebreaker hit');
    gm.hostNext(r2);
    assert.strictEqual(r2.phase, 'BATTLE_MC_QUESTION', 'hostNext must immediately start 3rd siege MC question');

    // Hit 3: Red wins MC -> Blue eliminated & ALL Blue regions flip to Red!
    const sq3 = r2.currentQuestion;
    gm.submitAnswer(r2, 'red', sq3.correctIndex);
    gm.submitAnswer(r2, 'blue', (sq3.correctIndex + 1) % 4);
    assert.strictEqual(r2.teams.blue.eliminated, true, 'Blue must be eliminated after 3 hits');
    assert.strictEqual(r2.regions.filter((x) => x.owner === 'blue').length, 0, 'All Blue regions must flip to Red');
    assert.strictEqual(r2.regions.find((x) => x.id === '3').owner, 'red', 'Blue secondary region must flip to Red');
    assert.strictEqual(r2.lastResult.impact.baseDestroyed, true);
    assert.ok(!r2.lastResult.impact.siegeContinues, 'Siege ends once base is destroyed');
    gm.hostNext(r2);
    assert.strictEqual(r2.phase, 'BATTLE_SELECT', 'After base destroyed, moves to next turn');

    // Also verify siege STOPS when attacker loses a question mid-siege
    const r3 = gm.createRoom('host3');
    gm.startGame(r3);
    r3.regions.forEach((reg, idx) => {
      if (idx === 0) { reg.owner = 'red'; reg.isBase = true; reg.baseHp = 3; reg.points = 1000; }
      else if (idx === 1) { reg.owner = 'blue'; reg.isBase = true; reg.baseHp = 3; reg.points = 1000; }
      else { reg.owner = 'green'; reg.isBase = reg.id === '10'; reg.baseHp = reg.isBase ? 3 : 0; reg.points = reg.isBase ? 1000 : 200; }
    });
    gm.recalcScores(r3);
    r3.battleState = { order: ['red', 'blue', 'green'], currentRound: 1, currentTurnIdx: 0, attackerId: 'red', defenderId: null, targetRegionId: null };
    r3.phase = 'BATTLE_SELECT';
    gm.clickRegion(r3, '2');
    gm.submitAnswer(r3, 'red', r3.currentQuestion.correctIndex);
    gm.submitAnswer(r3, 'blue', (r3.currentQuestion.correctIndex + 1) % 4);
    gm.hostNext(r3); // 2nd siege question
    assert.strictEqual(r3.phase, 'BATTLE_MC_QUESTION');
    // Now Red misses!
    gm.submitAnswer(r3, 'red', (r3.currentQuestion.correctIndex + 1) % 4);
    gm.submitAnswer(r3, 'blue', r3.currentQuestion.correctIndex);
    assert.ok(!r3.lastResult.impact.siegeContinues, 'Siege must stop when attacker loses');
    gm.hostNext(r3);
    assert.strictEqual(r3.phase, 'BATTLE_SELECT', 'Turn must advance after failed siege question');
    assert.strictEqual(r3.battleState.attackerId, 'blue', 'Next team in order takes turn');

    // Verify cross-game anti-repeat: Game 2 on same GameManager must NEVER repeat Game 1 questions!
    const r4 = gm.createRoom('host4');
    const game1Est = new Set();
    const game1Mc = new Set();
    for (let i = 0; i < 6; i++) game1Est.add(gm.drawQuestion(r4, 'estimation').id);
    for (let i = 0; i < 10; i++) game1Mc.add(gm.drawQuestion(r4, 'mc').id);
    gm.newGame(r4);
    for (let i = 0; i < 6; i++) {
      const q = gm.drawQuestion(r4, 'estimation');
      assert.ok(!game1Est.has(q.id), `Cross-game repeat estimation Q: ${q.id}`);
    }
    for (let i = 0; i < 10; i++) {
      const q = gm.drawQuestion(r4, 'mc');
      assert.ok(!game1Mc.has(q.id), `Cross-game repeat MC Q: ${q.id}`);
    }

    gm.destroy();
    console.log('✅ Continuous base siege streak (3-hit sweep + stop on miss) & cross-game zero-repeat verified');

    // End game now button
    await emitAck(host, 'host:end_game', { roomCode: code });
    await sleep(40);
    assert.strictEqual(lastHostState.phase, 'GAME_OVER');
    assert.strictEqual(lastHostState.rankings.length, 3);
    console.log('✅ "Játék lezárása most" -> GAME_OVER rankings verified');

    // Cleanup sockets
    host.disconnect();
    Object.values(sockets).forEach((s) => s.disconnect());
    console.log('\n🎉 ALL E2E TESTS PASSED!');
  } finally {
    serverProc.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error('❌ E2E FAILED:', err);
  process.exit(1);
});
