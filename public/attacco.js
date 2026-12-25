// Attacchi e punti vita come nei replay di Master Duel: nastro di frecce sul bersaglio, carta che prende la rincorsa, si accende del colore
// del suo attributo e scatta; DIRECT ATTACK, cupola rosa davanti alla mano, danno rosso che vola nei LP, fasce Final Blow, colpo letale.
import { $, el } from './util.js';
import { CARDS } from './carddata.mjs';
import { cam, project, unproject, onLayout } from './campo.js';
import * as X from './vfx.js';
import * as M from './moti.js';
import { metti, togli, an, wait } from './scene.js';

const COLORI = { LUCE: [1, .88, .10], 'OSCURITÀ': [.48, .10, 1], FUOCO: [1, .36, .06], ACQUA: [.16, .55, 1], TERRA: [1, .58, .16], VENTO: [.24, 1, .42], DIVINO: [1, .93, .4] };
const css = c => `rgb(${c.map(x => Math.round(Math.min(1, x * .85 + .15) * 255)).join(',')})`;
const palcoDa = (x, y) => [(x - cam.cx) / cam.q, (y - cam.cy) / cam.q]; // pixel dello schermo -> coordinate del palco
// centro della mano di un giocatore (o del posto dove starebbe): x, y in pixel e il bordo verso il campo
function mano(mio) {
  const L = [...document.querySelectorAll(mio ? '#myHand .card' : '#oppHand .card')].map(e => e.getBoundingClientRect()).filter(r => r.width);
  if (L.length) { const t = Math.min(...L.map(r => r.top)), b = Math.max(...L.map(r => r.bottom)); return { x: (Math.min(...L.map(r => r.left)) + Math.max(...L.map(r => r.right))) / 2, y: mio ? (t + Math.min(b, cam.H)) / 2 : (Math.max(t, 0) + b) / 2, orlo: mio ? t : b }; }
  const v = cam.v, orlo = cam.cy + (mio ? (v ? 640 : 380) : (v ? -540 : -455)) * cam.q; return { x: cam.cx, y: orlo + (mio ? 60 : -50) * cam.q, orlo };
}
const bersaglioDiretto = mio => { const m = mano(mio), u = unproject(cam.cx, m.y + (mio ? -30 : 14) * cam.q, .9); return [u.X, u.Y, .9]; };

// ---------------- bersaglio scelto ----------------
let nastro = null;
export function mira(V, nuova) {
  if (nastro) { nastro.via(0); nastro = null; } if (!V || !V.attack || V.ended) return; const F = M.foto(V).at, a = F.get(V.attack.a), t = V.attack.t && F.get(V.attack.t); if (!a || a.t !== 'z') return;
  const P = M.posaZona(a.k, a.c, V.me); let B; if (t && t.t === 'z') { const Q = M.posaZona(t.k, t.c, V.me); B = [Q.X, Q.Y, .06]; } else { const m = 1 - V.tp === V.me; B = bersaglioDiretto(m); B[2] = .3; }
  const s = Math.sign(B[1] - P.Y) || 1; nastro = X.freccia([P.X, P.Y + (t ? 0 : s * .35), .1], B, { c: [.42, .92, 1], w: 19.5, alto: t ? .5 : 0, pronta: !nuova });
}

// ---------------- la carta attacca ----------------
// Rincorsa e scatto: finisce nell'istante del colpo. Poi il campo si aggiorna e colpo() disegna il resto
export const RINCORSA = 520;
export async function assalto(V, at, { lenta, scritta = true } = {}) {
  const F = M.foto(V).at, b = F.get(at.a); if (!b || b.t !== 'z') return null; if (nastro) { nastro.via(.12); nastro = null; }
  const me = V.me, P = M.posaZona(b.k, b.c, me), D = CARDS[b.c.code] || {}, col = COLORI[D.attr] || COLORI.LUCE, t = at.t && F.get(at.t), mio = 1 - V.tp === me; let B;
  if (t && t.t === 'z') { const Q = M.posaZona(t.k, t.c, me); B = [Q.X, Q.Y, .5]; } else B = bersaglioDiretto(mio);
  const dx = B[0] - P.X, dy = B[1] - P.Y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, ang = Math.atan2(dx, dy) * 180 / Math.PI, k = lenta ? 1.25 : 1, T1 = 110 * k, T2 = 330 * k, T3 = 430 * k, TT = RINCORSA * k;
  if (!t && scritta) direttoScritta(); M.nascondi(b.k, true); const v = new M.Volo(b.c, P); v.e.classList.add('attacca'); v.e.style.setProperty('--ac', css(col)); const w = cam.g.mw, h = cam.g.mh;
  v.vola([{ t: T1, Z: .85, e: 'ease-out' }, { t: T2, X: P.X - ux * .6, Y: P.Y - uy * .6, Z: 1.35, rz: ang, e: 'cubic-bezier(.3, 0, .3, 1)' }, { t: T3, X: P.X - ux * .74, Y: P.Y - uy * .74, Z: 1.4, rz: ang, e: 'cubic-bezier(.7, 0, 1, .7)' }, { t: TT, X: B[0] - ux * .2, Y: B[1] - uy * .2, Z: B[2] + .1, rz: ang, s: 1.05 }]);
  v.vela(css(col), [[0, 0], [T2 * .8, 0], [T3, .74], [TT, .8]]); const scuro = D.attr === 'OSCURITÀ' || D.attr === 'FUOCO', S = [P.X - ux * .9, P.Y - uy * .9, 1.2];
  if (scuro) X.fiamme(P.X - ux * .66, P.Y - uy * .66, 1.4, w * 1.1, h * 1.1, { c: col, rit: T2 * .8 / 1000, dur: (TT - T2 * .8) / 1000 });
  X.scia(S, [B[0], B[1], B[2] + .05], { c: col, rit: (T3 + 10) / 1000, dur: (TT - T3) / 1000, dura: lenta ? 1.4 : .34, w: scuro ? 40 : 30, fiamma: scuro });
  await wait(TT); return { v, a: at.a, t: at.t || null, k: b.k, c: b.c, posa: { ...v.p }, B, ux, uy, col, mio, casa: P };
}
// DIRECT ATTACK: arriva grande e trasparente con l'eco dei contorni, si ferma, poi le lettere spariscono una alla volta
export function direttoScritta() {
  const D = 860, t = 'DIRECT ATTACK', k = Math.min(1, cam.W / cam.q / 1370), html = [...t].map(c => `<i><u>${c === ' ' ? '&nbsp;' : c}</u><b>${c === ' ' ? '&nbsp;' : c}</b></i>`).join(''), e = metti('scritta dir', html), g = metti('scritta dir eco', html);
  for (const x of [e, g]) x.style.cssText = `left:0;top:2px;font-size:${165 * k}px`;
  an(e, [{ scale: '1.62 1.58', opacity: 0 }, { scale: '1.36 1.3', opacity: .5, offset: .07 }, { scale: '.98 1', opacity: 1, offset: .19, easing: 'linear' }, { scale: '.98 1', opacity: 1 }], D, { e: 'cubic-bezier(.3,.2,.4,1)' });
  an(g, [{ scale: '1.7 1.62', opacity: 0 }, { scale: '1.42 1.3', opacity: .9, offset: .13 }, { scale: '1.1 1.03', opacity: .75, offset: .26 }, { scale: '.98 1', opacity: 0, offset: .4 }, { opacity: 0 }], D, { e: 'ease-out' });
  [...e.children].forEach((q, i) => { const z = (520 + i * 17) / D; an(q.lastChild, [{ opacity: 1 }, { opacity: 1, offset: z }, { opacity: 0, offset: z + .04 }, { opacity: 0 }], D); an(q.firstChild, [{ opacity: .9 }, { opacity: .9, offset: Math.min(.98, z + .1) }, { opacity: 0, offset: Math.min(.99, z + .15) }, { opacity: 0 }], D); });
  setTimeout(() => { togli(e); togli(g); }, D / M.passo());
}
// il colpo: chiamata subito dopo che il campo si è aggiornato. resta = la carta è ancora in campo. Restituisce quando si può andare avanti
export function colpo(V, d, { resta, danno: n, letale }) {
  const [x, y, z] = d.B, s = d.mio ? -1 : 1, v = new M.Volo(d.c, d.posa), q = cam.v ? .62 : 1; if (d.v) d.v.via(); v.vela(css(d.col), [[0, .8], [160, .55], [260, .3], [560, 0]]); M.nascondi(d.k, true);
  if (letale) { X.letale(x, y - s * .22, z, { s, c: d.col, da: [d.casa.X, d.casa.Y, .5] }); M.sposta(s * 160 * q, 1700); $('#voli').classList.add('davanti'); M.dopo(3100, () => $('#voli').classList.remove('davanti')); }
  else if (!d.t) {
    X.botta(x, y - s * .22, z, { r: 560 * q, s }); M.sposta(s * 160 * q, 520);
    // luce rossa sulla metà campo di chi viene colpito, che si spegne piano
    X.fx(1.15, (t, k) => { const a = X.su(0, .04, k) * (1 - X.su(.22, 1, k)); X.pl(0, s * 2.2, .03, 5.6, 3.6, 0, [1, .03, .20], a * 1.1, 0); X.pl(0, s * 2.0, .035, 3.2, 1.9, 0, [1, .10, .35], a * .8, 0); });
    X.scintille(x, y - s * .3, z, { num: 46, c: [1, .25, .3], v: 5, sal: 2.2, d: 7 }); X.scintille(x, y - s * .2, z, { num: 22, c: [1, .9, .9], v: 6, sal: 1.5, d: 5, dur: .7 });
    const zone = [[-1.9, 1.35], [1.45, 1.9], [.2, 2.25], [-1.0, 2.1], [2.0, 1.2]].sort(() => Math.random() - .5).slice(0, 2); for (const [a, b] of zone) X.fumata(a, s * b, { rit: .72 });
  } else {
    // contro un mostro: lampo del colore dell'attributo, anello, schegge; le carte vicine sobbalzano
    X.schianto(x, y, d.col, { ang: Math.atan2(d.uy, d.ux) }); M.sposta(s * 26 * q, 300); const t = M.foto(V).at.get(d.t); if (t && t.t === 'z') M.colpita(t.k, d.ux, d.uy, V.me); M.sbalza(x, y, d.k, V.me, .8);
  }
  if (n) danno(1 - V.tp, n, V, { battaglia: true, letale });
  // ritorno della carta al suo posto
  const T = letale ? 2950 : d.t ? 190 : 330, C = d.casa, R = letale ? 420 : 300;
  v.vola([{ ...d.posa, t: T, X: d.posa.X - d.ux * .18, Y: d.posa.Y - d.uy * .18, e: 'cubic-bezier(.4, 0, .3, 1)' }, { t: T + R * .7, X: C.X, Y: C.Y, Z: 1.0, rz: C.rz, s: C.s, e: 'ease-in' }, { ...C, t: T + R }]);
  M.dopo(T + R, () => { v.via(); if (resta) M.mostra(d.k, true); }); return { fine: letale ? 3600 : d.t ? 560 : 950, ritorno: T + R };
}

// ---------------- punti vita ----------------
const lpv = [null, null]; // conteggio in corso per giocatore: { v: valore mostrato, a: arrivo, stop() }
export const scriviLP = (box, p, x) => { if (!lpv[p]) box.textContent = x; else if (lpv[p].a !== x) { lpv[p].stop(); box.textContent = x; } };
export function fermaLP() { for (const x of lpv) if (x) x.stop(); }
const scatola = (p, me) => $(p === me ? '#myLP' : '#oppLP');
// il numero scende (o sale) contando; torna alla misura normale quando ha finito
function conta(p, me, da, a, dur, rit, cls, piano) {
  if (lpv[p]) lpv[p].stop(); const box = scatola(p, me), t0 = performance.now(), v = M.passo(); box.classList.add('grande'); let vivo = true;
  const o = { a, stop() { vivo = false; box.classList.remove('grande', 'giu', 'su'); lpv[p] = null; } }; lpv[p] = o;
  const giro = t => { if (!vivo) return; let k = ((t - t0) * v - rit) / dur; if (piano && k > 0 && k < 1) k = k < .64 ? .16 * k / .64 : .16 + .84 * (k - .64) / .36; if (k < 0) box.textContent = da; else { box.classList.add(cls); box.textContent = Math.round(da + (a - da) * Math.min(1, k)); } if (k >= 1) { o.stop(); box.textContent = a; } else requestAnimationFrame(giro); }; requestAnimationFrame(giro);
}
// numero rosso 3D davanti alla mano: resta, vola accanto ai LP, ci entra e i LP scendono
export function danno(p, n, V, { battaglia, letale, da } = {}) {
  const me = V.me, mio = p === me, a = V.players[p].lp, prima = da !== undefined ? da : a + n, box = scatola(p, me), r = box.getBoundingClientRect(), e = metti('numero giu', String(n)), H = letale ? 800 : battaglia ? 900 : 430;
  const [lx, ly] = palcoDa(r.left + r.width / 2, mio ? r.top - 26 * cam.q : r.bottom + 26 * cam.q); let x0 = lx, y0 = ly; if (battaglia) { const m = mano(mio); [x0, y0] = palcoDa(cam.cx, m.orlo + (mio ? -34 : 92) * cam.q); if (!mio && !cam.v) y0 = -358; }
  const D = H + 560, k = q => q / D, P = (x, y, s = 1) => `translate(${x}px, ${y}px) scale(${s})`, sl = battaglia ? .72 : 1;
  an(e, [{ transform: P(x0, y0, battaglia ? 1.9 : .5), opacity: 0 }, { transform: P(x0, y0, .92), opacity: 1, offset: k(70) }, { transform: P(x0, y0), opacity: 1, offset: k(130) }, { transform: P(x0, y0), opacity: 1, offset: k(H), easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: P(lx, ly, sl), opacity: 1, offset: k(H + 170) }, { transform: P(lx, ly, sl), opacity: 1, offset: k(H + 400) }, { transform: P(lx, ly + (mio ? 34 : -34), sl), opacity: 0 }], D);
  setTimeout(() => togli(e), D / M.passo()); conta(p, me, prima, a, letale ? 2450 : battaglia ? 850 : 620, H + (letale ? 550 : 420), 'giu', letale);
  if (mio && !letale) { const f = el('div', 'fx hurt'); $('#fx').append(f); setTimeout(() => f.remove(), 700); }
  return battaglia ? 950 : 620;
}
// resa: i LP vanno a zero di colpo
export function azzera(p, me) { conta(p, me, +scatola(p, me).textContent || 0, 0, 160, 0, 'giu'); }
// punti vita guadagnati: numero azzurro grande che entra nei LP, che salgono contando con l'alone blu
export function cura(p, n, V, da) {
  const me = V.me, mio = p === me, box = scatola(p, me), r = box.getBoundingClientRect(), e = metti('numero su', String(n)), [lx, ly] = palcoDa(r.left + r.width / 2, r.top + r.height / 2), x0 = mio ? lx + 120 : lx - 220, y0 = mio ? ly - 170 : ly + 110, D = 760, P = (x, y, s) => `translate(${x}px, ${y}px) scale(${s})`;
  an(e, [{ transform: P(x0, y0, .4), opacity: 0 }, { transform: P(x0, y0, 1.12), opacity: 1, offset: .14 }, { transform: P(x0, y0, 1), opacity: 1, offset: .22 }, { transform: P(x0, y0, 1), opacity: 1, offset: .62, easing: 'cubic-bezier(.6,0,.8,.6)' }, { transform: P(lx, ly, .55), opacity: 0 }], D); setTimeout(() => togli(e), D / M.passo());
  conta(p, me, da !== undefined ? da : V.players[p].lp - n, V.players[p].lp, 900, 560, 'su'); return 700;
}

// ---------------- Final Blow ----------------
export function finalBlow(si) {
  let e = document.querySelector('#palco > .fb'); if (!si) { if (e && !e.classList.contains('via')) { e.classList.add('via'); setTimeout(() => e.remove(), 160); } return; }
  if (e) return; const t = `<span>${Array(9).fill('Final Blow !').join(' ')}</span>`; e = el('div', 'fb', `<i class="l">${t}</i><i class="r">${t}</i>`); $('#palco').append(e);
}

// ---------------- crepe sul campo quando i punti vita sono bassi ----------------
export const SOGLIA = 2000; const rotto = [false, false];
// linee spezzate in unità del campo (metà avversaria; per la mia si girano di 180°): si assottigliano verso la fine, con qualche ramo
const CREPE = [[[-2.16, 2.55], [-2.02, 2.2], [-1.62, 1.95], [-1.4, 1.35], [-1.12, 1.02], [-1.02, .55], [-.9, .12]], [[.62, 1.55], [.78, 1.22], [.98, 1.05], [1.05, .62]], [[2.02, 1.42], [1.92, 1.0], [1.62, .72], [1.66, .3], [1.5, -.02]], [[.86, .3], [1.02, .1], [1.14, -.06]], [[1.98, 2.5], [1.8, 2.2], [1.86, 1.9]]];
const RAMI = [[0, 2, [-1.3, 2.05]], [0, 4, [-.72, .92]], [0, 3, [-1.72, 1.18]], [1, 2, [1.28, 1.0]], [2, 2, [1.3, .78]], [2, 1, [2.2, .8]]];
function disegna(op, s) {
  const P = (x, y) => project(x * s, y * s, .01), poli = (L, w0) => { const S = L.map(p => P(...p)), A = [], B = []; S.forEach((p, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l, w = w0 * cam.q * (1 - i / (S.length - 1)) * (i ? 1 : .35) * (.75 + .5 * ((i * 7) % 3) / 2); A.push(`${(p.x + nx * w).toFixed(1)} ${(p.y + ny * w).toFixed(1)}`); B.unshift(`${(p.x - nx * w * .8).toFixed(1)} ${(p.y - ny * w * .8).toFixed(1)}`); }); return 'M' + A.concat(B).join('L') + 'Z'; };
  // punti in più, sfalsati, per una linea frastagliata
  const fitta = L => { const o = [L[0]]; for (let i = 1; i < L.length; i++) { const [a, b] = [L[i - 1], L[i]]; for (const u of [.34, .67]) { const j = ((i * 5 + u * 9) % 1.7 - .85) * .1; o.push([a[0] + (b[0] - a[0]) * u + j, a[1] + (b[1] - a[1]) * u - j * .6]); } o.push(b); } return o; };
  const d = CREPE.map(L => poli(fitta(L), 8.5)).join('') + RAMI.map(([i, j, b]) => poli(fitta([CREPE[i][j], b]), 4.5)).join(''); op.innerHTML = `<svg width="${cam.W}" height="${cam.H}"><path d="${d}"/></svg>`;
}
export function crepe(V, subito) {
  for (const p of [0, 1]) { const op = document.querySelector(p === V.me ? '#sfondo .crepe.me' : '#sfondo .crepe.op'), giu = V.players[p].lp <= SOGLIA && V.turn > 0; if (!op) continue; if (giu !== op.classList.contains('si')) { if (giu) disegna(op, p === V.me ? -1 : 1); op.classList.toggle('si', giu); op.classList.toggle('ora', giu && !subito && !rotto[p]); } rotto[p] = giu; }
}
onLayout(() => { for (const e of document.querySelectorAll('#sfondo .crepe.si')) disegna(e, e.classList.contains('me') ? -1 : 1); });
