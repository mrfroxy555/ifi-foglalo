import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import { io as ioClient } from 'socket.io-client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = 39875;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const qBank = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/questions.json'), 'utf8'));
const mcById = Object.fromEntries(qBank.multipleChoice.map((q) => [q.id, q]));
const estById = Object.fromEntries(qBank.estimation.map((q) => [q.id, q]));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const emitAck = (s, ev, payload) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout: ${ev}`)), 6000);
    s.emit(ev, payload, (res) => {
      clearTimeout(t);
      resolve(res);
    });
  });

const waitConnect = (s) =>
  new Promise((resolve, reject) => {
    if (s.connected) return resolve();
    const t = setTimeout(() => reject(new Error('Connect timeout')), 6000);
    s.once('connect', () => {
      clearTimeout(t);
      resolve();
    });
  });

async function checkLiveRender() {
  try {
    const r = await fetch('https://ifi-foglalo.onrender.com/api/health', { signal: AbortSignal.timeout(8000) });
    const json = await r.json();
    console.log(`🌐 Éles Render szerver: HTTP ${r.status}, ${JSON.stringify(json)}`);
  } catch (err) {
    console.log(`🌐 Éles Render szerver ellenőrzés: ${err.message} (lehet még épp deployol/ébred)`);
  }
}

async function runSimulation() {
  console.log('=== IFI FOGLALÓ — TELJES MECCS SZIMULÁCIÓS TESZT ===\n');
  await checkLiveRender();

  const srv = spawn(process.execPath, ['server/index.js', `--port=${PORT}`], {
    cwd: ROOT,
    env: { ...process.env, TUYA_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const socketsToClose = [];
  const connect = async () => {
    const s = ioClient(BASE_URL, { transports: ['websocket'] });
    socketsToClose.push(s);
    await waitConnect(s);
    return s;
  };

  try {
    let up = false;
    for (let i = 0; i < 40; i++) {
      try {
        if ((await fetch(`${BASE_URL}/api/health`)).ok) {
          up = true;
          break;
        }
      } catch {}
      await sleep(150);
    }
    assert.ok(up, 'Local server failed to start');

    // 1. LOBBY + TEAM SHUFFLE + JOIN
    let host = await connect();
    let hostState = null;
    host.on('host:state', (s) => { hostState = s; });

    const created = await emitAck(host, 'host:create_room');
    const code = created.code;
    console.log(`1. Lobbi létrehozva: szobakód = ${code}`);

    // Toggle 1 player out and back in
    await emitAck(host, 'host:toggle_player', { roomCode: code, playerId: 'abel' });
    await sleep(30);
    assert.strictEqual(hostState.activePlayerIds.length, 11);
    await emitAck(host, 'host:toggle_player', { roomCode: code, playerId: 'abel' });
    await emitAck(host, 'host:shuffle_teams', { roomCode: code });
    await emitAck(host, 'host:update_settings', { roomCode: code, settings: { battleRoundsPerTeam: 3 } });
    await sleep(40);

    const allMembers = hostState.teams.flatMap((t) => t.members.map((m) => m.name));
    assert.strictEqual(new Set(allMembers).size, 12, 'All 12 unique players must be distributed');
    console.log(
      '   Csapatsorsolás (3×4):',
      hostState.teams.map((t) => `${t.label}=[${t.members.map((m) => m.name).join(', ')}]`).join(' | ')
    );

    const teamSockets = {
      red: await connect(),
      blue: await connect(),
      green: await connect(),
    };
    const teamStates = {};
    const tokens = {};
    for (const [id, name] of [
      ['red', 'Piros Sasok'],
      ['blue', 'Kék Farkasok'],
      ['green', 'Zöld Medvék'],
    ]) {
      const res = await emitAck(teamSockets[id], 'player:join', { roomCode: code, teamId: id, teamName: name });
      assert.ok(res.ok, `Join failed for ${id}`);
      tokens[id] = res.sessionToken;
      teamStates[id] = res.state;
      teamSockets[id].on('player:state', (s) => { teamStates[id] = s; });
    }
    console.log('   Mind a 3 csapat csatlakozott (Piros Sasok, Kék Farkasok, Zöld Medvék).');

    // 2. BASE SELECT + UNDO
    await emitAck(host, 'host:start_game', { roomCode: code });
    assert.strictEqual(hostState.phase, 'BASE_SELECT');
    await emitAck(host, 'host:click_region', { roomCode: code, regionId: '4' }); // misclick!
    assert.strictEqual(hostState.regions.find((r) => r.id === '4').owner, 'red');
    await emitAck(host, 'host:undo', { roomCode: code });
    assert.strictEqual(hostState.regions.find((r) => r.id === '4').owner, null);
    // Assign balanced bases: 1 (red), 5 (blue), 10 (green)
    await emitAck(host, 'host:click_region', { roomCode: code, regionId: '1' });
    await emitAck(host, 'host:click_region', { roomCode: code, regionId: '5' });
    await emitAck(host, 'host:click_region', { roomCode: code, regionId: '10' });
    await sleep(40);
    assert.strictEqual(hostState.phase, 'ROUND_PAUSE', 'Should hold brief dramatic pause after 3rd base');
    await emitAck(host, 'host:next', { roomCode: code });
    await sleep(40);
    assert.strictEqual(hostState.phase, 'EXPANSION_QUESTION');
    console.log('2. Bázisválasztás + Undo + hatásszünet teszt OK (Bázisok: Piros=#1, Kék=#5, Zöld=#10).');

    // 3. FULL EXPANSION PHASE (with tie-break, timeout, undo, reconnect & takeover!)
    const usedEst = new Set();
    const usedMc = new Set();
    let expRound = 0;
    let testedPickUndo = false;
    let testedDisconnectRejoin = false;
    let testedTakeover = false;

    while (hostState.phase !== 'BATTLE_SELECT') {
      if (hostState.phase === 'ROUND_PAUSE') {
        await emitAck(host, 'host:next', { roomCode: code });
      } else if (hostState.phase === 'EXPANSION_QUESTION') {
        expRound++;
        const q = hostState.currentQuestion;
        assert.ok(!usedEst.has(q.id), `Duplicate estimation Q: ${q.id}`);
        usedEst.add(q.id);
        const exact = estById[q.id].answer;

        if (expRound === 1) {
          // Test ms tie-break: Blue & Red guess exact same value, Blue is faster! Green doesn't answer (timeout/force_reveal)!
          await emitAck(teamSockets.blue, 'player:submit_answer', { roomCode: code, teamId: 'blue', sessionToken: tokens.blue, value: exact });
          await sleep(45);
          await emitAck(teamSockets.red, 'player:submit_answer', { roomCode: code, teamId: 'red', sessionToken: tokens.red, value: exact });
          // Pause, resume, then force reveal simulating timeout for Green
          await emitAck(host, 'host:timer_action', { roomCode: code, action: 'pause' });
          assert.strictEqual(hostState.timer.running, false);
          await emitAck(host, 'host:timer_action', { roomCode: code, action: 'resume' });
          assert.strictEqual(hostState.timer.running, true);
          await emitAck(host, 'host:timer_action', { roomCode: code, action: 'force_reveal' });
          await sleep(40);
          assert.strictEqual(hostState.phase, 'EXPANSION_RESULT');
          assert.strictEqual(hostState.lastResult.ranking[0].teamId, 'blue', 'Faster exact guess (Blue) must be 1st');
          assert.strictEqual(hostState.lastResult.ranking[1].teamId, 'red', 'Slower exact guess (Red) must be 2nd');
          assert.strictEqual(hostState.lastResult.ranking[2].answered, false, 'Green timed out');
          console.log(`3.${expRound} Terjeszkedés kör: ms döntetlen + timeout teszt OK (1. Kék +2, 2. Piros +1, 3. Zöld nem tippelt).`);
        } else {
          // Test skip question once in round 2
          if (expRound === 2) {
            await emitAck(host, 'host:skip_question', { roomCode: code });
            await sleep(30);
            const q2 = hostState.currentQuestion;
            assert.notStrictEqual(q2.id, q.id, 'Skip must draw a different question');
            assert.ok(!usedEst.has(q2.id), `Duplicate estimation Q after skip: ${q2.id}`);
            usedEst.add(q2.id);
          }
          const curQ = hostState.currentQuestion;
          const ans = estById[curQ.id].answer;
          // Vary winner across rounds so all teams expand
          const order = expRound === 2 ? ['green', 'red', 'blue'] : ['red', 'green', 'blue'];
          await emitAck(teamSockets[order[0]], 'player:submit_answer', { roomCode: code, teamId: order[0], sessionToken: tokens[order[0]], value: ans });
          await emitAck(teamSockets[order[1]], 'player:submit_answer', { roomCode: code, teamId: order[1], sessionToken: tokens[order[1]], value: ans + 2 });
          await emitAck(teamSockets[order[2]], 'player:submit_answer', { roomCode: code, teamId: order[2], sessionToken: tokens[order[2]], value: ans + 15 });
          await sleep(40);
          assert.strictEqual(hostState.phase, 'EXPANSION_RESULT');
          console.log(`3.${expRound} Terjeszkedés kör OK (1. ${order[0]}, 2. ${order[1]}).`);
        }
        await emitAck(host, 'host:next', { roomCode: code });
      } else if (hostState.phase === 'EXPANSION_PICK') {
        const free = hostState.regions.find((r) => !r.owner);
        assert.ok(free, 'Expected free region');
        if (!testedPickUndo) {
          testedPickUndo = true;
          await emitAck(host, 'host:click_region', { roomCode: code, regionId: free.id });
          await emitAck(host, 'host:undo', { roomCode: code });
          assert.strictEqual(hostState.regions.find((r) => r.id === free.id).owner, null);
        }
        await emitAck(host, 'host:click_region', { roomCode: code, regionId: free.id });
      }
      await sleep(20);
    }

    assert.strictEqual(hostState.freeRegionCount, 0, 'All 10 regions must be owned before Battle phase');
    console.log(
      '   Térkép megtelt! Területek:',
      hostState.teams.map((t) => `${t.label}=${t.territoryCount} (${t.score} pt)`).join(', ')
    );

    // Mid-game resilience tests: Host refresh, Player Wi-Fi drop + auto-rejoin, Phone Takeover!
    host.disconnect();
    await sleep(40);
    host = await connect();
    host.on('host:state', (s) => { hostState = s; });
    const hRejoin = await emitAck(host, 'host:rejoin', { roomCode: code });
    assert.ok(hRejoin.ok && hRejoin.state.phase === 'BATTLE_SELECT');

    teamSockets.red.disconnect();
    await sleep(80);
    assert.strictEqual(hostState.teams.find((t) => t.id === 'red').connected, false);
    assert.strictEqual(hostState.teams.find((t) => t.id === 'red').joined, true);
    teamSockets.red = await connect();
    teamSockets.red.on('player:state', (s) => { teamStates.red = s; });
    const rRejoin = await emitAck(teamSockets.red, 'player:rejoin', { roomCode: code, teamId: 'red', sessionToken: tokens.red });
    assert.ok(rRejoin.ok);
    testedDisconnectRejoin = true;

    let blueKicked = false;
    teamSockets.blue.on('player:kicked', () => { blueKicked = true; });
    const newBlue = await connect();
    const take = await emitAck(newBlue, 'player:takeover', { roomCode: code, teamId: 'blue', teamName: 'Kék Farkasok' });
    assert.ok(take.ok);
    await sleep(60);
    assert.ok(blueKicked, 'Old Blue socket must be kicked on takeover');
    teamSockets.blue = newBlue;
    tokens.blue = take.sessionToken;
    teamSockets.blue.on('player:state', (s) => { teamStates.blue = s; });
    testedTakeover = true;
    console.log(`4. Hibatűrés OK (Host frissítés, Piros Wi-Fi szakadás+rejoin=${testedDisconnectRejoin}, Kék telefon-átvétel=${testedTakeover}).`);

    // 5. FULL 3-ROUND BATTLE PHASE (testing all outcomes: win, defense, both-wrong, tiebreaker, spectator block, base damage!)
    let battleNum = 0;
    const scenarioList = ['att_win', 'both_correct_att_win', 'def_win', 'both_wrong', 'both_correct_def_win', 'att_win', 'att_win', 'def_win', 'att_win'];

    while (hostState.phase !== 'GAME_OVER') {
      assert.strictEqual(hostState.phase, 'BATTLE_SELECT', `Unexpected phase: ${hostState.phase}`);
      battleNum++;
      const attackerId = hostState.battleState.attackerId;
      const targets = hostState.validTargets;
      assert.ok(targets.length > 0, 'Attacker must have valid targets');

      // Prefer a base target on battle 6 to test base siege damage
      const baseTarget = targets.find((id) => hostState.regions.find((r) => r.id === id)?.isBase);
      const targetId = battleNum >= 6 && baseTarget ? baseTarget : targets[0];
      const targetRegion = hostState.regions.find((r) => r.id === targetId);
      const defenderId = targetRegion.owner;
      const spectatorId = ['red', 'blue', 'green'].find((id) => id !== attackerId && id !== defenderId);

      await emitAck(host, 'host:click_region', { roomCode: code, regionId: targetId });
      await sleep(30);
      assert.strictEqual(hostState.phase, 'BATTLE_MC_QUESTION');

      // Loop handles continuous base siege streak!
      let siegeStep = 0;
      while (hostState.phase === 'BATTLE_MC_QUESTION') {
        siegeStep++;
        // Verify 3rd team is spectator and blocked from answering
        assert.strictEqual(teamStates[spectatorId].question.eligible, false);
        const blocked = await emitAck(teamSockets[spectatorId], 'player:submit_answer', {
          roomCode: code,
          teamId: spectatorId,
          sessionToken: tokens[spectatorId],
          value: 0,
        });
        assert.strictEqual(blocked.ok, false, 'Spectator answer must be rejected');

        const q = hostState.currentQuestion;
        assert.ok(!usedMc.has(q.id), `Duplicate MC question: ${q.id}`);
        usedMc.add(q.id);
        const right = mcById[q.id].correctIndex;
        const wrong = (right + 1) % 4;
        // On a continued siege step, let attacker keep winning to test full 3-hit sweep!
        const scenario = siegeStep > 1 ? 'att_win' : scenarioList[(battleNum - 1) % scenarioList.length];

        let attVal = right;
        let defVal = wrong;
        if (scenario === 'def_win') { attVal = wrong; defVal = right; }
        else if (scenario === 'both_wrong') { attVal = wrong; defVal = wrong; }
        else if (scenario.startsWith('both_correct')) { attVal = right; defVal = right; }

        await emitAck(teamSockets[attackerId], 'player:submit_answer', { roomCode: code, teamId: attackerId, sessionToken: tokens[attackerId], value: attVal });
        await emitAck(teamSockets[defenderId], 'player:submit_answer', { roomCode: code, teamId: defenderId, sessionToken: tokens[defenderId], value: defVal });
        await sleep(35);
        assert.strictEqual(hostState.phase, 'BATTLE_MC_RESULT');

        if (scenario.startsWith('both_correct')) {
          assert.strictEqual(hostState.lastResult.needsTiebreaker, true);
          await emitAck(host, 'host:next', { roomCode: code });
          await sleep(30);
          assert.strictEqual(hostState.phase, 'BATTLE_TIEBREAKER');
          const tbQ = hostState.currentQuestion;
          assert.ok(!usedEst.has(tbQ.id), `Duplicate est Q in tiebreaker: ${tbQ.id}`);
          usedEst.add(tbQ.id);
          const exact = estById[tbQ.id].answer;
          const attGuess = scenario === 'both_correct_att_win' ? exact : exact + 50;
          const defGuess = scenario === 'both_correct_att_win' ? exact + 50 : exact;
          await emitAck(teamSockets[attackerId], 'player:submit_answer', { roomCode: code, teamId: attackerId, sessionToken: tokens[attackerId], value: attGuess });
          await emitAck(teamSockets[defenderId], 'player:submit_answer', { roomCode: code, teamId: defenderId, sessionToken: tokens[defenderId], value: defGuess });
          await sleep(35);
          assert.strictEqual(hostState.phase, 'BATTLE_RESULT');
        }

        const outcome = hostState.lastResult.impact?.baseDestroyed
          ? 'VÁR ELESETT (MINDEN TERÜLET ÁTKERÜLT!)'
          : hostState.lastResult.impact?.siegeContinues
          ? `VÁR TALÁLAT (${hostState.lastResult.impact.baseHpAfter}/3) -> OSTROM FOLYTATÓDIK`
          : hostState.lastResult.winnerId === attackerId
          ? 'TÁMADÓ NYERT'
          : 'VÉDŐ MEGVÉDTE';
        console.log(
          `   Harc #${battleNum}${siegeStep > 1 ? `.${siegeStep}` : ''} (${hostState.battleState.currentRound}. kör): ${attackerId} ⚔️ ${defenderId} (#${targetId}${targetRegion.isBase ? ' BÁZIS' : ''}) [${scenario}] -> ${outcome}`
        );
        await emitAck(host, 'host:next', { roomCode: code });
        await sleep(25);
      }
    }

    // 6. FINAL GAME_OVER + NEW GAME RESET
    assert.strictEqual(hostState.phase, 'GAME_OVER');
    console.log('\n5. Végeredmény (GAME_OVER):');
    hostState.rankings.forEach((t, i) => {
      console.log(`   ${i + 1}. hely: ${t.name} — ${t.score} pt (${t.territoryCount} terület${t.eliminated ? ', kiesett' : ''})`);
    });

    // Test New Game reset keeping connected teams
    await emitAck(host, 'host:new_game', { roomCode: code });
    await sleep(30);
    assert.strictEqual(hostState.phase, 'LOBBY');
    assert.strictEqual(hostState.teams.filter((t) => t.connected).length, 3, 'All 3 teams must remain connected after New Game');
    console.log(`6. Új játék reset OK (mind a 3 csapat online maradt). Felhasznált egyedi kérdések: ${usedMc.size} MC, ${usedEst.size} tippelős.`);
    console.log('\n🎉 TELJES SZIMULÁCIÓ 100% SIKERES!');
  } finally {
    socketsToClose.forEach((s) => s.disconnect());
    srv.kill('SIGTERM');
  }
}

runSimulation().catch((err) => {
  console.error('❌ SZIMULÁCIÓ HIBA:', err);
  process.exit(1);
});
