import { CARDS } from './carddata.mjs';
import { play, toggleMute, isMuted } from './sound.js';
import { $, el, esc, short, cardImg, S, api, toast } from './util.js';
import { showHome, showRooms, showDecks, showBuilder, showReplays, selectedDeck, loadDecks, shareReplay } from './menus.js';
import { replayDuel } from './shared/room.mjs';
import { destroyFx, toGraveFx, banishFx, flyFx, summonFx, extraCutIn, activateFx, screenShake } from './fx.js';

const PH = [['draw', 'DP'], ['standby', 'SP'], ['main1', 'M1'], ['battle', 'BP'], ['main2', 'M2'], ['end', 'EP']];
let ws = null, wsCode = null, retry = 0, pingT = null;
let last = null;      // ultimo messaggio di stato
let V = null;         // vista attiva
let lastRevealN = 0, peek = false;
let uidMap = new Map();
let RP = null;        // replay in visione (null = duello dal vivo)
S.onUnauthorized = () => logout();

// ---------------- rete ----------------
function connect(code) {
  if (ws) { ws.onclose = null; ws.close(); }
  wsCode = code; last = null; V = null; lastRevealN = 0; stopFrames();
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/' + code + '?token=' + encodeURIComponent(S.token);
  ws = new WebSocket(url);
  ws.onopen = () => { retry = 0; clearInterval(pingT); pingT = setInterval(() => { if (ws && ws.readyState === 1) ws.send('{"t":"ping"}'); }, 25000); };
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.t === 'pong') return;
    if (m.t === 'deleted') { wsCode = null; toast('La stanza è stata chiusa'); goBack(); return; }
    if (m.t === 'error') { toast(m.msg); if (m.fatal) goBack(); return; }
    if (m.t === 'state') onState(m);
  };
  ws.onclose = () => { clearInterval(pingT); if (wsCode === code && location.hash.startsWith('#/r/')) { setStatus('Connessione persa, mi ricollego…'); setTimeout(() => { if (wsCode === code) connect(code); }, Math.min(8000, 500 * 2 ** retry++)); } };
}
function sendMsg(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); else toast('Non connesso'); }
function answer(a) { if (RP || framesBusy()) return; closePrompt(); sendMsg({ t: 'answer', a, n: last ? last.n : undefined }); }
window.__answer = a => { if (framesBusy()) return false; answer(a); return true; };

// ---------------- schermate ----------------
const SCREENS = ['login', 'home', 'duelmenu', 'rooms', 'decks', 'builder', 'replays', 'game'];
function show(id) { for (const s of SCREENS) $('#' + s).classList.toggle('hidden', s !== id); document.body.dataset.screen = id; }
function logout() { S.token = null; S.me = null; localStorage.removeItem('tt_token'); localStorage.removeItem('tt_me'); closeWs(); route(); }
function closeWs() { if (ws) { ws.onclose = null; ws.close(); ws = null; } wsCode = null; }
let backTo = '#/duel';
function route() {
  if (!S.token) { show('login'); return; }
  const h = location.hash || '#/';
  let m;
  if ((m = h.match(/^#\/r\/([A-Z]{4})/i))) {
    RP = null; $('#replayBar').classList.add('hidden'); document.body.classList.remove('replay');
    show('game'); if (wsCode !== m[1].toUpperCase() || !ws || ws.readyState > 1) connect(m[1].toUpperCase());
    return;
  }
  closeWs();
  if ((m = h.match(/^#\/replay\/(\w+)/))) { show('game'); openReplay(m[1]); return; }
  RP = null; stopReplay();
  if (h.startsWith('#/duel')) { backTo = '#/duel'; show('duelmenu'); }
  else if ((m = h.match(/^#\/stanze\/(single|bo3)/))) { backTo = h; show('rooms'); showRooms(m[1]); }
  else if ((m = h.match(/^#\/mazzi\/([\w-]+)/))) { show('builder'); showBuilder(m[1]); }
  else if (h.startsWith('#/mazzi')) { show('decks'); showDecks(); }
  else if (h.startsWith('#/replay')) { backTo = '#/replay'; show('replays'); showReplays(); }
  else { show('home'); showHome(); }
}
function goBack() { location.hash = backTo || '#/duel'; }
window.addEventListener('hashchange', route);

$('#loginForm').onsubmit = async e => {
  e.preventDefault(); $('#loginErr').textContent = '';
  try {
    const r = await api('/api/login', { user: $('#lu').value, pass: $('#lp').value });
    S.token = r.token; S.me = { id: r.id, name: r.name, level: 1 };
    localStorage.setItem('tt_token', S.token); localStorage.setItem('tt_me', JSON.stringify(S.me));
    route();
  } catch (err) { $('#loginErr').textContent = err.message; }
};
$('#logout').onclick = () => { if (window.confirm('Vuoi uscire dall\'account?')) logout(); };
$('#backLobby').onclick = () => leaveGame();
$('#waitBack').onclick = () => { sendMsg({ t: 'leave' }); goBack(); };
$('#copyLink').onclick = async () => { const link = location.origin + '/#/r/' + wsCode; try { await navigator.clipboard.writeText(link); $('#copyMsg').textContent = 'Link copiato: ' + link; } catch { $('#copyMsg').textContent = link; } };
$('#logBtn').onclick = () => { $('#logPanel').classList.toggle('hidden'); renderLog(); };
const sndToggle = () => { const m = toggleMute(); for (const b of ['#sndBtn', '#homeSnd span']) $(b).textContent = m ? '🔇' : '🔊'; if (!m) play('button'); };
// vista 3D del campo (come Master Duel); si può spegnere dal menu principale
const set3d = on => { document.body.classList.toggle('d3', on); $('#home3d').lastChild.textContent = on ? '3D sì' : '3D no'; };
set3d(localStorage.getItem('tt_3d') !== '0');
$('#home3d').onclick = () => { const on = !document.body.classList.contains('d3'); localStorage.setItem('tt_3d', on ? '1' : '0'); set3d(on); play('button'); };
$('#sndBtn').onclick = sndToggle; $('#homeSnd').onclick = sndToggle;
$('#sndBtn').textContent = isMuted() ? '🔇' : '🔊'; $('#homeSnd span').textContent = isMuted() ? '🔇' : '🔊';
$('#logClose').onclick = () => $('#logPanel').classList.add('hidden');
$('#promptPeek').onclick = () => { peek = false; renderPrompt(); };
$('#sheet').onclick = e => { if (e.target.id === 'sheet') $('#sheet').classList.add('hidden'); };
// uscita dalla partita: a duello finito la stanza si chiude quando escono tutti
function leaveGame() {
  if (RP) { location.hash = '#/replay'; return; }
  const st = last && last.status;
  if (st === 'playing' || st === 'between') { if (!window.confirm('Torni al menu? La partita resta aperta e puoi rientrare quando vuoi.')) return; }
  else if (st) sendMsg({ t: 'leave' });
  goBack();
}

// ---------------- stato partita ----------------
async function onState(m) {
  if (last && m.n !== undefined && last.n !== undefined && m.n < last.n) resetFx();
  last = m;
  const seated = m.seats && m.seats.length > 0;
  if (!seated) {
    if (m.status === 'waiting') { await loadDecks(); const d = selectedDeck(); sendMsg({ t: 'join', deck: { id: d.id, name: d.name, main: d.main, extra: d.extra } }); }
    else { toast('Questa stanza è già piena'); goBack(); }
    return;
  }
  $('#waitRoom').classList.toggle('hidden', m.status !== 'waiting');
  if (m.status === 'waiting') { $('#waitCode').textContent = m.code; $('#copyMsg').textContent = ''; }
  if (m.status === 'new') { sendMsg({ t: 'start' }); return; }
  if (!m.views) return;
  if (m.code !== fxRoom) { fxRoom = m.code; resetFx(); }
  let k = 0;
  if (m.solo) { k = m.views.findIndex(v => v.prompt); if (k < 0) k = V ? V.me : 0; }
  const fr = m.frames && m.frames[m.solo ? (V ? V.me : k) : 0];
  const fin = m.views[k];
  peek = false;
  if (fr && fr.length && V) playFrames(fr, fin);
  else { stopFrames(); V = fin; render(); }
}
// risoluzione della catena un anello alla volta, con una pausa tra l'uno e l'altro
const FRAME_MS = 650;
let frameQ = [], frameT = null;
function framesBusy() { return frameT !== null; }
function stopFrames() { clearTimeout(frameT); frameT = null; frameQ = []; }
function playFrames(frames, fin) {
  stopFrames();
  frameQ = [...frames, fin];
  const step = () => {
    V = frameQ.shift(); render();
    frameT = frameQ.length ? setTimeout(step, FRAME_MS) : null;
    if (!frameQ.length) renderPrompt();
  };
  step();
}

function cardEl(c, opts = {}) {
  const e = el('div', 'card');
  if (!c || !c.code || (!c.faceup && opts.field && c.owner !== V.me)) { e.classList.add('back'); }
  else {
    e.style.backgroundImage = `url(${cardImg(c.code)})`;
    if (opts.field && !c.faceup) e.classList.add('fdown-own');
  }
  if (c && opts.field && c.pos === 'def' && (c.loc === 'm' || c.loc === 'emz')) e.classList.add('def');
  if (c && opts.field && c.code && (c.loc === 'm' || c.loc === 'emz') && c.faceup && c.atk !== undefined) {
    const D = CARDS[c.code], isLink = (D.sub || []).includes('Link');
    const cl = (v, b) => v > b ? 'up' : v < b ? 'down' : '';
    const big = c.pos === 'def' && !isLink ? 'd' : 'a';
    e.append(el('div', 'stat', `<span class="a ${cl(c.atk, D.atk || 0)} ${big === 'a' ? 'big' : ''}">${c.atk}</span>${isLink ? '' : '<span class="sl">/</span><span class="d ' + cl(c.def, D.def || 0) + ' ' + (big === 'd' ? 'big' : '') + '">' + c.def + '</span>'}`));
  }
  if (c && c.ov && c.ov.length) e.append(el('div', 'badge', 'M' + c.ov.length));
  else if (c && c.counters) e.append(el('div', 'badge', '◆' + c.counters));
  if (c && c.neg) e.append(el('div', 'neg', 'ANNULLATO'));
  if (c && c.uid) { e.dataset.uid = c.uid; if (c.owner !== undefined) e.dataset.owner = c.owner; }
  return e;
}

function render() {
  if (!V) return;
  hideBar();
  const meI = V.me, op = 1 - meI, P = V.players;
  uidMap = new Map();
  const reg = c => { if (c && c.uid) uidMap.set(c.uid, c); };
  P.forEach((pl, i) => { if (Array.isArray(pl.hand)) for (const h of pl.hand) if (!h.loc) { h.loc = 'hand'; h.owner = i; } for (const b of pl.ban) if (!b.loc) { b.loc = 'ban'; b.owner = i; } });
  for (const pl of P) { [...pl.m, ...pl.s, pl.f, ...pl.gy, ...pl.ban, ...(Array.isArray(pl.hand) ? pl.hand : []), ...(Array.isArray(pl.extra) ? pl.extra : [])].forEach(reg); }
  V.emz.forEach(reg);
  if (V.prompt && V.prompt.cards) V.prompt.cards.forEach(c => { if (!uidMap.has(c.uid)) reg(c); });

  $('#myName').textContent = P[meI].name + (last.solo ? ' (tu ora)' : '');
  $('#oppName').textContent = P[op].name;
  $('#myLP').textContent = P[meI].lp; $('#oppLP').textContent = P[op].lp;
  $('.pl.me').classList.toggle('turn', V.tp === meI); $('.pl.opp').classList.toggle('turn', V.tp === op);
  $('#phases').innerHTML = PH.map(([k, l]) => `<span class="ph ${V.phase === k ? 'on' : ''}">${l}</span>`).join('');

  // azioni possibili per carta (prompt idle)
  const actsBy = new Map();
  const pr = V.prompt;
  if (pr && pr.type === 'idle') for (const o of pr.options) if (o.uid) { if (!actsBy.has(o.uid)) actsBy.set(o.uid, []); actsBy.get(o.uid).push(o); }

  // mano avversaria
  const oh = $('#oppHand'); oh.innerHTML = '';
  for (let i = 0; i < P[op].hand.length; i++) oh.append(cardEl(null));
  // mia mano
  const mh = $('#myHand'); mh.innerHTML = '';
  for (const c of P[meI].hand) {
    const e = cardEl(c); if (actsBy.has(c.uid)) e.classList.add('act');
    e.onclick = ev => { ev.stopPropagation(); selectCard(c, e, actsBy.get(c.uid)); };
    e.onmouseenter = () => showDetail(c); mh.append(e);
  }

  // campo
  const g = el('div', 'grid');
  const cell = (r, col, node) => { node.style.gridRow = r + 1; node.style.gridColumn = col + 1; g.append(node); };
  const zone = (c, cls, key, actOK = true) => {
    const z = el('div', 'zone ' + cls); z.dataset.zone = key;
    if (c) {
      const e = cardEl(c, { field: true });
      if (actsBy.has(c.uid)) e.classList.add('act');
      if (V.attack && V.attack.a === c.uid) e.classList.add('atkr');
      if (V.attack && V.attack.t === c.uid) e.classList.add('tgt');
      if (V.chain.some(l => l.targets.includes(c.uid))) e.classList.add('tgt');
      e.onclick = ev => { ev.stopPropagation(); if (zoneMode(z)) return; selectCard(c, e, actsBy.get(c.uid)); };
      if (c.code && (c.faceup || c.owner === V.me)) e.onmouseenter = () => showDetail(c);
      z.append(e);
    }
    z.onclick = () => zoneMode(z);
    return z;
  };
  const pile = (label, arr, count, title, faceArr, key) => {
    const z = el('div', 'zone pile'); z.append(el('span', 'lbl', label)); if (key) z.dataset.pile = key;
    const n = count !== undefined ? count : arr.length;
    if (n) {
      const top = faceArr && faceArr.length ? faceArr[faceArr.length - 1] : null;
      z.append(top && top.code ? cardEl(top) : cardEl(null));
      z.append(el('span', 'cnt', n));
    }
    if (arr && arr.length) z.onclick = () => openPile(title, arr);
    return z;
  };
  const fz = (pl, key) => zone(P[pl].f, 'fz', key);
  // riga 0: avversario Deck | S/T | Extra
  cell(0, 0, pile('Deck', null, P[op].deck, 'Deck avversario', null, op + 'deck'));
  for (let j = 0; j < 5; j++) cell(0, 5 - j, zone(P[op].s[j], 'oppz', op + 's' + j));
  cell(0, 6, pile('Extra', null, typeof P[op].extra === 'number' ? P[op].extra : P[op].extra.length, 'Extra', null, op + 'extra'));
  // riga 1: avversario Cimitero | mostri | Terreno
  cell(1, 0, pile('Cimitero', P[op].gy, undefined, 'Cimitero di ' + P[op].name, P[op].gy, op + 'gy'));
  for (let j = 0; j < 5; j++) cell(1, 5 - j, zone(P[op].m[j], 'oppz mz', op + 'm' + j));
  cell(1, 6, fz(op, op + 'f'));
  // riga 2: bandite avv | EMZ | mie bandite
  cell(2, 0, pile('Bandite', P[op].ban, undefined, 'Carte bandite di ' + P[op].name, P[op].ban.filter(c => !c.fd), op + 'ban'));
  for (const k of [0, 1]) { const gcol = k ? 3 : 1; const dcol = meI === 0 ? gcol : 4 - gcol; cell(2, dcol + 1, zone(V.emz[k], 'emz', 'emz' + k)); }
  cell(2, 6, pile('Bandite', P[meI].ban, undefined, 'Le tue carte bandite', P[meI].ban.filter(c => !c.fd), meI + 'ban'));
  // riga 3: mio Terreno | mostri | Cimitero
  cell(3, 0, fz(meI, meI + 'f'));
  for (let j = 0; j < 5; j++) cell(3, j + 1, zone(P[meI].m[j], 'mz', meI + 'm' + j));
  cell(3, 6, pile('Cimitero', P[meI].gy, undefined, 'Il tuo Cimitero', P[meI].gy, meI + 'gy'));
  // riga 4: mio Extra | S/T | Deck
  const ex = P[meI].extra;
  const exz = pile('Extra', ex, ex.length, 'Il tuo Extra Deck', [], meI + 'extra');
  if (ex.some(c => actsBy.has(c.uid))) exz.querySelector('.card')?.classList.add('act');
  exz.onclick = () => openPile('Il tuo Extra Deck', ex, actsBy);
  cell(4, 0, exz);
  for (let j = 0; j < 5; j++) cell(4, j + 1, zone(P[meI].s[j], '', meI + 's' + j));
  const dkz = pile('Deck', null, P[meI].deck, 'Deck', null, meI + 'deck'); dkz.classList.add('mydeck');
  dkz.onclick = ev => { ev.stopPropagation(); deckMenu(dkz); };
  cell(4, 6, dkz);
  // pile con azioni (Cimitero, bandite)
  const gyz = g.querySelectorAll('.zone.pile');
  if (P[meI].gy.some(c => actsBy.has(c.uid))) { const z = [...gyz].find(z => z.style.gridRow === '4' && z.style.gridColumn === '7'); if (z) { z.querySelector('.card')?.classList.add('act'); z.onclick = () => openPile('Il tuo Cimitero', P[meI].gy, actsBy); } }
  if (P[meI].ban.some(c => actsBy.has(c.uid))) { const z = [...gyz].find(z => z.style.gridRow === '3' && z.style.gridColumn === '7'); if (z) { z.querySelector('.card')?.classList.add('act'); z.onclick = () => openPile('Le tue carte bandite', P[meI].ban, actsBy); } }
  if (pr && pr.type === 'zone') for (const o of pr.zones) { const z = g.querySelector(`[data-zone="${zkey(o)}"]`); if (z) z.classList.add('pick'); }
  $('#board').innerHTML = ''; $('#board').append(g);
  window.__V = V;

  // catena
  const cb = $('#chainBox'); cb.innerHTML = '';
  cb.classList.toggle('hidden', !V.chain.length);
  V.chain.forEach((l, i) => {
    const d = el('div', 'link' + (l.p !== meI ? ' opp' : ''));
    d.append(el('span', 'n', i + 1)); d.append(cardEl({ code: l.code, faceup: true }));
    d.append(el('span', '', esc(short(CARDS[l.code].name)) + (l.label && l.label !== 'Attivazione' ? '<br><span class="small">' + esc(l.label) + '</span>' : '')));
    cb.append(d);
  });

  // barra in basso
  const st = $('#status'), pb = $('#phaseBtns'); pb.innerHTML = '';
  const sc = $('#score');
  if (last.format === 'bo3') { sc.classList.remove('hidden'); sc.textContent = 'Match ' + last.score[meI] + '–' + last.score[op]; } else sc.classList.add('hidden');
  if (RP) {
    st.innerHTML = V.ended ? `<b>Vince ${esc(P[V.winner].name)}</b> · ${esc(V.winReason || '')}` : (V.waitingFor !== null && V.waitingFor !== undefined ? `Sceglie <b>${esc(P[V.waitingFor].name)}</b>` : '');
  } else if (V.ended) {
    const won = V.winner === meI;
    const matchOver = last.status === 'ended';
    const mw = last.score[0] > last.score[1] ? 0 : 1;
    let head = won && !last.solo ? 'Hai vinto il duello!' : 'Vince ' + esc(P[V.winner].name);
    if (last.format === 'bo3') head = matchOver ? (mw === meI && !last.solo ? 'Hai vinto il match ' : 'Match a ' + esc(last.players[mw]) + ' ') + last.score[mw] + '–' + last.score[1 - mw] + '!' : head + ' · ' + last.score[meI] + '–' + last.score[op];
    st.innerHTML = `<b>${head}</b> · ${esc(V.winReason || '')}`;
    const rd = last.ready && last.ready.length ? ' (' + last.ready.length + '/2)' : '';
    const rb = el('button', 'btn gold', (matchOver ? 'Rivincita' : 'Duello successivo') + rd); rb.onclick = () => sendMsg({ t: matchOver ? 'rematch' : 'next' }); pb.append(rb);
    const lb = el('button', 'btn ghost', 'Esci'); lb.onclick = leaveGame; pb.append(lb);
    if (last.status === 'ended' || last.status === 'between') { const rp = el('button', 'btn ghost', 'Replay'); rp.onclick = () => { location.hash = '#/replay'; sendMsg({ t: 'leave' }); }; if (last.status === 'ended') pb.append(rp); }
  } else if (!pr) {
    st.innerHTML = V.waitingFor !== null ? `In attesa di <b>${esc(P[V.waitingFor].name)}</b>…` : '';
  } else if (pr.type === 'idle') {
    st.innerHTML = `<b>${esc(pr.title || '')}</b> · tocca una carta illuminata`;
    for (const o of pr.options.filter(o => o.k === 'phase')) { const b = el('button', 'btn' + (o.label === 'Fine turno' ? '' : ' gold'), esc(o.label)); b.onclick = () => answer(o.id); pb.append(b); }
    const noCard = pr.options.filter(o => !o.uid && o.k !== 'phase');
    for (const o of noCard) { const b = el('button', 'btn', esc(o.label)); b.onclick = () => answer(o.id); pb.append(b); }
  } else if (pr.type === 'zone') {
    st.innerHTML = `<b>${esc(pr.title)}</b> · tocca una zona verde`;
  } else {
    st.innerHTML = `<b>Tocca a te scegliere</b>`;
  }
  renderPrompt();
  renderLog();
  try { runFx(); } catch (e) { console.warn(e); }
  // carte rivelate dall'avversario
  if (V.reveal && V.reveal.n !== lastRevealN) {
    lastRevealN = V.reveal.n;
    const r = $('#reveal'); r.innerHTML = `<div>${esc(P[V.reveal.p].name)}: ${esc(V.reveal.why || 'carte rivelate')}</div>`;
    const cs = el('div', 'cards'); for (const code of V.reveal.codes) cs.append(cardEl({ code, faceup: true })); r.append(cs);
    r.classList.remove('hidden'); clearTimeout(r._t); r._t = setTimeout(() => r.classList.add('hidden'), 2600);
  } else if (V.reveal) lastRevealN = V.reveal.n;
}
// toccando il proprio Deck: menu con la resa (come in Master Duel)
function deckMenu(anchor) {
  if (RP) return;
  play('cardpick');
  const bar = $('#actbar'); bar.innerHTML = '';
  const info = el('div', 'ab-note', 'Deck: ' + V.players[V.me].deck + ' carte');
  bar.append(info);
  if (!V.ended) {
    const b = el('button', 'ab ab-sur', '<span class="ic">⚑</span><span class="cap">Arrenditi</span>');
    b.onclick = e => { e.stopPropagation(); hideBar(); surrender(); };
    bar.append(b);
  }
  placeBar(bar, anchor);
}
function surrender() { if (!V || V.ended) return; if (window.confirm(last && last.format === 'bo3' ? 'Vuoi arrenderti? Perdi questo duello del match.' : 'Vuoi davvero arrenderti?')) sendMsg({ t: 'surrender' }); }

// modalità scelta zona
function zoneMode(z) {
  const pr = V && V.prompt; if (!pr || pr.type !== 'zone') return false;
  const id = z.dataset.zone; const opt = pr.zones.find(o => zkey(o) === id);
  if (opt) { answer(opt.id); return true; }
  return false;
}
function zkey(o) { return o.loc === 'emz' ? 'emz' + o.seq : o.p + 'm' + o.seq; }

// ---------------- pannelli ----------------
function detailHTML(code) {
  const d = CARDS[code];
  let meta = '';
  if (d.kind === 'monster') {
    const sub = (d.sub || []).filter(s => s !== 'Effetto');
    const isL = sub.includes('Link'), isX = sub.includes('Xyz');
    meta = `${d.attr || ''} · ${d.race || ''}${sub.length ? ' / ' + sub.join(' / ') : ''} · ${isL ? 'LINK-' + d.level : (isX ? 'Rango ' : 'Livello ') + d.level}<br>ATK ${d.atk}${isL ? '' : ' / DEF ' + d.def}`;
  } else meta = (d.kind === 'spell' ? 'Magia ' : 'Trappola ') + (d.prop || '');
  return `<div class="detail"><img src="${cardImg(code, true)}" alt=""><div class="txt"><h4>${esc(d.name)}</h4><div class="meta">${meta}</div>${d.text.map(t => '<p>' + esc(t) + '</p>').join('')}</div></div>`;
}
function openCard(c, acts) {
  const p = $('#sheetPanel'); p.innerHTML = '';
  if (!c.code) { p.innerHTML = '<p>Carta coperta.</p>'; }
  else {
    p.innerHTML = detailHTML(c.code);
    if (c.atk !== undefined && c.faceup) p.querySelector('.meta').innerHTML += `<br>Ora: ATK ${c.atk}${c.def !== null && c.def !== undefined ? ' / DEF ' + c.def : ''}${c.neg ? ' · effetti annullati' : ''}${c.stolen ? ' · controllato dall\'avversario del proprietario' : ''}`;
    if (c.ov && c.ov.length) p.querySelector('.txt').innerHTML += '<p class="small">Materiali: ' + c.ov.map(k => esc(short(CARDS[k].name))).join(', ') + '</p>';
    if (c.asSpell) p.querySelector('.txt').innerHTML += '<p class="small">Usata come Magia Continua.</p>';
  }
  if (acts && acts.length) {
    const a = el('div', 'acts');
    for (const o of acts) { const b = el('button', 'btn gold', esc(o.label)); b.onclick = () => { $('#sheet').classList.add('hidden'); answer(o.id); }; a.append(b); }
    p.append(a);
  }
  const row = el('div', 'row'); const x = el('button', 'btn ghost', 'Chiudi'); x.onclick = () => $('#sheet').classList.add('hidden'); row.append(x); p.append(row);
  $('#sheet').classList.remove('hidden');
}
function openPile(title, arr, actsBy) {
  const p = $('#sheetPanel'); p.innerHTML = `<h3>${esc(title)} (${arr.length})</h3>`;
  const grid = el('div', 'pick-grid');
  for (const c of arr) {
    const d = el('div', 'pc'); const ce = cardEl(c.fd && !c.code ? null : c);
    if (actsBy && actsBy.has(c.uid)) ce.classList.add('act');
    d.append(ce); d.append(el('span', '', c.code ? esc(short(CARDS[c.code].name)) : 'coperta'));
    d.onclick = () => { if (!c.code) return; const acts = actsBy && actsBy.get(c.uid); if (acts && acts.length) { $('#sheet').classList.add('hidden'); selectCard(c, null, acts); } else openCard(c); };
    grid.append(d);
  }
  p.append(grid);
  const row = el('div', 'row'); const x = el('button', 'btn ghost', 'Chiudi'); x.onclick = () => $('#sheet').classList.add('hidden'); row.append(x); p.append(row);
  $('#sheet').classList.remove('hidden');
}
function closePrompt() { $('#prompt').classList.add('hidden'); $('#promptPeek').classList.add('hidden'); $('#sheet').classList.add('hidden'); }
function peekBtn(row) { const b = el('button', 'btn ghost', 'Guarda il campo'); b.onclick = () => { peek = true; $('#prompt').classList.add('hidden'); $('#promptPeek').classList.remove('hidden'); }; row.prepend(b); }
function renderPrompt() {
  const pr = V && V.prompt;
  const box = $('#prompt'), p = $('#promptPanel');
  $('#promptPeek').classList.add('hidden');
  if (!pr || pr.type === 'idle' || pr.type === 'zone' || V.ended) { box.classList.add('hidden'); return; }
  if (peek) { box.classList.add('hidden'); $('#promptPeek').classList.remove('hidden'); return; }
  p.innerHTML = '';
  const soloTag = last.solo ? `<div class="small">Sceglie: <b>${esc(V.players[V.me].name)}</b></div>` : '';
  if (pr.type === 'chain' || pr.type === 'trigger') {
    p.innerHTML = soloTag + `<h3>${esc(pr.title)}</h3>`;
    const list = el('div', 'opts');
    for (const o of pr.options) {
      const c = o.uid ? (pr.cards || []).find(x => x.uid === o.uid) || uidMap.get(o.uid) : null;
      const b = el('button', 'opt'); if (c) b.append(cardEl(c));
      b.append(el('div', '', `<div>${esc(o.label)}</div>${c ? '<div class="info">' + locName(c) + '</div>' : ''}`));
      b.onclick = () => answer(o.id); list.append(b);
    }
    p.append(list);
    const row = el('div', 'row');
    if (pr.pass) { const b = el('button', 'btn', esc(pr.pass)); b.onclick = () => answer(-1); row.append(b); }
    peekBtn(row); p.append(row);
  } else if (pr.type === 'option') {
    p.innerHTML = soloTag + `<h3>${esc(pr.title)}</h3>`;
    if (pr.cards && pr.cards.length) { const g = el('div', 'pick-grid'); for (const c of pr.cards) { const d = el('div', 'pc'); d.append(cardEl(c)); d.onclick = () => openCard(c); g.append(d); } p.append(g); }
    const list = el('div', 'opts');
    for (const o of pr.options) { const b = el('button', 'btn' + (o.id === 0 ? ' gold' : ''), esc(o.label)); b.onclick = () => answer(o.id); list.append(b); }
    p.append(list);
    const row = el('div', 'row'); peekBtn(row); p.append(row);
  } else if (pr.type === 'select') {
    const sel = new Set();
    p.innerHTML = soloTag + `<h3>${esc(pr.title)}</h3><div class="small">${pr.min === pr.max ? 'Scegli ' + pr.min : 'Scegli da ' + pr.min + ' a ' + pr.max} ${pr.max === 1 ? 'carta' : 'carte'}</div>`;
    const g = el('div', 'pick-grid');
    const row = el('div', 'row');
    const ok = el('button', 'btn gold', 'Conferma');
    const upd = () => { ok.disabled = sel.size < pr.min || sel.size > pr.max; };
    for (const c of pr.cards) {
      const d = el('div', 'pc'); d.append(cardEl(c));
      d.append(el('span', '', esc(short(CARDS[c.code].name)) + '<br>' + locName(c)));
      const z = el('span', 'zoom', 'ⓘ dettagli'); z.onclick = ev => { ev.stopPropagation(); openCard(c); }; d.append(z);
      d.onclick = () => {
        if (sel.has(c.uid)) sel.delete(c.uid);
        else { if (pr.max === 1) { sel.clear(); g.querySelectorAll('.pc').forEach(x => x.classList.remove('sel')); } if (sel.size < pr.max) sel.add(c.uid); }
        d.classList.toggle('sel', sel.has(c.uid)); upd();
        if (pr.max === 1 && pr.min === 1 && sel.size === 1 && !pr.cancel) answer([...sel]);
      };
      g.append(d);
    }
    p.append(g);
    if (pr.cancel) { const b = el('button', 'btn', 'Conferma la scelta fatta'); b.onclick = () => answer(null); row.append(b); }
    ok.onclick = () => answer([...sel]); upd(); row.append(ok);
    peekBtn(row); p.append(row);
  }
  box.classList.remove('hidden');
}
function locName(c) {
  const own = c.owner === V.me ? '' : ' (avversario)';
  return ({ deck: 'Deck', hand: 'Mano', gy: 'Cimitero', ban: 'Bandita', extra: 'Extra Deck', m: 'Terreno', emz: 'Zona Extra', s: 'Magie/Trappole', f: 'Zona Terreno', ov: 'Materiale' }[c.loc] || '') + own;
}
function renderLog() {
  if ($('#logPanel').classList.contains('hidden') || !V) return;
  const L = $('#logList'); L.innerHTML = '';
  for (const t of V.log) { const d = el('div', t.startsWith('—') ? 'tl' : t.startsWith('[') ? 'ph' : '', esc(t)); L.append(d); }
  L.scrollTop = L.scrollHeight;
}
function setStatus(s) { $('#status').textContent = s; }

// ---------------- azioni sulla carta (stile Master Duel) ----------------
const KIND = { ns: ['⚔', 'Evoca'], set: ['▣', 'Posiziona'], ss: ['✦', 'Speciale'], xs: ['✦', 'Evoca'], setst: ['▣', 'Posiziona'], act: ['⚡', 'Attiva'], flip: ['⟳', 'Scopri'], pos: ['⇄', 'Posizione'], atk: ['⚔', 'Attacca'] };
const shortEff = l => { const i = l.lastIndexOf(' ('); let t = i > 0 ? l.slice(0, i) : l; return t.length > 26 ? t.slice(0, 25) + '…' : t; };
let selEl = null;
function selectCard(c, anchor, acts) {
  play('cardpick');
  showDetail(c, true);
  const bar = $('#actbar'); bar.innerHTML = '';
  const list = acts || [];
  const nAct = list.filter(o => o.k === 'act').length;
  for (const o of list) {
    const [ic, nm] = KIND[o.k] || ['•', o.label];
    let cap = nm;
    if (o.k === 'xs') cap = o.label.replace('Evoca ', '');
    if (o.k === 'act' && (nAct > 1 || !o.label.startsWith('Attiva '))) cap = shortEff(o.label);
    if (o.k === 'ns' && /tribut/.test(o.label)) cap = 'Evoca (tributi)';
    const b = el('button', 'ab ab-' + o.k, `<span class="ic">${ic}</span><span class="cap">${esc(cap)}</span>`);
    b.title = o.label;
    b.onclick = e => { e.stopPropagation(); play('button'); hideBar(); answer(o.id); };
    bar.append(b);
  }
  const ib = el('button', 'ab ab-info', '<span class="ic">i</span><span class="cap">Dettagli</span>');
  ib.onclick = e => { e.stopPropagation(); hideBar(); openCard(c); };
  bar.append(ib);
  placeBar(bar, anchor);
}
function placeBar(bar, anchor) {
  bar.classList.remove('hidden');
  if (selEl) selEl.classList.remove('selected');
  selEl = anchor; if (anchor) anchor.classList.add('selected');
  const bw = bar.offsetWidth, bh = bar.offsetHeight;
  let x = innerWidth / 2 - bw / 2, y = innerHeight - bh - 90;
  if (anchor) {
    const r = anchor.getBoundingClientRect();
    x = r.left + r.width / 2 - bw / 2; y = r.top - bh - 10;
    if (y < 60) y = r.bottom + 10;
  }
  bar.style.left = Math.max(6, Math.min(innerWidth - bw - 6, x)) + 'px';
  bar.style.top = Math.max(6, Math.min(innerHeight - bh - 6, y)) + 'px';
  bar.classList.remove('pop'); void bar.offsetWidth; bar.classList.add('pop');
}
function hideBar() { $('#actbar').classList.add('hidden'); if (selEl) { selEl.classList.remove('selected'); selEl = null; } }
document.addEventListener('click', e => { if (!e.target.closest('#actbar') && !e.target.closest('.card') && !e.target.closest('.mydeck')) hideBar(); });
function showDetail(c, force) {
  const d = $('#detail');
  if (!c || !c.code) return;
  if (getComputedStyle(d).getPropertyValue('--wide').trim() !== '1' && !force) return;
  d.innerHTML = detailHTML(c.code).replace('class="detail"', 'class="detail col"');
  if (c.atk !== undefined && c.faceup) d.querySelector('.meta').innerHTML += `<br><b>Ora: ATK ${c.atk}${c.def !== null && c.def !== undefined ? ' / DEF ' + c.def : ''}</b>${c.neg ? ' · effetti annullati' : ''}`;
  d.classList.remove('hidden');
}

// ---------------- animazioni ----------------
let prevLogCount = null, prevPromptKey = '', endPlayed = false;
let fxRoom = null, prevField = new Map(), prevLP = null, prevChain = 0, prevPhaseKey = '', prevAtk = '', coinShown = false, prevHand = new Set();
function resetFx() { prevLogCount = null; prevPromptKey = ''; endPlayed = false; prevField = new Map(); prevLP = null; prevChain = 0; prevPhaseKey = ''; prevAtk = ''; coinShown = false; prevHand = new Set(); }
function fxEl(cls, html, x, y) { const e = el('div', 'fx ' + cls, html); if (x !== undefined) { e.style.left = x + 'px'; e.style.top = y + 'px'; } $('#fx').append(e); setTimeout(() => e.remove(), 2200); return e; }
// suoni presi dal video di Master Duel: per ogni riga nuova del registro, il primo suono che corrisponde
const ATTR_KEY = { LUCE: 'luce', 'OSCURITÀ': 'oscurita', ACQUA: 'acqua', FUOCO: 'fuoco', TERRA: 'terra', VENTO: 'vento' };
const BY_NAME = new Map(Object.values(CARDS).map(d => [d.name, d]));
const nameIn = l => { const m = l.match(/«([^»]+)»/); return m ? BY_NAME.get(m[1]) : null; };
function attackSound(l, direct) {
  const c = V.attack ? uidMap.get(V.attack.a) : null;
  const d = (c && c.code && CARDS[c.code]) || nameIn(l.split(' attacca ')[0]);
  const atk = c && typeof c.atk === 'number' ? c.atk : d ? d.atk : 0;
  const big = atk >= 2500;
  if (direct) return big ? 'bigdirectattack' : 'directattack';
  return (big ? 'bigattack_' : 'attack_') + ((d && ATTR_KEY[d.attr]) || 'luce');
}
const SOUND_RULES = [
  [/Lancio della moneta/, 'coinflip'], [/sceglie di iniziare/, 'duelstart'], [/^— Turno/, 'nextturn'],
  [/^\[Battle/, 'battlephase'], [/^\[/, 'phase'],
  [/evoca tramite Xyz/, 'xyzsummon'], [/evoca tramite Fusione/, 'fusionsummon'], [/evoca tramite Synchro/, 'synchrosummon'], [/evoca tramite Link/, 'linksummon'],
  [/evoca normalmente/, (l, st) => { const d = nameIn(l.split('evoca normalmente')[1]); return st.trib ? ((d && d.level >= 7) ? 'bigtribute' : 'tribute') : 'summon'; }],
  [/offre come tributo/, (l, st) => { st.trib = true; return null; }],
  [/evoca per scoperta/, 'summon'], [/evoca specialmente/, 'specialsummon'],
  [/posiziona un mostro coperto/, 'set'], [/posiziona una carta coperta|piazza .* scoperta|diventa una Magia/, 'setst'],
  [/ attiva l'effetto di /, 'effect'], [/ attiva /, 'activate'], [/^Bersagli:/, 'target'],
  [/attacca direttamente/, l => attackSound(l, true)], [/ attacca /, l => attackSound(l, false)],
  [/^Distrutte: /, (l, st) => (l.match(/«/g) || []).length >= 3 ? 'fieldwipe' : st.battle ? 'destroyedbattle' : 'destroyed'],
  [/^Calcolo danni/, (l, st) => { st.battle = true; return null; }],
  [/^Bandite|torna nell'Extra Deck|torna sotto il controllo|prende il controllo|ritorna sul Terreno/, 'banished'],
  [/subisce|perde \d+ LP/, 'damage'], [/guadagna \d+ LP/, 'gainlp'],
  [/guadagna \d+ ATK|Segnalino/, 'atkup'], [/perde \d+ ATK/, 'atkdown'],
  [/aggiunge .* alla mano/, 'search'], [/pesca|^Peschi/, 'draw'],
  [/Rimescolate|rimescol/, 'shuffle'], [/rivela/, 'target'], [/Il mostro coperto è|cambia posizione/, 'summondef'],
  [/scarta /, 'discard'], [/Al Cimitero:|Staccato il materiale/, 'carddrop'],
];
function newLogLines() {
  const total = V.logCount;
  if (prevLogCount === null) { prevLogCount = total; return []; }
  const n = Math.min(V.log.length, Math.max(0, total - prevLogCount)); prevLogCount = total;
  return n ? V.log.slice(-n) : [];
}
function soundsFromLog(lines) {
  const out = [], st = {};
  for (const l of lines) for (const [re, s] of SOUND_RULES) if (re.test(l)) {
    const r = typeof s === 'function' ? s(l, st) : s;
    if (r === null) break;
    if (!out.includes(r)) out.push(r);
    break;
  }
  // le evocazioni dall'Extra Deck hanno già il loro suono lungo: niente "evocazione speciale" in più
  if (out.some(x => /xyz|fusion|synchro|link/.test(x))) { const i = out.indexOf('specialsummon'); if (i >= 0) out.splice(i, 1); }
  out.slice(0, 4).forEach((x, i) => play(x, i * 0.14));
}
function runFx() {
  const first = prevLP === null;
  const lines = newLogLines();
  soundsFromLog(lines);
  const pk2 = V.prompt ? V.actions + ':' + V.prompt.type : '';
  if (pk2 && pk2 !== prevPromptKey && V.prompt.type !== 'idle' && V.prompt.type !== 'zone') play('question', 0.2);
  prevPromptKey = pk2;
  if (V.ended && !endPlayed) { endPlayed = true; play(V.winner === V.me || (last && last.solo) ? 'duelwin' : 'duellose', 0.3); }
  // carte sul campo: entrate, spostamenti, uscite
  const now = new Map();
  for (const e of document.querySelectorAll('#board .zone .card[data-uid]')) {
    const uid = +e.dataset.uid, r = e.getBoundingClientRect(), z = e.parentElement.dataset.zone || '';
    now.set(uid, { r, z, img: e.style.backgroundImage, back: e.classList.contains('back'), el: e });
  }
  if (!first) {
    // cosa dice il registro di questo aggiornamento
    const names = re => { const out = new Set(); for (const l of lines) if (re.test(l)) for (const m of l.matchAll(/«([^»]+)»/g)) out.add(m[1]); return out; };
    const destroyed = names(/^Distrutte: /);
    const extraKind = new Map();
    for (const l of lines) { const m = l.match(/evoca tramite (Xyz|Fusione|Synchro|Link) «([^»]+)»/); if (m) extraKind.set(m[2], { Xyz: 'xyz', Fusione: 'fusion', Synchro: 'synchro', Link: 'link' }[m[1]]); }
    const normal = names(/evoca normalmente|evoca per scoperta/);
    const activated = names(/ attiva «/);
    let cutins = 0, battle = lines.some(l => l.startsWith('Calcolo danni'));
    for (const [uid, n] of now) {
      const p = prevField.get(uid);
      const c = uidMap.get(uid), nm = c && c.code ? CARDS[c.code].name : null;
      if (!p) {
        if (nm && extraKind.has(nm) && cutins < 2) { extraCutIn(extraKind.get(nm), cardImg(c.code, true), n.el); cutins++; }
        else if (c && (c.loc === 's' || c.loc === 'f')) { if (nm && activated.has(nm)) activateFx(n.el); else summonFx(n.el, 'set'); }
        else if (n.back) summonFx(n.el, 'set');
        else summonFx(n.el, nm && normal.has(nm) ? 'normal' : 'special');
      }
      else if (p.z !== n.z) n.el.animate([{ transform: `translate(${p.r.left - n.r.left}px, ${p.r.top - n.r.top}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
      else if (p.back && !n.back) { if (nm && activated.has(nm)) activateFx(n.el); else n.el.classList.add('anim-flip'); }
    }
    // carte che lasciano il campo: dove sono andate?
    const pileRect = key => { const z = document.querySelector(`[data-pile="${key}"]`); return z ? z.getBoundingClientRect() : null; };
    const handRect = o => (o === V.me ? $('#myHand') : $('#oppHand')).getBoundingClientRect();
    let anyDestroy = false;
    for (const [uid, p] of prevField) {
      if (now.has(uid)) continue;
      const c = uidMap.get(uid), o = c ? c.owner : p.owner;
      const nm = c && c.code ? CARDS[c.code].name : null;
      const loc = c ? c.loc : null;
      if (loc === 'gy') {
        if (nm && destroyed.has(nm)) { destroyFx(p.r, p.img, p.back, pileRect(o + 'gy')); anyDestroy = true; }
        else toGraveFx(p.r, p.img, p.back, pileRect(o + 'gy'));
      } else if (loc === 'ban') banishFx(p.r, p.img, p.back, pileRect(o + 'ban'));
      else if (loc === 'hand') flyFx(p.r, p.img, p.back, handRect(o));
      else if (loc === 'extra' || loc === 'deck') flyFx(p.r, p.img, p.back, pileRect(o + loc));
      else if (loc === 'ov') flyFx(p.r, p.img, p.back, null);
      else if (destroyed.size && nm === null && !p.back) { destroyFx(p.r, p.img, p.back, null); anyDestroy = true; }
      else flyFx(p.r, p.img, p.back, o !== undefined ? pileRect(o + 'deck') : null);
    }
    if (anyDestroy && battle) screenShake(true);
    // carte nuove in mano
    for (const e of document.querySelectorAll('#myHand .card[data-uid]')) if (!prevHand.has(+e.dataset.uid)) e.classList.add('anim-draw');
  }
  prevField = new Map([...now].map(([k, v]) => [k, { r: v.r, z: v.z, img: v.img, back: v.back, owner: v.el.dataset.owner !== undefined ? +v.el.dataset.owner : undefined }]));
  prevHand = new Set([...document.querySelectorAll('#myHand .card[data-uid]')].map(e => +e.dataset.uid));
  // punti vita
  const lp = [V.players[0].lp, V.players[1].lp];
  if (!first) for (const p of [0, 1]) if (lp[p] !== prevLP[p]) {
    const box = p === V.me ? $('#myLP') : $('#oppLP'); const r = box.getBoundingClientRect(); const diff = lp[p] - prevLP[p];
    const f = fxEl('dmg ' + (diff < 0 ? 'neg' : 'pos'), (diff > 0 ? '+' : '') + diff, r.left + r.width / 2, r.bottom + 4);
    countLP(box, prevLP[p], lp[p]);
    if (diff < 0 && p === V.me) { const fl = fxEl('hurt', ''); void fl; }
    if (diff < 0) box.parentElement.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 300 });
    void f;
  }
  prevLP = lp;
  // nuova attivazione in catena: la carta compare grande al centro
  if (V.chain.length > prevChain && !first) {
    const l = V.chain[V.chain.length - 1];
    const pop = fxEl('chainpop' + (l.p !== V.me ? ' opp' : ''), `<div class="card" style="background-image:url(${cardImg(l.code, true)})"></div><div class="cn">Catena ${V.chain.length}</div>`);
    void pop;
    const src = document.querySelector(`#board .card[data-uid="${l.uid}"]`); if (src) src.classList.add('anim-activate');
  }
  prevChain = V.chain.length;
  // fase e turno
  const pk = V.turn + ':' + V.phase;
  if (pk !== prevPhaseKey && V.turn > 0) {
    const turnChanged = prevPhaseKey.split(':')[0] !== String(V.turn);
    const names = { draw: 'Draw Phase', standby: 'Standby Phase', main1: 'Main Phase 1', battle: 'Battle Phase', main2: 'Main Phase 2', end: 'End Phase' };
    if (turnChanged) fxEl('banner turn' + (V.tp === V.me ? '' : ' opp'), V.tp === V.me ? 'Il tuo turno' : 'Turno di ' + esc(V.players[V.tp].name));
    else if (['battle', 'main2', 'end'].includes(V.phase)) fxEl('banner', names[V.phase]);
  }
  prevPhaseKey = pk;
  // attacco
  const ak = V.attack ? V.attack.a + '>' + V.attack.t : '';
  if (ak && ak !== prevAtk && !first) {
    const a = document.querySelector(`#board .card[data-uid="${V.attack.a}"]`);
    const t = V.attack.t ? document.querySelector(`#board .card[data-uid="${V.attack.t}"]`) : (V.tp === V.me ? $('#oppLP') : $('#myLP'));
    if (a && t) {
      const ra = a.getBoundingClientRect(), rt = t.getBoundingClientRect();
      const dx = (rt.left + rt.width / 2) - (ra.left + ra.width / 2), dy = (rt.top + rt.height / 2) - (ra.top + ra.height / 2);
      a.animate([{ transform: 'none' }, { transform: `translate(${dx * .1}px, ${dy * .1}px) scale(1.25)`, offset: .3 }, { transform: `translate(${dx * .75}px, ${dy * .75}px) scale(1.15)`, offset: .6 }, { transform: 'none' }], { duration: 750, easing: 'ease-in-out' });
      setTimeout(() => { const r = t.getBoundingClientRect(); fxEl('slash', '', r.left + r.width / 2, r.top + r.height / 2); }, 430);
    }
  }
  prevAtk = ak;
  // lancio della moneta
  if (V.coin && !coinShown && V.turn === 0) {
    coinShown = true;
    const w = V.players[V.coin.winner].name;
    fxEl('coin', `<div class="disc"><span>TT!</span></div><div class="res">${esc(V.coin.face.toUpperCase())}! Vince ${esc(w)}</div>`);
  } else if (V.turn > 0) coinShown = true;
}
function countLP(box, from, to) {
  const t0 = performance.now(), dur = 700;
  const step = t => { const k = Math.min(1, (t - t0) / dur); box.textContent = Math.round(from + (to - from) * k); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}


// ---------------- visore dei replay ----------------
async function openReplay(id) {
  stopReplay(); stopFrames();
  $('#replayBar').classList.remove('hidden'); document.body.classList.add('replay');
  $('#waitRoom').classList.add('hidden'); $('#prompt').classList.add('hidden');
  setStatus('Carico il replay…');
  let rec;
  try { rec = (await api('/api/replays/' + id)).replay; }
  catch (e) { toast(e.message); location.hash = '#/replay'; return; }
  const mine = rec.players.findIndex(p => S.me && p.id === S.me.id);
  RP = { rec, seat: mine >= 0 ? mine : 0, seq: [], i: 0, playing: false, speed: 1, t: null };
  fxRoom = 'rp:' + id; resetFx();
  buildSeq();
  last = { t: 'state', solo: false, format: rec.format, score: rec.score || [0, 0], status: 'replay', players: rec.players.map(p => p.name), ready: [], n: 0 };
  showStep(0, true);
  rpPlay(true);
}
function buildSeq() {
  const r = RP.rec, seat = RP.seat, seq = [];
  const snap = (d, frame) => { const v = d.view(seat); v.prompt = null; seq.push({ v, frame }); };
  replayDuel({ seed: r.seed, names: r.players.map(p => p.name), decks: r.decks, chooser: r.chooser, actions: r.actions }, (d, i) => {
    if (i === -1) d.onFrame = () => snap(d, true);
    snap(d, false);
  });
  RP.seq = seq;
}
function showStep(i, jump) {
  if (!RP) return;
  RP.i = Math.max(0, Math.min(RP.seq.length - 1, i));
  if (jump) resetFx();
  V = RP.seq[RP.i].v;
  render();
  const n = RP.seq.slice(0, RP.i + 1).filter(x => !x.frame).length - 1;
  const tot = RP.seq.filter(x => !x.frame).length - 1;
  $('#rpPos').textContent = 'Turno ' + V.turn + ' · ' + Math.max(0, n) + '/' + tot;
}
function rpPlay(on) {
  RP.playing = on; $('#rpPlay').textContent = on ? '❚❚' : '▶';
  clearTimeout(RP.t);
  if (!on) return;
  const tick = () => {
    if (!RP || !RP.playing) return;
    if (RP.i >= RP.seq.length - 1) { rpPlay(false); return; }
    showStep(RP.i + 1);
    const nx = RP.seq[RP.i + 1];
    RP.t = setTimeout(tick, (nx && nx.frame ? FRAME_MS : 1100) / RP.speed);
  };
  RP.t = setTimeout(tick, 900 / RP.speed);
}
function stopReplay() { if (RP) clearTimeout(RP.t); $('#replayBar').classList.add('hidden'); document.body.classList.remove('replay'); }
const prevAction = i => { i--; while (i > 0 && RP.seq[i].frame) i--; return Math.max(0, i); };
const nextAction = i => { i++; while (i < RP.seq.length - 1 && RP.seq[i].frame) i++; return Math.min(RP.seq.length - 1, i); };
$('#rpPlay').onclick = () => { if (RP) { if (RP.i >= RP.seq.length - 1) showStep(0, true); rpPlay(!RP.playing); } };
$('#rpStart').onclick = () => { if (RP) { rpPlay(false); showStep(0, true); } };
$('#rpBack').onclick = () => { if (RP) { rpPlay(false); showStep(prevAction(RP.i), true); } };
$('#rpFwd').onclick = () => { if (RP) { rpPlay(false); showStep(nextAction(RP.i)); } };
$('#rpSpeed').onclick = () => { if (!RP) return; RP.speed = RP.speed >= 4 ? 1 : RP.speed * 2; $('#rpSpeed').textContent = RP.speed + 'x'; };
$('#rpSide').onclick = () => {
  if (!RP) return;
  const n = RP.seq.slice(0, RP.i + 1).filter(x => !x.frame).length;
  RP.seat = 1 - RP.seat; buildSeq();
  let c = 0, j = 0; for (; j < RP.seq.length; j++) { if (!RP.seq[j].frame) c++; if (c === n) break; }
  showStep(j, true);
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
route();
