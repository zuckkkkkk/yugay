// Le scritte e le scene grandi del duello, sui tempi misurati nei replay di Master Duel: fasce delle fasi, TURN CHANGE,
// CHAIN e RESOLVE con le carte legate dalla catena. Tutto sta su #palco: coordinate in pixel "a 1080", (0, 0) = centro della camera.
import { el, esc, cardImg } from './util.js';
import { applyRar } from './rarity.js';
import { passo } from './moti.js';
import { play } from './sound.js';

const palco = () => document.querySelector('#palco .c');
const vivi = new Set(); // elementi delle scene in corso
export function metti(cls, html = '', dove) { const e = el('div', cls, html); if (!salta) { (dove || palco()).append(e); vivi.add(e); } return e; }
export const togli = e => { vivi.delete(e); e.remove(); };
// animazione che segue la velocità del replay: d = durata, r = ritardo (ms)
export const an = (e, K, d, { r = 0, e: ea = 'linear', f = 'both' } = {}) => e.animate(K, { duration: Math.max(1, d / passo()), delay: r / passo(), easing: ea, fill: f });

// rarità delle carte nelle scene: la funzione (uid della carta) -> rarità la dà app.js
let rarOf = null;
export const setRarOf = f => { rarOf = f; };
export const rarDi = uid => (rarOf && rarOf(uid)) || '';
export const foil = (node, code, uid) => { const r = rarDi(uid); if (r && node) applyRar(node, code, r, true); };

// attese che si possono saltare toccando lo schermo
const attese = new Set(); let salta = false;
export const clearSkip = () => { salta = false; };
export const saltato = () => salta;
export function wait(ms) {
  if (salta || !(ms > 0)) return Promise.resolve();
  return new Promise(ok => { const t = setTimeout(fatto, ms / passo()); function fatto() { clearTimeout(t); attese.delete(fatto); ok(); } attese.add(fatto); });
}
export function skipAll() { salta = true; for (const f of [...attese]) f(); for (const e of [...vivi]) togli(e); for (const e of document.querySelectorAll('.fx.scene')) e.remove(); buio(0, 0, 1, 1); }
// il campo e le mani si scuriscono; targhette e pulsanti restano chiari
export function buio(o, su = 200, fermo = 600, giu = 200, r = 0) { const D = su + fermo + giu, b = document.getElementById('buio'); if (b) an(b, [{ opacity: 0 }, { opacity: o, offset: su / D }, { opacity: o, offset: (su + fermo) / D }, { opacity: 0 }], D, { r, f: 'none' }); }

// ---------------- fasce delle fasi ----------------
const FASI = { draw: 'DRAW PHASE', standby: 'STANDBY PHASE', main1: 'MAIN PHASE 1', battle: 'BATTLE PHASE', main2: 'MAIN PHASE 2', end: 'END PHASE' };
const lettere = t => `<div class="tx">${[...t].map(c => `<i>${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</div>`;
export function phaseBanner(phase, opp) {
  const D = 890, e = metti('fascia' + (opp ? ' opp' : ''), `<div class="bb"><i></i></div>${lettere(FASI[phase] || phase)}`), L = [...e.querySelectorAll('.tx i')], n = L.length, batt = phase === 'battle';
  an(e.querySelector('.bb i'), batt ? [{ translate: '100% 0', easing: 'cubic-bezier(.3,.6,.5,1)' }, { translate: '0 0', offset: .15 }, { translate: '0 0', opacity: 1, offset: .74 }, { translate: '0 0', opacity: 0, offset: .82 }, { opacity: 0 }]
    : [{ translate: '100% 0', easing: 'cubic-bezier(.3,.6,.5,1)' }, { translate: '0 0', offset: .15 }, { translate: '0 0', offset: .89, easing: 'cubic-bezier(.5,0,.7,.4)' }, { translate: '100% 0' }], D);
  L.forEach((x, i) => { const a = (55 + i * 12) / D, b = batt ? .99 : (770 - (n - i) * 0 + (n - 1 - i) * 7) / D; an(x, [{ opacity: 0 }, { opacity: 0, offset: a }, { opacity: 1, offset: a + .05 }, { opacity: 1, offset: b - .04 }, { opacity: 0, offset: b }, { opacity: 0 }], D); });
  // BATTLE PHASE: la fascia sparisce e le lettere scattano in avanti sdoppiandosi
  if (batt) an(e.querySelector('.tx'), [{ scale: 1, textShadow: '0 0 0 #fff0' }, { scale: 1, textShadow: '0 0 0 #fff0', offset: .78 }, { scale: 1.03, translate: '-10px 0', textShadow: '-46px 0 0 #fff5, 38px 0 0 #fff4', opacity: .8, offset: .88 }, { scale: 1.12, translate: '26px 0', textShadow: '-90px 0 0 #fff2, 80px 0 0 #fff2', opacity: 0 }], D);
  setTimeout(() => togli(e), D / passo()); return 960;
}
export function turnChange(opp) {
  const D = 1480, e = metti('fascia turno' + (opp ? ' opp' : ''), `<div class="bb"><i></i></div>${lettere('TURN CHANGE')}`), L = [...e.querySelectorAll('.tx i')];
  an(e.querySelector('.bb i'), [{ translate: '-103% 0', easing: 'cubic-bezier(.3,.5,.6,1)' }, { translate: '0 0', offset: .16 }, { translate: '0 0' }], D);
  L.forEach((x, i) => { const a = (85 + i * 17) / D; an(x, [{ opacity: 0 }, { opacity: 0, offset: a }, { opacity: 1, offset: a + .035 }, { opacity: 1 }], D); });
  an(e.querySelector('.tx'), [{ translate: '-52px 0', easing: 'cubic-bezier(.1,.6,.3,1)' }, { translate: '0 0' }], 1150);
  an(e, [{ transform: 'none', opacity: 1 }, { transform: 'none', opacity: 1, offset: .83, easing: 'cubic-bezier(.4,0,1,.7)' }, { transform: 'translateY(190px)', opacity: 0 }], D);
  setTimeout(() => togli(e), D / passo()); return 1520;
}

// ---------------- scritte grandi ----------------
// ogni lettera nasce come contorno, si riempie e alla fine torna contorno. L = [ingresso, spostamento verticale di partenza, uscita] per lettera
export function scritta(t, { x = 0, y = 0, h = 100, sx = 1, cls = '', L, fermo = 320, dur }) {
  const e = metti('scritta ' + cls, [...t].map(c => `<i><u>${c === ' ' ? '&nbsp;' : c}</u><b>${c === ' ' ? '&nbsp;' : c}</b></i>`).join('')); e.style.cssText = `left:${x}px;top:${y}px;font-size:${(h / .69).toFixed(1)}px;scale:${sx} 1`;
  [...e.children].forEach((q, i) => {
    const [a, off, z] = L[i], k = ms => Math.min(1, Math.max(0, ms / dur));
    an(q, [{ translate: `0 ${off}px` }, { translate: `0 ${off}px`, offset: k(a + 110), easing: 'cubic-bezier(.35,0,.25,1)' }, { translate: '0 0', offset: k(a + 110 + fermo) }, { translate: '0 0' }], dur);
    an(q.firstChild, [{ opacity: 0 }, { opacity: 0, offset: k(a) }, { opacity: .9, offset: k(a + 20) }, { opacity: .9, offset: k(z + 90) }, { opacity: 0, offset: k(z + 170) }, { opacity: 0 }], dur);
    an(q.lastChild, [{ opacity: 0 }, { opacity: 0, offset: k(a + 55) }, { opacity: 1, offset: k(a + 95) }, { opacity: 1, offset: k(z) }, { opacity: 0, offset: k(z + 50) }, { opacity: 0 }], dur);
  });
  setTimeout(() => togli(e), dur / passo()); return e;
}

// ---------------- catena ----------------
// posto di ogni carta: la più recente grande a destra, la precedente in alto a sinistra, quelle prima ancora più su
const POSTI = [
  { x: 318, y: 120, w: 410, h: 598, m: '1.02,.15,-.17,.995', n: 175, nx: 99, ny: 252, an: 200, da: [80, 430] },
  { x: -308, y: -251, w: 297, h: 433, m: '.966,-.007,.117,1', n: 108, nx: -92, ny: 166, an: 150, da: [-70, 520] },
  { x: -575, y: -520, w: 215, h: 314, m: '.95,-.03,.14,1', n: 80, nx: -66, ny: 118, an: 110, da: [-60, 500] },
];
function cartaCatena(l, num, P, z) {
  const e = el('div', 'cc', `<div class="im" style="background-image:url(${cardImg(l.code, true)})"></div><i class="an tl"></i><i class="an br"></i><b class="nu">${num}</b><div class="al"></div>`);
  e.style.cssText = `width:${P.w}px;height:${P.h}px;margin:${-P.h / 2}px 0 0 ${-P.w / 2}px;--n:${P.n}px;--an:${P.an}px;z-index:${z}`; const m = P.nx, k = P.ny;
  e.querySelector('.nu').style.cssText = `left:calc(50% + ${m}px);top:calc(50% + ${k}px)`; foil(e.firstChild, l.code, l.uid); return e;
}
const T = (P, dx = 0, dy = 0, s = 1) => `translate(${P.x + dx}px, ${P.y + dy}px) matrix(${P.m},0,0) scale(${s})`;
// mette in scena gli ultimi anelli; ritorna gli elementi, dal più recente
function pila(sc, links) {
  const n = links.length, out = []; for (let i = 0; i < Math.min(3, n); i++) { const l = links[n - 1 - i], P = POSTI[i], e = cartaCatena(l, n - i, P, 10 - i * 2); sc.append(e); out.push([e, P]); }
  const cat = (x0, y0, x1, y1, z) => { const c = el('i', 'cat'); c.style.cssText = `left:${x0}px;top:${y0}px;width:${Math.hypot(x1 - x0, y1 - y0)}px;rotate:${Math.atan2(y1 - y0, x1 - x0)}rad;z-index:${z}`; sc.append(c); return c; };
  if (n > 1) out.catena = cat(-160, -146, 185, 8, 9); if (n > 2) cat(-520, -400, -430, -330, 7); return out;
}
// CHAIN: le carte salgono dal basso, la catena le lega, le lettere cadono al loro posto
export function chainStack(links) {
  const D = 1360, sc = metti('scena-catena scene'), L = pila(sc, links); buio(.62, 260, 880, 200); play('catena');
  L.forEach(([e, P], i) => { const r = i ? 60 : 170; an(e, [{ transform: T(P, P.da[0], P.da[1], 1.02), opacity: 0 }, { opacity: 1, offset: .5 }, { transform: T(P), opacity: 1 }], 430, { r, e: 'cubic-bezier(.12,.7,.3,1)' });
    an(e.querySelector('.nu'), [{ opacity: 0, translate: '-50% 40%' }, { opacity: 1, translate: '-50% -58%', offset: .7 }, { opacity: 1, translate: '-50% -50%' }], 260, { r: r + 170, e: 'ease-out' });
    an(e.querySelector('.al'), [{ opacity: 0, scale: 1 }, { opacity: .95, scale: 1.01, offset: .2 }, { opacity: 0, scale: i ? 1.05 : 1.1 }], 420, { r: 640, e: 'ease-out' }); });
  if (L.catena) an(L.catena, [{ opacity: 0, translate: '0 300px' }, { opacity: 1, translate: '0 0' }], 330, { r: 150, e: 'cubic-bezier(.12,.7,.3,1)' });
  scritta('CHAIN', { x: -6, y: -9, h: 116, sx: .91, cls: 'su', dur: D, fermo: 190, L: [[0, -43, 830], [80, 62, 750], [130, -50, 800], [255, 70, 760], [205, -50, 910]] });
  an(sc, [{ opacity: 1 }, { opacity: 1, offset: .89 }, { opacity: 0 }], D); setTimeout(() => togli(sc), D / passo()); return D;
}
// RESOLVE: lettere enormi una dopo l'altra, poi le carte legate; quella che si risolve lampeggia, cresce e sfuma
export function resolveStart(links) {
  const D = 1840, sc = metti('scena-catena scene'), L = pila(sc, links); buio(.62, 260, 1380, 180); play('risolvi'); play('anello', 1.08 / passo());
  scritta('RESOLVE', { x: -4, y: -9, h: 170, sx: .87, dur: 1300, fermo: 330, L: [[60, -85, 990], [190, 75, 930], [150, -80, 1010], [290, 95, 940], [250, -90, 1080], [410, 95, 1040], [370, -90, 1110]] });
  an(sc, [{ opacity: 0 }, { opacity: 0, offset: 960 / D }, { opacity: 1, offset: 1150 / D }, { opacity: 1, offset: 1690 / D }, { opacity: 0 }], D);
  L.forEach(([e, P], i) => { an(e, i ? [{ transform: T(P, -14, -26) }, { transform: T(P), offset: .2 }, { transform: T(P) }] : [{ transform: T(P, 20, 34) }, { transform: T(P), offset: .2 }, { transform: T(P), offset: .5, easing: 'cubic-bezier(.4,0,.6,1)' }, { transform: T(P, 0, 0, 1.13) }], D - 960, { r: 960 }); if (!i) lampo(e, 1290); });
  setTimeout(() => togli(sc), D / passo()); return D;
}
function lampo(e, r) {
  an(e.querySelector('.im'), [{ filter: 'brightness(1)' }, { filter: 'brightness(1.75) contrast(.9)', offset: .35 }, { filter: 'brightness(1.35)' }], 380, { r });
  an(e.querySelector('.al'), [{ opacity: 0, scale: 1 }, { opacity: 1, scale: 1.01, offset: .2 }, { opacity: 0, scale: 1.1 }], 420, { r, e: 'ease-out' });
}
// gli anelli dopo il primo: solo la carta, che appare, lampeggia, cresce e sfuma (a sinistra i dispari, a destra i pari)
const UNO = { s: { x: -301, y: 77, w: 395, h: 575, m: '.937,-.148,.236,1.005', n: 150, nx: -130, ny: 222, an: 190 }, d: { x: 318, y: 90, w: 395, h: 575, m: '.96,.14,-.2,1', n: 160, nx: 100, ny: 236, an: 190 } };
export function resolveLink(l, num) {
  const D = 900, P = UNO[num % 2 ? 's' : 'd'], sc = metti('scena-catena scene una'), e = cartaCatena(l, num, P, 1); sc.append(e); buio(.55, 220, 500, 180); play('anello', .12 / passo());
  an(e, [{ transform: T(P, -8, 62, .97), opacity: 0, easing: 'cubic-bezier(.2,.7,.4,1)' }, { transform: T(P), opacity: 1, offset: .32 }, { transform: T(P), opacity: 1, offset: .55, easing: 'cubic-bezier(.4,0,.7,1)' }, { transform: T(P, 0, 0, 1.12), opacity: 1, offset: .84 }, { transform: T(P, 0, 0, 1.17), opacity: 0 }], D); lampo(e, 330);
  setTimeout(() => togli(sc), D / passo()); return 760;
}
