import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Egyszerű .env betöltő lokális futtatáshoz (Renderen a környezeti változókból jön)
function loadLocalEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}
loadLocalEnv();

const ENDPOINTS = {
  eu: 'https://openapi.tuyaeu.com',
  us: 'https://openapi.tuyaus.com',
  cn: 'https://openapi.tuyacn.com',
  in: 'https://openapi.tuyain.com',
};

// Színpaletta HSV formátumban:
// v2 (colour_data_v2): h: 0..360, s: 0..1000, v: 10..1000
// v1 (colour_data):    h: 0..360, s: 0..255,  v: 0..255
const COLOR_PRESETS = {
  red: { name: 'Piros', h: 0, s: 1000, v: 1000 },
  blue: { name: 'Kék', h: 225, s: 1000, v: 1000 },
  green: { name: 'Zöld', h: 125, s: 1000, v: 1000 },
  gold: { name: 'Arany', h: 42, s: 900, v: 950 },
  purple: { name: 'Lila', h: 280, s: 950, v: 950 },
  warm: { name: 'Meleg fehér', white: true, bright: 900, temp: 450 },
};

function sha256Hex(text) {
  return crypto.createHash('sha256').update(text || '', 'utf8').digest('hex');
}

function hmacSha256Upper(secret, text) {
  return crypto.createHmac('sha256', secret).update(text, 'utf8').digest('hex').toUpperCase();
}

export class TuyaLightController {
  constructor() {
    this.disabled = process.env.TUYA_DISABLED === '1';
    this.accessId = (process.env.TUYA_ACCESS_ID || '').trim();
    this.accessSecret = (process.env.TUYA_ACCESS_SECRET || '').trim();
    this.region = (process.env.TUYA_REGION || 'eu').trim().toLowerCase();
    this.baseUrl = ENDPOINTS[this.region] || ENDPOINTS.eu;
    this.deviceIds = (process.env.TUYA_DEVICE_ID || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    this.deviceName = (process.env.TUYA_DEVICE_NAME || 'Lamp').trim();

    this.token = null;
    this.tokenExpiresAt = 0;
    this.deviceProfiles = new Map(); // id -> { name, switchCode, workModeCode, colourCode, brightCode, tempCode, isV2 }
    this.lastColorKey = null;
    this.lastSentAt = 0;
    this.enabled = true;
    this.initPromise = null;
  }

  isConfigured() {
    return !this.disabled && Boolean(this.accessId && this.accessSecret);
  }

  getStatus() {
    return {
      configured: this.isConfigured(),
      enabled: this.enabled,
      deviceCount: this.deviceIds.length,
      deviceNames: [...this.deviceProfiles.values()].map((p) => p.name),
      lastColor: this.lastColorKey,
    };
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
    if (this.enabled && this.lastColorKey) {
      const key = this.lastColorKey;
      this.lastColorKey = null;
      this.setPreset(key).catch(() => {});
    }
  }

  async request(method, urlPath, bodyObj = null, needsToken = true) {
    if (!this.isConfigured()) {
      throw new Error('Tuya credentials not configured');
    }
    const token = needsToken ? await this.getAccessToken() : '';
    const t = Date.now().toString();
    const bodyStr = bodyObj ? JSON.stringify(bodyObj) : '';
    const contentHash = sha256Hex(bodyStr);

    // Tuya requires query parameters sorted alphabetically in canonical path
    let canonicalPath = urlPath;
    if (urlPath.includes('?')) {
      const [p, q] = urlPath.split('?');
      const params = new URLSearchParams(q);
      const sorted = [...params.entries()].sort((a, b) => a[0].localeCompare(b[0]));
      canonicalPath = `${p}?${sorted.map(([k, v]) => `${k}=${v}`).join('&')}`;
    }

    const stringToSign = [method.toUpperCase(), contentHash, '', canonicalPath].join('\n');
    const signStr = this.accessId + token + t + stringToSign;
    const sign = hmacSha256Upper(this.accessSecret, signStr);

    const headers = {
      client_id: this.accessId,
      sign,
      t,
      sign_method: 'HMAC-SHA256',
    };
    if (token) headers.access_token = token;
    if (bodyStr) headers['Content-Type'] = 'application/json';

    const resp = await fetch(`${this.baseUrl}${canonicalPath}`, {
      method: method.toUpperCase(),
      headers,
      body: bodyStr || undefined,
      signal: AbortSignal.timeout(8000),
    });
    const data = await resp.json();
    if (!data.success) {
      // Retry once if token expired (code 1010)
      if (needsToken && (data.code === 1010 || data.code === 1011)) {
        this.token = null;
        this.tokenExpiresAt = 0;
        return this.request(method, urlPath, bodyObj, true);
      }
      throw new Error(`Tuya API error ${data.code}: ${data.msg}`);
    }
    return data.result;
  }

  async getAccessToken() {
    if (this.token && Date.now() < this.tokenExpiresAt - 60_000) {
      return this.token;
    }
    const res = await this.request('GET', '/v1.0/token?grant_type=1', null, false);
    this.token = res.access_token;
    this.tokenExpiresAt = Date.now() + (res.expire_time || 7200) * 1000;
    return this.token;
  }

  async listDevices() {
    // Try v2.0 cloud thing list first, fallback to v1.0 associated-users/devices
    try {
      const res = await this.request('GET', '/v2.0/cloud/thing/device?page_size=20');
      if (Array.isArray(res) && res.length > 0) return res;
    } catch {}
    try {
      const res = await this.request('GET', '/v1.0/iot-01/associated-users/devices?size=20');
      if (res?.devices) return res.devices;
      if (Array.isArray(res)) return res;
    } catch {}
    try {
      const res = await this.request('GET', '/v1.3/iot-03/devices?page_size=20');
      if (res?.list) return res.list;
    } catch {}
    return [];
  }

  async inspectDevice(deviceId, fallbackName = 'Lamp') {
    let fnList = [];
    let name = fallbackName;
    try {
      const info = await this.request('GET', `/v1.0/iot-03/devices/${deviceId}`);
      if (info?.name) name = info.name;
    } catch {}
    try {
      const fns = await this.request('GET', `/v1.0/iot-03/devices/${deviceId}/functions`);
      fnList = fns?.functions || [];
    } catch {}

    const codes = new Set(fnList.map((f) => f.code));
    const hasColourV2 = codes.has('colour_data_v2');
    const hasColourV1 = codes.has('colour_data');
    const switchCode = codes.has('switch_led')
      ? 'switch_led'
      : codes.has('switch_1')
      ? 'switch_1'
      : 'switch_led';
    const workModeCode = codes.has('work_mode') ? 'work_mode' : null;
    const colourCode = hasColourV2 ? 'colour_data_v2' : hasColourV1 ? 'colour_data' : 'colour_data_v2';
    const brightCode = codes.has('bright_value_v2')
      ? 'bright_value_v2'
      : codes.has('bright_value')
      ? 'bright_value'
      : null;
    const tempCode = codes.has('temp_value_v2')
      ? 'temp_value_v2'
      : codes.has('temp_value')
      ? 'temp_value'
      : null;

    const profile = {
      id: deviceId,
      name,
      switchCode,
      workModeCode,
      colourCode,
      brightCode,
      tempCode,
      isV2: colourCode === 'colour_data_v2',
      availableCodes: [...codes],
    };
    this.deviceProfiles.set(deviceId, profile);
    return profile;
  }

  async ensureInitialized() {
    if (!this.isConfigured()) return false;
    if (this.deviceIds.length > 0 && this.deviceProfiles.size >= this.deviceIds.length) {
      return true;
    }
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        if (this.deviceIds.length === 0) {
          const all = await this.listDevices();
          const lights = all.filter((d) => d.category === 'dj' || d.category === 'dd' || d.category === 'fwd');
          const pool = lights.length ? lights : all;
          const targetLower = this.deviceName.toLowerCase();
          const exact = pool.filter(
            (d) =>
              (d.customName || '').trim().toLowerCase() === targetLower ||
              (d.name || '').trim().toLowerCase() === targetLower
          );
          const partial = exact.length
            ? exact
            : pool.filter(
                (d) =>
                  (d.customName || '').toLowerCase().includes(targetLower) ||
                  (d.name || '').toLowerCase().includes(targetLower)
              );
          const onlineLights = pool.filter((d) => d.isOnline ?? d.online);
          const chosen = partial.length ? partial : onlineLights.length ? onlineLights.slice(0, 1) : pool.slice(0, 1);
          this.deviceIds = chosen.map((d) => d.id || d.devId).filter(Boolean);
        }

        for (const id of this.deviceIds) {
          if (!this.deviceProfiles.has(id)) {
            await this.inspectDevice(id, this.deviceName);
          }
        }
        return this.deviceIds.length > 0;
      } catch (err) {
        console.warn('⚠️ Tuya init hiba:', err.message);
        return false;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  buildCommands(profile, presetKey) {
    const preset = COLOR_PRESETS[presetKey] || COLOR_PRESETS.warm;
    const cmds = [{ code: profile.switchCode, value: true }];

    if (preset.white) {
      if (profile.workModeCode) cmds.push({ code: profile.workModeCode, value: 'white' });
      if (profile.brightCode) {
        cmds.push({
          code: profile.brightCode,
          value: profile.brightCode.endsWith('_v2') ? preset.bright : Math.round((preset.bright / 1000) * 255),
        });
      }
      if (profile.tempCode) {
        cmds.push({
          code: profile.tempCode,
          value: profile.tempCode.endsWith('_v2') ? preset.temp : Math.round((preset.temp / 1000) * 255),
        });
      }
      return cmds;
    }

    if (profile.workModeCode) cmds.push({ code: profile.workModeCode, value: 'colour' });
    if (profile.isV2) {
      cmds.push({
        code: profile.colourCode,
        value: { h: preset.h, s: preset.s, v: preset.v },
      });
    } else {
      cmds.push({
        code: profile.colourCode,
        value: {
          h: preset.h,
          s: Math.round((preset.s / 1000) * 255),
          v: Math.round((preset.v / 1000) * 255),
        },
      });
    }
    return cmds;
  }

  async setPreset(presetKey, { force = false } = {}) {
    if (!this.isConfigured() || !this.enabled) return { ok: false, skipped: true };
    if (!force && this.lastColorKey === presetKey && Date.now() - this.lastSentAt < 1500) {
      return { ok: true, deduped: true };
    }
    const ready = await this.ensureInitialized();
    if (!ready) return { ok: false, error: 'Nincs elérhető Tuya lámpa.' };

    this.lastColorKey = presetKey;
    this.lastSentAt = Date.now();

    const results = await Promise.allSettled(
      this.deviceIds.map(async (id) => {
        const profile = this.deviceProfiles.get(id);
        const commands = this.buildCommands(profile, presetKey);
        return this.request('POST', `/v1.0/iot-03/devices/${id}/commands`, { commands });
      })
    );

    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length) {
      console.warn('⚠️ Tuya parancs hiba:', failed[0].reason?.message);
      return { ok: false, error: failed[0].reason?.message };
    }
    return { ok: true, preset: presetKey };
  }

  // Játékállapot alapján automatikusan kiszámolja és elküldi a megfelelő színt!
  syncFromRoom(room) {
    if (!this.isConfigured() || !this.enabled || !room) return;
    let target = null;

    if (room.phase === 'LOBBY') {
      target = 'warm';
    } else if (room.phase === 'BASE_SELECT') {
      target = room.basePickOrder?.[0] || 'warm';
    } else if (room.phase === 'EXPANSION_QUESTION') {
      target = 'gold';
    } else if (room.phase === 'EXPANSION_RESULT') {
      const winnerId = room.lastResult?.ranking?.[0]?.answered
        ? room.lastResult.ranking[0].teamId
        : null;
      target = winnerId || 'gold';
    } else if (room.phase === 'EXPANSION_PICK') {
      target = room.expansionState?.pickQueue?.[0]?.teamId || 'gold';
    } else if (room.phase === 'BATTLE_SELECT') {
      target = room.battleState?.attackerId || 'gold';
    } else if (room.phase === 'BATTLE_MC_QUESTION') {
      target = room.battleState?.attackerId || 'gold';
    } else if (room.phase === 'BATTLE_TIEBREAKER') {
      target = 'purple';
    } else if (room.phase === 'BATTLE_MC_RESULT' || room.phase === 'BATTLE_RESULT') {
      if (room.lastResult?.needsTiebreaker) {
        target = 'purple';
      } else {
        target = room.lastResult?.winnerId || 'gold';
      }
    } else if (room.phase === 'GAME_OVER') {
      // Győztes csapat színe
      const sorted = Object.values(room.teams || {}).sort(
        (a, b) => b.score - a.score || b.territoryCount - a.territoryCount
      );
      target = sorted[0]?.id || 'gold';
    } else if (room.phase === 'ROUND_PAUSE') {
      // Hatásszünet alatt tartsuk meg az épp elfoglalt terület tulajdonosának színét!
      if (room.lastEvent?.teamId) target = room.lastEvent.teamId;
    }

    if (target && target !== this.lastColorKey) {
      this.setPreset(target).catch(() => {});
    }
  }
}

export const tuyaLights = new TuyaLightController();
