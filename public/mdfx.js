// Scene "grandi" in stile Master Duel, ricreate da zero guardando le partite registrate da Federico:
// banner delle fasi, CHAIN / RESOLVE, anelli della catena che si risolvono, DIRECT ATTACK, Final Blow,
// scene di evocazione Fusione/Synchro/Xyz/Link con l'art del mostro a tutto schermo, danni ai LP.
// Ogni scena restituisce (o attende) la sua durata, così il campo si aggiorna solo quando la scena è finita.
import { el, esc, cardImg } from './util.js';
import { CARDS } from './carddata.mjs';

const layer = () => document.getElementById('fx');
function fx(cls, html, ttl) { const e = el('div', 'fx ' + cls, html); if (!(skipping && / scene/.test(' ' + cls))) layer().append(e); if (ttl) setTimeout(() => e.remove(), ttl); return e; }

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
  const html = show.map((l, i) => `<div class="cl${l.p !== me ? ' opp' : ''}" style="--k:${i};--m:${show.length - 1 - i}"><div class="cc" style="background-image:url(${cardImg(l.code, true)})"></div><b>${base + i + 1}</b>${i ? '<s></s>' : ''}</div>`).join('');
  fx('chainstack scene', `<div class="stack">${html}</div>`, 1500);
  bigText('CHAIN', 'chain', 1400);
  return 1350;
}
export function chainOne(l, me) {
  fx('chainone scene' + (l.p !== me ? ' opp' : ''), `<div class="cc" style="background-image:url(${cardImg(l.code, true)})"></div>`, 1000);
  return 800;
}
// un anello che si risolve: la carta si illumina col suo numero e sparisce
export function resolveLink(l, num, me) {
  fx('resolvelink scene' + (l.p !== me ? ' opp' : ''), `<div class="cc" style="background-image:url(${cardImg(l.code, true)})"></div><b>${num}</b>`, 800);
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
const KIND_EN = { fusion: 'FUSION SUMMON', synchro: 'SYNCHRO SUMMON', xyz: 'XYZ SUMMON', link: 'LINK SUMMON' };
// scena completa dall'Extra Deck: materiali -> portale -> lampo -> carta -> art
export async function summonScene(kind, matCodes, code) {
  const D = CARDS[code] || {};
  const mats = matCodes.slice(0, 5);
  const matsHtml = mats.map((c, i) => `<div class="mat" style="--i:${i};--n:${mats.length};background-image:url(${cardImg(c, true)})"></div>`).join('');
  let shape = '';
  if (kind === 'synchro') {
    const lvs = mats.map(c => (CARDS[c] || {}).level || 0);
    shape = `<div class="rings">${'<u></u>'.repeat(Math.max(2, Math.min(5, lvs.length + 1)))}</div><em class="l1">${lvs[0] || ''}</em><em class="l2">${D.level || ''}</em>`;
  } else if (kind === 'link') {
    const arr = D.arrows || [];
    shape = `<div class="octo">${['TL', 'T', 'TR', 'L', 'R', 'BL', 'B', 'BR'].map(a => `<b class="a-${a}${arr.includes(a) ? ' on' : ''}"></b>`).join('')}</div>`;
  } else if (kind === 'xyz') shape = '<div class="galaxy"></div>';
  else shape = '<div class="swirl"><i></i><i></i></div>';
  const sc = fx(`sumscene scene k-${kind}`, `<div class="bg"></div><div class="mats">${matsHtml}</div><div class="shape">${shape}</div><div class="flash"></div>
    <div class="newcard" style="background-image:url(${cardImg(code, true)})"></div><div class="kname">${KIND_EN[kind] || ''}</div>`);
  try {
    sc.classList.add('p1'); await wait(950);          // materiali al centro
    sc.classList.add('p2'); await wait(1050);         // i materiali entrano nel portale
    sc.classList.add('p3'); await wait(380);          // lampo
    sc.classList.add('p4'); await wait(650);          // la carta compare nel portale
  } finally { sc.remove(); }
  await artSplash(code, kind);
}
