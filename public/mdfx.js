// Scene "grandi" in stile Master Duel, ricreate da zero guardando le partite registrate da Federico:
// banner delle fasi, CHAIN / RESOLVE, anelli della catena che si risolvono, DIRECT ATTACK, Final Blow,
// scene di evocazione Fusione/Synchro/Xyz/Link con l'art del mostro a tutto schermo, danni ai LP.
// Ogni scena restituisce (o attende) la sua durata, così il campo si aggiorna solo quando la scena è finita.
import { el, esc, cardImg } from './util.js';
import { CARDS } from './carddata.mjs';
import { applyRar } from './rarity.js';
import { isOver, preload, cutIn, overLand, LAND_OVER } from './overin.js';
export { isOver, preload, LAND_OVER };

const layer = () => document.getElementById('fx');
function fx(cls, html, ttl) { const e = el('div', 'fx ' + cls, html); if (!(skipping && / scene/.test(' ' + cls))) layer().append(e); if (ttl) setTimeout(() => e.remove(), ttl); return e; }

// rarità delle carte nelle scene: la funzione (uid della carta) -> rarità la dà app.js
let rarOf = null;
export const setRarOf = f => { rarOf = f; };
const foil = (node, code, uid) => { const r = rarOf && node && rarOf(uid); if (r) applyRar(node, code, r, true); };

// attese che si possono saltare toccando lo schermo (come in Master Duel)
let skipFns = new Set(), skipping = false;
export function clearSkip() { skipping = false; }
export function wait(ms) {
  if (skipping) return Promise.resolve();
  return new Promise(res => { const t = setTimeout(done, ms); function done() { clearTimeout(t); skipFns.delete(done); res(); } skipFns.add(done); });
}
export function skipAll() { skipping = true; for (const f of [...skipFns]) f(); for (const e of document.querySelectorAll('.fx.scene')) e.remove(); }
export const sceneActive = () => !!document.querySelector('.fx.scene');

// parte dell'immagine della carta con solo l'artwork (immagini 900x1312)
export const artStyle = code => `background-image:url(${cardImg(code, true)});background-size:133.9% 195.8%;background-position:50% 38.3%`;
const stars = n => '<span class="st">' + '★'.repeat(Math.max(0, Math.min(13, n || 0))) + '</span>';

// ---------------- banner delle fasi ----------------
const PHASE_EN = { draw: 'DRAW PHASE', standby: 'STANDBY PHASE', main1: 'MAIN PHASE 1', battle: 'BATTLE PHASE', main2: 'MAIN PHASE 2', end: 'END PHASE' };
export function phaseBanner(phase, opp, text) {
  const t = text || PHASE_EN[phase] || phase;
  fx('mdbanner' + (opp ? ' opp' : ''), `<div class="rib"></div><div class="tx">${esc(t)}</div>`, 1100);
  return 850;
}
// testo grande al centro: DUEL, DIRECT ATTACK, RESOLVE, CHAIN
export function bigText(text, cls = '', ttl = 1000) {
  const letters = [...text].map((ch, i) => `<i style="--i:${i};--r:${((i * 37) % 11) - 5};--y:${((i * 53) % 9) - 4}">${ch === ' ' ? '&nbsp;' : esc(ch)}</i>`).join('');
  fx('bigtext ' + cls, `<div class="w">${letters}</div>`, ttl);
}

// ---------------- catena ----------------
// pila di carte inclinate legate da una catena, con il numero di ogni anello
export function chainStack(links, me) {
  const n = links.length, show = links.slice(-4), base = n - show.length;
  const html = show.map((l, i) => `<div class="cl${l.p !== me ? ' opp' : ''}" style="--k:${i};--n:${show.length};--m:${show.length - 1 - i}"><div class="cc" style="background-image:url(${cardImg(l.code, true)})"></div><b>${base + i + 1}</b>${i ? '<s></s>' : ''}</div>`).join('');
  const sc = fx('chainstack scene', `<div class="stack">${html}</div>`, 1500);
  sc.querySelectorAll('.cc').forEach((x, i) => foil(x, show[i].code, show[i].uid));
  bigText('CHAIN', 'chain', 1400);
  return 1350;
}
export function chainOne(l, me) {
  foil(fx('chainone scene' + (l.p !== me ? ' opp' : ''), `<div class="cc" style="background-image:url(${cardImg(l.code, true)})"></div>`, 1000).firstElementChild, l.code, l.uid);
  return 800;
}
// un anello che si risolve: la carta si illumina col suo numero e sparisce
export function resolveLink(l, num, me) {
  foil(fx('resolvelink scene' + (l.p !== me ? ' opp' : ''), `<div class="cc" style="background-image:url(${cardImg(l.code, true)})"></div><b>${num}</b>`, 800).firstElementChild, l.code, l.uid);
  return 620;
}

// ---------------- battaglia ----------------
export function finalBlow(on) {
  const cur = document.querySelector('.fx.finalblow');
  if (on && !cur) { const t = Array(12).fill('Final Blow !').join(' '); fx('finalblow', `<div class="tape l"><span>${t}</span></div><div class="tape r"><span>${t}</span></div>`); }
  if (!on && cur) { cur.classList.add('out'); setTimeout(() => cur.remove(), 400); }
}
export function damageBurst(rect, amount, battle) {
  const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
  if (battle) { const d = fx('dome', '', 1100); d.style.left = x + 'px'; d.style.top = y + 'px'; }
  const n = fx('dmgbox', `${amount}`, 1500); n.style.left = Math.max(60, Math.min(innerWidth - 60, x)) + 'px'; n.style.top = (rect.bottom + 6) + 'px';
}

// ---------------- evocazioni ----------------
// art del mostro a tutto schermo con nome, stelle e ATK/DEF
export async function artSplash(code, kind) {
  const D = CARDS[code]; if (!D) return;
  const isLink = (D.sub || []).includes('Link'), isXyz = (D.sub || []).includes('Xyz');
  const lv = isLink ? `<span class="lk">LINK-${D.level}</span>` : isXyz ? `<span class="rk">${'✪'.repeat(Math.min(13, D.level || 0))}</span>` : stars(D.level);
  const stat = `ATK ${D.atk ?? 0}${isLink ? '' : ' DEF ' + (D.def ?? 0)}`;
  fx('artsplash scene k-' + (kind || 'normal'), `<div class="bg"></div><div class="rays"></div><div class="art" style="${artStyle(code)}"></div>
    <div class="plate"><div class="lv">${lv}</div><div class="nm">${esc(D.name)}</div><div class="sv">${stat}</div></div>`, 1700);
  await wait(1450);
}
// ---- evocazioni dall'Extra Deck, rifatte sui tempi delle partite registrate (Master Duel) ----
// Fusione: materiali col bordo viola -> vortice blu/arancio che li risucchia -> lampo -> carta intera
// Link: materiali col bordo rosso -> anello che diventa il portale ottagonale -> raggi rossi, frecce accese -> portale bianco -> carta -> lampo "circuito" blu
// Synchro: materiali col bordo verde e i livelli -> linee di velocità, anelli bianchi a giroscopio -> cerchi azzurri -> lampo -> carta
// Xyz: materiali col bordo oro -> spirale di scintille dorate -> sfera scura -> colonna di luce -> carta con orbite bianche
const TL = {
  fusion:  [['p1', 1050], ['p1o', 250], ['p2', 1000], ['p3', 300], ['p4', 500], ['p5', 950]],
  link:    [['p1', 1000], ['p1o', 200], ['p2', 550], ['p3', 1150], ['p4', 350], ['p5', 400], ['p6', 450], ['p7', 550]],
  synchro: [['p1', 1000], ['p1o', 200], ['p2', 800], ['p3', 500], ['p4', 600], ['p5', 300], ['p6', 850]],
  xyz:     [['p1', 1000], ['p1o', 200], ['p2', 750], ['p3', 500], ['p4', 450], ['p5', 950]],
};
// momento in cui, nelle carte overframe, il lampo lascia il posto alla scena del mostro che esce dalla carta
const OVER_AT = { fusion: 'p5', link: 'p5', synchro: 'p5', xyz: 'p5' };
// vortice della Fusione: bracci a spirale arancio e blu (SVG generato)
function spiralSvg() {
  const N = 8, T = Math.PI * 2.1, R = 200; let paths = '';
  for (let k = 0; k < N; k++) {
    const ph = k * 2 * Math.PI / N, o = [], q = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30, th = t * T, r = R * t;
      o.push([200 + r * Math.cos(ph + th), 200 + r * Math.sin(ph + th)]);
      q.push([200 + r * Math.cos(ph + th + 0.08 + 0.42 * t), 200 + r * Math.sin(ph + th + 0.08 + 0.42 * t)]);
    }
    const d = 'M' + o.map(p => p.map(v => v.toFixed(1)).join(',')).join('L') + 'L' + q.reverse().map(p => p.map(v => v.toFixed(1)).join(',')).join('L') + 'Z';
    paths += `<path d="${d}" fill="${k % 2 ? '#2a86ff' : '#ff7a22'}" opacity="${k % 4 < 2 ? 1 : .75}"/>`;
  }
  return `<svg viewBox="0 0 400 400">${paths}<circle cx="200" cy="200" r="34" fill="url(#vg)"/><defs><radialGradient id="vg"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff0"/></radialGradient></defs></svg>`;
}
// carta overframe: dopo il lampo parte la scena con il mostro che esce dalla carta (overin.js)
const over = (code, uid) => { const r = rarOf && rarOf(uid); return isOver(code, r) ? r : ''; };
const cut = (code, r, kind, play) => cutIn({ code, r, kind, wait, play, mount: (c, h) => fx(c, h) });
export async function summonScene(kind, matCodes, code, uid, { matUids = [], onCut } = {}) {
  const D = CARDS[code] || {};
  const mats = matCodes.slice(0, 5);
  const matsHtml = mats.map((c, i) => `<div class="mat" style="--i:${i};--n:${mats.length};background-image:url(${cardImg(c, true)})">${kind === 'synchro' ? `<em>${(CARDS[c] || {}).level || ''}</em>` : ''}</div>`).join('');
  let st = '';
  if (kind === 'fusion') st = `<div class="vortex">${spiralSvg()}</div><div class="spin">${mats.slice(0, 3).map((c, i) => `<s style="--i:${i};background-image:url(${cardImg(c, true)})"></s>`).join('')}</div><div class="orb"></div>`;
  else if (kind === 'link') {
    const arr = D.arrows || [];
    st = `<div class="gring"></div><div class="gate"><div class="lens"></div>${['TL', 'T', 'TR', 'L', 'R', 'BL', 'B', 'BR'].map(a => `<b class="a-${a}${arr.includes(a) ? ' on' : ''}"></b>`).join('')}</div>
      <div class="beams">${[0, 1, 2, 3, 4, 5].map(i => `<i style="--i:${i}"></i>`).join('')}</div><div class="comet"></div><div class="circuit"></div>`;
  } else if (kind === 'synchro') st = `<div class="speed"></div><div class="gear"></div><div class="gyro"><i></i><i></i><i></i></div><div class="hud"><i></i><i></i><i></i></div><div class="dash"></div><div class="core"></div><div class="spark"></div>`;
  else st = `<div class="glitter"><i></i><i></i></div><div class="dark"></div><div class="pillar"></div><div class="orbits"><i></i><i></i><i></i></div>`;
  const sc = fx(`sumscene2 scene k-${kind}`, `<div class="bg"></div><div class="mats">${matsHtml}</div><div class="stage">${st}</div><div class="flash"></div>
    <div class="newcard" style="background-image:url(${cardImg(code, true)})"></div>`);
  const ov = over(code, uid); sc.querySelectorAll('.mat').forEach((e, i) => foil(e, mats[i], matUids[i]));
  if (ov) { sc.querySelector('.newcard').remove(); preload(code, ov); } else foil(sc.querySelector('.newcard'), code, uid);
  try {
    for (const [cls, ms] of TL[kind] || TL.fusion) { if (ov && cls === OVER_AT[kind]) break; sc.classList.add(cls); await wait(ms); }
    if (ov) { const p = cut(code, ov, kind, onCut); setTimeout(() => sc.remove(), 180); await p; }
  } finally { sc.remove(); }
}
// mostri grandi evocati dalla mano/Deck: la carta intera compare grande al centro, poi cala sul campo
export async function cardShow(code, uid, onCut) {
  const ov = over(code, uid); if (ov) return cut(code, ov, 'normal', onCut);
  const sc = fx('cardshow scene', `<div class="bg"></div><div class="newcard" style="background-image:url(${cardImg(code, true)})"></div>`);
  foil(sc.querySelector('.newcard'), code, uid);
  try { await wait(900); } finally { sc.remove(); }
}
// la carta vola dal centro dello schermo alla sua zona, poi esplosione di luce del colore del tipo di evocazione
export function flyIn(cardEl, code, kind) {
  if (over(code, +cardEl.dataset.uid)) return overLand(cardEl, code, kind || 'normal', foil, fx);
  const r = cardEl.getBoundingClientRect(); if (!r.width) return 0;
  const w = Math.min(innerHeight * .3, innerWidth * .34), h = w * 86 / 59;
  const f = fx('flycard', '', 800); f.style.backgroundImage = `url(${cardImg(code, true)})`; foil(f, code, +cardEl.dataset.uid);
  Object.assign(f.style, { left: (innerWidth - w) / 2 + 'px', top: innerHeight * .46 - h / 2 + 'px', width: w + 'px', height: h + 'px' });
  const vs = cardEl.classList.contains('vs') ? 180 : 0; // lato avversario: atterra girata verso di lui
  const dx = r.left + r.width / 2 - innerWidth / 2, dy = r.top + r.height / 2 - innerHeight * .46, sc = Math.max(r.width, r.height * 59 / 86) / w;
  cardEl.style.visibility = 'hidden';
  f.animate([{ transform: 'none' }, { transform: `translate(${dx * .15}px, ${dy * .15 - 20}px) rotate(-8deg) scale(1.04)`, offset: .25 }, { transform: `translate(${dx}px, ${dy}px) rotate(${vs}deg) scale(${sc})` }],
    { duration: 520, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
  setTimeout(() => {
    cardEl.style.visibility = ''; f.remove();
    const b = fx('landburst k-' + (kind || 'normal'), '<i></i><i></i>', 900);
    Object.assign(b.style, { left: r.left + r.width / 2 + 'px', top: r.top + r.height / 2 + 'px', width: r.width * 2.6 + 'px', height: r.width * 2.6 + 'px' });
  }, 520);
  return 1100;
}
