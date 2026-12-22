// Rarità sulle carte: qui si ricolorano nome, stelle, attributo (e per la Ghost l'immagine) su una copia della carta;
// sopra ci va l'effetto animato, disegnato da rarityfx.js.
// Tutto ricreato da zero: Dueling Nexus e il TCG solo come riferimento.
import { RAR, RARITIES, lessonPoints } from './shared/rarity.mjs';
import { api, cardImg } from './util.js';
import { CARDS } from './carddata.mjs';
import { rarCanvas } from './rarityfx.js';

// ---------- portafoglio (punti, lezioni già pagate, rarità sbloccate) ----------
export const W = { points: 0, claimed: [], owned: {}, loaded: false };
const setW = w => { Object.assign(W, { points: w.points || 0, claimed: w.claimed || [], owned: w.owned || {}, loaded: true }); document.dispatchEvent(new CustomEvent('wallet')); return W; };
export async function loadWallet() { try { return setW(await api('/api/wallet')); } catch { return W; } }
export async function claimLesson(id) { const r = await api('/api/wallet/claim', { lesson: id }); setW(r); return r.gained || 0; }
export async function buyRarity(code, rarity) { return setW(await api('/api/wallet/buy', { code, rarity })); }
export const owns = (code, r) => r === 'c' || (W.owned[code] || []).includes(r);
export { RAR, RARITIES, lessonPoints };

// ---------- carta di base ricolorata ----------
// Misure in pixel sulle carte da 900x1312 (cornice DuelingBook).
const BW = 900, BH = 1312;
// nome: c = colori dall'alto al basso, x = colori da sinistra a destra, o = contorno [colore, forza];
// w = variante per le cornici col nome bianco (Magie, Trappole, Link, Xyz), k = per quelle nere (Xyz)
const NAVY = { c: [[44, 49, 78], [36, 40, 62], [27, 30, 50]], o: [[176, 186, 226], .30], w: { c: [[222, 229, 252], [192, 202, 236], [150, 163, 210]], o: [[18, 22, 48], .45] } };
const NAME = {
  r: { c: [[214, 232, 238], [146, 180, 189], [92, 122, 136]], o: [[18, 32, 42], .62] },
  ur: { c: [[255, 252, 222], [255, 216, 92], [212, 142, 24]], o: [[56, 28, 0], .84] },
  shr: NAVY, stf: NAVY, pr: NAVY,
  scr: { c: [[246, 255, 252], [224, 255, 245], [168, 220, 208]], o: [[14, 50, 48], .60] },
  ult: { c: [[94, 90, 24], [68, 65, 16], [44, 42, 8]], o: [[222, 206, 120], .16], w: { c: [[232, 214, 116], [182, 160, 56], [110, 94, 18]], o: [[26, 22, 2], .70] } },
  gr: { c: [[255, 234, 156], [228, 180, 62], [170, 120, 22]], o: [[44, 26, 0], .66] },
  gh: { c: [[214, 232, 240], [172, 200, 213], [120, 152, 170]], o: [[30, 48, 62], .62] },
  an: { c: [[122, 16, 20], [94, 10, 14], [66, 5, 9]], o: [[255, 216, 196], .30], w: { c: [[126, 8, 18], [92, 2, 10], [64, 0, 6]], o: [[255, 232, 222], .60] }, k: { c: [[232, 78, 78], [196, 38, 44], [132, 14, 22]], o: [[40, 0, 4], .6] } },
  pl: { c: [[255, 255, 255], [249, 250, 253], [196, 203, 214]], o: [[34, 38, 48], .72] },
  cr: { x: [[255, 228, 234], [255, 160, 216], [252, 194, 156], [196, 140, 160], [142, 112, 176], [96, 150, 196], [158, 230, 240], [252, 238, 140], [246, 178, 112], [244, 152, 208], [228, 180, 252]], o: [[40, 14, 54], .74] },
};
const clamp1 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ramp = (gr, cs) => { cs.forEach((c, i) => gr.addColorStop(i / (cs.length - 1), css(c))); return gr; };

function paintName(g, r) {
  const X = 62, Y = 63, w = 688, h = 79, id = g.getImageData(X, Y, w, h), D = id.data, n = w * h;
  const mx = new Uint8Array(n), mn = new Uint8Array(n), hx = new Uint32Array(256), hn = new Uint32Array(256);
  for (let i = 0; i < n; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2]; hx[mx[i] = Math.max(a, b, c)]++; hn[mn[i] = Math.min(a, b, c)]++; }
  const med = q => { let a = 0; for (let v = 0; v < 256; v++) if ((a += q[v]) >= n / 2) return v; return 128; };
  const M = med(hx), m = med(hn); let dk = 0, lt = 0;
  for (let i = 0; i < n; i++) { if (mx[i] < M * .45) dk++; if (mn[i] > m + (255 - m) * .6) lt++; }
  const black = m > 150 || (M > 60 && dk > lt), T = black ? 0 : 255; // lettere nere o bianche
  // colore della targa zona per zona (le nuvolette chiare non vanno scambiate per lettere)
  const gx = Math.ceil(w / 28), gy = 3, F = new Float32Array(gx * gy).fill(black ? 0 : 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, q = Math.min(gy - 1, y / h * gy | 0) * gx + (x / 28 | 0); F[q] = black ? Math.max(F[q], mx[i]) : Math.min(F[q], mn[i]); }
  const field = (x, y) => { const u = Math.min(gx - 1.001, Math.max(0, x / 28 - .5)), v = Math.min(gy - 1.001, Math.max(0, y / h * gy - .5)), a = u | 0, b = v | 0, s = u - a, t = v - b, q = b * gx + a; return (F[q] * (1 - s) + F[q + 1] * s) * (1 - t) + (F[q + gx] * (1 - s) + F[q + gx + 1] * s) * t; };
  // maschera delle lettere e targa ripulita
  const mk = sheet(w, h), mg = mk.getContext('2d'), mi = mg.createImageData(w, h), A = new Float32Array(n), bg = [0, 0, 0]; let nb = 0;
  for (let i = 0; i < n; i++) {
    const l = field(i % w, i / w | 0); A[i] = clamp1(((black ? 1 - mx[i] / Math.max(l, 1) : (mn[i] - l) / Math.max(255 - l, 1)) - .24) / .60); mi.data[i * 4 + 3] = A[i] * 255;
    if (!A[i]) { nb++; for (let k = 0; k < 3; k++) bg[k] += D[i * 4 + k]; }
  }
  for (let i = 0; i < n; i++) if (A[i]) for (let k = 0; k < 3; k++) D[i * 4 + k] = A[i] > .7 ? bg[k] / nb : Math.min(255, Math.max(0, (D[i * 4 + k] - A[i] * T) / (1 - A[i])));
  mg.putImageData(mi, 0, 0); g.putImageData(id, X, Y);
  const N = NAME[r], S = !black && M < 45 && N.k ? N.k : !black && N.w ? N.w : N;
  const layer = (fill, spread) => {
    const c = sheet(w, h), q = c.getContext('2d'); if (spread) for (let a = 0; a < 12; a++) q.drawImage(mk, Math.cos(a * Math.PI / 6) * spread, Math.sin(a * Math.PI / 6) * spread); else q.drawImage(mk, 0, 0);
    q.globalCompositeOperation = 'source-in'; q.fillStyle = fill(q); q.fillRect(0, 0, w, h); return c;
  };
  g.globalAlpha = S.o[1]; g.drawImage(layer(() => css(S.o[0]), 2.3), X, Y); g.globalAlpha = 1;
  g.drawImage(layer(q => S.x ? ramp(q.createLinearGradient(0, 0, w, 0), S.x) : ramp(q.createLinearGradient(0, 9, 0, 66), S.c)), X, Y);
}

// stelle di livello e di rango: palla e stella ridisegnate
const BALL = {
  ult: { b: [[126, 40, 24], [84, 20, 12], [34, 6, 4]], s: [[150, 134, 34], [104, 92, 16]], xb: [[58, 60, 66], [34, 35, 40], [12, 12, 15]] },
  gr: { b: [[255, 204, 84], [228, 138, 22], [120, 58, 0]], s: [[255, 250, 150], [255, 218, 30]], xb: [[206, 164, 66], [140, 102, 22], [62, 42, 2]] },
  pl: { b: [[252, 252, 254], [204, 207, 214], [122, 125, 136]], s: [[255, 255, 255], [240, 242, 247]], h: 1 },
  cr: { l: [[92, 88, 214], [150, 48, 170], [206, 52, 110], [214, 168, 62]], s: [[255, 255, 255], [246, 232, 246]] },
};
const starPath = (g, x, y, R) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? R * .40 : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
const hatch = (g, x, y, R, col) => { g.strokeStyle = col; g.lineWidth = 1.7; g.beginPath(); for (let k = -R * 1.6; k < R * 1.6; k += 4.4) { g.moveTo(x + k - R * .8, y + R); g.lineTo(x + k + R * .8, y - R); } g.stroke(); };
function paintStars(g, d, r) {
  const B = BALL[r]; if (!B || d.kind !== 'monster' || !d.level || (d.sub || []).includes('Link')) return;
  const xyz = (d.sub || []).includes('Xyz'), R = 27;
  for (let i = 0; i < d.level; i++) {
    const x = xyz ? 118.7 + 59.8 * i : (d.level > 12 ? 806.5 : 777) - 59.8 * i, y = 190.2;
    g.save(); g.beginPath(); g.arc(x, y, R + .6, 0, 7); g.clip();
    const cols = xyz && B.xb || B.b;
    if (cols) g.fillStyle = ramp(g.createRadialGradient(x - 9, y - 10, 2, x - 1, y, R * 1.12), cols);
    else g.fillStyle = ramp(g.createLinearGradient(x - 20, y - 18, x + 20, y + 20), B.l);
    g.fillRect(x - 30, y - 30, 60, 60); if (B.h) hatch(g, x, y, R, 'rgba(62,66,78,.42)');
    const sh = g.createRadialGradient(x - 4, y - 4, R * .55, x, y, R + 1); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = sh; g.fillRect(x - 30, y - 30, 60, 60); g.restore();
    starPath(g, x, y + 1, 23); g.lineJoin = 'round'; g.lineWidth = 2.4; g.strokeStyle = 'rgba(0,0,0,.34)'; g.stroke(); g.fillStyle = ramp(g.createLinearGradient(x - 10, y - 20, x + 10, y + 20), B.s); g.fill();
  }
}

// icona dell'attributo (o di Magia/Trappola): si ricolora la palla, il simbolo resta leggibile
function paintAttr(g, r) {
  if (!BALL[r]) return; const cx = 794.4, cy = 104.2, R = 41.2, X = 752, Y = 62, S = 86, id = g.getImageData(X, Y, S, S), D = id.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = X + x + .5 - cx, dy = Y + y + .5 - cy, q = Math.hypot(dx, dy), c = clamp1(R - q + .5); if (!c) continue;
    const i = (y * S + x) * 4, a = D[i], b = D[i + 1], e = D[i + 2], L = (.3 * a + .59 * b + .11 * e) / 255, w = clamp1((Math.min(a, b, e) / 255 - .52) / .3), rim = clamp1((q / R - .86) / .1), u = clamp1((dx * .7 + dy * .75) / R * .5 + .5); let o;
    if (r === 'ult') { const v = 16 + 76 * L; o = [v * 1.04 + 78 * w, v + 76 * w, v * .92 + 66 * w]; }
    else if (r === 'gr') { const v = .42 + .55 * L; o = [196 * v + 44 * rim, 172 * v + 40 * rim, 112 * v + 10 * rim].map(k => k + (255 - k) * w); }
    else if (r === 'pl') { const v = (86 + 130 * L - 34 * u) * (.80 + .28 * (((dx * .78 + dy * .63) / 4.4 % 1 + 1) % 1)) + 26 * rim; o = [v * .985, v, v * 1.04].map(k => k + (255 - k) * w); }
    else { const P = [[88, 78, 206], [146, 46, 170], [208, 50, 112], [226, 176, 86]], t = u * 2.999, j = t | 0, f = t - j, v = .62 + .55 * L; o = P[j].map((k, z) => (k + (P[j + 1][z] - k) * f) * v + 60 * rim).map(k => k + (255 - k) * w); }
    for (let k = 0; k < 3; k++) D[i + k] = D[i + k] * (1 - c) + Math.min(255, Math.max(0, o[k])) * c;
  }
  g.putImageData(id, X, Y);
}

// Ghost: l'immagine diventa un rilievo in grigio, che si intravede sotto il velo
function paintGhost(g) {
  const X = 107, Y = 239, w = 686, h = 684, id = g.getImageData(X, Y, w, h), D = id.data, n = w * h, L = new Float32Array(n);
  const sm = sheet(46, 46), q = sm.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(g.canvas, X, Y, w, h, 0, 0, 46, 46);
  const up = sheet(w, h), z = up.getContext('2d', { willReadFrequently: true }); z.imageSmoothingQuality = 'high'; z.drawImage(sm, 0, 0, w, h); const B = z.getImageData(0, 0, w, h).data;
  for (let i = 0; i < n; i++) L[i] = (.3 * D[i * 4] + .59 * D[i * 4 + 1] + .11 * D[i * 4 + 2]) / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, b = (.3 * B[i * 4] + .59 * B[i * 4 + 1] + .11 * B[i * 4 + 2]) / 255, x1 = Math.min(w - 1, x + 2), y1 = Math.min(h - 1, y + 2), x0 = Math.max(0, x - 2), y0 = Math.max(0, y - 2);
    const v = 255 * clamp1(.60 + 1.7 * (L[i] - b) + .35 * (b - .5) + 1.5 * (L[y1 * w + x1] - L[y0 * w + x0])); D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = v;
  }
  g.putImageData(id, X, Y);
}

const cache = new Map(), waiting = new Map(); let line = Promise.resolve();
const baseKey = (code, r, big) => code + '|' + r + '|' + (big ? 'b' : 't');
// indirizzo dell'immagine ricolorata; si parte sempre da quella grande, la piccola è la stessa rimpicciolita
export function baseFor(code, r, big) {
  const key = baseKey(code, r, big);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (waiting.has(key)) return waiting.get(key);
  const p = new Promise(res => {
    const done = u => { if (u) cache.set(key, u); waiting.delete(key); res(u); }, img = new Image();
    const work = () => {
      try {
        let cv = sheet(BW, BH), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, BW, BH);
        if (r === 'gh') paintGhost(g); if (NAME[r]) paintName(g, r); paintStars(g, CARDS[code] || {}, r); paintAttr(g, r);
        if (!big) { const s = sheet(300, 437), q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(cv, 0, 0, 300, 437); cv = s; }
        cv.toBlob(b => done(b && URL.createObjectURL(b)), 'image/webp', big ? .93 : .9);
      } catch { done(null); }
    };
    // le piccole si preparano una alla volta, così l'elenco delle carte resta fluido
    img.onload = () => { if (big) return work(); line = line.then(() => new Promise(ok => setTimeout(() => { work(); ok(); }, 8))); };
    img.onerror = () => done(null); img.src = cardImg(code, true);
  });
  waiting.set(key, p); return p;
}

// ---------- carta con rarità ----------
// el = elemento grande come la carta (posizionato); target = dove sta l'immagine, se non è lo sfondo di el
export function applyRar(el, code, r, big, target) {
  el.querySelectorAll(':scope > .rfx').forEach(x => x.remove());
  for (const c of [...el.classList]) if (c.startsWith('rar-')) el.classList.remove(c);
  if (!r || r === 'c' || !RAR[r]) return el;
  el.classList.add('rar', 'rar-' + r); el.prepend(rarCanvas(r));
  if (r === 'sr') return el; // la Super cambia solo l'effetto
  const t = target || el, set = u => { if (!u) return; if (t.tagName === 'IMG') t.src = u; else t.style.backgroundImage = `url(${u})`; }, u = cache.get(baseKey(code, r, big));
  if (u) set(u); else baseFor(code, r, big).then(set);
  return el;
}
