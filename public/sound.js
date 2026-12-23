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
  try { const r = await fetch('suoni/elenco.json', { cache: 'no-store' }); if (r.ok) list = await r.json(); } catch {}
  if (!Array.isArray(list)) return;
  for (const f of list) {
    const name = String(f).replace(/\.(wav|mp3|ogg)$/i, '');
    if (!SOUND_NAMES.includes(name)) continue;
    try { const r = await fetch('suoni/' + f); const buf = await r.arrayBuffer(); files[name] = await ctx.decodeAudioData(buf); } catch {}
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
  // ---- apertura delle buste: ricostruiti da zero sui tempi e sulle frequenze di quelli di Master Duel ----
  packwarp: t => { noise(t, .75, { f0: 300, f1: 7000, peak: .4, q: .7, a: .55 }); tone('sawtooth', 90, 420, t, .5, .35, .10); tone('sine', 220, 1500, t, .55, .3, .12); noise(t + .78, .7, { f0: 5000, f1: 500, peak: .5, q: .5 }); tone('sine', 95, 38, t + .78, .008, .9, .75); bells([1046, 1568, 2093, 3136], t + .85, 1.3, .22); },
  packok: t => { tone('sine', 1400, 1420, t, .003, .16, .22); noise(t, .1, { f0: 5000, f1: 8000, peak: .2, q: 1.5 }); bells([2800, 4200, 5600], t + .02, .5, .14); },
  packin: t => { noise(t, .26, { f0: 900, f1: 4200, peak: .34, q: .8, a: .09 }); tone('sine', 140, 80, t + .16, .01, .16, .3); },
  packthunder: t => { noise(t, .06, { f0: 6500, f1: 2500, peak: .7, q: .5 }); for (let i = 0; i < 6; i++) noise(t + .03 + i * .045 + Math.random() * .02, .035, { f0: 2500 + Math.random() * 5000, f1: 1800, peak: .3, q: 1 }); noise(t, .8, { type: 'lowpass', f0: 1100, f1: 90, peak: .85, q: .4 }); tone('sine', 85, 34, t, .006, .75, .7); },
  packcut: t => { for (const [d, f] of [[.02, 1], [.14, 1.25]]) { noise(t + d, .28, { f0: 9000 * f, f1: 1300, peak: .55, q: 1.1 }); tone('sawtooth', 3200 * f, 420, t + d, .004, .16, .09); } noise(t + .3, 1, { type: 'lowpass', f0: 2600, f1: 90, peak: .8, q: .4 }); tone('sine', 110, 36, t + .3, .006, 1, .85); bells([523, 784, 1046, 1568, 2093], t + .32, 1.7, .34); noise(t + 1.55, .4, { f0: 600, f1: 8000, peak: .3, q: .6, a: .3 }); },
  packtear: t => { noise(t, .34, { f0: 2200, f1: 6200, peak: .75, q: .7, a: .012 }); for (let i = 0; i < 9; i++) noise(t + i * .026, .02, { f0: 3500 + i * 380, f1: 3500, peak: .4, q: 2 }); tone('sine', 120, 45, t + .02, .006, .45, .6); bells([2100, 2790, 4200, 5600, 7000], t + .08, .95, .2); },
  packrise: t => { tone('sine', 105, 44, t, .006, .6, .6); tone('triangle', 450, 1500, t, .05, .5, .16); noise(t, 2.5, { f0: 500, f1: 5200, peak: .26, q: .5, a: 2.1 }); noise(t + .62, .8, { f0: 5200, f1: 9000, peak: .42, q: .5, a: .12 }); for (const m of [1, 1.26, 1.5, 2, 3]) tone('sawtooth', 420 * m, 1500 * m, t + 1.1, 1.3, .16, .035); tone('sine', 70, 140, t + 1.1, 1.2, .3, .3); },
  packdeal: t => { noise(t, .055, { f0: 3800, f1: 1800, peak: .34, q: 1.1 }); },
  packflip: t => { noise(t, .2, { f0: 2400, f1: 5600, peak: .62, q: .55, a: .075 }); tone('sine', 210, 120, t + .05, .01, .09, .16); },
  packrattle: t => { for (let i = 0; i < 4; i++) noise(t + i * .096, .055, { f0: 7600, f1: 6200, peak: .42, q: .9, a: .014 }); },
  packsr: t => { noise(t + .06, .5, { f0: 7000, f1: 3000, peak: .22, q: .5 }); bells([1175, 1760, 2349, 2960, 4699, 5920], t + .08, 1.5, .55); for (let i = 0; i < 7; i++) tone('sine', 3200 + (i * 797) % 3400, 3000 + (i * 797) % 3400, t + .18 + i * .075, .003, .28, .045); tone('sine', 150, 70, t + .05, .008, .35, .4); },
  packur: t => { noise(t + .04, .75, { f0: 3800, f1: 420, peak: .62, q: .45 }); tone('sine', 98, 36, t + .04, .006, 1.1, .85); bells([587, 784, 1046, 1568, 2093, 3136, 4186], t + .07, 2.3, .85); chord([293, 440, 587], t + .07, 'triangle', .02, 1.7, .32); for (let i = 0; i < 10; i++) tone('sine', 2600 + (i * 911) % 4200, 2500 + (i * 911) % 4200, t + .2 + i * .085, .003, .32, .045); },
  packof: t => { SYN.packur(t); noise(t + .3, 1.3, { f0: 900, f1: 9000, peak: .22, q: .5, a: .5 }); [[587, .34], [740, .46], [880, .58], [1175, .7]].forEach(([f, d]) => { tone('triangle', f, f, t + d, .01, 1.2, .15); tone('sawtooth', f, f, t + d, .02, .8, .035); }); tone('sine', 73, 73, t + .7, .01, 1.4, .5); },
};
// campanellini: note con la coda lunga e gli acuti che si spengono prima
function bells(freqs, t, d, peak) { freqs.forEach((f, i) => { tone('sine', f, f, t + i * .012, .003, d * (1 - i / freqs.length * .55), peak / freqs.length); tone('sine', f * 2.76, f * 2.76, t + i * .012, .002, d * .22, peak / freqs.length * .3); }); }

// sottofondo dell'apertura buste: battito basso a coppie e un tappeto di due note
let mus = 0, musT = 0, musN = 0;
export function packMusic(on) {
  clearInterval(mus); mus = 0; if (!on) return; musT = 0; musN = 0;
  mus = setInterval(() => { if (muted || !ctx || ctx.state !== 'running') return; const c = ctx.currentTime; if (musT < c) musT = c + .05; while (musT < c + .6) { beat(musT, musN++); musT += .5; } }, 200);
}
function beat(t, n) {
  tone('sine', 92, 62, t, .012, .2, .3); tone('sine', 82, 58, t + .15, .012, .26, .22); noise(t + .15, .07, { f0: 420, f1: 260, peak: .07, q: 1.4 });
  if (n % 8 === 0) for (const f of n % 16 ? [139, 208, 277] : [155, 233, 294]) tone('triangle', f, f, t, .7, 3.6, .035);
}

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
