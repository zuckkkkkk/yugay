// Le carte che si muovono, come in Master Duel: ogni carta si alza, resta sospesa sopra la zona e cade di scatto, con l'ombra sul tavolo.
// foto(V) dice dove sta ogni carta; muovi(prima, V, ...) confronta due momenti e fa volare le carte nel piano 3D #voli,
// che ha la stessa camera del campo. Le altezze (Z) e i tempi sono quelli misurati sui replay.
import { $, el } from './util.js';
import { cam, U, OY, posto, project, unproject } from './campo.js';
import * as X from './vfx.js';
import { arrivo } from './evoca.js';

let cartaDi = null, vel = 1, timer = [], infoDi = null;
export const usa = (carta, info) => { cartaDi = carta; infoDi = info; };
export const setPasso = v => { vel = Math.max(.25, v); X.setVel(vel); };
export const dopo = (ms, f) => { if (ms <= 0) { f(); return; } const id = setTimeout(() => { timer = timer.filter(x => x !== id); f(); }, ms / vel); timer.push(id); };
export const passo = () => vel;
const strato = () => $('#voli .piano');
// si ferma tutto: le carte in volo spariscono e quelle vere tornano visibili
export function ferma() { timer.forEach(clearTimeout); timer = []; const s = strato(); if (s) s.innerHTML = ''; X.pulisci(); $('#buio').style.opacity = ''; for (const e of document.querySelectorAll('.vuota-ora')) e.classList.remove('vuota-ora'); for (const e of document.querySelectorAll('.hand .card.via-ora')) e.classList.remove('via-ora'); for (const e of document.querySelectorAll('.zi.dopo')) e.classList.remove('dopo'); }

// ---------------- dove stanno le carte ----------------
export function foto(V) {
  const at = new Map(), n = { hand: [], deck: [], extra: [] };
  const zona = (c, k, p) => { if (!c) return; at.set(c.uid, { t: 'z', k, p, c }); for (const o of c.ov || []) if (o && o.uid) at.set(o.uid, { t: 'ov', k, p, c: o }); };
  V.players.forEach((P, p) => {
    P.m.forEach((c, j) => zona(c, p + 'm' + j, p)); P.s.forEach((c, j) => zona(c, p + 's' + j, p)); zona(P.f, p + 'f', p);
    for (const t of ['gy', 'ban', 'hand', 'extra']) if (Array.isArray(P[t])) P[t].forEach((c, i) => { if (c && c.uid) at.set(c.uid, { t, k: p + t, p, c, i }); });
    n.hand[p] = P.hand.length; n.deck[p] = P.deck; n.extra[p] = typeof P.extra === 'number' ? P.extra : P.extra.length;
  });
  V.emz.forEach((c, j) => { if (c) zona(c, 'emz' + j, c.ctrl); });
  return { at, n, me: V.me, turn: V.turn };
}
// posizione delle carte in mano sullo schermo (prima di ridisegnare)
export function fotoMani() {
  const m = new Map(), r = e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: e.offsetWidth }; };
  for (const e of document.querySelectorAll('#myHand .card')) if (e.dataset.uid) m.set(+e.dataset.uid, r(e)); return { mie: m, sue: [...document.querySelectorAll('#oppHand .card')].map(r) };
}

// ---------------- pose ----------------
const px = v => (v * U * cam.q).toFixed(1) + 'px';
const tf = p => `translate3d(${px(p.X)}, ${((-p.Y * U - OY) * cam.q).toFixed(1)}px, ${px(p.Z)}) rotateX(${p.rx || 0}deg) rotateZ(${p.rz || 0}deg) rotateY(${p.ry || 0}deg) scale(${(p.s || 1).toFixed(3)})`;
const tfo = p => `translate3d(${px(p.X)}, ${((-p.Y * U - OY) * cam.q).toFixed(1)}px, ${px(.012)}) rotateZ(${p.rz || 0}deg) scale(${Math.max(.04, (p.s || 1) * Math.abs(Math.cos((p.ry || 0) * Math.PI / 180))).toFixed(3)}, ${(p.s || 1).toFixed(3)})`;
const op = (me, p) => p !== me;
// carta posata in una zona
function posaZona(k, c, me) {
  const p = posto(k, me), g = cam.g, suo = k.startsWith('emz') ? c.ctrl !== me : +k[0] !== me, def = c.pos === 'def' && /m|emz/.test(k);
  return { X: p.x, Y: p.y, Z: .02, rz: (suo ? 180 : 0) + (def ? -90 : 0), ry: c.faceup ? 0 : 180, s: p.cw / g.mw * (def ? g.def : 1), suo, def, z: k };
}
function posaPila(k, me, n = 20) {
  const p = posto(k, me), suo = +k[0] !== me, t = k.slice(1), pil = t === 'deck' || t === 'extra';
  return pil ? { X: p.x, Y: p.y, Z: Math.max(3, n) * .95 / U + .01, rz: (suo ? 180 : 0) + p.rot, ry: 180, s: p.cw / cam.g.mw } : { X: p.x, Y: p.y, Z: .1, rz: suo ? 180 : 0, ry: 0, s: .5, r: p.r, buco: true };
}
// carta in mano: rivolta allo schermo. r = { x, y, w } in pixel
function posaMano(r, suo, Z = 1.2) { const u = unproject(r.x, r.y, Z); return { X: u.X, Y: u.Y, Z, rx: -22, rz: suo ? 180 : 0, ry: suo ? 180 : 0, s: r.w / (cam.g.mw * U * cam.q * u.k), mano: true }; }
const manoVuota = suo => { const v = cam.v; return { x: cam.cx, y: suo ? (v ? cam.cy - 560 * cam.q : cam.cy - 520 * cam.q) : (v ? cam.cy + 720 * cam.q : cam.cy + 490 * cam.q), w: (suo ? 132 : 157) * cam.q }; };
// giro più corto tra due angoli
const corto = (a, b) => { while (b - a > 180) b -= 360; while (b - a < -180) b += 360; return b; };

// ---------------- una carta in volo ----------------
export class Volo {
  constructor(c, posa, { scoperta } = {}) {
    const S = strato(), g = cam.g; this.p = posa; this.c = c; this.e = el('div', 'volo'); this.o = el('div', 'ombra');
    const f = cartaDi(c && c.code && scoperta !== false ? { ...c, faceup: true, pos: 'atk', loc: '' } : null); f.classList.add('fr'); const b = el('div', 'card back re'); this.l = el('div', 'lu'); this.e.append(f, b, this.l);
    for (const x of [this.e, this.o]) { x.style.setProperty('--vw', g.mw * U); x.style.setProperty('--vh', g.mh * U); S.append(x); }
    this.e.style.transform = tf(posa); this.o.style.transform = tfo(posa); this.o.style.opacity = 0;
  }
  // tappe: [{ t: ms, ...posa, e: accelerazione, om: ombra }]; le coordinate mancanti si ereditano
  vola(tappe, rit = 0) {
    let q = { ...this.p, t: 0 }; const K = [q]; for (const s of tappe) { q = { ...q, om: undefined, e: undefined, ...s }; q.rz = corto(K[K.length - 1].rz || 0, q.rz || 0); K.push(q); }
    const D = q.t; if (K[1] && K[1].t === 0) K.shift(); this.p = { ...q, t: undefined, e: undefined, om: undefined }; const ombra = s => s.om !== undefined ? s.om : s.mano ? 0 : s.Z < .3 ? .0 : Math.max(.2, .56 - .1 * s.Z);
    const opz = { duration: D / vel, delay: rit / vel, fill: 'both' };
    this.a = this.e.animate(K.map(s => ({ offset: s.t / D, transform: tf(s), easing: s.e || 'linear' })), opz); this.e.style.zIndex = Math.round(q.Z * 10);
    this.o.animate(K.map(s => ({ offset: s.t / D, transform: tfo(s), opacity: ombra(s), easing: s.e || 'linear' })), opz); return D + rit;
  }
  // velo di luce sulla carta: colore e tappe [[ms, opacità]...]
  vela(col, L, rit = 0) { this.l.style.background = col; const D = L[L.length - 1][0]; this.l.animate(L.map(([t, o]) => ({ offset: t / D, opacity: o })), { duration: D / vel, delay: rit / vel, fill: 'both' }); }
  alone(cls) { this.e.classList.add(cls); }
  via() { this.e.remove(); this.o.remove(); }
}
const SU = 'cubic-bezier(.16, .84, .36, 1)', GIU = 'cubic-bezier(.7, 0, 1, .55)', LISCIO = 'cubic-bezier(.45, 0, .4, 1)';

// ---------------- scosse ----------------
// sposta tutta la scena lungo la curva K = [[momento 0..1, pixel], …]; la tela delle luci resta ferma e sposta i suoi disegni della stessa misura
function trasla(K, dur) {
  const t0 = performance.now(), d = dur / vel, fr = m => K.map(([o, y]) => ({ translate: `0 ${(m * y).toFixed(1)}px`, offset: o })), o = { duration: d, easing: 'linear' }; $('#scena').animate(fr(1), o); $('#vfx').animate(fr(-1), o);
  X.setSpinta(() => { const k = (performance.now() - t0) / d; if (k >= 1 || k < 0) return 0; let i = 1; while (i < K.length - 1 && K[i][0] < k) i++; const [a, u] = K[i - 1], [b, v] = K[i]; return u + (v - u) * (k - a) / Math.max(1e-6, b - a); });
}
export function scossa(px1 = 12, dur = 260) { const a = px1 * cam.q; trasla([[0, 0], [.1, -a * .7], [.22, -a], [.35, -a * .25], [.48, a * .55], [.6, a * .2], [.74, -a * .25], [.88, -a * .06], [1, 0]], dur); }
// le carte vicine all'impatto si alzano e si inclinano per un attimo
export function sbalza(x, y, k, me, forza = 1) {
  for (const z of document.querySelectorAll('#board .piano > .zone[data-zone]')) { const c = z.querySelector('.card'); if (!c || z.dataset.zone === k || z.classList.contains('vuota-ora')) continue; const p = posto(z.dataset.zone, me), dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (d > 2.1) continue;
    const f = (1 - d / 2.3) * forza, def = c.classList.contains('def') ? ' rotate(-90deg) scale(var(--dfs, 1))' : '', vs = c.classList.contains('vs') ? -1 : 1, rx = dy / d * 22 * f * vs, ry = dx / d * 22 * f * vs, Z = (3 + 70 * f) * cam.q;
    c.animate([{ transform: `translateZ(${3 * cam.q}px)${def}` }, { transform: `translateZ(${Z}px) rotateX(${rx}deg) rotateY(${ry}deg)${def}`, offset: .3, easing: 'ease-in' }, { transform: `translateZ(${3 * cam.q}px)${def}`, offset: .8 }, { transform: `translateZ(${8 * cam.q}px)${def}`, offset: .9 }, { transform: `translateZ(${3 * cam.q}px)${def}` }], { duration: 380 / vel, delay: d * 45 / vel, easing: 'ease-out' }); }
}
// spade incrociate (attacco) o scudo (difesa) che compaiono sul mostro appena sceso, insieme ai valori
const SPADE = '<svg viewBox="0 0 100 100"><g fill="url(#gSpa)" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"><path d="M14 6l10 3 47 50-7 7-49-48zM60 72l14-14 4 4-6 6 14 15-5 5-15-14-6 6-4-4z"/><path d="M86 6l-10 3-47 50 7 7 49-48zM40 72L26 58l-4 4 6 6-14 15 5 5 15-14 6 6 4-4z"/></g></svg>';
const SCUDO = '<svg viewBox="0 0 100 100"><path d="M50 5c12 8 26 11 38 11 1 38-9 64-38 80C21 80 11 54 12 16 24 16 38 13 50 5z" fill="url(#gSpa)" stroke="#fff" stroke-width="2.4"/><path d="M50 17c9 6 18 8 27 9-1 27-8 45-27 57C31 71 24 53 23 26c9-1 18-3 27-9z" fill="none" stroke="#fff" stroke-width="1.8" opacity=".8"/></svg>';
function insegna(k, def) {
  const z = document.querySelector(`#board [data-zone="${k}"]`); if (!z) return; const s = el('div', 'insegna', def ? SCUDO : SPADE); z.append(s); s.animate([{ opacity: 0, scale: 1.35 }, { opacity: .95, scale: 1, offset: .16 }, { opacity: .9, offset: .6 }, { opacity: 0 }], { duration: 900 / vel, fill: 'both' }).onfinish = () => s.remove();
  const i = z.querySelector('.zi'); if (i) i.classList.remove('dopo');
}
const mostra = (k, valori) => { const z = document.querySelector(`#board [data-zone="${k}"]`); if (z) { z.classList.remove('vuota-ora'); if (valori) z.querySelector('.zi')?.classList.remove('dopo'); } };
const nascondi = (k, valori) => { const z = document.querySelector(`#board [data-zone="${k}"]`); if (z) { z.classList.add('vuota-ora'); const i = z.querySelector('.zi'); if (i && valori) i.classList.add('dopo'); } };

// ---------------- arrivi ----------------
// una carta che scende in una zona. Restituisce l'istante in cui tocca il campo
function scendi(v, m, me, t0) {
  const P = posaZona(m.a.k, m.c, me), mostro = !/^\d[sf]/.test(m.a.k), da = m.da.t, alto = mostro ? 2.6 : 2.3, scena = m.scena;
  nascondi(m.a.k, mostro && m.c.faceup);
  let T, K; const sopra = { ...P, Z: alto, rx: 0, mano: false };
  if (scena) { T = [0, 480, 940, 1030]; const g = corto(0, P.rz); K = [{ t: 190, ...v.p, s: v.p.s * 1.12, rz: g * .22 - 4, e: LISCIO }, { t: T[1], ...sopra, rz: P.rz, e: 'linear' }, { t: T[2], ...sopra, Z: alto + .15, e: GIU }, { t: T[3], ...P }]; }
  else if (da === 'hand') { T = mostro ? [0, 300, 600, 690] : [0, 270, 400, 490]; const gira = { ry: P.ry }; K = [{ t: T[1] * .55, X: (v.p.X * .35 + P.X * .65), Y: (v.p.Y * .35 + P.Y * .65), Z: alto * .85, rx: 0, rz: P.rz, s: P.s, mano: false, ...gira }, { t: T[1], ...sopra, e: 'linear' }, { t: T[2], ...sopra, e: GIU }, { t: T[3], ...P }]; }
  else if (da === 'gy' || da === 'ban') { T = [0, 350, 600, 690]; K = [{ t: 130, X: v.p.X, Y: v.p.Y, Z: 1.0, s: P.s, ry: v.p.ry + 60 }, { t: T[1], ...sopra, e: 'linear' }, { t: T[2], ...sopra, e: GIU }, { t: T[3], ...P }]; }
  else { T = [0, 380, 640, 730]; K = [{ t: 140, X: v.p.X, Y: v.p.Y, Z: 1.1, s: P.s }, { t: T[1], ...sopra, e: 'linear' }, { t: T[2], ...sopra, e: GIU }, { t: T[3], ...P }]; }
  if (da === 'gy' || da === 'ban') { const b = posaPila(m.da.k, me); dopo(t0, () => X.vortice(b.X, b.Y, b.r, { c: da === 'gy' ? X.COL.ciano : X.COL.viola, dur: .7 })); }
  v.vola(K, t0); const g = t0 + T[3];
  dopo(g, () => { mostra(m.a.k); v.via(); atterra(m, P, me, mostro); }); return g;
}
const LUCI = { xyz: [X.COL.oro, [1, .85, .3], 9], fusion: [X.COL.viola, X.COL.arancio, 7], synchro: [X.COL.ciano, X.COL.verde, 12], link: [[.2, .5, 1], [.3, .8, 1], 8] };
function atterra(m, P, me, mostro) {
  const w = P.s * cam.g.mw, h = P.s * cam.g.mh, rot = P.def ? Math.PI / 2 : 0;
  if (!mostro || !m.c.faceup) { X.fumo(P.X, P.Y, { w: P.def ? h : w, h: P.def ? w : h, a: mostro ? .30 : .36 }); if (mostro) scossa(5, 200); return; }
  const L = LUCI[m.scena]; X.impatto(P.X, P.Y, { w, h, rot, forza: m.scena ? 1.12 : m.k === 'ns' ? 1 : 1.02, ...(L ? { ca: L[0] } : {}) });
  if (L) { X.cerchio(P.X, P.Y, { c: L[0], r: 1.75, n: L[2], dur: 1.5, a: .95 }); X.anello(P.X, P.Y, { r0: .4, r1: 2.3, th: .10, dur: .9, c: L[1], a: .7, fill: .5, rit: .06 }); }
  scossa(m.scena ? 22 : 16, 300); sbalza(P.X, P.Y, m.a.k, me, m.scena ? 1.2 : 1); dopo(350, () => insegna(m.a.k, P.def));
}
// ---------------- uscite ----------------
function nelBuco(v, k, me, t0, daSopra) { // la carta è sopra il buco: diventa bianca e viene risucchiata
  const b = posaPila(k, me), ban = k.endsWith('ban'); v.vela('#fff', [[0, 0], [90, .95], [150, 1]], t0); if (!daSopra) return t0;
  dopo(t0 + 90, () => { X.vortice(b.X, b.Y, b.r, { c: ban ? X.COL.viola : X.COL.ciano, dur: 1 }); const z = document.querySelector(`#board [data-pile="${k}"]`); if (z) z.classList.add('pieno'); }); return t0;
}
function alBuco(v, m, me, t0) { // dal campo, dalla mano o da un altro buco verso Cimitero o bandite
  const b = posaPila(m.a.k, me), da = m.da.t, s = Math.min(1, cam.g.sw / cam.g.mw), rz = op(me, +m.a.k[0]) ? 180 : 0, su = { X: b.X, Y: b.Y, Z: 1.5, rx: 0, rz, ry: 0, s, mano: false };
  v.alone(m.a.t === 'ban' ? 'al-viola' : 'al-ciano'); let K;
  if (da === 'hand') { const c = { X: v.p.X * .45, Y: op(me, m.da.p) ? 1.5 : -1.5, Z: 3.0, rx: -10, rz, ry: 0, s: 1.15, mano: false }; K = [{ t: 230, ...c, e: 'linear' }, { t: 470, ...c, e: LISCIO }, { t: 740, ...su, e: 'linear' }, { t: 800, ...su, e: 'ease-in' }, { t: 920, ...su, Z: .05, s: s * .42 }]; }
  else if (da === 'deck') { const c = { X: b.X + (op(me, m.a.p) ? .9 : -.9) + (m.n || 0) * (op(me, m.a.p) ? .55 : -.55), Y: b.Y, Z: 1.7, rx: 0, rz, ry: 0, s: 1.05 }; K = [{ t: 260, ...c, e: 'linear' }, { t: 560, ...c, e: LISCIO }, { t: 730, ...su, e: 'linear' }, { t: 770, ...su, e: 'ease-in' }, { t: 890, ...su, Z: .05, s: s * .42 }]; }
  else K = [{ t: 110, Z: 1.1, rx: 0, e: LISCIO }, { t: 400, ...su, e: 'linear' }, { t: 460, ...su, e: 'ease-in' }, { t: 580, ...su, Z: .05, s: s * .42 }];
  const D = v.vola(K, t0); nelBuco(v, m.a.k, me, D - 160, true); dopo(D, () => v.via()); return D;
}
function distrutta(v, m, me, t0) {
  const P = v.p, b = posaPila(m.a.k, me), rz = op(me, +m.a.k[0]) ? 180 : 0, s = Math.min(1, cam.g.sw / cam.g.mw), ban = m.a.t === 'ban', c = ban ? X.COL.viola : X.COL.ciano;
  dopo(t0, () => { X.scoppio(P.X, P.Y, { c }); X.cometa([P.X, P.Y, .3], [b.X, b.Y, .2], { rit: .1, dur: .36, c }); v.e.animate([{ opacity: 1, filter: 'brightness(4)' }, { opacity: 0 }], { duration: 90 / vel, fill: 'forwards' }); v.o.style.display = 'none'; });
  const w = new Volo(m.c, { X: b.X, Y: b.Y, Z: 1.4, rz, ry: 0, s }); w.e.style.opacity = 0; w.e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80 / vel, delay: (t0 + 480) / vel, fill: 'both' });
  const D = w.vola([{ t: 200, Z: 1.5, e: 'linear' }, { t: 260, e: 'ease-in' }, { t: 380, Z: .05, s: s * .42 }], t0 + 480); nelBuco(w, m.a.k, me, D - 160, true); dopo(D, () => { v.via(); w.via(); }); return D;
}
// verso la mano: si ferma ingrandita sopra il suo posto, poi scende. L'avversario la prende di dorso
function inMano(v, m, me, t0, n = 0) {
  const suo = op(me, m.a.p), H = $(suo ? '#oppHand' : '#myHand'), L = [...H.querySelectorAll('.card')], e = suo ? L[Math.max(0, L.length - 1 - n)] : L.find(x => +x.dataset.uid === m.uid) || L[L.length - 1 - n];
  let r = manoVuota(suo); if (e) { const b = e.getBoundingClientRect(); r = { x: b.left + b.width / 2, y: b.top + b.height / 2, w: e.offsetWidth }; e.classList.add('via-ora'); }
  const P = posaMano(r, suo), pesca = m.da.t === 'deck' || m.da.t === 'gy' || m.da.t === 'ban'; let D;
  if (suo) D = v.vola([{ t: 120, Z: v.p.Z + .9, ry: 180, e: LISCIO }, { t: 400, ...P, rz: 180 }], t0);
  else {
    const g = posaMano({ x: r.x + (cam.cx - r.x) * .12, y: r.y - r.w * (cam.v ? 1.35 : 1.25), w: r.w * 1.28 }, false, 1.8);
    D = pesca ? v.vola([{ t: 130, X: v.p.X * .8 + g.X * .2, Z: 1.5, ry: 90, rz: 0, e: 'linear' }, { t: 330, ...g, e: 'linear' }, { t: 700, ...g, e: LISCIO }, { t: 860, ...P }], t0) : v.vola([{ t: 110, Z: 1.2, e: LISCIO }, { t: 380, ...g, e: 'linear' }, { t: 520, ...g, e: LISCIO }, { t: 660, ...P }], t0);
  }
  dopo(D, () => { if (e) e.classList.remove('via-ora'); v.via(); }); return D;
}
function nelDeck(v, m, me, t0) { const P = posaPila(m.a.k, me, m.q), D = v.vola([{ t: 120, Z: 1.4, rx: 0, mano: false, e: LISCIO }, { t: 400, ...P, Z: 1.3, e: 'linear' }, { t: 460, ...P, Z: 1.3, e: GIU }, { t: 540, ...P }], t0); dopo(D, () => v.via()); return D; }
// cambio di posizione, carta che si scopre o si copre, spostamento, cambio di controllo
function cambia(v, m, me, t0) {
  const A = v.p, B = posaZona(m.a.k, m.c, me), giro = A.ry !== B.ry, lontano = m.a.k !== m.da.k, contr = A.suo !== B.suo; nascondi(m.a.k, false); let K;
  if (lontano) K = [{ t: 190, X: (A.X + B.X) / 2, Y: (A.Y + B.Y) / 2, Z: contr ? 2.6 : 1.5, e: SU }, { t: 400, ...B, Z: contr ? 2.3 : 1.2, e: 'linear' }, { t: contr ? 560 : 420, ...B, Z: contr ? 2.3 : 1.2, e: GIU }, { t: contr ? 650 : 500, ...B }];
  else if (giro) K = [{ t: 170, ...B, Z: 1.3, ry: (A.ry + B.ry) / 2, e: 'linear' }, { t: 330, ...B, Z: 1.4, e: 'linear' }, { t: 400, ...B, Z: 1.4, e: GIU }, { t: 480, ...B }];
  else K = [{ t: 130, Z: .55, rz: (A.rz + corto(A.rz, B.rz)) / 2, e: 'linear' }, { t: 270, ...B, e: 'ease-in' }];
  const D = v.vola(K, t0), mostro = !/^\d[sf]/.test(m.a.k);
  dopo(D, () => { mostra(m.a.k); v.via(); if (giro || lontano) { X.fumo(B.X, B.Y, { w: B.s * cam.g.mw, h: B.s * cam.g.mh, a: .3 }); scossa(6, 200); } if (mostro && m.c.faceup && (giro || A.rz !== B.rz)) insegna(m.a.k, B.def); }); return D;
}

// ---------------- regia ----------------
// Confronta la foto di prima con la situazione di adesso. ctx: { mani, righe (del registro), distrutte: Set di nomi, normali: Set di nomi,
// scene: Map uid -> tipo di scena appena vista, nome(c) }. Restituisce { fine, arrivi: Map uid -> ms, tempi: { tipo: ms } }
export function muovi(A, V, ctx) {
  const B = foto(V), me = V.me, L = [], tolti = A.n.hand.map((x, p) => ({ hand: x, deck: A.n.deck[p], extra: A.n.extra[p] })), ora = B.n;
  const dH = [0, 1].map(p => ora.hand[p] - A.n.hand[p]), dD = [0, 1].map(p => ora.deck[p] - A.n.deck[p]), dE = [0, 1].map(p => ora.extra[p] - A.n.extra[p]); void tolti;
  const stessa = A.me === me, righe = ctx.righe || [];
  const gia = ctx.gia || new Set(); // materiali già usciti di scena prima dell'evocazione
  // carte che si vedono adesso
  for (const [uid, b] of B.at) {
    const a = A.at.get(uid);
    if (a) { if (a.k !== b.k || a.t !== b.t || (a.t === 'z' && b.t === 'z' && (a.c.pos !== b.c.pos || !!a.c.faceup !== !!b.c.faceup))) { L.push({ uid, c: b.c, ca: a.c, da: a, a: b }); if (a.t === 'hand') dH[a.p]++; if (a.t === 'extra') dE[a.p]++; if (b.t === 'hand') dH[b.p]--; if (b.t === 'extra') dE[b.p]--; } continue; }
    if (b.t === 'extra' || b.t === 'ov') continue;
    // non si vedeva: da dove arriva?
    const o = b.c.owner !== undefined ? b.c.owner : b.p; let t = 'nulla';
    if (b.t === 'hand') t = 'deck'; else if (dH[o] < 0) t = 'hand'; else if (dE[o] < 0 && b.t !== 'gy') t = 'extra'; else if (dD[o] < 0) t = 'deck'; else if (dE[o] < 0) t = 'extra'; else if (dH[1 - o] < 0) t = 'hand';
    if (t === 'hand') dH[o]++; else if (t === 'deck') { dD[o]++; if (b.t === 'hand') dH[b.p]--; } else if (t === 'extra') dE[o]++;
    L.push({ uid, c: b.c, ca: null, da: { t, k: o + t, p: o }, a: b });
  }
  // carte che non si vedono più: mano o Deck di qualcuno, oppure segna-mostro che spariscono
  for (const [uid, a] of A.at) {
    if (B.at.has(uid)) continue; const o = a.c.owner !== undefined ? a.c.owner : a.p; let t = null; if (a.t === 'hand' && a.p === me && stessa && dH[me] >= 0) continue;
    if (dH[o] > 0 && a.t !== 'hand') t = 'hand'; else if (dE[o] > 0) t = 'extra'; else if (dD[o] > 0) t = 'deck'; if (t === 'hand') { dH[o]--; } else if (t === 'extra') dE[o]--; else if (t === 'deck') dD[o]--; if (a.t === 'hand') dH[a.p]++;
    if (a.t === 'extra' || (a.t === 'ov' && !t)) continue; L.push({ uid, c: a.c, ca: a.c, da: a, a: t ? { t, k: o + t, p: o } : { t: 'nulla' } });
  }
  // pescate dell'avversario: si vede solo il dorso
  for (const p of [0, 1]) if (p !== me || !Array.isArray(V.players[p].hand)) for (let i = 0; i < dH[p] && i < 8; i++) L.push({ uid: 0, c: null, ca: null, da: { t: 'deck', k: p + 'deck', p }, a: { t: 'hand', k: p + 'hand', p } });
  for (let i = L.length - 1; i >= 0; i--) if (gia.has(L[i].uid)) L.splice(i, 1);
  if (!L.length) return { fine: 0, arrivi: new Map(), tempi: {} };
  // partenza di ogni carta
  const sue = [...(ctx.mani ? ctx.mani.sue : [])].reverse(); let nSue = 0;
  const partenza = m => {
    const d = m.da; if (m.scena) return { ...posaMano(arrivo(), false, 3.4), rz: 0, mano: true };
    if (d.t === 'z') return posaZona(d.k, m.ca, me); if (d.t === 'ov') { const p = posto(d.k, me); return { X: p.x, Y: p.y, Z: .05, rz: op(me, d.p) ? 180 : 0, ry: 0, s: .9 }; }
    if (d.t === 'hand') { const suo = op(me, d.p); if (!suo) return posaMano((stessa && ctx.mani && ctx.mani.mie.get(m.uid)) || manoVuota(false), false); const q = stessa && sue[nSue++ % Math.max(1, sue.length)]; return posaMano(q || manoVuota(true), true); }
    if (d.t === 'nulla') { const P = posaZona(m.a.k, m.c, me); return { ...P, Z: 2.6 }; }
    return posaPila(d.k, me, d.t === 'deck' ? A.n.deck[d.p] : d.t === 'extra' ? A.n.extra[d.p] : 1);
  };
  const arr = [], usc = [], man = [], cmb = [], dk = [];
  for (const m of L) { m.scena = ctx.scene && ctx.scene.get(m.uid); const nm = ctx.nome(m.c || {}); m.k = nm && ctx.normali.has(nm) ? 'ns' : 'ss'; m.rotta = nm && ctx.distrutte.has(nm);
    if (m.a.t === 'z') (m.da.t === 'z' ? cmb : arr).push(m); else if (m.a.t === 'gy' || m.a.t === 'ban') usc.push(m); else if (m.a.t === 'hand') man.push(m); else if (m.a.t === 'deck' || m.a.t === 'extra') dk.push(m); else if (m.da.t === 'z') usc.push(m); }
  const arrivi = new Map(), tempi = {}, segna = (k, t) => { if (tempi[k] === undefined) tempi[k] = t; }; let fine = 0, t = 0, i = 0; const F = x => { fine = Math.max(fine, x); };
  // chi lascia il campo resta visibile finché non tocca a lui
  for (const m of [...usc, ...dk]) { m.v = new Volo(m.c, partenza(m)); }
  for (const m of usc) { const t0 = i++ * (m.rotta ? 100 : 90);
    if (m.a.t === 'nulla') { const P = m.v.p; dopo(t0, () => { X.scintille(P.X, P.Y, .2, { num: 26, c: X.COL.bianco, v: 2, g: 0 }); m.v.e.animate([{ opacity: 1, filter: 'brightness(3)' }, { opacity: 0 }], { duration: 260 / vel, fill: 'forwards' }).onfinish = () => m.v.via(); }); F(t0 + 300); continue; }
    if (m.da.t === 'deck') m.n = i - 1; const rotta = m.rotta && m.da.t === 'z', D = rotta ? distrutta(m.v, m, me, t0) : alBuco(m.v, m, me, t0); segna(rotta ? 'rotta' : m.a.t === 'ban' ? 'ban' : m.da.t === 'hand' ? 'scarto' : 'gy', rotta ? Math.max(0, t0 - 120) : t0); arrivi.set(m.uid, D); F(D); }
  i = 0; for (const m of dk) { const t0 = (usc.length ? 250 : 0) + i++ * 90; m.q = ora[m.a.t][m.a.p]; segna('deck', t0); F(nelDeck(m.v, m, me, t0)); }
  if (usc.length && arr.length) t = Math.max(0, usc.some(m => m.rotta) ? fine - 250 : 260 + 90 * (usc.length - 1));
  i = 0; for (const m of cmb) { m.v = new Volo(m.c, partenza(m)); segna('cambia', i * 80); const D = cambia(m.v, m, me, i++ * 80); segna('posa', D); arrivi.set(m.uid, D); F(D); }
  i = 0; for (const m of arr) { m.v = new Volo(m.c, partenza(m)); if (m.da.t === 'nulla') { m.v.e.style.opacity = 0; m.v.e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 / vel, delay: t / vel, fill: 'both' }); }
    const D = scendi(m.v, m, me, t + i * 130); segna(m.scena ? 'scena' : 'arrivo', D); arrivi.set(m.uid, D); F(D + (/^\d[sf]/.test(m.a.k) ? 160 : 420)); i++; }
  t = usc.length ? 200 : 0; if (arr.length) t = Math.max(t, 200); i = 0; const conta = [0, 0];
  for (const m of man) { m.v = new Volo(m.c, partenza(m)); const t0 = t + i++ * (man.length > 3 ? 70 : 120); segna(m.da.t === 'deck' ? 'pesca' : 'mano', t0); const D = inMano(m.v, m, me, t0, conta[m.a.p]++); arrivi.set(m.uid, D); F(D); }
  void righe; return { fine, arrivi, tempi, mosse: L };
}
// le carte rimaste in mano scivolano al nuovo posto
export function scivola(mani) { if (!mani) return; for (const e of document.querySelectorAll('#myHand .card')) { const a = mani.mie.get(+e.dataset.uid); if (!a) continue; const b = e.getBoundingClientRect(), dx = a.x - (b.left + b.width / 2); if (Math.abs(dx) > 2) e.animate([{ translate: dx + 'px 0' }, { translate: '0 0' }], { duration: 260 / vel, easing: 'cubic-bezier(.3,.8,.3,1)' }); } }

// ---------------- materiali di un'evocazione ----------------
// Prima della scena i materiali sul Terreno diventano luce (verde per la Synchro, rossa per il Link, oro per la Xyz, viola per la Fusione),
// una colonna sale verso l'alto e le carte ricompaiono aperte a ventaglio sopra al Cimitero, poi cadono dentro. Restituisce la durata.
const MATE = { fusion: [[.62, .22, 1], [.85, .5, 1]], link: [[1, .06, .20], [1, .45, .55]], synchro: [[.35, 1, .20], [.7, 1, .5]], xyz: [[1, .84, .30], [1, .97, .72]] };
export function materiali(V, nv, uids, kind, mani) {
  const me = V.me, A = foto(V).at, B = foto(nv).at, [c, c2] = MATE[kind] || MATE.fusion, pile = {}; let fine = 0, i = 0;
  for (const u of uids) {
    const a = A.get(u), b = B.get(u); if (!a) continue; const via = b && (b.t === 'gy' || b.t === 'ban') ? b : null, t0 = i++ * (kind === 'xyz' ? 130 : 45); let pronta = t0;
    if (a.t === 'z') {
      const P = posaZona(a.k, a.c, me), w = P.s * cam.g.mw, h = P.s * cam.g.mh, rot = P.def ? Math.PI / 2 : 0, v = new Volo(a.c, P); nascondi(a.k); v.vela('#fff', [[0, 0], [90, 1], [260, 1]], t0);
      dopo(t0 + 60, () => { X.riquadro(P.X, P.Y, .08, w, h, { c, dur: .42, rot, pieno: 1, cresce: .28 }); X.riquadro(P.X, P.Y, .3, w * .95, h * .95, { c: c2, dur: .34, rot, pieno: .8, cresce: .1 }); X.luce(P.X, P.Y, .2, { r: 190, r1: 230, dur: .5, c, a: .8 }); });
      dopo(t0 + 170, () => { v.via(); X.colonna(P.X, P.Y, { c: c2, w: 34, alt: 980, dur: .42, a: 1.2, sf: .5 }); X.colonna(P.X, P.Y, { c, w: 74, alt: 760, dur: .40, a: .9, sf: .9 }); X.scintille(P.X, P.Y, .3, { num: 18, c: c2, v: 1.4, dur: .6, g: 0, d: 5, su: 4 }); });
      if (kind === 'synchro' || kind === 'link') dopo(t0 + 250, () => X.anello(P.X, P.Y, { r0: .22, r1: kind === 'link' ? .7 : 1.25, th: .055, dur: .5, c, a: 1, fill: 0 }));
      pronta = t0 + 400; fine = Math.max(fine, t0 + 640);
    }
    if (!via) { if (a.t === 'hand' || a.t === 'extra') continue; continue; }
    const n = pile[via.k] = (pile[via.k] || 0) + 1, D = posaPila(via.k, me), suo = op(me, +via.k[0]), rz = suo ? 180 : 0, s = Math.min(1, cam.g.sw / cam.g.mw) * 1.06, vx = (suo ? 1 : -1) * (n - 1) * .42, G = { X: D.X + vx + (suo ? .12 : -.12), Y: D.Y + .06 * (n - 1), Z: 1.5 + n * .02, rx: 0, ry: 0, rz: rz - 6 + n * 4, s, mano: false }; let v, t1;
    if (a.t === 'z') { v = new Volo(via.c, { ...G, Z: 1.9 }); v.e.style.opacity = 0; v.e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 110 / vel, delay: pronta / vel, fill: 'both' }); t1 = v.vola([{ t: 130, ...G, e: 'linear' }, { t: 330, ...G, Z: G.Z + .06, e: LISCIO }], pronta); }
    else { let da; if (a.t === 'hand') { const m = !suo && mani && mani.mie.get(u), e = m && document.querySelector(`#myHand .card[data-uid="${u}"]`); if (e) e.classList.add('via-ora'); da = posaMano(m || manoVuota(op(me, a.p)), op(me, a.p)); } else if (a.t === 'gy' || a.t === 'ban') da = { ...posaPila(a.k, me), s: .4 }; else da = posaPila(a.k, me); v = new Volo(via.c, da); t1 = v.vola([{ t: 170, X: mix2(da.X, G.X), Y: mix2(da.Y, G.Y), Z: 2.2, rx: 0, ry: 0, mano: false, e: LISCIO }, { t: 380, ...G, e: 'linear' }, { t: 560, ...G, Z: G.Z + .06, e: LISCIO }], t0); }
    const giu = v.vola([{ t: 90, X: D.X, Y: D.Y, rz, e: 'ease-in' }, { t: 220, X: D.X, Y: D.Y, Z: .05, s: s * .42, rz }], t1); nelBuco(v, via.k, me, giu - 170, true); dopo(giu, () => v.via()); fine = Math.max(fine, giu);
  }
  return fine;
}
const mix2 = (a, b) => (a + b) / 2;

// ---------------- attivazione di un effetto ----------------
// La carta si alza e brucia di fiamme azzurre mentre il campo si scurisce; poi scende e prende il numero della catena.
export function attiva(V, l, i, t0) {
  const me = V.me, b = foto(V).at.get(l.uid), buio = $('#buio'), D = 900, c = b ? b.c : { code: l.code, uid: l.uid, faceup: true };
  dopo(t0, () => {
    buio.animate([{ opacity: 0 }, { opacity: .5, offset: .16 }, { opacity: .5, offset: .8 }, { opacity: 0 }], { duration: D / vel });
    if (b && b.t === 'z') {
      const P = posaZona(b.k, { ...b.c, faceup: true }, me), v = new Volo(b.c, P), w = P.s * cam.g.mw, h = P.s * cam.g.mh; nascondi(b.k, false);
      v.vola([{ t: 130, Z: 1.25, e: 'ease-out' }, { t: 160, Z: 1.35, e: 'linear' }, { t: 720, Z: 1.5, e: 'ease-in' }, { t: 850, ...P }]); v.vela('linear-gradient(180deg, #9ff4ff, #49c9ff)', [[0, 0], [130, 0], [330, .62], [560, .5], [800, 0]]);
      X.fiamme(P.X, P.Y, 1.45, P.def ? h : w, P.def ? w : h, { rit: .12, dur: .68 }); dopo(850, () => { mostra(b.k); v.via(); numero(`#board [data-zone="${b.k}"] .cd`); });
    } else if (b && (b.t === 'gy' || b.t === 'ban')) {
      const G = posaPila(b.k, me), v = new Volo(b.c, G), s = cam.g.sw / cam.g.mw * 1.05, w = s * cam.g.mw, h = s * cam.g.mh, viola = b.t === 'ban'; X.vortice(G.X, G.Y, G.r, { c: viola ? X.COL.viola : X.COL.ciano, dur: 1 });
      v.vola([{ t: 150, Z: 1.4, s, e: 'ease-out' }, { t: 700, Z: 1.6, s, e: 'ease-in' }, { t: 850, Z: .05, s: .3 }]); v.vela('linear-gradient(180deg, #cfeaff, #6aa8ff)', [[0, .6], [200, 0], [320, .55], [560, .4], [760, .9]]);
      for (let q = 0; q < 3; q++) X.riquadro(G.X, G.Y, 1.5, w, h, { c: [.9, .95, 1], dur: .5, rit: .14 + q * .13, cresce: .55, pieno: 0, a: .8 }); X.fiamme(G.X, G.Y, 1.5, w, h, { rit: .15, dur: .6, c: viola ? [.6, .25, 1] : undefined }); dopo(850, () => { v.via(); numero(`#board [data-pile="${b.k}"] .cd`); });
    } else if (l.code) {
      // dalla mano: si solleva, si mostra al centro in basso (o in alto) e torna al suo posto
      const suo = l.p !== me, e = !suo && document.querySelector(`#myHand .card[data-uid="${l.uid}"]`); let r = manoVuota(suo); if (e) { const q = e.getBoundingClientRect(); r = { x: q.left + q.width / 2, y: q.top + q.height / 2, w: e.offsetWidth }; e.classList.add('via-ora'); }
      const P = posaMano(r, suo), v = new Volo(c, P), S = { X: P.X * .5, Y: suo ? 1.35 : -1.35, Z: 2.4, rx: -8, rz: suo ? 180 : 0, ry: 0, s: 1.1, mano: false };
      v.vola([{ t: 200, ...S, e: 'linear' }, { t: 720, ...S, Z: 2.55, e: LISCIO }, { t: 880, ...P }]); v.vela('linear-gradient(180deg, #9ff4ff, #49c9ff)', [[0, 0], [180, 0], [380, .6], [580, .45], [780, 0]]); X.fiamme(S.X, S.Y, 2.45, cam.g.mw * 1.1, cam.g.mh * 1.1, { rit: .18, dur: .6 }); dopo(880, () => { if (e) e.classList.remove('via-ora'); v.via(); });
    }
  });
  void i; return t0 + D;
}
// lampo bianco e pezzi di catena quando il numero si attacca alla carta
function numero(sel) { const d = document.querySelector(sel); if (!d) return; d.animate([{ filter: 'brightness(4)', scale: 1.7, opacity: 0 }, { filter: 'brightness(4)', scale: 1.25, opacity: 1, offset: .35 }, { filter: 'none', scale: 1 }], { duration: 320 / vel, easing: 'ease-out' }); const c = el('div', 'anelli', '<i></i><i></i>'); d.append(c); c.animate([{ opacity: 0, scale: 1.5, rotate: '-20deg' }, { opacity: 1, scale: 1, rotate: '0deg', offset: .3 }, { opacity: .9, offset: .7 }, { opacity: 0 }], { duration: 900 / vel, fill: 'both' }).onfinish = () => c.remove(); }
// l'anello si risolve: il dischetto diventa giallo e scoppia
export function risolto(V, l) { const b = foto(V).at.get(l.uid), sel = b && (b.t === 'z' ? `#board [data-zone="${b.k}"] .cd` : `#board [data-pile="${b.k}"] .cd`), d = sel && document.querySelector(sel); if (!d) return; d.classList.add('giallo'); d.animate([{ scale: 1 }, { scale: 1.2, offset: .5 }, { scale: 1.6, opacity: 0 }], { duration: 300 / vel, fill: 'forwards' }); const p = posto(b.k, V.me); X.fx(.5, (t, k) => X.bb(p.x, p.y, .15, 95 * (.4 + k), 95 * (.4 + k), 0, X.COL.oro, 1.1 * (1 - k), 16)); X.scintille(p.x, p.y, .15, { num: 14, c: X.COL.oro, v: 2.4, g: 1, d: 5, dur: .6 }); }
// la camera si sposta verso chi viene colpito e torna: v = pixel a 1080 (positivo = la scena scende)
export function sposta(v, dur = 620) { const a = v * cam.q; trasla([[0, 0], [.05, a], [.18, a * .68], [.34, a * .49], [.5, a * .2], [.7, a * .05], [1, 0]], dur); }
// una carta colpita rincula nella direzione dell'attacco e trema
export function colpita(k, ux, uy, me) { const c = document.querySelector(`#board [data-zone="${k}"] .card`); if (!c) return; void me; const def = c.classList.contains('def') ? ' rotate(-90deg) scale(var(--dfs, 1))' : '', vs = c.classList.contains('vs') ? -1 : 1, X0 = ux * 34 * cam.q * vs, Y0 = -uy * 34 * cam.q * vs, z = Z => `translateZ(${Z * cam.q}px)`;
  c.animate([{ transform: `${z(3)}${def}`, filter: 'brightness(1)' }, { transform: `${z(40)} translate(${X0}px, ${Y0}px) rotateX(${uy * 24 * vs}deg)${def}`, filter: 'brightness(2.6)', offset: .16 }, { transform: `${z(22)} translate(${-X0 * .3}px, ${-Y0 * .3}px)${def}`, filter: 'brightness(1.4)', offset: .42 }, { transform: `${z(8)} translate(${X0 * .14}px, ${Y0 * .14}px)${def}`, offset: .7 }, { transform: `${z(3)}${def}`, filter: 'brightness(1)' }], { duration: 420 / vel, easing: 'ease-out' }); }
export { posaZona, posaPila, posaMano, insegna, infoDi, nascondi, mostra };
