// Rarità sulle carte: sotto la carta ricolorata (nome, stelle, attributo: rarbase.js), sopra l'effetto animato
// (rarityfx.js). Qui ci sono anche i punti e le rarità sbloccate.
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

// ---------- carta di base ricolorata (nome, stelle, attributo): la prepara rarbase.js in sottofondo ----------
const cache = new Map(), waiting = new Map(), queue = [], team = []; let direct = false, serial = 0;
const baseKey = (code, r, big) => code + '|' + r + '|' + (big ? 'b' : 't');
function hire() {
  try {
    const w = new Worker(new URL('./rarbase.js', import.meta.url), { type: 'module' }); w.job = null;
    w.onmessage = e => { const j = w.job; w.job = null; if (j && j.id === e.data.id) j.done(e.data.blob); pump(); };
    // browser senza worker a moduli: si lavora nella pagina
    w.onerror = () => { direct = true; for (const x of team.splice(0)) { x.terminate(); if (x.job) queue.unshift(x.job); } pump(); };
    team.push(w); return w;
  } catch { direct = true; return null; }
}
async function pump() {
  if (!queue.length) return;
  if (!direct) {
    const w = team.find(x => !x.job) || (team.length < 2 ? hire() : null);
    if (w) { const j = w.job = next(); w.postMessage({ id: j.id, url: j.url, d: j.d, r: j.r, big: j.big }); if (queue.length) pump(); return; }
    if (!direct) return; // tutti occupati: si riparte quando uno finisce
  }
  if (pump.busy) return; pump.busy = true;
  while (queue.length) { const j = next(); let b = null; try { const { makeBase } = await import('./rarbase.js'); b = await makeBase(j.url, j.d, j.r, j.big); } catch { /* resta com'è */ } j.done(b); await new Promise(ok => setTimeout(ok, 8)); }
  pump.busy = false;
}
// le carte grandi (dettagli, scene) passano davanti alle miniature
const next = () => queue.splice(Math.max(0, queue.findIndex(j => j.big)), 1)[0];
// indirizzo dell'immagine ricolorata (null se non è riuscita)
export function baseFor(code, r, big) {
  const key = baseKey(code, r, big);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (waiting.has(key)) return waiting.get(key);
  const { kind, level, sub } = CARDS[code] || {};
  const p = new Promise(res => {
    const done = b => { const u = b ? URL.createObjectURL(b) : null; if (u) cache.set(key, u); waiting.delete(key); res(u); };
    queue.push({ id: ++serial, url: new URL(cardImg(code, true), location.href).href, d: { kind, level, sub }, r, big: !!big, done });
  });
  waiting.set(key, p); pump(); return p;
}

// ---------- carta con rarità ----------
// el = elemento grande come la carta (posizionato); target = dove sta l'immagine, se non è lo sfondo di el
export function applyRar(el, code, r, big, target) {
  el.querySelectorAll(':scope > .rfx').forEach(x => x.remove());
  for (const c of [...el.classList]) if (c.startsWith('rar-')) el.classList.remove(c);
  if (!r || r === 'c' || !RAR[r]) return el;
  el.classList.add('rar', 'rar-' + r); el.prepend(rarCanvas(r));
  if (r === 'sr') return el; // la Super cambia solo l'effetto
  const t = target || el, key = t._base = baseKey(code, r, big), u = cache.get(key);
  const set = u => { if (!u || t._base !== key) return; if (t.tagName === 'IMG') t.src = u; else t.style.backgroundImage = `url(${u})`; };
  if (u) set(u); else baseFor(code, r, big).then(set);
  return el;
}
