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
    session();
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : volume; master.connect(ctx.destination);
    loadFiles();
  }
  // su iPhone, dopo una chiamata o il blocco schermo, lo stato è 'interrupted' e non 'suspended'
  if (ctx.state !== 'running' && ctx.state !== 'closed' && !muted) { const r = ctx.resume(); if (r) r.catch(() => {}); }
  return ctx;
}
// iPhone: di base l'audio delle pagine web tace quando la levetta (o il tasto) è su silenzioso. Con la sessione
// 'playback' si comporta come un video. Dove manca (iOS meno recenti) serve un elemento audio muto che gira.
// Con i suoni spenti nel gioco si lascia tutto libero, così la musica di altre app continua.
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let quiet = null;
function session() {
  try { if (navigator.audioSession) { navigator.audioSession.type = muted ? 'auto' : 'playback'; return; } } catch {}
  if (!IOS) return;
  if (muted || document.hidden) { if (quiet) quiet.pause(); return; }
  if (!quiet) {
    const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, k) => b.setUint8(o + k, c.charCodeAt(0)));
    w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
    for (let k = 0; k < n; k++) b.setUint8(44 + k, 128);
    quiet = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); quiet.loop = true; quiet.setAttribute('playsinline', '');
  }
  if (quiet.paused) quiet.play().catch(() => {});
}
// il browser permette l'audio solo dopo un gesto: col dito vale quando si alza (touchend, pointerup, click), non quando si appoggia
function unlock(e) {
  if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return;
  if (muted) return;
  if (ctx && ctx.state === 'running' && !(quiet && quiet.paused)) return;
  const c = ac(); session();
  try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch {}
}
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
// tornando sull'app l'audio può restare fermo: si riprova, e se l'orologio non cammina si spegne e riaccende
document.addEventListener('visibilitychange', () => {
  if (!ctx) return; session(); if (document.hidden || muted) return;
  ac(); const t = ctx.currentTime;
  setTimeout(() => { if (!document.hidden && !muted && ctx.state === 'running' && ctx.currentTime === t) ctx.suspend().then(() => ctx.resume()).catch(() => {}); }, 400);
});

async function loadFiles() {
  let list = null;
  try { const r = await fetch('suoni/elenco.json', { cache: 'no-store' }); if (r.ok) list = await r.json(); } catch {}
  if (!Array.isArray(list)) return;
  await Promise.all(list.map(async f => {
    const name = String(f).replace(/\.(wav|mp3|ogg)$/i, '');
    if (!SOUND_NAMES.includes(name)) return;
    // decodeAudioData con le funzioni: i Safari meno recenti non hanno la forma con la promessa
    try { const r = await fetch('suoni/' + f); const buf = await r.arrayBuffer(); files[name] = await new Promise((ok, no) => { const p = ctx.decodeAudioData(buf, ok, no); if (p && p.catch) p.catch(no); }); } catch {}
  }));
}

export function setVolume(v) { volume = v; localStorage.setItem('tt_vol', v); if (master && !muted) master.gain.value = v; }
export function getVolume() { return volume; }
export function toggleMute() { muted = !muted; localStorage.setItem('tt_mute', muted ? '1' : '0'); if (master) master.gain.value = muted ? 0 : volume; session(); if (ctx) { if (muted) ctx.suspend(); else ac(); } return muted; }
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
  // ---- inizio e fine del duello: sintetizzati qui, sulle bande e sulle note misurate nei replay di Master Duel ----
  galleria: t => { layers(t, [[.02, [6, 4, 6, 5, -11, -17]], [.2, [24, 20, 15, 15, 2, -3]], [.4, [20, 24, 18, 20, 10, 0]], [.6, [24, 25, 24, 24, 20, 4]], [.8, [17, 26, 28, 18, 11, -4]], [1, [27, 25, 18, 12, 9, 8]], [1.2, [24, 24, 24, 16, 15, 14]], [1.4, [24, 22, 27, 18, 17, 9]], [1.6, [23, 19, 21, 13, 9, -2]], [2, [28, 19, 20, 8, -3, -17]], [2.4, [25, 24, 23, 14, 1, -13]], [2.8, [16, 14, 19, 9, -1, -14]], [3.2, [22, 14, 13, 6, -2, -14]], [3.6, [19, 19, 15, 13, 11, -1]], [4, [26, 22, 17, 14, 10, 6]], [4.4, [28, 22, 20, 15, 10, 2]], [4.7, [20, 20, 18, 12, 4, -6]], [5.2, [0, -2, -6, -12, -20, -30]]], 0); for (let i = 0; i < 5; i++) tone('sine', 58 + i % 2 * 9, 46, t + .1 + i * .85, .35, .9, .26); tone('triangle', 240, 900, t + .5, .7, .5, .05); tone('triangle', 1400, 300, t + 3.0, .3, .8, .04); },
  accendi: t => { parts([[2086, 1], [4077, .8], [4191, 1.3], [6126, .9], [8629, .6], [8669, .6], [8831, .4], [12500, .3]], t, .01, .34, .34); layers(t, [[.01, [-8, 2, 10, 14, 13, 8]], [.1, [-12, 0, 8, 12, 16, 10]], [.3, [-20, -14, -4, 8, 11, 8]], [.45, [-30, -24, -14, -6, -4, -8]]], 6); },
  ventaglio: t => { layers(t, [[.01, [14, 16, 22, 27, 26, 20]], [.05, [13, 17, 21, 26, 27, 22]], [.1, [17, 12, 18, 23, 26, 24]], [.16, [6, 9, 12, 14, 16, 12]], [.2, [-14, -14, -14, -12, -12, -14]]], 3); },
  schianto: t => { layers(t, [[.008, [17, 14, 18, 20, 22, 13]], [.05, [5, 7, 7, 9, 15, 6]], [.1, [-1, 4, 1, 12, 11, 1]], [.18, [-2, 0, 2, 9, 9, -3]], [.35, [-12, -12, -8, 0, 0, -10]], [.7, [-20, -24, -20, -16, -20, -34]]], 8); parts([[2917, .7], [3497, .9], [4093, .6], [4937, 1], [5593, .8], [6750, .8], [7500, 1], [9140, .6]], t, .004, .24, .26); tone('sine', 120, 52, t, .004, .16, .35); },
  // i due compagni ai lati del campo quando li tocchi: Nibiru fa le fusa, il piccione sbatte le ali
  fusa: t => { for (let i = 0; i < 40; i++) { const q = i / 40, r = q < .56 ? Math.sin(q / .56 * Math.PI) : .8 * Math.sin((q - .56) / .44 * Math.PI); noise(t + i * .043, .030, { type: 'lowpass', f0: q < .56 ? 330 : 250, f1: 150, peak: .05 + .42 * r, q: .8, a: .006 }); } },
  ali: t => { for (let i = 0; i < 5; i++) { noise(t + .16 + i * .25, .10, { f0: 620, f1: 1500, peak: .30 - .03 * i, q: .7, a: .03 }); noise(t + .27 + i * .25, .07, { type: 'lowpass', f0: 520, f1: 200, peak: .34 - .03 * i, a: .012 }); } },
  // ---- duello: numero della catena, CHAIN, RESOLVE, carta presa dalla mano, mirino: sintetizzati qui sulle bande misurate nei replay ----
  numero: t => colpi(t, [[0, -11, -14, -12, -3, -13, -5, 5, 6], [.01, -10, -17, -19, -3, -7, 4, 21, 22], [.02, -10, -13, -16, -4, 3, 14, 22, 19], [.04, -15, -10, -7, -3, 3, 16, 23, 17], [.1, -16, -13, -18, -9, -7, 1, 8, 24], [.135, -25, -21, -17, -10, -13, 0, 7, 20], [.155, -19, -15, -21, -11, -13, -6, 1, 5], [.475, -25, -25, -25, -25, -25, -24, -15, -11]], [[11909, .01, .14, -53], [11844, .02, .14, -53], [12080, .01, .12, -55], [6714, .01, .1, -55], [5466, .01, .12, -58], [6096, .04, .1, -61], [653, .06, .3, -70]]),
  scoppia: t => colpi(t, [[0, 10, 5, 4, 8, -1, 0, -2, -8], [.04, 17, 14, 14, 13, 6, 7, 7, -2], [.09, 23, 10, 12, 21, 19, 8, 15, 6], [.12, 15, 13, 18, 20, 18, 10, 12, 11], [.14, 23, 18, 21, 19, 12, 12, 10, 7], [.175, 7, 4, 14, 16, 8, 7, 10, 6], [.19, 10, 8, 6, 9, 4, 8, 7, 2], [.23, 1, 4, 4, 4, 0, 2, 3, -4], [.29, 14, 0, -4, -5, -9, -4, -1, -6], [.495, 5, -10, -10, -9, -13, -9, -3, -14]], [[90, .02, .16, -40], [407, .1, .2, -54]]),
  catena: t => { colpi(t, [[0, -11, -7, -14, 4, -8, -17, -21, -25], [.025, -10, -10, -13, 0, -7, -11, 3, 12], [.09, 22, 21, 19, 13, 13, 15, 22, 19], [.12, 17, 7, 3, 10, 9, 20, 16, 16], [.14, 8, 7, 8, 14, 24, 15, 22, 20], [.175, 11, 11, 24, 18, 7, 12, 16, 20], [.22, 14, 17, 5, 1, 4, 16, 21, 24], [.245, 15, 8, 3, 8, 16, 7, 16, 28], [.295, 7, 7, 15, 13, 13, 15, 17, 23], [.35, 5, -2, -4, -2, -3, 2, 11, 17], [.41, -7, -3, 7, 9, 9, 14, 15, 20], [.465, -7, -5, -4, -6, -7, 5, 8, 23], [.765, -25, -16, -10, -8, 4, 2, 0, -5], [1.09, -25, -25, -24, -16, -6, -8, -8, -14]], [[10277, .16, .12, -43], [10242, .16, .10, -49], [11894, .16, .10, -51], [7787, .16, .08, -54], [5469, .08, .08, -52], [3143, .67, .9, -43], [1476, .67, .14, -50], [3993, .67, .6, -64], [6278, .67, .7, -62]]); noise(t + .67, .95, { f0: 1380, f1: 1350, q: 5, peak: .085, a: .008 }); },
  risolvi: t => colpi(t, [[0, -8, -5, -3, 4, 4, 5, 4, 6], [.02, 11, 17, 12, 13, 13, 19, 17, 13], [.035, 22, 20, 19, 13, 13, 14, 16, 19], [.075, 12, 6, 8, 9, 24, 13, 12, 13], [.11, 12, 11, 15, 26, 11, 19, 11, 8], [.14, 15, 20, 22, 12, 14, 17, 16, 19], [.175, 19, 19, 10, 14, 16, 23, 19, 6], [.2, 22, 8, 8, 22, 21, 11, 6, 2], [.265, 16, 24, 16, 13, 8, 11, 9, 3], [.3, 21, 14, 10, 8, 15, 13, 13, 7], [.385, 11, 6, 17, 1, 8, 3, 8, 5], [.505, 8, 12, 10, 7, 22, -3, 4, -7], [.715, 9, 2, 16, 9, 20, 3, 13, -12], [.995, -7, -18, -7, -10, 1, -15, -15, -25]], [[4508, .18, 1.5, -51], [4664, .2, .2, -60], [7845, .4, .8, -72], [79, .5, .7, -50]]),
  anello: t => colpi(t, [[0, -4, -5, -2, 4, 4, 0, 1, 5], [.02, 8, 15, 13, 12, 10, 17, 16, 13], [.04, 22, 19, 19, 11, 12, 16, 17, 20], [.07, 16, 6, 2, 10, 9, 21, 17, 14], [.08, 10, 5, 6, 11, 24, 13, 9, 12], [.11, 11, 11, 12, 26, 8, 6, 8, 10], [.13, 9, 12, 25, 11, 9, 6, 15, 11], [.165, 14, 17, 6, 3, 4, 14, 20, 21], [.19, 15, 8, 3, 7, 16, 6, 14, 27], [.24, 8, 7, 15, 12, 13, 15, 17, 23], [.355, -6, -5, 4, 8, 10, 13, 15, 21], [.615, -12, -19, -14, -14, -15, -16, -7, 2]], [[10271, .14, .12, -46], [11900, .14, .1, -52], [5460, .06, .08, -54]]),
  presa: t => colpi(t, [[0, -25, -25, -25, -25, -25, -25, -25, -25], [.02, -24, -24, -16, -13, -7, 5, 12, 7], [.035, -25, -22, -22, -20, -5, 6, 14, 11], [.04, -25, -19, -17, -3, 1, 6, 13, 13], [.045, -25, -17, -13, 2, 18, 18, 13, 12], [.065, -25, -25, -21, -9, 5, 6, 11, 7], [.075, -25, -25, -25, -18, -14, -7, -4, -8], [.28, -25, -25, -25, -25, -25, -25, -25, -25]]),
  mirino: t => colpi(t, [[0, -10, 0, 16, 2, 9, 4, 5, 0], [.035, 1, 1, 17, 9, 12, 13, 10, 7], [.055, -4, 6, 10, 4, -1, 7, 9, 2], [.11, -8, 7, 16, 3, 3, 6, 2, -2], [.16, -5, -2, 7, 2, 1, 6, 0, -1], [.185, -12, -3, -3, -7, -4, -5, -2, -15], [.195, -18, -7, 2, 0, 0, 5, 1, 1], [.23, -11, -13, -2, -7, 2, 5, 3, 3], [.25, -10, -8, -4, -11, -9, -8, -8, -20], [.415, -17, -18, -11, -16, -20, -20, -23, -25]], [[314, .02, .16, -51], [454, .02, .12, -57], [996, .02, .1, -62], [3515, .1, .2, -64], [10505, .12, .3, -70], [10560, .12, .3, -73]]),
  lama: t => colpi(t, [[0, -25, -12, -10, -20, -17, -14, -6, 0], [.02, -25, -19, -11, -19, -4, -2, 9, 17], [.025, -25, -17, -18, -19, -15, -8, -2, 10], [.105, -25, -22, -13, -15, -10, -2, 5, 16], [.15, -10, -11, -11, -3, 5, 8, 10, 5], [.175, -4, -10, -3, 0, 6, 15, 19, 2], [.23, -3, -1, -3, 3, 15, 21, 22, 12], [.25, -6, -4, -5, 7, 11, 17, 24, 8], [.31, -7, -12, -2, 4, 14, 20, 18, 6], [.56, -24, -25, -21, -13, -4, 7, 3, -7]]),
  // ---- fine duello ----
  // ---- apertura delle buste: sintetizzati qui, accordati su tempi, note e bande misurate in Master Duel ----
  packwarp: t => { noise(t, .75, { f0: 300, f1: 7000, peak: .4, q: .7, a: .55 }); tone('sawtooth', 90, 420, t, .5, .35, .10); tone('sine', 220, 1500, t, .55, .3, .12); noise(t + .78, .7, { f0: 5000, f1: 500, peak: .5, q: .5 }); tone('sine', 95, 38, t + .78, .008, .9, .75); bells([1046, 1568, 2093, 3136], t + .85, 1.3, .22); },
  packok: t => { noise(t, .2, { f0: 7000, f1: 9500, peak: .3, q: 1.6, a: .02 }); tone('sine', 1400, 1410, t, .003, .07, .2); tone('sine', 8400, 11400, t, .01, .24, .12); parts([[4190, 1], [4450, .9], [4975, .7], [5496, .6], [8382, .6]], t, .004, .3, .3); },
  packaway: t => SYN.packin(t),
  packin: t => { noise(t, .26, { f0: 900, f1: 4200, peak: .34, q: .8, a: .09 }); tone('sine', 140, 80, t + .16, .01, .16, .3); },
  packthunder: t => { noise(t, .06, { f0: 6500, f1: 2500, peak: .7, q: .5 }); for (let i = 0; i < 6; i++) noise(t + .03 + i * .045 + Math.random() * .02, .035, { f0: 2500 + Math.random() * 5000, f1: 1800, peak: .3, q: 1 }); noise(t, .8, { type: 'lowpass', f0: 1100, f1: 90, peak: .85, q: .4 }); tone('sine', 85, 34, t, .006, .75, .7); },
  packcut: t => { layers(t, [[.02, [2, 2, 4, 16, 22, 18]], [.1, [15, 14, 15, 27, 31, 25]], [.3, [18, 18, 19, 28, 34, 32]], [.36, [19, 19, 17, 28, 30, 25]], [.42, [28, 29, 32, 33, 36, 33]], [.6, [30, 27, 28, 28, 32, 33]], [.8, [28, 26, 27, 30, 36, 33]], [.95, [27, 25, 24, 26, 27, 26]], [1.2, [28, 27, 24, 29, 31, 29]], [1.5, [28, 27, 25, 22, 27, 27]], [1.58, [10, 10, 8, 5, 8, 10]], [1.62, [27, 27, 25, 21, 26, 27]], [1.68, [10, 10, 8, 5, 6, 8]], [1.74, [28, 28, 26, 21, 26, 27]], [1.82, [8, 8, 6, 3, 4, 6]]], -4); parts([[223, 1], [296, 1], [325, .8], [366, .8], [460, .6], [589, 1], [1351, .5], [1670, .5], [3498, .5], [4916, .5]], t + .36, .02, 1.1, .32); tone('sine', 100, 44, t + .36, .008, 1.1, .6); },
  packtear: t => { layers(t, [[.02, [6, 4, 3, 14, 15, 14]], [.06, [12, 8, 7, 18, 18, 17]], [.18, [10, 9, 10, 14, 20, 20]], [.28, [2, 2, 0, 6, 10, 11]], [.5, [-6, -6, -6, -4, -1, 1]]], 13); tone('sine', 120, 45, t + .02, .006, .35, .4); parts([[4210, 1], [8440, .35], [8391, .2], [4617, .22], [7017, .25], [524, .5], [2124, .1]], t + .12, .012, .6, .45); },
  packrise: t => { layers(t, [[.04, [9, 7, 2, 0, -4, -6]], [.35, [13, 14, 15, 8, 8, 10]], [.55, [13, 14, 14, 12, 3, -1]], [.75, [14, 17, 15, 15, 9, -1]], [.86, [15, 15, 15, 15, 17, 18]], [1.1, [14, 15, 12, 14, 17, 19]], [1.29, [13, 13, 13, 12, 16, 17]], [1.45, [13, 14, 10, 11, 8, 9]], [1.65, [15, 13, 12, 9, 4, -6]], [2, [15, 15, 16, 15, 9, 3]], [2.37, [17, 18, 15, 17, 12, 5]], [2.55, [16, 16, 13, 20, 20, 11]], [2.72, [12, 14, 10, 14, 13, 6]]], 12); tone('sine', 105, 44, t, .006, .6, .4); tone('triangle', 560, 1350, t + .12, .05, .34, .2); for (const m of [1, 1.12, 1.26, 1.41, 1.59, 1.78, 2, 2.52]) tone('triangle', 520 * m, 1900 * m, t + 1.35, 1.1, .16, .04); },
  packflip: t => { noise(t, .15, { f0: 2600, f1: 5200, peak: .8, q: .5, a: .11 }); noise(t + .1, .06, { f0: 2500, f1: 2300, peak: .22, q: 5, a: .015 }); },
  packrattle: t => { for (let i = 0; i < 4; i++) noise(t + i * .1, .04, { type: 'highpass', f0: 5200, f1: 6200, peak: .34, q: .8, a: .018 }); },
  packsr: t => { layers(t, [[.05, [-4, -4, -4, -4, 0, 0]], [.14, [4, 4, 3, 2, 5, 7]], [.3, [4, 4, 4, 8, 12, 14]], [.54, [2, 2, 1, 3, 9, 7]], [.9, [-6, -6, -6, -6, -2, -4]]], 14); parts([[439, 1], [527, .7], [879, .5], [1320, .3], [2646, .5], [4172, 1], [4688, .6], [4720, .5], [5276, .5], [7901, .5], [8446, .6], [8496, .8], [9539, .4], [10559, .6], [10641, .6], [10705, .9]], t + .06, .05, .7, .75); for (let i = 0; i < 9; i++) tone('sine', 5200 + (i * 1797) % 5600, 5100 + (i * 1797) % 5600, t + .16 + i * .07, .004, .24, .04); },
  packur: t => { layers(t, [[.04, [12, 16, 18, 17, 9, 15]], [.12, [11, 14, 15, 13, 11, 16]], [.27, [10, 13, 11, 11, 13, 16]], [.5, [8, 10, 9, 5, 12, 18]], [.72, [8, 10, 12, 4, 11, 15]], [1.02, [5, 8, 8, 5, 8, 11]], [1.4, [4, 4, 4, 0, 2, 3]]], 11); tone('sine', 98, 40, t + .04, .006, .9, .7); parts([[264, .5], [331, .5], [439, .6], [524, 1], [662, .8], [785, .5], [1055, 1.4], [1315, .5], [1403, .8], [1562, .7], [2118, .6], [4172, .5], [4699, .6], [5587, .6], [8326, .7], [9050, .5], [10143, .5], [11531, .9]], t + .07, .06, 1.3, 1.3); },
  packof: t => { SYN.packur(t); noise(t + .3, 1.3, { f0: 900, f1: 9000, peak: .22, q: .5, a: .5 }); [[587, .34], [740, .46], [880, .58], [1175, .7]].forEach(([f, d]) => { tone('triangle', f, f, t + d, .01, 1.2, .15); tone('sawtooth', f, f, t + d, .02, .8, .035); }); tone('sine', 73, 73, t + .7, .01, 1.4, .5); },
};
// campanellini: note con la coda lunga e gli acuti che si spengono prima
function bells(freqs, t, d, peak) { freqs.forEach((f, i) => { tone('sine', f, f, t + i * .012, .003, d * (1 - i / freqs.length * .55), peak / freqs.length); tone('sine', f * 2.76, f * 2.76, t + i * .012, .002, d * .22, peak / freqs.length * .3); }); }
// più note insieme, ognuna col suo peso [frequenza, peso], con una coda lunga
function parts(list, t, a, d, peak) {
  for (const [f, w] of list) { const o = ctx.createOscillator(), g = ctx.createGain(), p = peak * w / list.length; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(p * .22, t + a + d); g.gain.exponentialRampToValueAtTime(.0001, t + a + d * 1.6); o.connect(g); g.connect(master); o.start(t); o.stop(t + a + d * 1.6 + .05); }
}
// fruscio modellato a bande: per ogni istante i livelli in dB di sei ottave (da 250 Hz a 16 kHz)
const BANDS = [354, 707, 1414, 2828, 5657, 11314], CAL = [35.6, 39.2, 42.1, 45, 47.6, 49.9];
function layers(t, pts, vol = 0) {
  noise(t, .001, { peak: .0002 }); const end = pts.at(-1)[0] + .12;
  BANDS.forEach((f, k) => { const src = ctx.createBufferSource(), a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = noiseBuf; src.loop = true; a.type = b.type = 'bandpass'; a.frequency.value = b.frequency.value = f; a.Q.value = b.Q.value = 1.1;
    g.gain.setValueAtTime(.0001, t); for (const [at, v] of pts) g.gain.exponentialRampToValueAtTime(Math.max(.0001, 10 ** ((v[k] + vol - CAL[k]) / 20)), t + Math.max(.004, at)); g.gain.exponentialRampToValueAtTime(.0001, t + end); src.connect(a); a.connect(b); b.connect(g); g.connect(master); src.start(t, k * .13); src.stop(t + end + .02); });
}

// come layers, ma con otto bande (da 60 Hz a 16 kHz) e i livelli già pronti: per i colpi, dove contano anche i bassi
const OTTO = [88, 177, 354, 707, 1414, 2828, 5657, 11314], CAL8 = [29.6, 32.6, 35.6, 39.2, 42.1, 45, 47.6, 49.9];
// note = [frequenza, inizio, durata, dB]: le parti metalliche che risuonano dentro al colpo
function colpi(t, pts, note = []) {
  noise(t, .001, { peak: .0002 }); const end = pts.at(-1)[0] + .06;
  OTTO.forEach((f, k) => { const src = ctx.createBufferSource(), a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = noiseBuf; src.loop = true; a.type = b.type = 'bandpass'; a.frequency.value = b.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); for (const [at, ...v] of pts) g.gain.exponentialRampToValueAtTime(Math.max(.0001, 10 ** ((v[k] - (k ? 5 : 1) - CAL8[k]) / 20)), t + Math.max(.003, at)); g.gain.exponentialRampToValueAtTime(.0001, t + end); src.connect(a); a.connect(b); b.connect(g); g.connect(master); src.start(t, Math.random() * .8); src.stop(t + end + .02); });
  for (const [f, da, d, db] of note) { const o = ctx.createOscillator(), g = ctx.createGain(), A = 10 ** (db / 20); o.frequency.value = f; g.gain.setValueAtTime(.00001, t + da); g.gain.exponentialRampToValueAtTime(A, t + da + .004); g.gain.exponentialRampToValueAtTime(A * .012, t + da + d); o.connect(g); g.connect(master); o.start(t + da); o.stop(t + da + d + .02); }
}

// sottofondo dell'apertura buste: battito basso a coppie e un tappeto di due note
let mus = 0, musT = 0, musN = 0, musSrc = null;
export function packMusic(on) {
  clearInterval(mus); mus = 0; if (musSrc) { try { musSrc.stop(); } catch {} musSrc = null; } if (!on) return; musT = 0; musN = 0;
  mus = setInterval(() => { if (muted || !ctx || ctx.state !== 'running' || musSrc) return;
    // il file dura 8 s più un pezzetto ripetuto in coda: si gira all'interno, così non si sente la giunta
    if (files.packmusic) { musSrc = ctx.createBufferSource(); musSrc.buffer = files.packmusic; musSrc.loop = true; musSrc.loopStart = .2; musSrc.loopEnd = 8.2; musSrc.connect(master); musSrc.start(); return; }
    const c = ctx.currentTime; if (musT < c) musT = c + .05; while (musT < c + .6) { beat(musT, musN++); musT += .5; } }, 200);
}
function beat(t, n) {
  tone('sine', 92, 62, t, .012, .2, .3); tone('sine', 82, 58, t + .15, .012, .26, .22); noise(t + .15, .07, { f0: 420, f1: 260, peak: .07, q: 1.4 });
  if (n % 8 === 0) for (const f of n % 16 ? [196, 294, 466] : [196, 393, 589]) tone('triangle', f, f, t, .7, 3.6, .035);
}

let lastPlay = {}, packPlaying = new Set();
// SALTA o chiusura: i suoni lunghi delle buste si spengono invece di finire da soli
export function packStop() { for (const [s, g] of packPlaying) { try { g.gain.setTargetAtTime(0, ctx.currentTime, .05); s.stop(ctx.currentTime + .3); } catch {} } packPlaying.clear(); }
// from / to = pezzo del file da suonare (secondi). Ritorna { stop } per sfumare un suono lungo prima della fine.
export function play(name, delay = 0, from = 0, to = 0, late = false) {
  if (muted) return;
  if (!files[name] && SOUND_ALIAS[name]) name = SOUND_ALIAS[name];
  try {
    const c = ac(), now = performance.now();
    // primo tocco: l'audio si accende un attimo dopo, il suono si recupera se è ancora attuale
    if (c.state !== 'running') { if (!late) Promise.resolve(c.resume()).then(() => { if (c.state === 'running' && performance.now() - now < 350) play(name, delay, from, to, true); }).catch(() => {}); return; }
    const key = name + from + '@' + Math.round(delay * 5); if (lastPlay[key] && now - lastPlay[key] < 60) return; // lo stesso suono due volte nello stesso momento
    lastPlay[key] = now;
    const t = c.currentTime + 0.01 + delay;
    if (files[name]) { const s = c.createBufferSource(); s.buffer = files[name];
      const g = c.createGain(), e = [s, g]; s.connect(g); g.connect(master);
      if (name.startsWith('pack')) { packPlaying.add(e); s.onended = () => packPlaying.delete(e); }
      if (from) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(1, t + .03); }
      if (to) s.start(t, from, to - from); else s.start(t, from);
      return { stop(fade = .12) { try { g.gain.setTargetAtTime(0, c.currentTime, fade / 3); s.stop(c.currentTime + fade * 2); } catch {} } };
    }
    const f = SYN[name] || SYN[name.replace(/^big|_.*$/g, '')]; if (f) f(t);
  } catch {}
}
