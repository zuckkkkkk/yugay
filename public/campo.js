// Il campo del duello: stessa inquadratura e stesse posizioni di Master Duel, misurate fotogramma per fotogramma sui replay.
// È un piano CSS inclinato di 22° visto da una camera con focale 2167 px su 1080 di altezza. Le misure sono in unità:
// 1 unità = distanza tra due zone = 172,43 px a 1080. X a destra, Y verso l'avversario, Z verso chi guarda.
// Lo sfondo (img/arena) è disegnato da strumenti/arena con la stessa camera e le stesse misure.
import { el } from './util.js';
export const F = 2167, TILT = 22 * Math.PI / 180, U = 172.43, OY = 47.2;
const C = Math.cos(TILT), S = Math.sin(TILT);
// o = orizzontale (computer e telefono girato), v = telefono in verticale: lì manca la larghezza, quindi le file sono più alte e le carte più grandi
export const GEO = {
  o: { YM: 1.112, YS: 2.106, HM: .955, HS: .78, HE: .97, mw: .667, mh: .972, sw: .556, sh: .81, def: 1, gy: [3.05, -1.70, .345], ban: [3.29, -.93, .265], deck: [3.17, -2.66], extra: [-3.15, -2.70], ang: 25, vas: 1, f: [-2.9, -1.17, .68, .88], fase: 3.06, mate: [-4.53, -.83], arena: [2600, 1180], tav: [[0, 2.8], [2.45, 2.8], [3.02, 2.2], [3.7, 2.2], [3.94, 1.9], [3.94, 0]] },
  v: { YM: 1.24, YS: 2.36, HM: 1.16, HS: .98, HE: 1.12, mw: .775, mh: 1.13, sw: .64, sh: .933, def: .845, gy: [3.03, -1.98, .315], ban: [3.13, -1.12, .245], deck: [3.03, -3.02], extra: [-3.03, -2.92], ang: 8, vas: .86, f: [-2.96, -1.24, .76, 1.04], fase: 3.04, mate: [-2.62, -4.05], arena: [1300, 2900], tav: [[0, 3], [2.42, 3], [2.56, 2.62], [3.62, 2.5], [3.74, 2.32], [3.74, 0]] },
};
// stato dell'inquadratura: q = pixel dello schermo per ogni pixel "a 1080", (cx, cy) = centro della camera
export const cam = { q: 1, cx: 0, cy: 0, W: 0, H: 0, v: false, g: GEO.o };

// punto del campo (unità) -> schermo (pixel); k = quanto appare ingrandito rispetto al piano dello schermo
export function project(X, Y, Z = 0) {
  const y = -Y * U - OY, z = Z * U, y2 = y * C - z * S, z2 = y * S + z * C, k = F / (F - z2);
  return { x: cam.cx + X * U * k * cam.q, y: cam.cy + y2 * k * cam.q, k };
}
// punto dello schermo -> punto del campo alla quota Z
export function unproject(sx, sy, Z = 0) {
  const a = (sy - cam.cy) / cam.q / F, z = Z * U, y = (a * (F - z * C) + z * S) / (C + a * S), k = F / (F - (y * S + z * C));
  return { X: (sx - cam.cx) / cam.q / k / U, Y: -(y + OY) / U, k };
}

// posizione di una zona o di una pila vista dal giocatore me: { x, y, w, h (unità), cw, ch (carta), rot (gradi) }
export function posto(key, me) {
  const g = cam.g;
  if (key.startsWith('emz')) { const c = +key[3] ? 1 : -1; return { x: me === 0 ? c : -c, y: 0, w: .955, h: g.HE, cw: g.mw, ch: g.mh, rot: 0 }; }
  const mio = +key[0] === me, s = mio ? 1 : -1, k = key.slice(1), t = k[0];
  if (/^m\d/.test(k)) return { x: s * (+k[1] - 2), y: -s * g.YM, w: .955, h: g.HM, cw: g.mw, ch: g.mh, rot: 0 };
  if (/^s\d/.test(k)) return { x: s * (+k[1] - 2), y: -s * g.YS, w: .955, h: g.HS, cw: g.sw, ch: g.sh, rot: 0 };
  if (k === 'f') return { x: s * g.f[0], y: s * g.f[1], w: g.f[2], h: g.f[3], cw: g.sw, ch: g.sh, rot: 0 };
  if (k === 'deck' || k === 'extra') { const p = g[k], a = g.ang * (k === 'deck' ? -1 : 1); return { x: s * p[0], y: s * p[1], w: .80 * g.vas, h: 1.06 * g.vas, cw: .60 * g.vas, ch: .875 * g.vas, rot: a, base: -.012 }; }
  const p = k === 'gy' ? g.gy : g.ban; return { x: s * p[0], y: s * p[1], w: p[2] * 2.5, h: p[2] * 2.5, cw: g.sw, ch: g.sh, rot: 0, r: p[2], t };
}
// mette un elemento al suo posto sul piano (le misure seguono --q, così al ridimensionamento non serve ridisegnare)
export function piazza(e, p) {
  const st = e.style; st.setProperty('--x', p.x * U); st.setProperty('--y', -p.y * U - OY); st.setProperty('--w', p.w * U); st.setProperty('--h', p.h * U); st.setProperty('--cw0', p.cw * U); st.setProperty('--ch0', p.ch * U);
  if (p.rot) st.setProperty('--rot', p.rot + 'deg'); return e;
}

// ---------------- inquadratura ----------------
const root = document.documentElement;
let pronto = false, ascolta = [];
export const onLayout = f => ascolta.push(f);
const safe = n => parseFloat(getComputedStyle(root).getPropertyValue('--s' + n)) || 0;
export function layout() {
  const G = document.getElementById('game'); if (!G) return; const W = G.clientWidth || innerWidth, H = G.clientHeight || innerHeight; if (!W || !H) return;
  const v = W < H * 1.05, L = { t: safe('t'), b: safe('b') }; let q, cx = W / 2, cy = H / 2;
  if (!v) { q = Math.min(H / 1080, W / 1330); }
  else {
    q = Math.min(W / 1240, (H - L.t - L.b) / 2060);
    // dall'alto: targhetta avversario, sua mano, campo, mia mano, mia targhetta. Lo spazio che avanza va un po' sopra e un po' sotto
    const su = 540 * q, giu = 600 * q, alto = L.t + 50, basso = L.b + 56, mano = Math.min(W * .30, H * .17), om = W * .155, resto = H - (alto + om + su + giu + mano + basso);
    cy = alto + om + su + Math.max(0, resto) * .42; root.style.setProperty('--my', cy + giu + Math.max(0, resto) * .30 + 'px'); root.style.setProperty('--oy', alto + Math.max(0, resto) * .16 + 'px');
  }
  Object.assign(cam, { q, cx, cy, W, H, v, g: v ? GEO.v : GEO.o });
  for (const [k, x] of [['--q', q + 'px'], ['--qs', q], ['--cx', cx + 'px'], ['--cy', cy + 'px'], ['--gw', W + 'px'], ['--gh', H + 'px']]) root.style.setProperty(k, x);
  G.classList.toggle('vert', v); G.classList.toggle('oriz', !v); G.classList.toggle('mini', !v && H < 560);
  const g = cam.g, f = project(g.fase, 0); root.style.setProperty('--fx', f.x + 'px'); root.style.setProperty('--fy', f.y + 'px');
  sfondo(); for (const h of ascolta) h();
}
export function avvia() { if (!pronto) { pronto = true; new ResizeObserver(layout).observe(document.getElementById('game')); addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 300)); } layout(); }

// ---------------- arena ----------------
// lumi che tremolano sopra lanterne, finestre e boccali dell'immagine: posizioni in unità, con quota
const LUMI = {
  o: [[-5.45, -1.95, .55, 1], [5.35, 2.02, .55, 1], [-4.02, .42, .35, .7], [4.02, -.42, .35, .7], [-4.02, -2.12, .2, .9], [4.10, -2.86, .2, .9], [-4.10, 2.68, .2, .9], [4.04, 2.10, .2, .9], [4.95, -1.7, .2, .7]],
  v: [[-3.08, 6.6, .9, 1.2], [3.08, 6.6, .9, 1.2], [-1.9, 3.72, .3, .6], [.1, 3.72, .3, .6], [2.0, 3.72, .3, .6], [-2.75, 4.75, .3, .9], [-1.05, -4.55, .3, .8], [.45, -5.35, .3, .8], [-1.7, -5.9, .6, .9], [.6, -4.1, .3, .6], [2.5, -4.85, .3, .7]],
};
let fatto = '';
function sfondo() {
  const s = document.getElementById('sfondo'); if (!s) return; const k = cam.v ? 'v' : 'o', big = cam.H * (devicePixelRatio || 1) > 1250 && !cam.v, src = `img/arena/${cam.v ? 'verticale' : big ? 'orizzontale-g' : 'orizzontale'}.webp`;
  if (fatto !== src) {
    fatto = src; const [w, h] = cam.g.arena; s.innerHTML = `<i class="ar" style="--aw:${w};--ah:${h};background-image:url(${src})"></i><div class="crepe op"></div><div class="crepe me"></div><div class="lumi"></div>`;
    LUMI[k].forEach((l, n) => { const e = el('b'); e.style.cssText = `--n:${n};--s:${l[3]}`; e._p = l; s.lastChild.append(e); });
  }
  for (const e of s.querySelectorAll('.lumi b')) { const p = project(e._p[0], e._p[1], e._p[2]); e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; }
}
