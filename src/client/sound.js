// Effetti sonori. Di base sono suoni originali generati al volo (Web Audio).
// Se nella cartella public/suoni/ metti dei file con questi nomi (.wav, .mp3 o .ogg),
// l'app usa quelli al posto dei suoni generati:
import { SOUND_NAMES, SOUND_ALIAS } from './soundnames.js';
export { SOUND_NAMES };

let ctx = null, master = null;
const files = {};           // nome -> AudioBuffer caricato da suoni/
let volume = +(localStorage.getItem('tt_vol') ?? 0.7);
let muted = localStorage.getItem('tt_mute') === '1';

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : volume; master.connect(ctx.destination);
    loadFiles();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
// il browser permette l'audio solo dopo un gesto dell'utente
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => ac(), { once: false, passive: true });

async function loadFiles() {
  let list = null;
  try { const r = await fetch('/suoni/elenco.json', { cache: 'no-store' }); if (r.ok) list = await r.json(); } catch {}
  if (!Array.isArray(list)) return;
  for (const f of list) {
    const name = String(f).replace(/\.(wav|mp3|ogg)$/i, '');
    if (!SOUND_NAMES.includes(name)) continue;
    try { const r = await fetch('/suoni/' + f); const buf = await r.arrayBuffer(); files[name] = await ctx.decodeAudioData(buf); } catch {}
  }
}

export function setVolume(v) { volume = v; localStorage.setItem('tt_vol', v); if (master && !muted) master.gain.value = v; }
export function getVolume() { return volume; }
export function toggleMute() { muted = !muted; localStorage.setItem('tt_mute', muted ? '1' : '0'); if (master) master.gain.value = muted ? 0 : volume; return muted; }
export function isMuted() { return muted; }

// ---- mattoncini di sintesi ----
function env(g, t, a, d, peak = 1) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(type, f0, f1, t, a, d, peak = 0.4, dest = master) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  env(g, t, a, d, peak); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + d + 0.05);
}
let noiseBuf = null;
function noise(t, d, { peak = 0.4, type = 'bandpass', f0 = 1200, f1 = 1200, q = 1, a = 0.005 } = {}) {
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const ch = noiseBuf.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  env(g, t, a, d, peak); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + a + d + 0.05);
}
function chord(freqs, t, type, a, d, peak) { for (const f of freqs) tone(type, f, f, t, a, d, peak / freqs.length); }

const SYN = {
  cardpick: t => { noise(t, 0.05, { f0: 3000, f1: 5000, peak: 0.25, q: 2 }); tone('sine', 900, 1300, t, 0.003, 0.05, 0.12); },
  button: t => { tone('triangle', 700, 900, t, 0.003, 0.06, 0.2); },
  carddrop: t => { noise(t, 0.09, { f0: 900, f1: 300, peak: 0.45, q: 1.2 }); tone('sine', 160, 90, t, 0.004, 0.1, 0.25); },
  set: t => { noise(t, 0.07, { f0: 700, f1: 250, peak: 0.45 }); tone('sine', 120, 70, t, 0.004, 0.12, 0.3); },
  draw: t => { noise(t, 0.14, { f0: 1800, f1: 4200, peak: 0.25, q: 0.8 }); },
  shuffle: t => { for (let i = 0; i < 6; i++) noise(t + i * 0.045, 0.04, { f0: 2500, f1: 3500, peak: 0.22 }); },
  summon: t => { noise(t, 0.12, { f0: 600, f1: 200, peak: 0.5 }); tone('sawtooth', 110, 55, t, 0.01, 0.35, 0.18); chord([440, 554, 659], t + 0.05, 'triangle', 0.01, 0.35, 0.3); },
  specialsummon: t => { tone('sawtooth', 220, 880, t, 0.02, 0.35, 0.15); noise(t, 0.4, { f0: 400, f1: 6000, peak: 0.25, q: 0.7 }); chord([523, 659, 784, 1046], t + 0.3, 'triangle', 0.01, 0.6, 0.4); tone('sine', 80, 50, t + 0.3, 0.005, 0.4, 0.4); },
  flip: t => { noise(t, 0.08, { f0: 2000, f1: 900, peak: 0.3 }); tone('triangle', 500, 800, t + 0.04, 0.005, 0.12, 0.18); },
  flip2: t => SYN.flip(t),
  activate: t => { tone('sine', 660, 1320, t, 0.01, 0.25, 0.25); chord([988, 1319, 1568], t + 0.08, 'sine', 0.01, 0.5, 0.3); noise(t, 0.3, { f0: 5000, f1: 9000, peak: 0.08, type: 'highpass' }); },
  chain: t => { chord([392, 587, 784], t, 'square', 0.005, 0.18, 0.12); chord([523, 784, 1046], t + 0.12, 'triangle', 0.005, 0.45, 0.3); },
  target: t => { tone('square', 1400, 1400, t, 0.002, 0.05, 0.08); tone('square', 1750, 1750, t + 0.07, 0.002, 0.07, 0.08); },
  attack: t => { noise(t, 0.22, { f0: 800, f1: 4000, peak: 0.45, q: 0.9 }); tone('sawtooth', 200, 70, t + 0.15, 0.005, 0.25, 0.25); noise(t + 0.17, 0.25, { f0: 300, f1: 80, peak: 0.6, type: 'lowpass' }); },
  directattack: t => { noise(t, 0.3, { f0: 600, f1: 5000, peak: 0.45 }); tone('sawtooth', 160, 40, t + 0.22, 0.005, 0.5, 0.35); noise(t + 0.24, 0.5, { f0: 200, f1: 60, peak: 0.8, type: 'lowpass' }); },
  damage: t => { tone('sawtooth', 300, 60, t, 0.005, 0.4, 0.3); noise(t, 0.3, { f0: 400, f1: 100, peak: 0.5, type: 'lowpass' }); },
  gainlp: t => { chord([523, 659, 784], t, 'sine', 0.01, 0.3, 0.3); chord([659, 784, 1046], t + 0.12, 'sine', 0.01, 0.4, 0.3); },
  destroyed: t => { noise(t, 0.45, { f0: 3000, f1: 200, peak: 0.6, q: 0.6 }); tone('square', 180, 40, t, 0.005, 0.35, 0.18); for (let i = 0; i < 4; i++) noise(t + 0.05 + i * 0.05, 0.06, { f0: 6000, f1: 3000, peak: 0.15 }); },
  banished: t => { tone('sine', 1200, 200, t, 0.02, 0.6, 0.22); noise(t, 0.6, { f0: 6000, f1: 500, peak: 0.2, q: 3 }); },
  addcounter: t => { tone('sine', 1568, 1568, t, 0.003, 0.15, 0.2); tone('sine', 2093, 2093, t + 0.06, 0.003, 0.2, 0.15); },
  reveal: t => { chord([784, 988], t, 'triangle', 0.01, 0.3, 0.25); },
  phase: t => { noise(t, 0.35, { f0: 300, f1: 3000, peak: 0.2, q: 0.7 }); tone('triangle', 392, 523, t + 0.1, 0.01, 0.3, 0.2); },
  nextturn: t => { noise(t, 0.4, { f0: 200, f1: 4000, peak: 0.25, q: 0.6 }); chord([392, 494, 587], t + 0.15, 'triangle', 0.01, 0.5, 0.35); chord([523, 659, 784], t + 0.35, 'triangle', 0.01, 0.6, 0.35); },
  question: t => { tone('sine', 880, 880, t, 0.005, 0.12, 0.18); tone('sine', 1175, 1175, t + 0.1, 0.005, 0.2, 0.18); },
  coinflip: t => { for (let i = 0; i < 8; i++) tone('sine', 2600 + (i % 2) * 500, 2600 + (i % 2) * 500, t + i * 0.12, 0.002, 0.08, 0.12); tone('triangle', 1800, 1800, t + 1.1, 0.002, 0.4, 0.25); },
  duelwin: t => { [523, 659, 784, 1046].forEach((f, i) => chord([f, f * 1.5], t + i * 0.16, 'triangle', 0.01, 0.6, 0.35)); },
  duellose: t => { [392, 349, 311, 262].forEach((f, i) => tone('triangle', f, f * 0.98, t + i * 0.25, 0.01, 0.5, 0.3)); },
};

let lastPlay = {};
export function play(name, delay = 0) {
  if (muted) return;
  if (!files[name] && SOUND_ALIAS[name]) name = SOUND_ALIAS[name];
  try {
    const c = ac(); if (c.state !== 'running') return;
    const now = performance.now();
    if (lastPlay[name] && now - lastPlay[name] < 60) return;
    lastPlay[name] = now;
    const t = c.currentTime + 0.01 + delay;
    if (files[name]) { const s = c.createBufferSource(); s.buffer = files[name]; s.connect(master); s.start(t); return; }
    const f = SYN[name] || SYN[name.replace(/^big|_.*$/g, '')]; if (f) f(t);
  } catch {}
}
