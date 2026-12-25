// Inizio del duello sul campo, come in Master Duel: la camera si allontana sul tavolo vuoto, un avviso dice chi comincia,
// i mazzi si accendono sui loro ripiani, la mano di partenza si apre a ventaglio e arriva la scritta DUEL.
// I tempi sono millisecondi contati dall'avviso (secondo 14,85 del video), le misure pixel "a 1080".
import { $, el, esc } from './util.js';
import { cam, U, posto, project } from './campo.js';
import { metti, togli, an } from './scene.js';
import { play } from './sound.js';
import * as M from './moti.js';
import * as X from './vfx.js';
import * as MT from './mate.js';

const G = () => $('#game'), rr = X.rr;
let vive = []; // animazioni in corso su elementi che restano nella pagina
const anima = (e, K, d, o) => { const a = an(e, K, d, o); vive.push(a); return a; };

// ---------------- prima del campo ----------------
// tavolo vuoto: via targhette, mazzi e mani finché non tocca a loro
export function prepara() { ferma(); G().classList.add('apre'); MT.togli(); }
export function ferma() {
  for (const a of vive) a.cancel(); vive = []; const g = G(); g.classList.remove('apre', 'quasi', 'conta');
  for (const e of g.querySelectorAll('.mazzo')) { e.style.visibility = ''; e.querySelector('.fl')?.remove(); } g.querySelector('.avviso')?.remove(); MT.metti();
}
// la camera parte vicina al tavolo e si allontana mentre si apre il cerchio del portale; dura 1,55 s
export const ZOOM = 1550;
export function zoom() {
  const K = [], n = 18; for (let i = 0; i <= n; i++) { const q = (13.2 + 1.55 * i / n - 13.6) / 1.15, s = 1 + .8 * (1 - q) ** 2; K.push({ transform: `translateY(${(200 * (s - 1) * cam.q).toFixed(1)}px) scale(${s.toFixed(4)})` }); }
  const s = $('#scena'); s.style.transformOrigin = `${cam.cx}px ${cam.cy - 43 * cam.q}px`; anima(s, K, ZOOM, { f: 'none' });
}

// ---------------- chi comincia ----------------
function avviso(nome) {
  G().querySelector('.avviso')?.remove(); const e = el('div', 'avviso', `<i class="mon"><u>TT!</u></i><span>Comincia <b>${esc(nome)}</b></span>`); G().append(e);
  const D = 3570, k = (t, x) => ({ translate: x + '% 0', offset: t / D });
  anima(e, [{ ...k(0, 100) }, { ...k(70, 21) }, { ...k(150, 2) }, k(200, 0), { ...k(3350, 0), easing: 'cubic-bezier(.45,0,.9,.6)' }, k(3570, 104)], D).onfinish = () => e.remove();
}

// ---------------- mazzi ----------------
const PALLINI = [[.62, .30, 1], [1, .55, .22], [1, .40, .78], [.85, .82, 1]];
// una pila si accende: scintilla, stella d'oro sopra un vetro a forma di carta, carta tutta bianca, poi il dorso si scopre da destra a sinistra
function accendi(k, me, t0, mio) {
  const z = document.querySelector(`#board [data-pile="${k}"]`), m = z && z.querySelector('.mazzo'); if (!m) return;
  const P = posto(k, me), n = +m.style.getPropertyValue('--n') || 30, Z = n * .95 / U + .02, rot = -P.rot * Math.PI / 180, r = s => (t0 + s) / 1000, q = mio ? 1 : .72;
  X.fx(.07, (t, a) => X.bb(P.x, P.y, .1, 34, 60, .5, [1, .86, .55], 1.2 * (1 - a), 16), r(0));
  X.fx(.15, (t, a) => { const g = Math.min(1, .4 + a), w = P.cw * .625, h = P.ch * .625; X.pl(P.x, P.y, .06, w, h, rot, [1, .66, .34], .34 + .4 * a, 14, [.20, 0, 0, 0]); X.pl(P.x, P.y - P.ch * .04, .07, w * .8 * g, h * .86 * g, rot, [1, .66, .28], .42 * g, 0, [.5, 0, 0, 0]); X.bb(P.x, P.y, .12, 96 * g, 170 * g, 0, [1, .82, .52], .75, 16); X.bb(P.x, P.y, .12, 58 * g, 70 * g, 0, [1, .86, .60], .9 * g, 0, [1, 0, 0, 0]); }, r(80));
  X.fx(.5, (t, a) => { const b = X.su(0, .14, a) * (1 - X.su(.35, 1, a)); X.pl(P.x, P.y, Z, P.cw * 1.02 * q, P.ch * .92 * q, rot, [1, 1, 1], b * 1.1, 0, [1, 0, 0, 0]); X.pl(P.x, P.y, Z, P.cw * 1.5 * q, P.ch * 1.3 * q, rot, [.96, .90, 1], b * .5, 0, [0, 0, 0, 0]); }, r(200));
  if (mio) X.fx(.26, (t, a) => { const b = X.su(0, .2, a) * (1 - X.su(.4, 1, a)); X.bo(P.x, P.y, Z, 62, -96, 170, 34, -.95, [1, .97, 1], b * .8, 0, [1, 0, 0, 0]); }, r(330));
  X.sciame(1.1, Array.from({ length: X.quanti(mio ? 20 : 9) }, () => { const a = rr(0, 6.283), v = rr(.2, 1.3); return { x: P.x + rr(-.3, .3), y: P.y + rr(-.4, .4), z: Z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rr(0, .8), at: 1.8, v: rr(.35, .9), r: rr(0, .15), d0: rr(3, 8), d1: 1, a: 1, c: [1, 1, 1] }; }), r(210));
  const fl = el('i', 'fl'); m.append(fl);
  M.dopo(t0 + 215, () => { m.style.visibility = 'visible'; });
  anima(fl, [{ opacity: 0, clipPath: 'inset(0)' }, { opacity: 1, clipPath: 'inset(0)', offset: .1 }, { opacity: 1, clipPath: 'inset(0)', offset: .32 }, { opacity: .84, clipPath: 'inset(0)', offset: .48 }, { opacity: .88, clipPath: 'inset(0 58% 0 0)', offset: .72 }, { opacity: 0, clipPath: 'inset(0 94% 0 0)' }], 275, { r: t0 + 215 }).onfinish = () => fl.remove();
  for (const s of m.querySelectorAll('i:not(.top):not(.fl)')) anima(s, [{ filter: 'brightness(8)' }, { filter: 'brightness(8)', offset: .5 }, { filter: getComputedStyle(s).filter }], 460, { r: t0 + 215, f: 'backwards' });
}
// striscia bianca che entra dal lato basso dello schermo e finisce sul ripiano, lasciando una scia di pallini
function lama(k, me, t0) {
  const P = posto(k, me), lato = P.x < 0 ? -1 : 1, a = 31 * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), V = 1800;
  X.fx(.24, t => { const d = Math.max(0, 330 - V * t), l = 150 * Math.min(1, (V * t + 40) / 260), c = d + l; X.bo(P.x, P.y, .1, lato * co * c, -si * c, l, 9, -lato * a, [1, 1, 1], 1.4 * (1 - X.su(.17, .24, t)), 1, [1, 0, 0, 0]); X.bo(P.x, P.y, .1, lato * co * c, -si * c, l * 1.1, 26, -lato * a, [.86, .72, 1], .5 * (1 - X.su(.17, .24, t)), 1, [0, 0, 0, 0]); }, t0 / 1000);
  X.sciame(1, Array.from({ length: X.quanti(26) }, () => { const f = Math.random(), d = 330 * f / U; return { x: P.x + lato * co * d + rr(-.12, .12), y: P.y + si * d / .93 + rr(-.12, .12), z: .1, vx: -lato * co * rr(.1, .8), vy: -si * rr(.1, .7) + rr(-.2, .2), vz: rr(-.1, .4), at: 2, v: rr(.25, .75), r: .02 + (1 - f) * .17, d0: rr(3, 9), d1: 1, a: 1, c: PALLINI[Math.random() * PALLINI.length | 0] }; }), t0 / 1000);
}

// ---------------- mano di partenza ----------------
const VAI = 'cubic-bezier(.25, .55, .35, 1)', CADE = 'cubic-bezier(.6, 0, .95, .55)';
function mia(V, t0) {
  const me = V.me, H = [...document.querySelectorAll('#myHand .card')], n = H.length; if (!n) return; const P = M.posaPila(me + 'deck', me, V.players[me].deck + n), s = project(P.X, P.Y, 1), q = cam.q;
  H.forEach((e, i) => {
    const c = V.players[me].hand[i], b = e.getBoundingClientRect(), r = { x: b.left + b.width / 2, y: b.top + b.height / 2, w: e.offsetWidth }, d = i - (n - 1) / 2, k = r.w / (157 * q), dz = i * .006, pari = i % 2;
    const riga = (cx, passo, dy, z) => M.posaMano({ x: cam.cx + (cx + d * passo) * q * k, y: r.y - dy * q * k, w: r.w * 1.13 }, false, 1.25 + dz + (z ? .2 : 0));
    const v = new M.Volo(c, { ...P, Z: P.Z + dz }), fuori = (s.x - cam.cx) / q / k, vento = M.posaMano({ x: s.x - (118 - d * 46) * q * k, y: s.y - (88 - Math.abs(d) * 4) * q * k, w: r.w * 1.05 }, false, 1.1 + dz); e.classList.add('via-ora');
    const giu = (pari ? 574 : 590) + Math.abs(d) * 3;
    v.vola([{ t: 35, X: P.X - .02 + d * .03, Y: P.Y + .05, Z: .5 + dz, rx: -4, ry: 180, e: 'linear' }, { t: 80, X: P.X - .16 + d * .15, Y: P.Y + .16 - Math.abs(d) * .03, Z: .8 + dz, rx: -8, rz: P.rz * .55 - d * 6, ry: 180, e: 'linear' }, { t: 122, ...vento, ry: 100, rz: -4 - d * 3, e: 'linear' }, { t: 158, ...vento, ry: 0, rz: 8, e: 'linear' },
      { t: 245, ...riga(Math.min(fuori - 180, 197), 93, 190, pari), rz: 1, e: 'linear' }, { t: 295, ...riga(69, 128, 222, pari), rz: 0, e: VAI }, { t: 430, ...riga(-2, 151, 230, pari), e: 'linear' }, { t: 535, ...riga(-2, 151, 230, !pari), e: 'linear' },
      { t: giu - 40, ...riga(-2, 151, 230, !pari), e: CADE }, { t: giu + 60, ...riga(-2, 146, 96, !pari), rx: -30, rz: d * 2.4, e: 'linear' }, { t: giu + 125, ...M.posaMano(r, false, 1.2 + dz + (pari ? 0 : .2)), rz: d * 1.1 }], t0);
    v.o.style.visibility = v.e.style.visibility = 'hidden'; M.dopo(t0, () => { v.e.style.visibility = ''; }); M.dopo(t0 + giu + 130, () => { e.classList.remove('via-ora'); v.via(); });
  });
}
function sua(V, t0) {
  const op = 1 - V.me, H = [...document.querySelectorAll('#oppHand .card')], n = H.length; if (!n) return; const P = M.posaPila(op + 'deck', V.me, V.players[op].deck + n);
  H.forEach((e, i) => {
    const b = e.getBoundingClientRect(), d = i - (n - 1) / 2, v = new M.Volo(null, { ...P, Z: P.Z + i * .006 }), f = M.posaMano({ x: b.left + b.width / 2, y: b.top + b.height / 2, w: e.offsetWidth }, true, 1 + i * .006); e.classList.add('via-ora');
    v.vola([{ t: 50, X: P.X + .1 - d * .13, Y: P.Y - .1, Z: .7 + i * .006, rz: P.rz * .97 + d * 4, e: 'linear' }, { t: 130, X: P.X + .45 - d * .2, Y: P.Y + .1, Z: 1, rx: -12, rz: 180, e: VAI }, { t: 330 - i * 12, ...f, rz: 180 - d }], t0); v.o.style.visibility = v.e.style.visibility = 'hidden'; M.dopo(t0, () => { v.e.style.visibility = ''; });
    M.dopo(t0 + 335, () => { e.classList.remove('via-ora'); v.via(); });
  });
}

// ---------------- DUEL ----------------
// ogni lettera arriva da sinistra fuori misura, tutte scattano alla stessa altezza, un contorno si stacca e vola via.
// Le lettere sono disegnate qui: aste larghe 94, tratti orizzontali alti 74, angoli tondi, inclinate di 10°.
// x = centro finale, h = altezza fuori misura, w = larghezza della lettera, S = [istante, distanza dal posto], P / F = opacità di lettera e contorno nel tempo
const LR = 96, lr = 26, FORME = {
  D: [390, w => `M0 0H${w - LR}A${LR} ${LR} 0 0 1 ${w} ${LR}V${423 - LR}A${LR} ${LR} 0 0 1 ${w - LR} 423H0ZM94 74V349H${w - 94 - lr}A${lr} ${lr} 0 0 0 ${w - 94} ${349 - lr}V${74 + lr}A${lr} ${lr} 0 0 0 ${w - 94 - lr} 74Z`],
  U: [381, w => `M0 0H94V349H${w - 94 - lr}A${lr} ${lr} 0 0 0 ${w - 94} ${349 - lr}V0H${w}V${423 - LR}A${LR} ${LR} 0 0 1 ${w - LR} 423H0Z`],
  E: [338, w => `M16 0H${w}V74H94V163H${w - 20}V241H94V${349 - lr}A${lr} ${lr} 0 0 0 ${94 + lr} 349H${w}V423H${LR}A${LR} ${LR} 0 0 1 0 ${423 - LR}V16A16 16 0 0 1 16 0Z`],
  L: [335, w => `M0 0H94V${349 - lr}A${lr} ${lr} 0 0 0 ${94 + lr} 349H${w}V423H${LR}A${LR} ${LR} 0 0 1 0 ${423 - LR}Z`],
};
const lettera = (c, T) => `<svg viewBox="-300 -240 600 480">${T.map(x => `<path class="${x}" fill-rule="evenodd" transform="skewX(-10.1) translate(${-FORME[c][0] / 2} -211.5)" d="${FORME[c][1](FORME[c][0])}"/>`).join('')}</svg>`;
const ALTA = 423, DA = 1890, FINE = 1830, LET = [
  { c: 'D', x: -606, h: 542, S: [[0, -363], [118, -363], [120, -348], [160, -305], [200, -240], [240, -216], [280, -155], [320, -135], [360, -81], [400, -54], [440, -39], [480, -19], [520, -4], [560, 0]], P: [[0, .16], [118, .14], [122, .88], [1545, .88], [1560, .28], [1640, .36], [1668, .30], [1672, 0]], F: [[828, 0], [832, .9], [1715, .9], [1735, .25], [1790, .22], [1800, 0]] },
  { c: 'U', x: -140, h: 128, S: [[0, -178], [198, -178], [200, -143], [240, -112], [280, -85], [320, -62], [360, -31], [400, -15], [440, -8], [480, 0]], P: [[78, 0], [82, .12], [198, .14], [202, .9], [1465, .88], [1470, 0], [1525, 0], [1530, .24], [1610, .20], [1614, 0]], F: [[828, 0], [832, .9], [1614, .9], [1618, 0], [1690, 0], [1695, .22], [1730, .3], [1735, .95], [1790, .8], [1800, 0]] },
  { c: 'E', x: 297, h: 878, S: [[0, -703], [238, -703], [240, -606], [280, -463], [320, -340], [360, -166], [400, -93], [440, -50], [480, -12], [520, 0]], P: [[118, 0], [122, .10], [238, .13], [242, .86], [1535, .86], [1545, .28], [1630, .06], [1655, .06], [1658, .8], [1682, .7], [1686, 0]], F: [[828, 0], [832, .9], [1715, .9], [1735, .2], [1790, .15], [1800, 0]] },
  { c: 'L', x: 705, h: 252, S: [[0, -463], [200, -460], [240, -458], [280, -444], [320, -332], [360, -178], [400, -108], [440, -66], [480, -27], [520, -8], [560, 0]], P: [[158, 0], [162, .5], [240, .6], [282, .88], [1475, .88], [1482, .5], [1540, .24], [1610, .18], [1614, 0]], F: [[828, 0], [832, .9], [1690, .85], [1735, .22], [1790, .18], [1800, 0]] },
];
export function duel(t0) {
  const e = metti('duello', `<div class="pieni">${LET.map(l => lettera(l.c, ['g1', 'g2', 'r', 'z', 'b'])).join('')}</div><div class="fili">${LET.map(l => lettera(l.c, ['g2', 'f'])).join('')}</div>`), D = FINE, at = t => Math.min(1, t / D), [pi, fi] = e.children; e.style.visibility = 'hidden'; M.dopo(t0, () => { e.style.visibility = ''; });
  const op = L => { const K = L.map(([t, o]) => ({ opacity: o, offset: at(t) })); if (L[0][0] > 0) K.unshift({ opacity: L[0][1], offset: 0 }); if (L.at(-1)[0] < D) K.push({ opacity: L.at(-1)[1], offset: 1 }); return K; };
  LET.forEach((l, i) => {
    const T = (dx, h) => `translateX(${l.x + dx}px) scale(${(h / ALTA).toFixed(4)})`, K = l.S.map(([t, dx]) => ({ transform: T(dx, l.h), offset: at(t) }));
    K.push({ transform: T(0, l.h), offset: at(668), easing: 'cubic-bezier(.45, .28, .88, .62)' }, { transform: T(0, ALTA), offset: at(772) }, { transform: T(0, ALTA), offset: 1 });
    an(pi.children[i], K, D, { r: t0 }); an(pi.children[i], op(l.P), D, { r: t0 }); fi.children[i].style.transform = T(0, ALTA); an(fi.children[i], op(l.F), D, { r: t0 });
  });
  an(pi, [{ scale: 1 }, { scale: 1, offset: at(772) }, { scale: 1.035, offset: at(1480) }, { scale: 1.04 }], D, { r: t0 });
  an(fi, [{ scale: '1 1' }, { scale: '1 1', offset: at(830), easing: 'cubic-bezier(.4, 0, .7, 1)' }, { scale: '1.045 1.075', offset: at(1480) }, { scale: '1.05 1.085', offset: at(1645) }, { scale: '1.335 1.38', offset: at(1700) }, { scale: '1.82 1.92', offset: at(1760) }, { scale: '2.2 2.3' }], D, { r: t0 });
  // il campo si tinge di blu, viola e verde, attraversato da righe orizzontali
  const v = metti('velo-duel', RIGHE.map(([y, h, o, x, w]) => `<s style="top:${y}%;height:${h}px;opacity:${o};left:${x}%;width:${w}%"></s>`).join(''), $('#palco'));
  an(v, [{ opacity: 0 }, { opacity: 1, offset: .02 }, { opacity: 1, offset: .32 }, { opacity: .55, offset: .62 }, { opacity: 0 }], 640, { r: t0 + 768 }); [...v.children].forEach((s, i) => an(s, [{ translate: '0 0' }, { translate: `${i % 2 ? 7 : -6}% ${i % 3 ? 14 : -10}px`, offset: .4 }, { translate: `${i % 2 ? -4 : 8}% ${i % 3 ? 40 : -30}px`, opacity: 0 }], 640, { r: t0 + 768, e: 'steps(8)' }));
  M.dopo(t0 + D + 40, () => { togli(e); togli(v); });
}
const RIGHE = [[11.6, 3, .22, 0, 100], [19.4, 5, .32, 77, 9], [24.5, 2, .30, 15, 32], [33.7, 3, .42, 0, 100], [36.3, 6, .34, 0, 100], [53, 3, .16, 78, 22], [66.4, 2, .5, 0, 100], [67.6, 5, .24, 0, 72], [75.6, 5, .3, 0, 8], [79.2, 3, .4, 0, 100]];

// ---------------- regia ----------------
// V = situazione con le mani di partenza già disegnate. Restituisce quando comincia la DRAW PHASE.
export const DUEL_COLPO = DA + 768; // le lettere scattano qui
export function campo(V, { nome, suono } = {}) {
  const g = G(), me = V.me, op = 1 - me; for (const e of g.querySelectorAll('.mazzo')) e.style.visibility = 'hidden'; g.classList.remove('apre'); g.classList.add('quasi');
  avviso(nome); play('accendi', .6 / M.passo()); lama(me + 'extra', me, 70); lama(me + 'deck', me, 70);
  accendi(me + 'extra', me, 270, true); accendi(me + 'deck', me, 270, true); accendi(op + 'extra', me, 262); accendi(op + 'deck', me, 262);
  MT.entra(false, 1350); MT.entra(true, 1400);
  play('ventaglio', 1.36 / M.passo()); sua(V, 1345); mia(V, 1350); M.dopo(1500, () => g.classList.add('conta'));
  if (suono) suono(DUEL_COLPO); duel(DA); M.dopo(3730, () => g.classList.remove('quasi', 'conta')); return 3770;
}
