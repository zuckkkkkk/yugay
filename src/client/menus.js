// Schermate fuori dal duello: menu principale, menu Duel, stanze, mazzi, deck builder, replay.
import { CARDS } from '../game/carddata.mjs';
import { STARTER, deckProblems, maxCopies, MAIN_MIN, MAIN_MAX, EXTRA_MAX } from '../game/decks.mjs';
import { $, el, esc, short, cardImg, S, api, toast } from './util.js';
import { play } from './sound.js';

// ---------------- mazzi dell'utente ----------------
let myDecks = null, decksOf = null; // decksOf: di chi sono (sullo stesso dispositivo può entrare un altro giocatore)
export async function loadDecks(force) {
  const id = S.me && S.me.id;
  if (decksOf !== id) { myDecks = null; decksOf = id; }
  if (myDecks && !force) return myDecks;
  try { const { decks } = await api('/api/decks'); if (decksOf === id) myDecks = decks; } catch (e) { toast(e.message); }
  return myDecks || [];
}
export function allDecks() { return [STARTER, ...(myDecks || [])]; }
export function selectedDeck() {
  const id = localStorage.getItem('tt_deck') || 'starter';
  const d = allDecks().find(x => x.id === id && (x.starter || deckProblems(x).length === 0));
  return d || STARTER;
}
const known = k => Object.hasOwn(CARDS, k); // i codici arrivano dal server così come sono stati salvati
const deckPayload = d => ({ id: d.id, name: d.name, main: d.main, extra: d.extra });

// ---------------- menu principale ----------------
export function showHome() {
  const name = S.me ? S.me.name : '';
  $('#pname').textContent = name;
  $('#homeAdmin').classList.toggle('hidden', !(S.me && S.me.admin));
  $('#plv').textContent = (S.me && S.me.level) || 1; $('.xp i').style.width = Math.max(4, (S.me && S.me.xp) || 0) + '%';
  $('#avatar').textContent = name ? name[0].toUpperCase() : '?';
}

// ---------------- classificata ----------------
const MONTH = s => { const [y, m] = s.split('-').map(Number); return new Intl.DateTimeFormat('it-IT', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, 1)); };
const rankRow = (r, me) => `<div class="rk-row${r.id === me ? ' me' : ''}${r.pos < 4 ? ' p' + r.pos : ''}"><b>${r.pos}</b><span class="n">${esc(r.name)}<small>${esc(r.title)}</small></span><span class="wl">${r.w} V · ${r.l} S</span><span class="st">${r.streak > 1 ? '🔥 ' + r.streak : ''}</span><strong>${r.pts}</strong></div>`;
export async function showDuelMenu() {
  try {
    const s = await api('/api/ranked');
    $('#dmSeason').textContent = 'Stagione di ' + MONTH(s.season);
    $('#dmRank').textContent = s.me.pos ? `Sei ${s.me.pos}° con ${s.me.pts} punti` : 'Gioca la prima e entri in classifica';
    $('#dmTop').innerHTML = s.table.length ? s.table.slice(0, 5).map(r => rankRow(r, S.me.id)).join('') : '<p class="small">Nessuno ha ancora giocato. Il primo posto è libero.</p>';
  } catch {}
}
export async function showRanked() {
  await loadDecks(); fillDeckSelect($('#rkDeck'));
  let s; try { s = await api('/api/ranked'); } catch (e) { toast(e.message); return; }
  const m = s.me, t = s.table, above = m.pos > 1 ? t[m.pos - 2] : null, below = m.pos && t[m.pos];
  $('#rkTitle').textContent = 'Classificata, stagione di ' + MONTH(s.season);
  $('#rkLeft').textContent = s.daysLeft ? (s.daysLeft === 1 ? 'Manca 1 giorno' : 'Mancano ' + s.daysLeft + ' giorni') : 'Ultimo giorno';
  const goal = !m.pos ? 'Gioca la prima e entri in classifica.' : above ? `${above.pts - m.pts || 1} punti per prendere ${esc(above.name)}.` : below ? `Primo. ${esc(below.name)} è a ${m.pts - below.pts} punti.` : 'Primo. Per ora da solo.';
  $('#rkMe').innerHTML = `<div class="em">♛</div><div><b>${m.pts}</b><span>${esc(m.title)}${m.pos ? ', ' + m.pos + '°' : ''}</span></div><p>${goal}${m.streak > 1 ? ' ' + m.streak + ' vittorie di fila.' : ''}</p>`;
  $('#rkTable').innerHTML = (t.length ? t.map(r => rankRow(r, S.me.id)).join('') : '<p class="rk-empty">Il primo posto è libero. Prendilo tu.</p>') + (s.champion ? `<p class="small">Campione di ${MONTH(s.champion.season)}: <b>${esc(s.champion.name)}</b> con ${s.champion.pts} punti</p>` : '');
  $('#rkRivals').innerHTML = s.rivals.map(r => `<div class="rk-h2h"><span>${esc(r.name)}</span><b class="${r.w > r.l ? 'up' : r.w < r.l ? 'down' : ''}">${r.w}–${r.l}</b></div>`).join('') || '<p class="small">Ancora nessuno.</p>';
  $('#rkLast').innerHTML = s.last.map(r => `<div class="rk-h2h"><span><b>${esc(r.win)}</b> batte ${esc(r.lose)}</span><b>${r.delta ? '+' + r.delta : '='}</b></div>`).join('') || '<p class="small">Ancora nessuna.</p>';
}
$('#rkPlay').onclick = async () => {
  const b = $('#rkPlay'); b.disabled = true;
  try { const r = await api('/api/ranked/play', { deck: deckPayload(selectedDeck()) }); location.hash = '#/r/' + r.code; } catch (e) { toast(e.message); }
  b.disabled = false;
};

// ---------------- stanze ----------------
let roomsFormat = 'single';
export async function showRooms(format) {
  roomsFormat = format === 'bo3' ? 'bo3' : 'single';
  $('#roomsTitle').textContent = roomsFormat === 'bo3' ? 'Casual Match (al meglio di 3)' : 'Partita singola (al meglio di 1)';
  await loadDecks();
  fillDeckSelect();
  const box = $('#roomList'); box.innerHTML = '<p class="small">Carico…</p>';
  try {
    const { rooms } = await api('/api/rooms');
    box.innerHTML = '';
    const mine = r => r.members && r.members.includes(S.me.id);
    const list = rooms.filter(r => mine(r) || r.format === roomsFormat);
    if (!list.length) box.innerHTML = '<p class="small">Nessuna stanza aperta. Creane una e manda il codice a un amico.</p>';
    for (const r of list) {
      const st = { waiting: 'aspetta un avversario', playing: 'in corso', between: 'tra un duello e l\'altro', ended: 'finita', new: 'prova da solo', broken: 'errore' }[r.status] || r.status;
      const d = el('div', 'room', `<div><b>${esc(r.code)}</b> · ${esc(r.players.join(' vs '))}<div class="small">${r.ranked ? 'Classificata' : r.format === 'bo3' ? 'Al meglio dei 3' + (r.score ? ' (' + r.score.join('-') + ')' : '') : 'Al meglio di 1'} · ${st}${r.solo ? ' (da solo)' : ''}</div></div>`);
      const b = el('button', 'btn', mine(r) ? 'Rientra' : 'Sfida');
      b.onclick = () => { location.hash = '#/r/' + r.code; };
      const btns = el('div', 'roombtns'); btns.append(b);
      if (r.solo && mine(r)) {
        const del = el('button', 'btn ghost danger', '🗑 Cancella'); del.title = 'Cancella questa partita da solo';
        del.onclick = async () => {
          if (!window.confirm('Cancellare la partita da solo ' + r.code + '?')) return;
          del.disabled = true;
          try { await api('/api/rooms/' + r.code + '/delete', {}); d.remove(); }
          catch (e) { del.disabled = false; window.alert(e.message); }
        };
        btns.append(del);
      }
      d.append(btns); box.append(d);
    }
  } catch (e) { box.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
}
function fillDeckSelect(s = $('#deckSel')) {
  s.innerHTML = '';
  const cur = selectedDeck();
  for (const d of allDecks()) {
    const bad = !d.starter && deckProblems(d).length > 0;
    const o = el('option', '', esc(d.name) + (bad ? ' (non valido)' : ''));
    o.value = d.id; o.disabled = bad; if (d.id === cur.id) o.selected = true;
    s.append(o);
  }
  s.onchange = () => localStorage.setItem('tt_deck', s.value);
}
async function createRoom(solo) {
  try { const r = await api('/api/rooms', { solo, format: solo ? 'single' : roomsFormat, deck: deckPayload(selectedDeck()) }); location.hash = '#/r/' + r.code; }
  catch (e) { toast(e.message); }
}
$('#newRoom').onclick = () => createRoom(false);
$('#soloRoom').onclick = () => createRoom(true);
$('#joinBtn').onclick = () => { const c = $('#joinCode').value.trim().toUpperCase(); if (/^[A-Z]{4}$/.test(c)) location.hash = '#/r/' + c; else toast('Il codice è di 4 lettere'); };

// ---------------- elenco mazzi ----------------
function deckBox(d) {
  const t = el('a', 'dk-tile');
  t.href = '#/mazzi/' + d.id;
  const bad = !d.starter && deckProblems(d).length > 0;
  const cover = [d.cover, d.extra[0], d.main[0]].find(known);
  t.innerHTML = `<div class="dk-box" style="${cover ? `--cv:url(${cardImg(cover)})` : ''}"><i></i></div><span>${esc(d.name)}</span>${bad ? '<em title="Mazzo non valido">!</em>' : ''}${d.starter ? '<em class="base">base</em>' : ''}`;
  return t;
}
export async function showDecks() {
  const g = $('#deckGrid'); g.innerHTML = '<p class="small">Carico…</p>';
  await loadDecks(true);
  g.innerHTML = '';
  const add = el('a', 'dk-tile add', '<div class="plus">+</div><span>Nuovo mazzo</span>'); add.href = '#/mazzi/nuovo';
  g.append(add);
  for (const d of allDecks()) g.append(deckBox(d));
  $('#deckCount').textContent = 'Mazzi ' + (myDecks || []).length + '/40';
}

// ---------------- deck builder ----------------
const ORDER = c => {
  const d = CARDS[c];
  const k = d.zone === 'extra' ? 3 : d.kind === 'monster' ? 0 : d.kind === 'spell' ? 1 : 2;
  return [k, k === 0 ? -(d.level || 0) : 0, d.name];
};
const cmp = (a, b) => { const x = ORDER(a), y = ORDER(b); for (let i = 0; i < 3; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; };
let B = null; // mazzo in modifica
export async function showBuilder(id) {
  await loadDecks();
  let src;
  if (id === 'nuovo') src = { id: 'd' + Date.now().toString(36), name: 'Nuovo mazzo', main: [], extra: [], isNew: true };
  else src = allDecks().find(d => d.id === id);
  if (!S.me) return; // sessione scaduta: dopo il login si riapre questo mazzo
  if (!src) { toast('Mazzo non trovato'); location.hash = '#/mazzi'; return; }
  B = { id: src.id, name: src.name, main: src.main.filter(known), extra: src.extra.filter(known), cover: src.cover || '', starter: !!src.starter, isNew: !!src.isNew, dirty: false, sel: null };
  if (B.starter) { B.id = 'd' + Date.now().toString(36); B.name = 'Teletubbylandia (copia)'; B.isNew = true; }
  $('#bName').value = B.name;
  $('#bDelete').classList.toggle('hidden', B.isNew);
  $('#bSave').textContent = src.starter ? 'Salva come nuovo' : 'Salva';
  $('#bSearch').value = ''; $('#bFilter').value = '';
  $('#bInfo').innerHTML = src.starter ? '<p class="small">Questo è il mazzo base: puoi guardarlo e salvarne una copia da modificare.</p>' : '<p class="small">Tocca una carta per vederla qui. Con + e − la aggiungi o la togli dal mazzo.</p>';
  renderDeck(); renderPool();
}
function countOf(code) { return B.main.filter(x => x === code).length + B.extra.filter(x => x === code).length; }
function addCard(code) {
  const d = CARDS[code];
  if (countOf(code) >= maxCopies(code)) { toast(maxCopies(code) === 0 ? 'Carta proibita' : 'Massimo ' + maxCopies(code) + (maxCopies(code) === 1 ? ' copia' : ' copie') + ' di questa carta'); return; }
  const arr = d.zone === 'extra' ? B.extra : B.main;
  if (d.zone === 'extra' && arr.length >= EXTRA_MAX) { toast('L\'Extra Deck ha già ' + EXTRA_MAX + ' carte'); return; }
  if (d.zone !== 'extra' && arr.length >= MAIN_MAX) { toast('Il Main Deck ha già ' + MAIN_MAX + ' carte'); return; }
  arr.push(code); B.dirty = true; play('button');
  renderDeck(); renderPool(); selectInfo(code);
}
function removeCard(code) {
  const arr = CARDS[code].zone === 'extra' ? B.extra : B.main;
  const i = arr.lastIndexOf(code); if (i < 0) return;
  arr.splice(i, 1); B.dirty = true; play('carddrop');
  renderDeck(); renderPool(); selectInfo(code);
}
function miniCard(code, badge, onTap, quick) {
  const c = el('div', 'mc');
  c.style.backgroundImage = `url(${cardImg(code)})`;
  if (badge !== undefined) c.append(el('span', 'mcb', badge));
  if (quick) { const q = el('button', 'mcq', quick[0]); q.title = quick[0] === '+' ? 'Aggiungi' : 'Togli'; q.onclick = e => { e.stopPropagation(); quick[1](); }; c.append(q); }
  c.onclick = () => onTap(code);
  return c;
}
function renderDeck() {
  const main = $('#bMain'), extra = $('#bExtra'); main.innerHTML = ''; extra.innerHTML = '';
  for (const k of [...B.main].sort(cmp)) main.append(miniCard(k, undefined, selectInfo, ['−', () => removeCard(k)]));
  for (const k of [...B.extra].sort(cmp)) extra.append(miniCard(k, undefined, selectInfo, ['−', () => removeCard(k)]));
  $('#bMainN').textContent = B.main.length; $('#bExtraN').textContent = B.extra.length;
  $('#bMainN').className = B.main.length < MAIN_MIN ? 'bad' : '';
  const errs = deckProblems(B);
  $('#bErr').innerHTML = errs.length ? '⚠ ' + errs.map(esc).join('<br>⚠ ') : '<span class="ok">✓ Mazzo valido</span>';
}
function renderPool() {
  const q = $('#bSearch').value.trim().toLowerCase(), f = $('#bFilter').value;
  const pool = $('#bPool'); pool.innerHTML = '';
  const codes = Object.keys(CARDS).filter(k => {
    const d = CARDS[k];
    if (d.set === 'token') return false;
    if (f === 'monster' || f === 'spell' || f === 'trap') { if (d.kind !== f || d.zone === 'extra') return false; }
    else if (f === 'extra') { if (d.zone !== 'extra') return false; }
    else if (f && d.set !== f) return false;
    if (q && !(d.name.toLowerCase().includes(q) || d.text.join(' ').toLowerCase().includes(q) || (d.race || '').toLowerCase().includes(q))) return false;
    return true;
  }).sort(cmp);
  for (const k of codes) {
    const left = maxCopies(k) - countOf(k);
    const m = miniCard(k, left, selectInfo, ['+', () => addCard(k)]);
    if (left <= 0) m.classList.add('maxed');
    pool.append(m);
  }
  if (!codes.length) pool.innerHTML = '<p class="small">Nessuna carta trovata.</p>';
}
function selectInfo(code) {
  B.sel = code;
  const d = CARDS[code];
  let meta = '';
  if (d.kind === 'monster') {
    const sub = (d.sub || []).filter(s => s !== 'Effetto');
    const isL = sub.includes('Link'), isX = sub.includes('Xyz');
    meta = `${esc(d.attr || '')} · ${esc(d.race || '')}${sub.length ? ' / ' + sub.join(' / ') : ''}<br>${isL ? 'LINK-' + d.level : (isX ? 'Rango ' : 'Livello ') + d.level} · ATK ${d.atk}${isL ? '' : ' / DEF ' + d.def}`;
  } else meta = (d.kind === 'spell' ? 'Magia ' : 'Trappola ') + esc(d.prop || '');
  const mx = maxCopies(code);
  const box = $('#bInfo');
  box.innerHTML = `<div class="bi-head">${esc(d.name)}</div><div class="bi-top"><img src="${cardImg(code, true)}" alt=""><div class="bi-meta">${meta}<div class="bi-cnt">Nel mazzo: <b>${countOf(code)}</b> / ${mx}</div>${d.limit ? '<div class="small">Limite scritto sulla carta: ' + d.limit + '</div>' : ''}</div></div><div class="bi-text">${d.text.map(t => '<p>' + esc(t) + '</p>').join('')}</div>`;
  const row = el('div', 'bi-btns');
  const plus = el('button', 'btn gold', '+1'); plus.onclick = () => addCard(code);
  const minus = el('button', 'btn', '−1'); minus.onclick = () => removeCard(code);
  const cov = el('button', 'btn ghost', B.cover === code ? '★ Copertina' : '☆ Copertina'); cov.title = 'Usa come copertina del mazzo'; cov.onclick = () => { B.cover = code; B.dirty = true; selectInfo(code); };
  row.append(plus, minus, cov); box.append(row);
  const x = el('button', 'bi-close', '✕'); x.onclick = () => box.classList.remove('open'); box.append(x);
  box.classList.add('open');
}
$('#bSearch').oninput = () => renderPool();
$('#bFilter').onchange = () => renderPool();
$('#bName').oninput = () => { B.name = $('#bName').value; B.dirty = true; };
$('#bSave').onclick = async () => {
  if (!B) return;
  B.name = $('#bName').value.trim() || 'Mazzo';
  try {
    const r = await api('/api/decks/' + B.id, { name: B.name, main: B.main, extra: B.extra, cover: B.cover }, 'PUT');
    await loadDecks(true);
    B.dirty = false; B.isNew = false;
    toast(r.deck.valid ? 'Mazzo salvato' : 'Mazzo salvato, ma non è ancora valido per giocare');
    if (location.hash !== '#/mazzi/' + B.id) history.replaceState(null, '', '#/mazzi/' + B.id);
    $('#bDelete').classList.remove('hidden'); $('#bSave').textContent = 'Salva';
  } catch (e) { toast(e.message); }
};
$('#bDelete').onclick = async () => {
  if (!B || !window.confirm('Eliminare il mazzo «' + B.name + '»?')) return;
  try { await api('/api/decks/' + B.id, null, 'DELETE'); await loadDecks(true); if (localStorage.getItem('tt_deck') === B.id) localStorage.removeItem('tt_deck'); B = null; location.hash = '#/mazzi'; }
  catch (e) { toast(e.message); }
};
$('#bBack').onclick = e => { if (B && B.dirty && !window.confirm('Ci sono modifiche non salvate. Uscire lo stesso?')) e.preventDefault(); };

// ---------------- replay ----------------
const fmtDate = t => new Date(t).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export async function showReplays() {
  const box = $('#replayList'); box.innerHTML = '<p class="small">Carico…</p>';
  try {
    const { replays } = await api('/api/replays');
    box.innerHTML = '';
    if (!replays.length) box.innerHTML = '<p class="small">Nessun replay. I tuoi duelli finiti si salvano qui da soli.</p>';
    for (const r of replays) {
      const [a, b] = r.players;
      const win = r.players[r.winner] ? r.players[r.winner].name : '?';
      const left = r.expires ? Math.max(0, Math.ceil((r.expires - Date.now()) / 3600000)) : null;
      const d = el('div', 'room replay-row');
      d.innerHTML = `<div><b>${esc(a.name)}</b> <span class="small">(${esc(a.deck || '')})</span> vs <b>${esc(b.name)}</b> <span class="small">(${esc(b.deck || '')})</span>
        <div class="small">${fmtDate(r.created)} · ${r.format === 'bo3' ? 'Match al meglio dei 3, duello ' + r.duelNo : 'Al meglio di 1'} · vince ${esc(win)} · ${r.turns} turni${r.own ? '' : ' · condiviso con te'}${left !== null ? ' · scade tra ' + (left > 24 ? Math.round(left / 24) + ' giorni' : left + ' ore') : ''}</div></div>`;
      const btns = el('div', 'rbtns');
      const pl = el('button', 'btn gold', '▶ Guarda'); pl.onclick = () => { location.hash = '#/replay/' + r.id; };
      const fv = el('button', 'btn' + (r.fav ? ' on' : ''), r.fav ? '★' : '☆'); fv.title = r.fav ? 'Togli dai preferiti' : 'Tieni per sempre (preferito)';
      fv.onclick = async () => { try { await api('/api/replays/' + r.id + '/fav', { fav: !r.fav }); showReplays(); } catch (e) { toast(e.message); } };
      const sh = el('button', 'btn', 'Condividi'); sh.onclick = () => shareReplay(r.id);
      const del = el('button', 'btn ghost', '🗑'); del.title = 'Cancella';
      del.onclick = async () => { if (!window.confirm('Cancellare questo replay dalla tua lista?')) return; try { await api('/api/replays/' + r.id, null, 'DELETE'); showReplays(); } catch (e) { toast(e.message); } };
      btns.append(pl, fv, sh, del); d.append(btns); box.append(d);
    }
  } catch (e) { box.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
}
export async function shareReplay(id) {
  const link = location.origin + '/#/replay/' + id;
  try { if (navigator.share) { await navigator.share({ title: 'Replay Duelli Teletubbylandia', url: link }); return; } } catch {}
  try { await navigator.clipboard.writeText(link); toast('Link copiato: ' + link); } catch { window.prompt('Copia il link del replay:', link); }
}
