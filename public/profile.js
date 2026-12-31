// Profilo del giocatore: immagine, sfondo, frase e album delle carte (uno per archetipo).
// Nell'album il posto di una carta è completo quando la si possiede nella rarità più alta che quella carta può avere.
import { $, el, esc, api, toast, short, cardImg, S } from './util.js';
import { play } from './sound.js';
import { CARDS } from './carddata.mjs';
import { W, RAR, RARITIES, owned, applyRar, syncWallet } from './rarity.js';
import { ARCHETYPES, topRarity, packCards, PACKS } from './shared/rarity.mjs';
import { levelOf } from './shared/level.mjs';

const FOILS = RARITIES.filter(r => r.id !== 'c'), PER_PAGE = 9;
let P = null, pub = new Map(), page = 0, only = 'all';

// l'illustrazione della carta (senza cornice) come sfondo di un elemento
export function setArt(e, code, big) { if (!CARDS[code]) { e.style.backgroundImage = ''; e.classList.remove('art'); return false; } e.style.backgroundImage = `url(${cardImg(code, big)})`; e.classList.add('art'); return true; }
export function setAvatar(e, name, code) { e.textContent = setArt(e, code) ? '' : (name || '?')[0].toUpperCase(); }
export async function myProfile(force) { if (P && P.uid === S.me.id && !force) return P; try { P = { ...(await api('/api/profile')), uid: S.me.id }; pub.set(S.me.id, P); } catch { P = P && P.uid === S.me.id ? P : { uid: S.me.id }; } return P; }
// immagine di un giocatore qualsiasi, per il duello: subito quella già nota, poi si aggiorna
const inArrivo = new Map(); // id → chi va avvisato quando arriva l'immagine
export function avatarOf(id, then) {
  if (!id) return '';
  if (inArrivo.has(id)) inArrivo.get(id).add(then);
  else if (!pub.has(id)) { const chi = new Set([then]), dove = pub; inArrivo.set(id, chi); api('/api/profile/' + encodeURIComponent(id)).then(r => { dove.set(id, r); inArrivo.delete(id); if (r.avatar) for (const f of chi) f(); }).catch(() => { dove.set(id, {}); inArrivo.delete(id); }); }
  return (pub.get(id) || {}).avatar || '';
}
export const forgetProfiles = () => { pub = new Map(); inArrivo.clear(); P = null; };

const best = code => { let b = null; for (const r of FOILS) if (owned(code, r.id)) b = r; return b; };
const done = code => owned(code, topRarity(code)) > 0;
const count = a => a.cards.filter(done).length;

export function showProfile(set) {
  const a = ARCHETYPES.find(x => x.id === set); page = 0; only = 'all';
  const draw = () => { if (document.body.dataset.screen === 'profilo') a ? drawAlbum(a) : drawProfile(); };
  draw(); Promise.all([myProfile(true), syncWallet()]).then(draw);
}
async function save(ch) {
  try { P = { ...(await api('/api/profile', { avatar: P.avatar, cover: P.cover, motto: P.motto, ...ch })), uid: S.me.id }; pub.set(S.me.id, P); drawProfile(); } catch (e) { toast(e.message); }
}
function drawProfile() {
  $('#profHead').textContent = 'Profilo'; $('#profBack').href = '#/'; const box = $('#profBody'), p = P || {}, l = levelOf(W.xp); box.innerHTML = '';
  const c = el('div', 'pf-card', `<div class="pf-cover"></div><button class="pf-av avatar" title="Cambia immagine"></button><div class="pf-t"><h2>${esc(S.me.name)}</h2><p class="pf-m">${p.motto ? '«' + esc(p.motto) + '»' : '<span class="small">Nessuna frase</span>'}</p><div class="plv">Lv. <b>${l.level}</b><span class="xp"><i style="width:${100 * l.cur / l.need}%"></i></span><span>${l.cur} / ${l.need} EXP</span></div><div class="ppts">🍺 <b>${W.beers}</b> birre</div></div><div class="pf-b"></div>`);
  setArt(c.querySelector('.pf-cover'), p.cover, true); setAvatar(c.querySelector('.pf-av'), S.me.name, p.avatar);
  c.querySelector('.pf-av').onclick = () => pickArt('avatar');
  for (const [t, fn] of [['Immagine', () => pickArt('avatar')], ['Sfondo', () => pickArt('cover')], ['Frase', editMotto]]) { const b = el('button', 'btn', t); b.onclick = () => { play('button'); fn(); }; c.querySelector('.pf-b').append(b); }
  box.append(c, el('h3', 'shop-h', 'Album'), el('p', 'shop-how', 'Un album per ogni archetipo. Il posto di una carta è completo quando la possiedi nella sua rarità più alta: Starlight per quelle che hanno la versione overframe, Platinum per le altre.'));
  const row = el('div', 'albums');
  for (const a of ARCHETYPES) {
    const n = count(a), t = el('a', 'album-c' + (n === a.cards.length ? ' full' : ''), `<div class="al-art"></div><div class="al-t"><b>${esc(a.name)}</b><span>${n} / ${a.cards.length} complete</span><div class="fg-bar"><i style="width:${100 * n / a.cards.length}%"></i></div></div>`);
    t.href = '#/profilo/' + a.id; setArt(t.querySelector('.al-art'), a.cover, true); row.append(t);
  }
  box.append(row);
}
function sheet(html) { const sp = $('#sheetPanel'); sp.innerHTML = html; $('#sheet').classList.remove('hidden'); return sp; }
const closeSheet = () => $('#sheet').classList.add('hidden');
function pickArt(k) {
  const sp = sheet(`<h3>${k === 'avatar' ? 'Scegli la tua immagine' : 'Scegli lo sfondo'}</h3>`), g = el('div', 'pf-grid');
  const add = (code, t) => { const b = el('button', 'pf-opt' + ((P[k] || '') === code ? ' on' : ''), code ? '' : t); b.title = t; if (code) setArt(b, code); b.onclick = () => { play('button'); closeSheet(); save({ [k]: code }); }; g.append(b); };
  add('', 'Nessuna'); for (const c of Object.values(CARDS)) if (c.set !== 'token') add(c.num, short(c.name));
  sp.append(g);
}
function editMotto() {
  const sp = sheet('<h3>La tua frase</h3>'), i = el('input'), b = el('button', 'btn gold', 'Salva'); i.maxLength = 60; i.value = P.motto || ''; i.placeholder = 'Massimo 60 caratteri';
  b.onclick = () => { closeSheet(); save({ motto: i.value }); }; i.onkeydown = e => { if (e.key === 'Enter') b.click(); };
  const r = el('div', 'pf-edit'); r.append(i, b); sp.append(r); i.focus();
}
// ---------- album ad anelli: tasche 3x3, due pagine affiancate dove c'è spazio ----------
function drawAlbum(a) {
  $('#profHead').textContent = 'Album · ' + a.name; $('#profBack').href = '#/profilo'; const box = $('#profBody'); box.innerHTML = '';
  const n = count(a), foil = a.cards.filter(best).length, list = a.cards.filter(c => only === 'all' || (only === 'miss') === !done(c));
  const top = el('div', 'al-head', `<div class="al-sum"><b>${n} / ${a.cards.length}</b> complete · ${foil} con almeno una versione foil<div class="fg-bar"><i style="width:${100 * n / a.cards.length}%"></i></div></div>`), f = el('div', 'al-f');
  for (const [k, t] of [['all', 'Tutte'], ['miss', 'Mancanti'], ['ok', 'Complete']]) { const b = el('button', 'btn tiny' + (only === k ? ' gold' : ''), t); b.onclick = () => { play('button'); only = k; page = 0; drawAlbum(a); }; f.append(b); }
  top.append(f); box.append(top);
  const two = $('#profBody').clientWidth >= 860 || (innerWidth > 640 && innerHeight < 560), step = two ? 2 : 1, pages = Math.max(1, Math.ceil(list.length / PER_PAGE)); page = Math.min(page, pages - 1); if (two) page -= page % 2;
  const book = el('div', 'binder' + (two ? ' two' : ''));
  for (let k = 0; k < step; k++) {
    const pg = el('div', 'al-page'), part = list.slice((page + k) * PER_PAGE, (page + k + 1) * PER_PAGE);
    for (let i = 0; i < PER_PAGE; i++) pg.append(part[i] ? slot(part[i]) : el('div', 'al-slot empty'));
    pg.append(el('span', 'al-n', page + k < pages ? String(page + k + 1) : '')); book.append(pg);
  }
  if (!list.length) book.append(el('p', 'al-none', only === 'ok' ? 'Ancora nessuna carta completa: apri qualche busta!' : 'Non ti manca niente: album completo!'));
  const go = d => { const x = page + d * step; if (x < 0 || x >= pages) return; play('cardpick'); page = x; drawAlbum(a); $('.binder').classList.add(d > 0 ? 'nx' : 'pv'); };
  const nav = el('div', 'al-nav'), b1 = el('button', 'btn', '‹ Indietro'), b2 = el('button', 'btn', 'Avanti ›'); b1.disabled = !page; b2.disabled = page + step >= pages; b1.onclick = () => go(-1); b2.onclick = () => go(1);
  nav.append(b1, el('span', '', `Pagina ${page + 1}${two && page + 1 < pages ? '-' + (page + 2) : ''} di ${pages}`), b2); box.append(book, nav);
  let x0 = null; book.onpointerdown = e => { x0 = e.clientX; }; book.onpointerup = e => { if (x0 !== null && Math.abs(e.clientX - x0) > 50) { book.dataset.sw = 1; go(e.clientX < x0 ? 1 : -1); } x0 = null; };
}
function slot(code) {
  const b = best(code), g = RAR[topRarity(code)], ok = done(code), s = el('button', 'al-slot' + (ok ? ' ok' : b ? ' part' : ' miss')), c = el('div', 'al-card');
  s.title = short(CARDS[code].name); c.style.backgroundImage = `url(${cardImg(code)})`; if (b) applyRar(c, code, b.id);
  s.append(c, el('span', 'al-r', ok ? '✓ ' + esc(g.name) : b ? esc(b.name) : 'Manca')); s.onclick = () => info(code); return s;
}
function info(code) {
  play('cardpick'); const g = topRarity(code), pack = PACKS.find(p => packCards(p.id).includes(code)), b = best(code);
  const sp = sheet(`<div class="al-info"><div class="al-big"></div><div><h3>${esc(CARDS[code].name)}</h3><p>${done(code) ? 'Completa!' : `Obiettivo: <b>${esc(RAR[g].name)}</b>`}</p><ul>${FOILS.filter(r => owned(code, r.id)).map(r => `<li><span class="rr-sw rsw-${r.id}"></span>${esc(r.name)} ×${owned(code, r.id)}</li>`).join('') || '<li>Nessuna versione foil</li>'}</ul></div></div>`);
  const c = sp.querySelector('.al-big'); c.style.backgroundImage = `url(${cardImg(code, true)})`; if (b) applyRar(c, code, b.id, true);
  const r = el('div', 'bc-btns'); if (pack && !done(code)) { const s = el('button', 'btn gold', 'Vai allo shop'); s.onclick = () => { closeSheet(); location.hash = '#/shop'; }; r.append(s); }
  const x = el('button', 'btn', 'Chiudi'); x.onclick = closeSheet; r.append(x); sp.append(r);
}
