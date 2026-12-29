// Web Audio API alapú hanghatások (külső hangfájlok nélkül)

const MUTE_KEY = 'ifi-foglalo-muted';
let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMuted(muted) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {}
}

function tone(freq, duration = 0.12, type = 'sine', volume = 0.12, delay = 0) {
  if (isMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTick() {
  tone(640, 0.055, 'triangle', 0.05);
}

export function playUrgentTick() {
  tone(920, 0.08, 'sawtooth', 0.07);
}

export function playAttack() {
  tone(220, 0.14, 'sawtooth', 0.1, 0);
  tone(293.66, 0.14, 'sawtooth', 0.1, 0.1);
  tone(440, 0.28, 'triangle', 0.13, 0.2);
}

export function playCorrect() {
  tone(523.25, 0.12, 'triangle', 0.12, 0);
  tone(659.25, 0.14, 'triangle', 0.12, 0.09);
  tone(783.99, 0.24, 'triangle', 0.13, 0.18);
}

export function playWrong() {
  tone(280, 0.18, 'sawtooth', 0.09, 0);
  tone(210, 0.3, 'sawtooth', 0.1, 0.14);
}

export function playCapture() {
  tone(392, 0.1, 'triangle', 0.12, 0);
  tone(523.25, 0.12, 'triangle', 0.12, 0.08);
  tone(659.25, 0.12, 'triangle', 0.12, 0.16);
  tone(1046.5, 0.32, 'triangle', 0.14, 0.24);
}

export function playShuffle() {
  const freqs = [360, 440, 520, 410, 590, 680];
  freqs.forEach((f, i) => tone(f, 0.06, 'sine', 0.07, i * 0.05));
}

export function playVictory() {
  const notes = [
    [523.25, 0.14, 0],
    [659.25, 0.14, 0.13],
    [783.99, 0.14, 0.26],
    [1046.5, 0.42, 0.4],
    [783.99, 0.16, 0.62],
    [1046.5, 0.6, 0.78],
  ];
  notes.forEach(([f, d, delay]) => tone(f, d, 'triangle', 0.14, delay));
}
