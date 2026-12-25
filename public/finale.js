// Fine del duello, come in Master Duel: le carte dello sconfitto esplodono una dopo l'altra (mano, Extra Deck, Deck), le targhette
// spariscono, la scritta (FINISHED nei replay, VICTORY o DEFEAT dal vivo) arriva gigante come contorno, si accende in un lampo di luce
// e poi entrano i riquadri dei due giocatori con la corona di chi ha vinto. Il campo resta dietro, sfocato.
// Tempi in millisecondi, misurati sui due finali del video; misure in pixel "a 1080" dal centro della camera.
import { $, el, esc } from './util.js';
import { cam, U, OY, posto, unproject } from './campo.js';
import { play } from './sound.js';
import { parola } from './lettere.js';
import { setAvatar, avatarOf } from './profile.js';
import * as M from './moti.js';
import * as X from './vfx.js';
import * as MT from './mate.js';

const G = () => $('#game'), su = X.su, PASSO = 180;
let timer = [], corsa = null, dati = null, luci = [];
const dopo = (ms, f) => { const id = setTimeout(f, Math.max(0, ms) / M.passo()); timer.push(id); };
const an = (e, K, d, r = 0, ea = 'linear') => e.animate(K, { duration: d / M.passo(), delay: r / M.passo(), easing: ea, fill: 'both' });

// ---------------- luci dietro la scritta ----------------
// [x, y, mezza larghezza, mezza altezza, gradi, colore, forza, forma, numeri]: x e y sul fotogramma 1920 x 1080
const AGO = 23, SFR = 22, PUN = 0, B = [1, 0, 0, 0], O = [0, 0, 0, 0], W = [1, 1, .56], bg = (s, h = .5, w = 1) => [w, s, h, 0];
const LAMPO = [
  // raggi lunghi
  [812, 56, 168, 19, 57, [.36, 1, .14], 1.15, AGO, [.35, 0, 0, 0]], [915, 220, 74, 18, 58, [.42, .58, 1], 1.1, AGO, B], [1298, 72, 112, 24, 109, [1, .42, .40], .8, AGO, O], [1182, 112, 66, 26, 62, [1, .12, .26], .42, PUN, O],
  [1545, 14, 69, 23, 118, [.62, .92, .10], .7, AGO, O], [1496, 196, 101, 28, 118, [.16, .95, .70], .95, AGO, [.4, 0, 0, 0]],
  [562, 466, 164, 26, 55, [1, 1, .94], 1.15, AGO, B], [606, 540, 103, 33, 57, [1, 1, .86], 1.0, AGO, B], [1243, 358, 103, 26, 120, [1, 1, .84], 1.15, AGO, B],
  // lente in alto a destra e strisce orizzontali
  [1240, 216, 215, 40, -2, [1, .84, .40], 1.2, SFR, bg(3.1, .3)], [1236, 216, 103, 30, -2, [1, 1, .9], 1.4, AGO, B], [1372, 214, 62, 30, 0, [.50, .34, 1], .55, PUN, O], [1112, 228, 40, 24, 16, [1, .72, .2], .8, AGO, O],
  [36, 357, 78, 16, 0, [.30, .95, .30], .8, AGO, O], [168, 357, 159, 18, 0, [1, .60, .95], .95, AGO, [.8, 0, 0, 0]], [90, 214, 170, 30, 0, [.08, .55, .55], .34, PUN, O], [236, 180, 74, 34, 0, [.15, .62, .62], .26, PUN, O],
  [300, 582, 123, 16, 0, [.72, .55, 1], 1.0, AGO, [.6, 0, 0, 0]], [470, 583, 213, 14, 0, [1, 1, .92], 1.2, AGO, B], [1420, 606, 146, 19, 0, [1, .76, .22], .9, AGO, [.3, 0, 0, 0]], [1290, 590, 112, 16, 0, [1, .56, .46], .7, AGO, O],
  // macchie bruciate al centro
  [905, 308, 192, 88, 12, W, 1.5, SFR, bg(1.7)], [1034, 366, 113, 43, 28, W, 1.25, SFR, bg(5.2)], [1218, 316, 110, 75, -45, W, 1.2, SFR, bg(8.4)], [726, 404, 151, 72, -5, W, 1.45, SFR, bg(2.6)], [622, 438, 118, 88, 38, W, 1.45, SFR, bg(6.3)], [664, 512, 108, 83, 0, W, 1.05, SFR, bg(9.7)],
  [948, 566, 220, 188, 0, W, 1.75, SFR, bg(4.4)], [890, 500, 218, 94, 0, W, 1.1, SFR, bg(7.8)], [1202, 506, 118, 139, 10, W, 1.45, SFR, bg(3.9)], [1244, 612, 90, 113, 0, W, 1.2, SFR, bg(11.2)], [836, 682, 182, 67, 28, [.95, 1, .66], 1.45, SFR, bg(12.6)], [1036, 766, 95, 38, 55, [1, 1, .76], 1.4, SFR, bg(1.1)], [1130, 830, 84, 51, -55, [.95, 1, .9], 1.25, SFR, bg(6.9)], [862, 838, 90, 32, 65, W, 1.0, SFR, bg(2.2)], [824, 812, 69, 27, 10, [.45, .5, 1], .8, SFR, bg(5.8)],
  [880, 480, 660, 350, 0, [1, .95, .46], .66, PUN, O], [940, 540, 420, 240, 0, [1, 1, .60], .55, PUN, O], [690, 440, 260, 170, 30, [1, 1, .55], .42, PUN, O], [1210, 480, 220, 240, 0, [1, .96, .5], .36, PUN, O],
  // dischi, scaglie e macchie colorate sparse
  [523, 686, 27, 27, 0, [.80, 1, 1], 2.2, PUN, B], [576, 190, 54, 35, 52, [1, .55, .34], 1.0, SFR, bg(3.3, .4)], [637, 297, 40, 32, 0, [.90, .34, 1], .6, PUN, O], [445, 650, 92, 88, 20, [.34, .92, .20], .62, SFR, bg(9.1, .7, .2)], [444, 700, 58, 50, 0, [1, .34, .30], .34, PUN, O], [320, 798, 72, 16, -20, [1, .9, .3], .8, AGO, O], [541, 960, 52, 19, -62, [1, .9, .32], .9, AGO, O],
  [682, 928, 116, 23, -64, [.70, 1, .28], .9, AGO, [.3, 0, 0, 0]], [630, 1032, 74, 19, -60, [.70, .30, 1], .8, AGO, O], [890, 872, 74, 19, 62, [1, 1, .42], .9, AGO, O], [1000, 895, 81, 26, 50, [.34, .50, 1], .95, AGO, [.3, 0, 0, 0]], [1176, 960, 96, 34, -65, [.40, .95, .30], .55, PUN, O], [1272, 960, 110, 30, 62, [1, .35, .80], .42, PUN, O], [1486, 342, 49, 19, -20, [.4, 1, 1], .8, AGO, O], [1577, 352, 30, 18, -50, [.6, .3, 1], .7, PUN, O],
  [1408, 797, 26, 26, 0, [.5, .9, 1], 1.2, PUN, [.5, 0, 0, 0]], [1430, 1010, 130, 21, 0, [1, .5, .15], .5, AGO, O], [290, 890, 18, 66, -12, [1, .5, .3], .6, PUN, O], [404, 896, 74, 23, -62, [.5, .7, 1], .95, AGO, [.4, 0, 0, 0]], [1720, 512, 190, 96, 0, [.06, .55, .42], .30, PUN, O], [1690, 560, 240, 60, 0, [.10, .5, .5], .22, PUN, O],
];
const TINTE = { vince: c => [c[0], c[1] * .96, c[2] * .82], perde: c => [c[0] * .42 + c[2] * .1, c[1] * .52 + .06, c[2] * .62 + .42] };
function lampo(t0, tinta) {
  // sopra un'illustrazione chiara (carta Terreno attiva) le macchie si attenuano, se no coprono la scritta
  const chiaro = document.querySelector('.cornici.si') ? .55 : 1, Y0 = -OY / U, f = TINTE[tinta] || (c => c), L = LAMPO.map(l => [l[0] - 960, l[1] - 540, l[2], l[3], l[4] * Math.PI / 180, f(l[5]), l[6] * (l[7] === AGO ? 1 : chiaro), l[7], l[8]]), forza = tinta === 'perde' ? .8 : 1;
  // sul telefono in verticale la scritta è larga quanto lo schermo: le luci si stringono con lei
  const k = cam.v ? Math.min(1, cam.W / cam.q / 1500) : 1;
  luci.push(X.fx(1.78, t => { const g = 1 + .035 * t, i = forza * (su(0, .03, t) * .9 + .1 * su(.03, .12, t)) * (1 - su(1.42, 1.76, t)) * (1 + .05 * Math.sin(t * 47)); for (const l of L) X.bo(0, Y0, 0, l[0] * g * k, l[1] * g * k, l[2] * g * k, l[3] * g * k, l[4], l[5], l[6] * i, l[7], l[8]); X.bo(0, Y0, 0, 0, 156, 1100, 4, 0, [1, 1, 1], i * .5, AGO, B); X.bo(0, Y0, 0, 0, -150, 1100, 3.2, 0, [1, 1, 1], i * .3, AGO, B); }, t0 / 1000));
  // lampo bianco che riempie le lettere
  luci.push(X.fx(1.12, t => { const a = su(0, .10, t) * (1 - su(.42, 1.10, t)), w = .80 + .24 * su(0, .3, t), c = f([1, 1, 1]); X.bo(0, Y0, 0, -55 * k, -12, 1120 * w * k, (400 - 130 * su(.12, .42, t)) * k, 0, tinta === 'perde' ? [.86, .92, 1] : [1, 1, 1], a * 3 * forza * (chiaro < 1 ? .6 : 1), 0, B); X.bo(0, Y0, 0, -20, 8, 1500 * w * k, 92 * k, 0, c, a * 2.2 * forza, 0, B); X.bo(0, Y0, 0, 40, 0, 1900 * k, 120 * k, 0, f([.35, .92, .90]), a * .5, 0, O); }, (t0 + 640) / 1000));
}

// ---------------- la scritta ----------------
const ALTE = 423, H1 = 240 / ALTE; // altezza finale: 240 px
function scritta(t, tinta, t0, subito) {
  const c = $('#palco .c'), p = parola(t, ['f0', 'f']), q = parola(t, ['r', 'z', 'b']), k = Math.min(1, cam.W * .95 / cam.q / ((p.w + 75) * H1)), e = el('div', 'fine-t ' + tinta, `<div class="fi">${p.svg}</div><div class="pi"><div class="al">${parola(t, ['g1', 'g2']).svg}</div>${q.svg}<div class="in">${parola(t, ['m', 'i1', 'i2', 'i3']).svg}</div><div class="lu">${parola(t, ['l1', 'l2']).svg}</div></div>`);
  // il filo rosa e celeste dentro le lettere: tracciati ritagliati dalla sagoma stessa
  const s = e.querySelector('.in svg'), m = s.querySelector('.m'), id = 'sag' + (Math.random() * 1e6 | 0); s.insertAdjacentHTML('afterbegin', `<clipPath id="${id}"><path transform="${m.getAttribute('transform')}" clip-rule="evenodd" d="${m.getAttribute('d')}"/></clipPath>`); m.remove(); const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('clip-path', `url(#${id})`); g.append(...s.querySelectorAll('path[class]')); s.append(g);
  c.append(e); const [fi, pi] = e.children, S = h => `scale(${(h / ALTE * k).toFixed(4)})`; if (subito) { fi.remove(); pi.querySelector('.lu').remove(); pi.style.transform = S(240); return e; }
  const D = 1500, at = x => Math.min(1, x / D), giu = [[0, 700], [205, 700], [228, 612], [280, 500], [350, 333], [400, 215], [950, 235], [1250, 240], [D, 240]];
  an(fi, giu.map(([x, h]) => ({ transform: S(h), offset: at(x) })), D, t0); an(fi, [[0, 0], [10, .30], [60, .12], [90, .42], [140, .20], [200, .34], [226, 1], [1130, 1], [1330, 0], [D, 0]].map(([x, o]) => ({ opacity: o, offset: at(x) })), D, t0);
  pi.style.opacity = 0; an(pi, [{ transform: S(236) }, { transform: S(240) }], 260, t0 + 1010); an(pi, [{ opacity: 0 }, { opacity: 1 }], 210, t0 + 1130);
  an(pi.querySelector('.lu'), [{ opacity: 1 }, { opacity: 1, offset: .42 }, { opacity: 0 }], 1150, t0 + 1130); return e;
}

// ---------------- carte che esplodono ----------------
// l'elenco di chi perde, nell'ordine del gioco: mano da sinistra a destra, Extra Deck, Deck
function condannate(V, p) {
  const mio = p === V.me, L = [...document.querySelectorAll(mio ? '#myHand .card' : '#oppHand .card')].map((e, i) => ({ e, k: 'h' + i, x: e.getBoundingClientRect() })).sort((a, b) => a.x.left - b.x.left);
  for (const k of ['extra', 'deck']) { const z = document.querySelector(`#board [data-pile="${p + k}"]`), m = z && z.querySelector('.mazzo'); if (m) L.push({ e: m, k }); } return L;
}
function sparite(V) { // dopo un ridisegno del campo le carte già esplose restano via
  if (!corsa) return; const mio = corsa.p === V.me; for (const k of corsa.via) if (k[0] === 'h') document.querySelectorAll(mio ? '#myHand .card' : '#oppHand .card')[+k.slice(1)]?.classList.add('esplosa'); else { const z = document.querySelector(`#board [data-pile="${corsa.p + k}"]`); if (z) z.classList.add('esplosa'); }
}
function scoppia(V, o, rit) {
  const mio = corsa.p === V.me, k = cam.v ? .8 : 1; let P;
  if (o.x) { const r = o.x, u = unproject(r.left + r.width / 2, Math.min(cam.H - 20, Math.max(6, r.top + r.height / 2)), .9); P = [u.X, u.Y, .9]; } else { const q = posto(corsa.p + o.k, V.me); P = [q.x, q.y, .35]; }
  X.esplode(P[0], P[1], P[2], { r: (o.x ? 128 : 118) * k, s: mio ? -1 : 1, rit: rit / 1000 }); play('schianto', rit / 1000 / M.passo());
  dopo(rit + 45, () => { if (!corsa) return; corsa.via.add(o.k); if (window.__V) sparite(window.__V); });
}

// ---------------- riquadri dei giocatori e tasti ----------------
const CORONA = '<svg viewBox="0 0 100 86"><path d="M12 70 3 25l24 21 9-25 14 30 14-30 9 25 24-21-9 45zM13 79h74M42 5h16l-8 13z"/></svg>', LISTA = '<svg viewBox="0 0 40 46"><path d="M3 2h34v42H3z"/><path class="n" d="M7 6h26v14H7z"/><path class="s" d="M8 28h24M8 35h24"/><path class="o" d="M12 13a4 4 0 0 1 8 0 4 4 0 0 1 8 0"/></svg>';
// D = { gioc: [{ nome, id, mazzo }, …] (0 = in basso, blu; 1 = avversario, rosso), vince: 0 | 1, motivo, nota (html), tasti: [{ t, f }], rivedi: f }
export function mostra(D) { dati = D; if (corsa && corsa.ui) scrivi(); }
function scrivi() {
  const D = dati, u = corsa.ui; if (!D) return;
  D.gioc.forEach((g, i) => { const r = u.querySelector('.r' + i); r.classList.toggle('vince', D.vince === i); r.querySelector('.nm').textContent = g.nome; setAvatar(r.querySelector('.av'), g.nome, avatarOf(g.id, () => { if (corsa && corsa.ui) scrivi(); })); const b = r.querySelector('.mz'); b.classList.toggle('hidden', !g.mazzo); b.onclick = () => { play('button'); g.mazzo(); }; });
  u.querySelector('.mot').innerHTML = `<span>${D.motivo}</span>${D.nota ? `<small>${D.nota}</small>` : ''}`;
  const t = u.querySelector('.tasti'); t.innerHTML = ''; for (const x of D.tasti) { const b = el('button', 'ok', `<span>${esc(x.t)}</span>`); b.onclick = () => { play('button'); x.f(); }; t.append(b); } t.classList.toggle('uno', D.tasti.length === 1);
  const rv = u.querySelector('.rivedi'); rv.classList.toggle('hidden', !D.rivedi); rv.onclick = () => { play('button'); D.rivedi(); };
}
function riquadri(t0, subito) {
  const u = corsa.ui = el('div', 'fine-ui', `<div class="mot"></div>${[0, 1].map(i => `<div class="ri r${i}"><div class="cr">${CORONA}</div><div class="av"></div><div class="nm"></div><button class="mz" title="Guarda il mazzo" aria-label="Guarda il mazzo">${LISTA}</button></div>`).join('')}<div class="tasti"></div><button class="tondo rivedi" title="Rivedi dall'inizio" aria-label="Rivedi dall'inizio"><svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 1-7.7 5.8l2.4.7A5.5 5.5 0 1 0 12 6.5v3L6.5 5.3 12 1z"/></svg></button>`);
  G().append(u); scrivi(); if (subito) return;
  const [m, a, b] = u.children, t = u.querySelector('.tasti'); u.style.visibility = 'hidden'; dopo(t0, () => { u.style.visibility = ''; });
  an(a, [{ translate: '-9% 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], 90, t0, 'ease-out'); an(b, [{ translate: '9% 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], 90, t0, 'ease-out');
  an(t, [{ translate: '0 150%' }, { translate: '0 58%', offset: .35 }, { translate: '0 0' }], 130, t0 + 10, 'ease-out'); an(m, [{ opacity: 0 }, { opacity: 1 }], 260, t0 + 230); an(u.querySelector('.rivedi'), [{ opacity: 0 }, { opacity: 1 }], 200, t0 + 230);
}

// ---------------- regia ----------------
export const attiva = () => !!corsa;
export function ferma() {
  for (const t of timer) clearTimeout(t); timer = []; for (const l of luci) l.via(0); luci = []; corsa = null; dati = null; const g = G(); g.classList.remove('finito', 'sfocato', 'uscendo'); MT.vivo();
  for (const e of g.querySelectorAll('.fine-t, .fine-ui')) e.remove(); for (const e of g.querySelectorAll('.esplosa')) e.classList.remove('esplosa');
}
// dopo ogni ridisegno del campo
export function riprendi(V) { if (corsa) sparite(V); }
// all'uscita la scritta sparisce, il campo torna nitido e il cerchio si chiude sui riquadri
export function chiudi() { if (!corsa) return; const g = G(); g.classList.add('uscendo'); g.classList.remove('sfocato'); for (const e of g.querySelectorAll('.fine-t')) e.remove(); }
// t = scritta, tinta = '' | 'vince' | 'perde', t0 = attesa prima del primo scoppio, suono = [file, da che secondo]. subito = si arriva a duello già finito
export function scena(V, { t = 'FINISHED', tinta = '', t0 = 0, suono, subito } = {}) {
  const D = dati; ferma(); dati = D; corsa = { p: 1 - V.winner, via: new Set() }; const g = G(), L = condannate(V, corsa.p);
  if (subito) { for (const o of L) corsa.via.add(o.k); sparite(V); g.classList.add('finito', 'sfocato'); MT.sconfitto(corsa.p !== V.me, 0); scritta(t, tinta, 0, true); riquadri(0, true); return 0; }
  const mano = L.filter(o => o.x).length, passo = Math.min(PASSO, 900 / Math.max(1, mano)); let x = t0; L.forEach(o => { scoppia(V, o, x); x += o.x ? passo : PASSO; });
  const fine = L.length ? x - PASSO : t0, W0 = fine + 1950; dopo(t0, () => MT.sconfitto(corsa && corsa.p !== V.me, 200)); dopo(fine + 20, () => g.classList.add('finito'));
  if (suono) play(suono[0], (W0 - 270) / 1000 / M.passo(), suono[1]);
  // le luci si accendono quando servono: un ridisegno del campo nel frattempo le cancellerebbe
  dopo(W0, () => { if (!corsa) return; scritta(t, tinta, 0); }); dopo(W0 + 370, () => { if (corsa) lampo(0, tinta); });
  dopo(W0 + 2190, () => { if (corsa) riquadri(0); }); dopo(W0 + 2340, () => g.classList.add('sfocato')); return W0 + 2600;
}
