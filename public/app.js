import { CARDS } from './carddata.mjs';
import { play, toggleMute, isMuted } from './sound.js';
import { $, el, esc, short, cardImg, S, api, toast } from './util.js';
import { showHome, showRooms, showDecks, showBuilder, selectedDeck, loadDecks, betChallenge, checkBets } from './menus.js';
import { guardaMazzo, showReplays, shareReplay } from './replays.js';
import { replayDuel } from './shared/room.mjs';
import * as MD from './overin.js';
import * as SC from './scene.js';
import * as EV from './evoca.js';
import * as AT from './attacco.js';
import { LocalGame } from './tutorial/runner.mjs';
import { showProfile, setAvatar, avatarOf, forgetProfiles } from './profile.js';
import { renderCampo, clearCampo } from './campo3d.js';
import { avvia, layout, posto, piazza, project, cam } from './campo.js';
import * as M from './moti.js';
import * as X from './vfx.js';
import * as PT from './portale.js';
import * as A from './apertura.js';
import * as FI from './finale.js';
import { premio, chiudiPremio } from './premio.js';
import { XP_BEER } from './shared/level.mjs';
import { W, loadWallet, syncWallet, claimLessons, lessonsDone, markDone, resetWallet, applyRar } from './rarity.js';
import { LESSON_BEERS, WIN_BEERS, MIN_MINUTES, AFK_MINUTES, CLAIM_MINUTES, rarByUid } from './shared/rarity.mjs';
import { menuClassifica, showRanked, waSfida, rankLine, vanto } from './classifica.js';
import { showShop } from './shop.js';
import { LESSONS, LEVELS, lessonById, nextLesson } from './tutorial/lessons.mjs';

const PH = [['draw', 'DP'], ['standby', 'SP'], ['main1', 'M1'], ['battle', 'BP'], ['main2', 'M2'], ['end', 'EP']];
let ws = null, wsCode = null, retry = 0, pingT = null;
let last = null;      // ultimo messaggio di stato
let V = null;         // vista attiva
let lastRevealN = 0, peek = false;
let uidMap = new Map();
let RP = null;        // replay in visione (null = duello dal vivo)
let TUT = null;       // lezione del tutorial in corso (partita locale contro il fantoccio)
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
    if (m.t === 'deleted') { wsCode = null; toast(m.msg || 'La stanza è stata chiusa'); goBack(); return; }
    if (m.t === 'error') { toast(m.msg); if (m.fatal) goBack(); return; }
    if (m.t === 'state') onState(m);
  };
  ws.onclose = ev => { clearInterval(pingT); if (ev.code === 4001) { toast('Sessione scaduta: rifai il login'); logout(); return; } if (wsCode === code && location.hash.startsWith('#/r/')) { setStatus('Connessione persa, mi ricollego…'); setTimeout(() => { if (wsCode === code) connect(code); }, Math.min(8000, 500 * 2 ** retry++)); } };
}
function sendMsg(o) { if (TUT) { tutSend(o); return; } if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); else toast('Non connesso'); }
function answer(a) { if (RP || !pronta()) return; closePrompt(); sendMsg({ t: 'answer', a, n: last ? last.n : undefined }); }
window.__answer = a => { if (!pronta()) return false; answer(a); return true; };

// ---------------- schermate ----------------
const SCREENS = ['login', 'home', 'duelmenu', 'ranked', 'rooms', 'decks', 'builder', 'replays', 'tutorial', 'shop', 'profilo', 'game'];
function show(id) { $('#logPanel').classList.add('hidden'); for (const s of SCREENS) $('#' + s).classList.toggle('hidden', s !== id); document.body.dataset.screen = id; if (id === 'game') avvia(); else { closePrompt(); $('#topMsg').classList.add('hidden'); $('#actbar').classList.add('hidden'); const ta = document.getElementById('tgtArrows'); if (ta) ta.querySelector('g').innerHTML = ''; } }
function logout() { fetch('/api/logout', { method: 'POST' }).catch(() => {}); resetWallet(); forgetProfiles(); S.token = null; S.me = null; localStorage.removeItem('tt_token'); localStorage.removeItem('tt_me'); closeWs(); route(); }
function closeWs() { clearCampo(); $('#betRoom').classList.add('hidden'); if (ws) { ws.onclose = null; ws.close(); ws = null; } wsCode = null; }
let backTo = '#/duel';
function route() {
  if (!S.token) { show('login'); return; }
  const h = location.hash || '#/';
  let m;
  entrata = null; if (!uscendo) { PT.ferma(); A.ferma(); FI.ferma(); }
  if (/^#\/(r|replay|tutorial)\/./.test(h)) chiudiPremio();
  if ((m = h.match(/^#\/tutorial\/([\w-]+)/))) { closeWs(); RP = null; stopReplay(); startTut(m[1]); return; }
  if (TUT) endTut();
  if ((m = h.match(/^#\/r\/([A-Z]{4})/i))) {
    RP = null; $('#replayBar').classList.add('hidden'); document.body.classList.remove('replay');
    show('game'); if (wsCode !== m[1].toUpperCase() || !ws || ws.readyState > 1) connect(m[1].toUpperCase());
    return;
  }
  closeWs();
  if ((m = h.match(/^#\/replay\/(\w+)/))) { openReplay(m[1]); return; }
  RP = null; stopReplay();
  if (h.startsWith('#/duel')) { backTo = '#/duel'; show('duelmenu'); checkBets(); menuClassifica(); }
  else if (h.startsWith('#/classificata') && S.me.ranked) { backTo = '#/classificata'; show('ranked'); showRanked(); }
  else if ((m = h.match(/^#\/stanze\/(single|bo3|birre)/))) { backTo = h; show('rooms'); showRooms(m[1]); }
  else if ((m = h.match(/^#\/mazzi\/([\w-]+)/))) { show('builder'); showBuilder(m[1]); }
  else if (h.startsWith('#/mazzi')) { show('decks'); showDecks(); }
  else if (h.startsWith('#/replay')) { backTo = '#/replay'; show('replays'); showReplays(); }
  else if (h.startsWith('#/profilo')) { show('profilo'); showProfile(h.split('/')[2]); }
  else if (h.startsWith('#/shop')) { show('shop'); showShop(); }
  else if (h.startsWith('#/tutorial')) { show('tutorial'); showTutMap(); }
  else { show('home'); showHome(); checkBets(); menuClassifica(); chiSono(); }
  premio();
}
// nome, permessi e funzioni del server aggiornati (e login da rifare se l'account non c'è più)
function chiSono() { api('/api/me').then(m => { if (!S.me || S.me.id !== m.id) return; S.me = { id: m.id, name: m.name, admin: !!m.admin, ranked: !!m.ranked }; localStorage.setItem('tt_me', JSON.stringify(S.me)); if (document.body.dataset.screen === 'home') { showHome(); menuClassifica(); } }).catch(() => {}); }
function goBack() { location.hash = backTo || '#/duel'; }
window.addEventListener('hashchange', route);

$('#loginForm').onsubmit = async e => {
  e.preventDefault(); $('#loginErr').textContent = '';
  try {
    const r = await api('/api/login', { user: $('#lu').value, pass: $('#lp').value });
    S.token = r.token; S.me = { id: r.id, name: r.name, admin: !!r.admin, ranked: !!r.ranked };
    localStorage.setItem('tt_token', S.token); localStorage.setItem('tt_me', JSON.stringify(S.me));
    route();
  } catch (err) { $('#loginErr').textContent = err.message; }
};
$('#logout').onclick = () => { if (window.confirm('Vuoi uscire dall\'account?')) logout(); };
// ingranaggio: menu della partita (suoni, resa, uscita)
$('#backLobby').onclick = e => {
  e.stopPropagation(); play('button'); const m = $('#menuGioco'); m.classList.toggle('hidden');
  $('#mgSuoni').textContent = isMuted() ? 'Attiva i suoni' : 'Togli i suoni'; $('#mgResa').classList.toggle('hidden', !!(RP || TUT || !V || V.ended));
};
$('#mgSuoni').onclick = () => { sndToggle(); $('#menuGioco').classList.add('hidden'); };
$('#mgResa').onclick = () => { $('#menuGioco').classList.add('hidden'); surrender(); };
$('#mgEsci').onclick = () => { $('#menuGioco').classList.add('hidden'); leaveGame(); };
document.addEventListener('click', e => { if (!e.target.closest('#menuGioco')) $('#menuGioco').classList.add('hidden'); });
$('#undoBtn').onclick = () => undoAction();
$('#waitBack').onclick = () => { sendMsg({ t: 'leave' }); goBack(); };
$('#copyLink').onclick = async () => { const link = location.origin + '/#/r/' + wsCode; try { await navigator.clipboard.writeText(link); $('#copyMsg').textContent = 'Link copiato: ' + link; } catch { $('#copyMsg').textContent = link; } };
$('#logBtn').onclick = () => { $('#logPanel').classList.toggle('hidden'); renderLog(); };
const sndIcon = () => { const m = isMuted(); $('#sndBtn').classList.toggle('muto', m); $('#homeSnd span').textContent = m ? '🔇' : '🔊'; };
const sndToggle = () => { const m = toggleMute(); sndIcon(); if (!m) play('button'); };
$('#sndBtn').onclick = sndToggle; $('#homeSnd').onclick = sndToggle; sndIcon();
// grafica: piena, oppure leggera per i telefoni e i computer lenti (meno particelle, niente ombre in movimento)
const setGraf = on => { document.body.classList.toggle('leggera', !on); $('#home3d').lastChild.textContent = on ? 'Grafica piena' : 'Grafica leggera'; };
setGraf(localStorage.getItem('tt_graf') !== '0');
$('#home3d').onclick = () => { const on = document.body.classList.contains('leggera'); localStorage.setItem('tt_graf', on ? '1' : '0'); setGraf(on); play('button'); };
$('#logClose').onclick = () => $('#logPanel').classList.add('hidden');
// il registro si chiude anche toccando fuori
document.addEventListener('pointerdown', e => { if (!e.target.closest('#logPanel, #logBtn')) $('#logPanel').classList.add('hidden'); }, true);
$('#promptPeek').onclick = () => { peek = false; renderPrompt(); };
$('#sheet').onclick = e => { if (e.target.id === 'sheet') { $('#sheet').classList.add('hidden'); $('#sheetPanel').classList.remove('largo'); } };
// uscita dalla partita: a duello finito la stanza si chiude quando escono tutti
function leaveGame() {
  if (TUT) { esciDa(() => { location.hash = '#/tutorial'; }); return; }
  if (RP) { esciDa(() => { location.hash = '#/replay'; }); return; }
  const st = last && last.status;
  if (st === 'playing' || st === 'between') { if (!window.confirm('Torni al menu? La partita resta aperta e puoi rientrare quando vuoi.')) return; }
  else if (st) sendMsg({ t: 'leave' });
  esciDa(goBack);
}
// dal campo al menu: il cerchio si chiude, si cambia schermata mentre è coperto, il cerchio si riapre
let uscendo = false;
function esciDa(fn) { if (uscendo) return; uscendo = true; FI.chiudi(); PT.esci(fn).then(() => { uscendo = false; FI.ferma(); }); }

// ---------------- stato partita ----------------
async function onState(m) {
  // azione annullata (CANCEL): si torna indietro senza rifare banner DUEL/fase né animazioni
  if (last && m.n !== undefined && last.n !== undefined && m.n < last.n) { if ((m.undo || 0) !== (last.undo || 0)) quietSync = true; else resetFx(); }
  last = m; window.__last = m;
  const seated = m.seats && m.seats.length > 0;
  if (!seated) {
    if (m.bet) { if (m.status === 'waiting' && m.bet.foe.id === S.me.id) { if ($('#betRoom').classList.contains('hidden')) betChallenge(m, sendMsg); } else { toast('Questa sfida è riservata a ' + m.bet.foe.name); goBack(); } return; }
    if (m.status === 'waiting') { await loadDecks(); const d = selectedDeck(); sendMsg({ t: 'join', deck: { id: d.id, name: d.name, main: d.main, extra: d.extra, rar: d.rar } }); }
    else { toast('Questa stanza è già piena'); goBack(); }
    return;
  }
  $('#betRoom').classList.add('hidden'); m.at = Date.now();
  $('#waitRoom h2').textContent = m.bet ? `Hai sfidato ${m.bet.foe.name} per ${m.bet.beers} 🍺` : 'In attesa dell\'avversario…';
  $('#waitRoom').classList.toggle('hidden', m.status !== 'waiting');
  if (m.status === 'waiting') { $('#waitCode').textContent = m.code; $('#copyMsg').textContent = ''; $('#waLink').href = waSfida(m); $('#waLink').classList.toggle('hidden', !!m.bet); }
  if (m.status === 'new') { sendMsg({ t: 'start' }); return; }
  if (!m.views) return;
  if (m.code !== fxRoom) { fxRoom = m.code; resetFx(); rars = {}; chiudiDetail(); }
  Object.assign(rars, m.rar); warmOver(m.views);
  let k = 0;
  if (m.solo) { k = m.views.findIndex(v => v.prompt); if (k < 0) k = V ? V.me : 0; }
  const fr = m.frames && m.frames[m.solo ? (V ? V.me : k) : 0];
  const fin = m.views[k];
  peek = false;
  const viste = [...(fr || []).map(v => ({ v, frame: true })), { v: fin }];
  if (entrata) { viewQ.push(...viste); return; }
  if (!TUT && fin.turn === 0 && !fin.ended && (!V || V.ended || V.turn > 0)) { inizioDuello(fin); return; }
  if (!V) { stopFrames(); V = fin; render(); return; }
  enqueueViews(viste);
}
// un duello che comincia: portale di luce, tavolo vuoto, lancio della moneta; poi riprende la coda delle viste
let entrata = null; // passaggio al campo in corso
async function inizioDuello(v) {
  const io = entrata = {}; stopFrames(); const gen = pumpGen; SC.clearSkip(); pumping = true; attuale = false; document.body.classList.add('pumping'); if (!V) A.prepara(); // tavolo vuoto anche prima del portale
  await PT.entra({ pronto: immagini([v]), cambia: () => { resetFx(); A.prepara(); coinShown = true; V = v; render(); }, apri: A.zoom });
  if (entrata !== io) return; entrata = null; M.setPasso(1); SC.clearSkip(); await sleep(A.ZOOM - 480);
  if (gen !== pumpGen) return; if (moneta()) await sleep(2300);
  if (gen !== pumpGen) return; pumping = false; document.body.classList.remove('pumping'); if (viewQ.length) pump(); else renderPrompt();
}
// immagini e caratteri che servono appena si apre il campo (al massimo si aspettano 5 secondi)
const carica = src => new Promise(ok => { const i = new Image(); i.onload = i.onerror = () => ok(); i.src = src; });
async function immagini(L) {
  const C = new Set(); for (const v of L) for (const p of v.players) for (const c of Array.isArray(p.hand) ? p.hand : []) if (c && c.code) C.add(c.code);
  const ar = $('#sfondo .ar'), U = [...C].slice(0, 16).map(c => cardImg(c)); U.push('ui/retro-carta.webp'); if (ar) U.push(ar.style.backgroundImage.replace(/^url\(["']?|["']?\)$/g, ''));
  const f = ['TT Titoli', 'TT Punti', 'TT Numeri', 'TT Testo'].map(x => document.fonts.load(`700 20px '${x}'`)); await Promise.race([Promise.allSettled([...U.map(carica), ...f]), new Promise(ok => setTimeout(ok, 5000))]);
}
// coda delle viste: ogni aggiornamento passa dalle scene "prima" (evocazioni, catena che si risolve),
// poi si disegna il campo e partono le animazioni "dopo"; il prossimo aggiornamento aspetta che finiscano.
const FRAME_MS = 300;
let viewQ = [], pumping = false, pumpGen = 0, attuale = false; // attuale = sul campo c'è già l'ultima vista: mancano solo le animazioni
const sleep = ms => SC.wait(ms); // segue la velocità del replay e si salta toccando lo schermo
function framesBusy() { return pumping; }
const pronta = () => !pumping || (attuale && !viewQ.length); // si può già scegliere mentre l'ultima carta finisce di posarsi
function stopFrames() { viewQ = []; pumpGen++; pumping = false; document.body.classList.remove("pumping"); SC.skipAll(); }
function enqueueViews(list) { viewQ.push(...list); pump(); }
async function pump() {
  if (pumping) return;
  pumping = true; attuale = false; document.body.classList.add("pumping"); const gen = pumpGen;
  try {
    while (viewQ.length && gen === pumpGen) {
      const nx = viewQ.shift(); attuale = false; SC.clearSkip(); M.setPasso(RP ? RP.speed : 1);
      const lampo = RP && RP.speed > 2; // a 4x niente scene: si vede solo il campo che cambia
      if (!lampo) { try { await preFx(nx.v); } catch (e) { console.warn(e); } }
      if (gen !== pumpGen) return;
      V = nx.v; render(); attuale = true;
      const hold = lampo ? (nx.frame ? 500 : 0) : Math.max(lastHold || 0, nx.frame && !attesa ? FRAME_MS : 0);
      if (hold && (viewQ.length || !lampo)) await sleep(hold);
    }
  } finally { if (gen === pumpGen) { pumping = false; document.body.classList.remove("pumping"); if (V) renderPrompt(); } }
}
// scene da mostrare PRIMA che il campo cambi
const NAME2CODE = new Map(Object.values(CARDS).map(c => [c.name, c.num]));
let resolving = false, mostrati = new Set(), gialli = new Set(); // anelli già mostrati mentre si risolvono, e quelli col dischetto giallo
const anello = (l, i) => (i + 1) + ':' + l.uid, dischetto = n => el('div', 'cd' + (gialli.has(anello(V.chain[n - 1], n - 1)) ? ' giallo' : ''), n);
function logDiff(v) {
  if (prevLogCount === null) return [];
  const n = Math.min(v.log.length, Math.max(0, v.logCount - prevLogCount));
  return n ? v.log.slice(-n) : [];
}
// quale carta è il mostro appena arrivato sul campo (per mostrarne la rarità nella scena)
function newUid(nv, code, extra) {
  // la Fusione si vede prima che il mostro sia sul campo (manca ancora la zona): il server dice già quale copia è
  if (extra && nv.summing && nv.summing.code === code) return nv.summing.uid;
  const all = v => [...v.emz, ...v.players.flatMap(p => p.m)].filter(c => c && c.code === code), old = new Set(all(V).map(c => c.uid)), L = all(nv), c = L.find(x => !old.has(x.uid)) || L[0];
  return c ? c.uid : 0;
}
let rars = {}; // rarità delle carte viste finora: { uid: rarità }
SC.setRarOf(uid => rars[uid]);
const overUid = (uid, code) => MD.isOver(code, rars[uid]);
// le immagini delle overframe si preparano appena la carta è visibile, così la scena parte senza attese
function warmOver(o) { if (!o || typeof o !== 'object') return; if (o.code && o.uid && overUid(o.uid, o.code)) MD.preload(o.code, rars[o.uid]); for (const k in o) if (typeof o[k] === 'object') warmOver(o[k]); }
// quali copie sono i materiali della scena: le carte con quel nome che si sono mosse (dal Terreno, dalla mano, dal Cimitero o dal Deck)
function matUids(codes, nv) {
  const A = M.foto(V).at, B = M.foto(nv).at, used = new Set(), ord = { z: 0, ov: 1, hand: 2, gy: 3, ban: 4, extra: 5 }, L = [];
  for (const [uid, b] of B) { const a = A.get(uid); if (['gy', 'ban', 'ov'].includes(b.t) && (!a || a.k !== b.k || a.t !== b.t)) L.push({ uid, code: b.c.code, o: a ? ord[a.t] : 6 }); }
  for (const [uid, a] of A) if (!B.has(uid)) L.push({ uid, code: a.c.code, o: ord[a.t] + .5 });
  L.sort((x, y) => x.o - y.o); return codes.map(c => { const x = L.find(x => x.code === c && !used.has(x.uid)); if (x) used.add(x.uid); return x ? x.uid : 0; });
}
async function preFx(nv) {
  if (!V || !nv || prevLogCount === null || quietSync) return;
  const lines = logDiff(nv);
  // anelli della catena che si risolvono, appena cominciano (anche se poi c'è una scelta da fare): RESOLVE al primo di una catena vera, poi una carta alla volta
  const n0 = V.chain.length, iniziati = lines.map(l => l.match(/^Si risolve [^»]*»(?: \(anello (\d+)\))?\.$/)).filter(Boolean).map(m => +(m[1] || 1)), solo = n0 === 1 && !resolving ? V.chain[0] : null;
  for (let i = n0 - 1; i >= 0; i--) {
    if ((i < nv.chain.length && !iniziati.includes(i + 1)) || mostrati.has(anello(V.chain[i], i))) continue; mostrati.add(anello(V.chain[i], i));
    if (solo) { await sleep(200); continue; } // da solo l'anello diventa giallo più tardi, a effetto finito
    gialli.add(anello(V.chain[i], i)); M.risolto(V, V.chain[i]);
    if (!resolving) { resolving = true; await sleep(SC.resolveStart(V.chain.slice(0, i + 1)) - 150); } else await sleep(SC.resolveLink(V.chain[i], i + 1));
  }
  // evocazioni dall'Extra Deck: prima i materiali vanno al Cimitero; la scena parte quando il mostro è pronto a scendere sul Terreno
  // (la Fusione chiede posizione e zona dopo i materiali: fino ad allora resta in attesa)
  const E = []; if (attesa) { if (sulCampo(nv, attesa.uid) && !sulCampo(V, attesa.uid)) E.push(attesa); else if (!lines.length && !sulCampo(nv, attesa.uid)) E.push(attesa); else scene.delete(attesa.uid); attesa = null; }
  for (const l of lines) {
    const m = l.match(/evoca tramite (Xyz|Fusione|Synchro|Link) «([^»]+)» usando (.+)\.$/), code = m && NAME2CODE.get(m[2]); if (!code) continue;
    E.push({ kind: { Xyz: 'xyz', Fusione: 'fusion', Synchro: 'synchro', Link: 'link' }[m[1]], code, uid: newUid(nv, code, true), mats: [...m[3].matchAll(/«([^»]+)»/g)].map(x => NAME2CODE.get(x[1])).filter(Boolean) });
  }
  for (const e of E) {
    const { kind, code, uid, mats } = e, over = overUid(uid, code); scene.set(uid, kind); if (over) MD.preload(code, rars[uid]);
    if (!e.mu || !e.mu.some(Boolean)) {
      const mu = e.mu = matUids(mats, nv), su = u => [...V.emz, ...V.players.flatMap(p => p.m)].find(c => c && c.uid === u); e.liv = mats.map((c, i) => (su(mu[i]) || {}).level || (CARDS[c] || {}).level || 0);
      // i materiali diventano luce e cadono nel Cimitero; il suono va avanti fino all'atterraggio
      EV.scalda([...mats.slice(0, 5), code], [...mu.slice(0, 5), uid]);
      const dm = M.materiali(V, nv, mu.filter(Boolean), kind, M.fotoMani()); for (const u of mu) if (u) giaVia.add(u); if (dm) { play('tribute', 0, 0, .9); await sleep(dm); }
    }
    if (!sulCampo(nv, uid)) { attesa = e; continue; }
    if (solo) { gialli.add(anello(solo, 0)); M.risolto(V, solo); } if (SC.saltato()) continue;
    const { mu, liv } = e, it = mats.findIndex(c => ((CARDS[c] || {}).sub || []).includes('Tuner')), snd = play(kind + 'summon', 0, EXTRA_SND[kind][0], EXTRA_SND[kind][1] - EXTRA_SND[kind][0] - .15);
    await EV.evoca(kind, { mats, matUids: mu, code, uid, frecce: CARDS[code].arrows, livelli: [it < 0 ? '' : liv[it], liv.reduce((a, b, i) => i === it ? a : a + b, 0)], tun: mats.map((_, i) => i === it) }, over ? () => { if (snd) snd.stop(.2); return MD.taglio(code, rars[uid], kind, () => play('overcut')); } : null); if (snd && SC.saltato()) snd.stop();
  }
  // mostri grandi (Livello 7+) evocati normalmente o specialmente: la carta intera al centro, come nel gioco
  for (const l of lines) {
    const m = l.match(/(?:evoca normalmente|evoca specialmente) «([^»]+)»/);
    if (!m) continue;
    const code = NAME2CODE.get(m[1]), D = code && CARDS[code];
    const uid = code ? newUid(nv, code) : 0;
    if (!D || D.kind !== 'monster' || !((D.level || 0) >= 7 || overUid(uid, code)) || scene.has(uid)) continue;
    const tr = /normalmente/.test(l) && lines.find(x => /offre come tributo/.test(x)); scene.set(uid, 'normal');
    // i tributi lasciano il Terreno prima che il mostro si mostri
    if (tr) { const U = matUids([...tr.matchAll(/«([^»]+)»/g)].map(x => NAME2CODE.get(x[1])), nv).filter(Boolean), t = M.escono(V, nv, U); for (const u of U) giaVia.add(u); if (t) { play('carddrop'); await sleep(t - 120); } play('bigtribute'); tribSnd = true; }
    if (overUid(uid, code)) await MD.taglio(code, rars[uid], 'normal', () => play('overcut'), true); else await EV.mostra(code, uid);
  }
  // calcolo dei danni: qui la carta attacca davvero
  if (V.attack && !nv.attack && !lines.some(l => /attacco si interrompe/.test(l))) await attacca(V.attack, nv);
}
let giaVia = new Set(), attesa = null; // materiali già usciti di scena prima dell'evocazione; evocazione annunciata che aspetta la zona
const sulCampo = (v, uid) => [...v.emz, ...v.players.flatMap(p => p.m)].some(c => c && c.uid === uid);
let scene = new Map(), foto0 = null, lastHold = 0; // scene: uid -> tipo di scena appena vista, la carta arriva dal centro dello schermo
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.fx.scene, #evoca')) SC.skipAll(); }, true);

function cardEl(c, opts = {}) {
  const e = el('div', 'card');
  if (!c || !c.code || (!c.faceup && opts.field && c.owner !== V.me)) { e.classList.add('back'); }
  else {
    e.style.backgroundImage = `url(${cardImg(c.code)})`;
    if (opts.field && !c.faceup) e.classList.add('fdown-own');
  }
  if (c && opts.field && c.pos === 'def' && (c.loc === 'm' || c.loc === 'emz')) e.classList.add('def');
  if (c && opts.field && c.neg) e.classList.add('neg0');
  if (c && c.uid) { e.dataset.uid = c.uid; if (c.owner !== undefined) e.dataset.owner = c.owner; }
  if (c && c.code && rars[c.uid] && !e.classList.contains('back')) applyRar(e, c.code, rars[c.uid]);
  return e;
}

// valori sotto la carta e livello nell'angolo, come in Master Duel (op = lato avversario: sopra la carta)
const IC_TUNER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 21v-7M8.5 5v4a3.5 5 0 0 0 7 0V5"/><path d="M4.8 4.5a9 9 0 0 0 0 8M19.2 4.5a9 9 0 0 1 0 8" stroke-width="1.8"/></svg>';
function cardInfo(c, op) {
  if (!c || !c.code || !c.faceup) return null;
  const D = CARDS[c.code], mon = (c.loc === 'm' || c.loc === 'emz') && c.atk !== undefined, z = el('div', 'zi' + (op ? ' op' : '') + (c.pos === 'def' && mon ? ' df' : ''));
  if (mon) {
    const sub = D.sub || [], link = sub.includes('Link'), xyz = sub.includes('Xyz'), tun = sub.includes('Tuner'), cl = (v, b) => v > b ? 'up' : v < b ? 'down' : '', big = c.pos === 'def' && !link ? 'd' : 'a', lv = c.level !== undefined ? c.level : D.level;
    z.append(el('div', 'vl', `<span class="a ${cl(c.atk, D.atk || 0)} ${big === 'a' ? 'big' : ''}">${c.atk}</span>${link ? '' : `<span class="sl">/</span><span class="d ${cl(c.def, D.def || 0)} ${big === 'd' ? 'big' : ''}">${c.def}</span>`}`));
    const n = (c.ov || []).length, t = tun ? `<i class="tu">${IC_TUNER}</i>` : xyz && n ? `<i class="ma"></i><b>${n}</b>` : '';
    z.append(el('div', 'lv' + (t ? ' tn' : ''), t + `<i class="${link ? 'lk' : xyz ? 'rk' : ''}">${link ? '⬢' : '★'}</i><b>${lv}</b>`));
  } else if (c.ov && c.ov.length) z.append(el('div', 'lv', `<i class="ma"></i><b>${c.ov.length}</b>`));
  if (c.counters) z.append(el('div', 'sg', `<i></i><b>${c.counters}</b>`));
  if (c.neg) z.append(el('div', 'an', 'ANNULLATO'));
  return z.childNodes.length ? z : null;
}

M.usa(cardEl, cardInfo);
let mani0 = null;
function render() {
  if (!V) return;
  hideBar(); mani0 = M.fotoMani(); M.ferma(false);
  const meI = V.me, op = 1 - meI, P = V.players;
  uidMap = new Map();
  const reg = c => { if (c && c.uid) uidMap.set(c.uid, c); };
  P.forEach((pl, i) => { if (Array.isArray(pl.hand)) for (const h of pl.hand) if (!h.loc) { h.loc = 'hand'; h.owner = i; } for (const b of pl.ban) if (!b.loc) { b.loc = 'ban'; b.owner = i; } });
  for (const pl of P) { [...pl.m, ...pl.s, pl.f, ...pl.gy, ...pl.ban, ...(Array.isArray(pl.hand) ? pl.hand : []), ...(Array.isArray(pl.extra) ? pl.extra : [])].forEach(reg); }
  V.emz.forEach(reg);
  if (V.prompt && V.prompt.cards) V.prompt.cards.forEach(c => { if (!uidMap.has(c.uid)) reg(c); });

  $('#myName').textContent = P[meI].name + (last.solo ? ' (tu ora)' : '');
  $('#oppName').textContent = P[op].name;
  for (const p of [meI, op]) { const b = $(p === meI ? '#myLP' : '#oppLP'); if (prevLP === null || prevLP[p] === P[p].lp) AT.scriviLP(b, p, P[p].lp); b.closest('.pl').classList.toggle('basso', P[p].lp > 0 && P[p].lp <= 1000 && !V.ended); }
  $('#myNmx').textContent = $('#myName').textContent; $('#oppNmx').textContent = P[op].name;
  const drawAv = () => { const ids = !TUT && last && last.ids || []; setAvatar($('#myAv'), P[meI].name, avatarOf(ids[meI], drawAv)); setAvatar($('#oppAv'), P[op].name, avatarOf(ids[op], drawAv)); }; drawAv();
  $('.pl.me').classList.toggle('turn', V.tp === meI); $('.pl.opp').classList.toggle('turn', V.tp === op);
  $('#phases').innerHTML = PH.map(([k, l]) => `<span class="ph ${V.phase === k ? 'on' : ''}">${l}</span>`).join('');

  // azioni possibili per carta (prompt idle)
  const actsBy = new Map();
  const pr = V.prompt;
  if (pr && pr.type === 'idle') for (const o of pr.options) if (o.uid) { if (!actsBy.has(o.uid)) actsBy.set(o.uid, []); actsBy.get(o.uid).push(o); }

  // mano avversaria
  const oh = $('#oppHand'); oh.innerHTML = '';
  for (let i = 0; i < P[op].hand.length; i++) { const e = cardEl(null); e.style.setProperty('--i', i); oh.append(e); }
  oh.style.setProperty('--g0', P[op].hand.length - 1);
  // mia mano
  const mh = $('#myHand'); mh.innerHTML = ''; mh.style.setProperty('--g0', P[meI].hand.length - 1); let hi = 0;
  for (const c of P[meI].hand) {
    const e = cardEl(c); e.style.setProperty('--i', hi++); if (actsBy.has(c.uid)) e.classList.add('act');
    e.onclick = ev => { ev.stopPropagation(); selectCard(c, e, actsBy.get(c.uid)); };
    mh.append(e);
  }

  // campo: ogni zona va al suo posto sul piano inclinato (campo.js)
  const g = el('div', 'piano');
  const put = z => { g.append(piazza(z, posto(z.dataset.zone || z.dataset.pile, meI))); return z; };
  const zone = (c, cls, key) => {
    const z = el('div', 'zone ' + cls); z.dataset.zone = key;
    if (c) {
      const e = cardEl(c, { field: true }), suo = key.startsWith(op) || (c.loc === 'emz' && c.ctrl === op);
      if (suo) e.classList.add('vs'); // come con le carte vere: girata verso chi la controlla
      if (actsBy.has(c.uid)) e.classList.add('act');
      if (V.attack && V.attack.a === c.uid) e.classList.add('atkr');
      const ln = V.chain.map((l, i) => l.uid === c.uid ? i + 1 : 0).filter(Boolean), tl = V.chain.some(l => l.targets.includes(c.uid));
      if (tl || (V.attack && V.attack.t === c.uid)) e.classList.add('tgt');
      e.onclick = ev => { ev.stopPropagation(); if (zoneMode(z)) return; selectCard(c, e, actsBy.get(c.uid)); };
      z.append(e); const inf = cardInfo(c, suo); if (inf) z.append(inf);
      if (ln.length) z.append(dischetto(ln[ln.length - 1]));
    }
    z.onclick = () => zoneMode(z);
    return put(z);
  };
  // Cimitero e carte bandite: un buco che si accende quando dentro c'è qualcosa
  const buco = (arr, title, key) => {
    const z = el('div', 'zone pile ' + key.slice(1) + (arr.length ? ' pieno' : '')); z.dataset.pile = key; z.title = title; z.append(el('div', 'buco', '<i></i><i></i>'));
    const mine = key.startsWith(meI), can = mine && arr.some(c => actsBy.has(c.uid)); if (can) z.classList.add('act');
    if (arr.length) { z.append(el('span', 'cnt', arr.length)); z.onclick = () => openPile(title, arr, can ? actsBy : undefined); }
    const ln = V.chain.map((l, i) => arr.some(c => c.uid === l.uid) ? i + 1 : 0).filter(Boolean); if (ln.length) z.append(dischetto(ln[ln.length - 1]));
    return put(z);
  };
  // Deck ed Extra Deck: una scatola di carte alta quanto il numero di carte
  const maz = (n, title, key) => {
    const z = el('div', 'zone pile maz'); z.dataset.pile = key; z.title = title + ': ' + n;
    if (n) { const m = el('div', 'mazzo' + (key.startsWith(op) ? ' vs' : ''), '<i class="su"></i><i class="giu"></i><i class="sx"></i><i class="dx"></i><i class="top"></i>'); m.style.setProperty('--n', Math.max(3, n)); z.append(m); }
    z.append(el('span', 'cnt', n)); return put(z);
  };
  for (const p of [op, meI]) {
    for (let j = 0; j < 5; j++) { zone(P[p].m[j], p === op ? 'oppz mz' : 'mz', p + 'm' + j); zone(P[p].s[j], p === op ? 'oppz' : '', p + 's' + j); }
    zone(P[p].f, 'fz', p + 'f');
    buco(P[p].gy, p === op ? 'Cimitero di ' + P[op].name : 'Il tuo Cimitero', p + 'gy'); buco(P[p].ban, p === op ? 'Carte bandite di ' + P[op].name : 'Le tue carte bandite', p + 'ban');
  }
  for (const k of [0, 1]) zone(V.emz[k], 'emz', 'emz' + k);
  maz(P[op].deck, 'Deck avversario', op + 'deck'); maz(typeof P[op].extra === 'number' ? P[op].extra : P[op].extra.length, 'Extra Deck avversario', op + 'extra');
  const ex = P[meI].extra, exz = maz(ex.length, 'Il tuo Extra Deck', meI + 'extra'); if (ex.some(c => actsBy.has(c.uid))) exz.classList.add('act');
  exz.onclick = ev => { ev.stopPropagation(); extraMenu(exz, ex, actsBy); };
  const dkz = maz(P[meI].deck, 'Il tuo Deck', meI + 'deck'); dkz.classList.add('mydeck');
  dkz.onclick = ev => { ev.stopPropagation(); deckMenu(dkz); };
  if (pr && pr.type === 'zone') for (const o of pr.zones) { const z = g.querySelector(`[data-zone="${zkey(o)}"]`); if (z) z.classList.add('pick'); }
  for (const x of [...$('#board').children]) if (!x.matches('.campo3d, .crepate, .cornici')) x.remove();
  $('#board').append(g); renderCampo(V, $('#board'));
  window.__V = V;

  // catena
  const cb = $('#chainBox'); cb.innerHTML = '';
  cb.classList.toggle('hidden', !V.chain.length);
  V.chain.forEach((l, i) => {
    const d = el('div', 'link' + (l.p !== meI ? ' opp' : ''));
    d.append(el('span', 'n', i + 1)); d.append(cardEl({ code: l.code, faceup: true }));
    const tn = l.targets.map(u => uidMap.get(u)).filter(c => c && c.code).map(c => esc(short(CARDS[c.code].name)));
    d.append(el('span', '', esc(short(CARDS[l.code].name)) + (l.label && l.label !== 'Attivazione' ? '<br><span class="small">' + esc(l.label) + '</span>' : '') + (l.targets.length ? '<br><span class="tgtline">🎯 ' + (tn.length ? tn.join(', ') : l.targets.length + ' bersagli') + '</span>' : '')));
    cb.append(d);
  });
  requestAnimationFrame(drawTargetArrows);

  // barra in basso
  const st = $('#status'), pb = $('#phaseBtns'); pb.innerHTML = '';
  st.parentElement.classList.toggle('ended', !!V.ended && !!TUT);
  const sc = $('#score');
  if (last.format === 'bo3') { sc.classList.remove('hidden'); sc.textContent = 'Match ' + last.score[meI] + '–' + last.score[op]; } else sc.classList.add('hidden');
  if (V.ended && !TUT) { st.innerHTML = ''; FI.mostra(datiFine()); FI.riprendi(V); }
  else if (RP) st.innerHTML = V.waitingFor !== null && V.waitingFor !== undefined ? `Sceglie <b>${esc(P[V.waitingFor].name)}</b>` : '';
  else if (V.ended) st.innerHTML = `<b>${V.winner === meI ? 'Hai vinto!' : 'Vince ' + esc(P[V.winner].name)}</b> · ${esc(V.winReason || '')}`;
  else if (!pr) {
    st.innerHTML = TUT ? '' : V.waitingFor !== null ? `In attesa di <b>${esc(P[V.waitingFor].name)}</b>…` : '';
    if ((last.bet || last.ranked) && V.waitingFor !== null) claimButton(pb);
  } else if (pr.type === 'idle') {
    st.innerHTML = `<b>${esc(pr.title || '')}</b> · tocca una carta illuminata`;
    const noCard = pr.options.filter(o => !o.uid && o.k !== 'phase');
    for (const o of noCard) { const b = el('button', 'btn', esc(o.label)); b.onclick = () => answer(o.id); pb.append(b); }
  } else if (pr.type === 'zone') {
    st.innerHTML = `<b>${esc(pr.title)}</b> · tocca una zona verde`;
  } else {
    st.innerHTML = `<b>Tocca a te scegliere</b>`;
  }
  placeDetail();
  renderPhaseDisc(pr);
  $('#undoBtn').classList.toggle('hidden', !(V.cancelable && !RP && !V.ended));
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
  if (TUT) tutRender();
}
// fine del duello: chi ha vinto e perché, premi del match e tasti (li mostra finale.js)
function datiFine() {
  const P = V.players, meI = V.me, op = 1 - meI, w = V.winner, chi = `<b>${esc(P[1 - w].name)}</b>`, r = V.winReason || '', ids = last.ids || [], over = last.status === 'ended', bo3 = last.format === 'bo3';
  const motivo = /LP a zero/.test(r) ? `I Life Points di ${chi} sono a zero!` : /Deck finito/.test(r) ? `${chi} non può più pescare: Deck finito!` : /arreso/.test(r) ? `${chi} si arrende` : /non ha più giocato/.test(r) ? `${chi} non ha più giocato` : esc(r);
  const D = { gioc: [meI, op].map(p => ({ nome: P[p].name, id: ids[p] })), vince: w === meI ? 0 : 1, motivo, nota: '', tasti: [] }, N = [];
  if (RP) { const R = RP.rec; [meI, op].forEach((p, i) => { if (R.decks && R.decks[p]) D.gioc[i].mazzo = () => guardaMazzo(P[p].name, R.decks[p], (R.rar || [])[p], R.players[p].deck); }); D.tasti = [{ t: 'OK', f: leaveGame }]; D.rivedi = () => { showStep(0, true); rpPlay(true); }; return D; }
  const mw = last.score[0] > last.score[1] ? 0 : 1, mio = mw === meI, vera = over && !last.solo;
  if (bo3) N.push(over ? `Match a <b>${esc(last.players[mw])}</b> ${last.score[mw]}–${last.score[1 - mw]}` : `Match ${last.score[meI]}–${last.score[op]}`);
  if (last.bet && over) N.push(mio ? `Piatto: +${2 * last.bet.beers} 🍺` : `Posta persa: −${last.bet.beers} 🍺`);
  if (over && last.rank) N.push(rankLine(last.rank));
  if (vera && mio) { if (last.paid) N.push(`+${WIN_BEERS} 🍺 +${WIN_BEERS * XP_BEER} EXP`); else if (!last.bet) N.push(`Niente 🍺: meno di ${MIN_MINUTES} minuti`); }
  if (vera && !last.seen) { last.seen = true; const k = last.code + last.n; if (paidSeen !== k) { paidSeen = k; setTimeout(loadWallet, 1800); } } // birre ed esperienza aggiornate
  D.nota = N.join(' · '); const rd = last.ready && last.ready.length ? ` (${last.ready.length}/2)` : '';
  D.tasti = [{ t: 'Esci', f: leaveGame }, last.bet ? { t: 'Nuova sfida', f: () => { sendMsg({ t: 'leave' }); esciDa(() => { location.hash = '#/stanze/birre'; }); } } : { t: (over ? 'Rivincita' : 'Duello successivo') + rd, f: () => sendMsg({ t: over ? 'rematch' : 'next' }) }];
  if (over && last.rank && last.rank.delta > 0) D.tasti.splice(1, 0, { t: 'Vantati', f: () => window.open(vanto(last.rank, P[op].name), '_blank', 'noopener') });
  if (over) D.tasti.splice(1, 0, { t: 'Replay', f: () => { sendMsg({ t: 'leave' }); esciDa(() => { location.hash = '#/replay'; }); } });
  return D;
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
// Birre Match e Classificata: se l'avversario sparisce, dopo un po' compare il pulsante per prendersi la vittoria
let claimT = null, paidSeen = '';
function claimButton(box) {
  clearTimeout(claimT);
  const m = last, min = m.bet ? AFK_MINUTES : CLAIM_MINUTES, left = (m.bet ? AFK_MINUTES * 60000 - m.bet.idle : m.claimIn) - (Date.now() - m.at);
  const add = () => { if (last !== m || !box.isConnected || box.querySelector('.claim')) return; const b = el('button', 'btn gold claim', m.bet ? 'Reclama il piatto' : 'È sparito: prendi la vittoria'); b.onclick = () => { if (window.confirm(`L'avversario non gioca da più di ${min} minuti. Vuoi chiudere la partita e prendere ${m.bet ? 'il piatto' : 'la vittoria'}?`)) sendMsg({ t: 'claim' }); }; box.append(b); };
  if (left <= 0) add(); else claimT = setTimeout(add, left + 1000);
}
function surrender() { if (!V || V.ended) return; if (window.confirm(last && last.bet ? `Vuoi arrenderti? Perdi la posta di ${last.bet.beers} 🍺.` : last && last.format === 'bo3' ? 'Vuoi arrenderti? Perdi questo duello del match.' : 'Vuoi davvero arrenderti?')) sendMsg({ t: 'surrender' }); }

// modalità scelta zona
function zoneMode(z) {
  const pr = V && V.prompt; if (!pr || pr.type !== 'zone') return false;
  const id = z.dataset.zone; const opt = pr.zones.find(o => zkey(o) === id);
  if (opt) { answer(opt.id); return true; }
  return false;
}
function zkey(o) { return o.loc === 'emz' ? 'emz' + o.seq : o.p + (o.loc === 's' ? 's' : 'm') + o.seq; }

// ---------------- pannelli ----------------
// pannello dettagli come in Master Duel: nome con attributo, carta piccola con statistiche, barra del tipo, testo
const ATTR_COL = { LUCE: '#f3d35a', 'OSCURITÀ': '#8a4fd0', ACQUA: '#3fa0ff', FUOCO: '#ff5a3a', TERRA: '#a8783a', VENTO: '#4fd07a', DIVINO: '#e0c060' };
function detailHTML(code) {
  const d = CARDS[code];
  let stats = '', type = '', kindCls = d.kind;
  if (d.kind === 'monster') {
    const sub = d.sub || [];
    const isL = sub.includes('Link'), isX = sub.includes('Xyz');
    kindCls = isL ? 'link' : isX ? 'xyz' : sub.includes('Fusione') ? 'fusion' : sub.includes('Synchro') ? 'synchro' : sub.includes('Effetto') ? 'effect' : 'normal';
    stats = `<div class="st"><i>${isL ? '⬢' : isX ? '✪' : '★'}</i>${isL ? 'LINK-' + d.level : d.level}</div><div class="st"><i>⚔</i>${d.atk}</div>${isL ? '' : `<div class="st"><i>⛉</i>${d.def}</div>`}`;
    type = `[${esc(d.race || '')}${sub.length ? '/' + sub.map(esc).join('/') : ''}]`;
  } else {
    stats = `<div class="st sp">${d.kind === 'spell' ? 'Magia' : 'Trappola'}<br><small>${esc(d.prop || 'normale')}</small></div>`;
    type = `[${d.kind === 'spell' ? 'Magia' : 'Trappola'}]`;
  }
  const at = d.attr ? `<span class="attr" style="background:${ATTR_COL[d.attr] || '#888'}">${esc(d.attr[0])}</span>` : `<span class="attr" style="background:${d.kind === 'spell' ? '#1fa58a' : '#c0407a'}">${d.kind === 'spell' ? 'M' : 'T'}</span>`;
  return `<div class="detail md k-${kindCls}"><div class="dh"><b>${esc(d.name)}</b>${at}</div><div class="dtop"><img src="${cardImg(code, true)}" alt=""><div class="dstats">${stats}</div></div><div class="dtype">${type}</div><div class="txt"><div class="meta"></div>${d.text.map(t => '<p>' + esc(t) + '</p>').join('')}</div></div>`;
}
function openCard(c, acts) {
  showDetail(c, true);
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
function openPile(title, arr, actsBy, onlyActs) {
  if (TUT) { if (/Extra Deck/.test(title)) tutUi('extra'); if (/tuo Cimitero/.test(title)) tutUi('gy'); }
  // menu di una pila (Extra Deck, Cimitero...): ogni carta ha i suoi pulsanti (Evoca/Attiva + Dettagli) e il menu resta aperto
  const list = onlyActs ? arr.filter(c => actsBy && actsBy.has(c.uid)) : arr;
  const p = $('#sheetPanel'); p.innerHTML = `<h3>${esc(title)} (${list.length})</h3>`;
  const wrap = el('div', 'pilewrap'), grid = el('div', 'pick-grid pilegrid'), det = el('div', 'piledet');
  det.innerHTML = '<p class="small">Tocca una carta o "Dettagli" per leggerla qui.</p>';
  let selD = null;
  const showIn = (c, d) => {
    if (selD) selD.classList.remove('sel'); selD = d; d.classList.add('sel');
    det.innerHTML = detailHTML(c.code); showDetail(c, false);
    if (c.atk !== undefined && c.faceup && c.loc !== 'extra') det.querySelector('.meta').innerHTML += `<br>Ora: ATK ${c.atk}`;
    det.scrollTop = 0; if (getComputedStyle(det).position !== 'static' || innerWidth < 760) det.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  for (const c of list) {
    const d = el('div', 'pc ' + (isMine(c) ? 'own' : 'foe')); const ce = cardEl(c.fd && !c.code ? null : c);
    const acts = (actsBy && actsBy.get(c.uid)) || [];
    if (acts.length) ce.classList.add('act');
    const lc = el('span', 'loc', LOC_IC[c.loc] || '•'); lc.title = locName(c); d.append(lc);
    d.append(ce); d.append(el('span', '', c.code ? esc(short(CARDS[c.code].name)) : 'coperta'));
    if (c.code) {
      const br = el('div', 'pbtns');
      for (const o of acts) {
        const cap = o.k === 'xs' ? o.label.replace('Evoca tramite ', '').replace('Evoca ', '') : o.k === 'act' ? 'Attiva' : (KIND[o.k] || ['', o.label])[1];
        const b = el('button', 'btn gold mini', esc(o.k === 'xs' ? 'Evoca ' + cap : cap)); b.title = o.label;
        b.onclick = e => { e.stopPropagation(); play('button'); $('#sheet').classList.add('hidden'); answer(o.id); };
        br.append(b);
      }
      const ib = el('button', 'btn ghost mini', 'Dettagli'); ib.onclick = e => { e.stopPropagation(); play('cardpick'); showIn(c, d); }; br.append(ib);
      d.append(br);
      d.onclick = () => { play('cardpick'); showIn(c, d); };
    }
    grid.append(d);
  }
  wrap.append(grid, det); p.append(wrap);
  const row = el('div', 'row'); const x = el('button', 'btn ghost', 'Chiudi'); x.onclick = () => $('#sheet').classList.add('hidden'); row.append(x); p.append(row);
  $('#sheet').classList.remove('hidden');
}
// Extra Deck: due pulsanti come in Master Duel, "Evoca" (solo i mostri che puoi evocare ora) e "Guarda" (tutto l'Extra Deck)
function extraMenu(anchor, ex, actsBy) {
  play('cardpick');
  const can = ex.filter(c => actsBy.has(c.uid));
  const bar = $('#actbar'); bar.innerHTML = '';
  if (can.length) {
    const b = el('button', 'ab ab-xs', `<span class="ic">✦</span><span class="cap">Evoca (${can.length})</span>`);
    b.onclick = e => { e.stopPropagation(); play('button'); hideBar(); openPile('Evoca dall\'Extra Deck', ex, actsBy, true); };
    bar.append(b);
  }
  const g = el('button', 'ab ab-info', '<span class="ic">👁</span><span class="cap">Guarda</span>');
  g.onclick = e => { e.stopPropagation(); play('button'); hideBar(); openPile('Il tuo Extra Deck', ex, actsBy); };
  bar.append(g);
  placeBar(bar, anchor);
}
// frecce dei bersagli: dalla carta che ha attivato l'effetto a ogni suo bersaglio (finché la catena non si risolve)
function drawTargetArrows() {
  let svg = document.getElementById('tgtArrows');
  if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'tgtArrows'; svg.innerHTML = '<defs><marker id="tgtHead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#ff4a5e"/></marker><marker id="tgtHeadB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#4aa8ff"/></marker></defs><g></g>'; document.body.append(svg); }
  const g = svg.querySelector('g'); g.innerHTML = '';
  if (!V || !V.chain || !V.chain.length || $('#game').classList.contains('hidden')) return;
  const ctr = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  V.chain.forEach((l, i) => {
    if (!l.targets.length) return;
    const src = document.querySelector(`#board .card[data-uid="${l.uid}"]`) || document.querySelectorAll('#chainBox .link')[i];
    if (!src || !src.getClientRects().length) return; // anello nascosto perché la catena è lunghissima
    const [x1, y1] = ctr(src); const mine = l.p === V.me;
    for (const t of l.targets) {
      const te = document.querySelector(`#board .card[data-uid="${t}"]`); if (!te || te === src) continue;
      const [x2, y2] = ctr(te); const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - Math.min(120, Math.hypot(x2 - x1, y2 - y1) * .25);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`);
      path.setAttribute('class', 'tgtpath ' + (mine ? 'own' : 'foe')); path.setAttribute('marker-end', mine ? 'url(#tgtHeadB)' : 'url(#tgtHead)');
      g.append(path);
    }
  });
}
addEventListener('resize', () => requestAnimationFrame(drawTargetArrows));
function closePrompt() { $('#prompt').classList.add('hidden'); $('#promptPeek').classList.add('hidden'); $('#sheet').classList.add('hidden'); }
function peekBtn(row) { const b = el('button', 'btn ghost', 'Guarda il campo'); b.onclick = () => { peek = true; $('#prompt').classList.add('hidden'); $('#promptPeek').classList.remove('hidden'); }; row.prepend(b); }
// pulsante rotondo delle fasi (come in Master Duel): mostra turno e fase, toccandolo si cambia fase
const PH_SHORT = { draw: 'Draw', standby: 'Standby', main1: 'Main 1', battle: 'Battle', main2: 'Main 2', end: 'End' };
function undoAction() { if (RP || framesBusy()) return; closePrompt(); play('button'); sendMsg({ t: 'undo' }); }
function renderPhaseDisc(pr) {
  const d = $('#phaseDisc');
  d.querySelector('.t').textContent = 'Turno ' + (V.turn || 0);
  d.querySelector('.p').textContent = PH_SHORT[V.phase] || '';
  const opts = pr && pr.type === 'idle' && !RP && !V.ended ? pr.options.filter(o => o.k === 'phase') : [];
  d.classList.toggle('ready', opts.length > 0);
  d.classList.toggle('opp', V.tp !== V.me);
  const pop = $('#phasePop'); pop.classList.add('hidden'); pop.innerHTML = '';
  d.onclick = ev => {
    ev.stopPropagation();
    if (!opts.length) return;
    if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
    pop.innerHTML = '';
    for (const o of opts) {
      const b = el('button', 'pp' + (/Fine|End/i.test(o.label) ? ' end' : /Battle/i.test(o.label) ? ' bp' : ''), esc(/Fine turno/i.test(o.label) ? 'End Turn' : o.label));
      b.onclick = e => { e.stopPropagation(); pop.classList.add('hidden'); play('button'); answer(o.id); };
      pop.append(b);
    }
    pop.classList.remove('hidden'); play('button');
  };
}
document.addEventListener('click', e => { const pop = $('#phasePop'); if (pop && !pop.contains(e.target)) pop.classList.add('hidden'); });
// finestre di scelta in stile Master Duel: pannello scuro in basso, carte in fila con l'icona del posto,
// spunta sulla carta scelta, pulsanti con l'angolo verde-giallo, linguette per vedere il campo
// simboli dei posti delle carte nelle selezioni: lapide = Cimitero, lapide barrata = carte bandite, mano, campo...
const SV = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const TOMB = '<path d="M6.5 20V10.5a5.5 5.5 0 0 1 11 0V20z" fill="currentColor"/><path d="M12 9.5v6.5M9.3 12h5.4" stroke="#0009" stroke-width="1.8" stroke-linecap="round"/><rect x="4.5" y="19" width="15" height="3" rx="1" fill="currentColor"/>';
const FIELD = '<rect x="2.5" y="5" width="5.5" height="6.5" rx="1" fill="currentColor"/><rect x="9.25" y="5" width="5.5" height="6.5" rx="1" fill="currentColor"/><rect x="16" y="5" width="5.5" height="6.5" rx="1" fill="currentColor"/><rect x="2.5" y="13" width="5.5" height="6.5" rx="1" fill="currentColor" opacity=".6"/><rect x="9.25" y="13" width="5.5" height="6.5" rx="1" fill="currentColor" opacity=".6"/><rect x="16" y="13" width="5.5" height="6.5" rx="1" fill="currentColor" opacity=".6"/>';
const STACK = '<rect x="7" y="2.5" width="12" height="16" rx="1.5" fill="currentColor" opacity=".45"/><rect x="5" y="5.5" width="12" height="16" rx="1.5" fill="currentColor"/>';
const LOC_IC = {
  gy: SV(TOMB),
  ban: SV(TOMB + '<path d="M4 4l16 17M20 4L4 21" stroke="#000" stroke-width="4.6" stroke-linecap="round"/><path d="M4 4l16 17M20 4L4 21" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>'),
  hand: SV('<path d="M7.2 12.5V6.6a1.3 1.3 0 0 1 2.6 0v4.9M9.8 11.5V4.9a1.3 1.3 0 0 1 2.6 0v6.6M12.4 11.5V5.7a1.3 1.3 0 0 1 2.6 0v6.3M15 12V8.4a1.3 1.3 0 0 1 2.6 0v6.3c0 4.1-2.6 7-6.4 7-2.6 0-4.1-1.2-5.5-3.4l-2.1-3.6a1.4 1.4 0 0 1 2.3-1.6l1.3 1.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'),
  m: SV(FIELD), emz: SV(FIELD), s: SV(FIELD), f: SV(FIELD),
  deck: SV(STACK),
  extra: SV(STACK + '<path d="M11 9.2l1.2 2.5 2.7.3-2 1.9.6 2.7-2.5-1.4-2.4 1.4.5-2.7-2-1.9 2.7-.3z" fill="#0008"/>'),
  ov: SV('<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="currentColor"/>'),
};
const isMine = c => c.owner === undefined || !V || c.owner === V.me;
const goldNames = t => esc(t).replace(/«([^»]+)»/g, '<b class="gk">«$1»</b>').replace(/&quot;([^&]+)&quot;/g, '<b class="gk">"$1"</b>');
function mdTile(c, label) {
  const d = el('div', 'mdtile ' + (isMine(c) ? 'own' : 'foe'));
  const lc = el('span', 'loc', LOC_IC[c.loc] || '•'); lc.title = locName(c); d.append(lc);
  d.append(cardEl(c));
  d.append(el('span', 'chk', '✔'));
  const D = c.code && CARDS[c.code];
  if (D && D.kind === 'monster' && D.level) d.append(el('span', 'lvb', ((D.sub || []).includes('Link') ? 'L' : (D.sub || []).includes('Xyz') ? '✪' : '★') + D.level));
  if (label) d.append(el('span', 'lbl', esc(label)));
  d.oncontextmenu = ev => { ev.preventDefault(); openCard(c); };
  d.addEventListener('click', () => showDetail(c, true));
  let lp = null; // pressione lunga sul telefono = dettagli
  d.addEventListener('pointerdown', ev => { if (ev.pointerType !== 'mouse') lp = setTimeout(() => { lp = 'done'; openCard(c); }, 550); });
  const clr = () => { if (lp && lp !== 'done') clearTimeout(lp); };
  d.addEventListener('pointerup', clr); d.addEventListener('pointerleave', clr); d.addEventListener('pointercancel', clr);
  d.addEventListener('click', ev => { if (lp === 'done') { ev.stopImmediatePropagation(); lp = null; } }, true);
  return d;
}
function mdButton(txt, cls, fn) { const b = el('button', 'mdbtn ' + (cls || ''), esc(txt)); b.onclick = () => { play('button'); fn(); }; return b; }
function renderPrompt() {
  const pr = V && V.prompt;
  const box = $('#prompt'), p = $('#promptPanel');
  $('#promptPeek').classList.add('hidden');
  const tm = $('#topMsg');
  tm.classList.toggle('hidden', !(pr && pr.type === 'zone' && !pumping && !V.ended));
  if (pr && pr.type === 'zone') tm.innerHTML = goldNames(pr.title || 'Scegli una zona') + (/[.?!]$/.test(pr.title || '') ? '' : '.');
  if (pumping) { box.classList.add('hidden'); return; }
  if (!pr || pr.type === 'idle' || pr.type === 'zone' || V.ended) { box.classList.add('hidden'); return; }
  if (peek) { box.classList.add('hidden'); $('#promptPeek').classList.remove('hidden'); return; }
  p.innerHTML = '';
  p.className = 'panel mdpanel';
  const tabs = el('div', 'mdtabs');
  const mini = el('button', 'tab', '⌄'); mini.title = 'Guarda il campo';
  mini.onclick = () => { peek = true; box.classList.add('hidden'); $('#promptPeek').classList.remove('hidden'); };
  tabs.append(mini); p.append(tabs);
  if (last.solo) p.append(el('div', 'who', 'Sceglie: <b>' + esc(V.players[V.me].name) + '</b>'));
  const head = el('div', 'mdtitle', goldNames(pr.title || ''));
  p.append(head);
  const row = el('div', 'mdrow');
  if (pr.type === 'chain' || pr.type === 'trigger') {
    // carte che possono rispondere: se ne sceglie una, poi "Attiva effetto"
    const strip = el('div', 'mdstrip');
    let pick = pr.options.length === 1 && !pr.pass ? pr.options[0].id : null;
    const go = mdButton('Attiva effetto', 'go', () => { if (pick !== null) answer(pick); });
    const upd = () => { go.disabled = pick === null; strip.querySelectorAll('.mdtile').forEach(t => t.classList.toggle('sel', +t.dataset.oid === pick)); };
    for (const o of pr.options) {
      const c = o.uid ? (pr.cards || []).find(x => x.uid === o.uid) || uidMap.get(o.uid) : null;
      const t = c ? mdTile(c, o.label) : el('div', 'mdtile txt', '<span class="lbl">' + esc(o.label) + '</span>');
      t.dataset.oid = o.id;
      t.onclick = () => { pick = pick === o.id && pr.pass ? null : o.id; play('cardpick'); upd(); };
      t.ondblclick = () => answer(o.id);
      strip.append(t);
    }
    p.append(strip);
    if (pr.pass) row.append(mdButton(pr.pass === 'Non rispondere' || pr.pass === 'Non attivare' ? 'Annulla' : pr.pass, '', () => answer(-1)));
    row.append(go); upd();
  } else if (pr.type === 'option') {
    if (pr.cards && pr.cards.length) { const strip = el('div', 'mdstrip'); for (const c of pr.cards) { const t = mdTile(c); t.onclick = () => openCard(c); strip.append(t); } p.append(strip); }
    const list = el('div', 'mdopts');
    for (const o of pr.options) list.append(mdButton(o.label, o.id === 0 ? 'go' : '', () => answer(o.id)));
    p.append(list);
  } else if (pr.type === 'select') {
    const sel = new Set();
    head.innerHTML += `<span class="cnt">${pr.min === pr.max ? pr.min : pr.min + '–' + pr.max}</span>`;
    const strip = el('div', 'mdstrip');
    const ok = mdButton('Seleziona', 'go', () => answer([...sel]));
    const upd = () => { ok.disabled = sel.size < pr.min || sel.size > pr.max; };
    // carte raggruppate per posto, come nel gioco
    const groups = new Map(); for (const c of pr.cards) { const k = c.loc + ':' + c.owner; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
    for (const [, cs] of groups) {
      const gr = el('div', 'mdgroup ' + (isMine(cs[0]) ? 'own' : 'foe')); gr.append(el('span', 'gname', '<i class="gic">' + (LOC_IC[cs[0].loc] || '') + '</i>' + esc(locName(cs[0])) + (isMine(cs[0]) ? ' (tuo)' : ' (avversario)')));
      for (const c of cs) {
        const t = mdTile(c);
        t.onclick = () => {
          if (sel.has(c.uid)) sel.delete(c.uid);
          else { if (pr.max === 1) { sel.clear(); strip.querySelectorAll('.mdtile').forEach(x => x.classList.remove('sel')); } if (sel.size < pr.max) sel.add(c.uid); }
          t.classList.toggle('sel', sel.has(c.uid)); play('cardpick'); upd();
        };
        t.ondblclick = () => { if (pr.max === 1) answer([c.uid]); };
        gr.append(t);
      }
      strip.append(gr);
    }
    p.append(strip);
    if (pr.cancel) row.append(mdButton('Annulla', '', () => answer(null)));
    upd(); row.append(ok);
  } else if (pr.type === 'setpick') {
    // materiali: si spuntano e si tolgono liberamente, si conferma solo quando la combinazione è valida
    const sel = new Set();
    const cnt = el('span', 'cnt', '0'); head.append(cnt);
    const strip = el('div', 'mdstrip');
    const ok = mdButton('Conferma', 'go', () => answer([...sel]));
    const fits = u => pr.sets.some(s => [...sel, u].every(x => s.includes(x)));
    const done = () => pr.sets.some(s => s.length === sel.size && s.every(x => sel.has(x)));
    const tiles = new Map();
    const upd = () => {
      ok.disabled = !done(); cnt.textContent = sel.size;
      for (const [u, t] of tiles) { t.classList.toggle('sel', sel.has(u)); t.classList.toggle('dim', !sel.has(u) && !fits(u)); }
    };
    const groups = new Map(); for (const c of pr.cards) { const k = c.loc + ':' + c.owner; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
    for (const [, cs] of groups) {
      const gr = el('div', 'mdgroup ' + (isMine(cs[0]) ? 'own' : 'foe')); gr.append(el('span', 'gname', '<i class="gic">' + (LOC_IC[cs[0].loc] || '') + '</i>' + esc(locName(cs[0])) + (isMine(cs[0]) ? ' (tuo)' : ' (avversario)')));
      for (const c of cs) {
        const t = mdTile(c); tiles.set(c.uid, t);
        t.onclick = () => {
          if (sel.has(c.uid)) sel.delete(c.uid);
          else if (fits(c.uid)) sel.add(c.uid);
          else return;
          play('cardpick'); upd();
        };
        gr.append(t);
      }
      strip.append(gr);
    }
    p.append(strip);
    const reset = mdButton('Ricomincia', '', () => { sel.clear(); upd(); });
    row.append(reset); row.append(ok); upd();
  }
  p.append(row);
  p.append(el('div', 'mdhint', 'Tieni premuto o tasto destro su una carta per i dettagli'));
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
// scritta del pulsante di una mossa
function actCap(o, nAct = 1) {
  if (o.k === 'xs') return o.label.replace('Evoca ', '');
  if (o.k === 'act' && (nAct > 1 || !o.label.startsWith('Attiva '))) return shortEff(o.label);
  if (o.k === 'ns' && /tribut/.test(o.label)) return 'Evoca (tributi)';
  return (KIND[o.k] || ['', o.label])[1];
}
function selectCard(c, anchor, acts) {
  play('cardpick');
  showDetail(c, true);
  const bar = $('#actbar'); bar.innerHTML = '';
  const list = acts || [];
  const nAct = list.filter(o => o.k === 'act').length;
  for (const o of list) {
    const [ic] = KIND[o.k] || ['•'], cap = actCap(o, nAct);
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
document.addEventListener('click', e => {
  if (e.target.closest('#actbar') || e.target.closest('.card') || e.target.closest('.mydeck')) return; hideBar();
  if (e.target.closest('#scena, #mid, .hand')) chiudiDetail(); // un tocco sul tavolo vuoto chiude i dettagli
});
// PC: dettagli della carta nella colonna di sinistra (sotto l'obiettivo, nel tutorial); a destra la catena.
// Se la catena è più alta dello spazio, le attivazioni più vecchie si riducono al nome e poi spariscono; l'ultima resta intera
function placeDetail() {
  const d = $('#detail'), g = $('#tutGoal'), sotto = e => e && e.getClientRects().length ? e.getBoundingClientRect() : null, G = sotto(g);
  d.style.top = G && getComputedStyle(d).getPropertyValue('--wide').trim() === '1' ? (G.bottom + 8) + 'px' : '';
  const M0 = $('#status').textContent ? sotto($('#status')) : null; d.style.setProperty('--messaggio', M0 ? (innerHeight - M0.top + 6) + 'px' : '0px'); // il messaggio in basso a sinistra resta leggibile
  const cb = $('#chainBox'), anelli = [...cb.querySelectorAll('.link')], S = sotto($('#sndBtn')), fondo = Math.min(innerHeight, S ? S.top : innerHeight) - 8;
  for (const a of anelli) a.classList.remove('corto', 'via');
  for (const k of ['corto', 'via']) for (const a of anelli.slice(0, -1)) { if (cb.getBoundingClientRect().bottom <= fondo) return; a.classList.add(k); }
}
const chiudiDetail = () => $('#detail').classList.add('hidden');
function showDetail(c, force) {
  const d = $('#detail');
  if (!c || !c.code) return;
  if (getComputedStyle(d).getPropertyValue('--wide').trim() !== '1' && !force) return;
  d.innerHTML = detailHTML(c.code).replace('class="detail md', 'class="detail col md');
  const rr = rars[c.uid];
  if (rr) { const img = d.querySelector('.dtop img'), w = el('span', 'dimg'); img.replaceWith(w); w.append(img); applyRar(w, c.code, rr, true, img); }
  if (c.atk !== undefined && c.faceup) d.querySelector('.meta').innerHTML += `<br><b>Ora: ATK ${c.atk}${c.def !== null && c.def !== undefined ? ' / DEF ' + c.def : ''}</b>${c.neg ? ' · effetti annullati' : ''}`;
  d.classList.remove('hidden'); placeDetail();
  if (TUT) tutUi('detail');
}

// ---------------- animazioni ----------------
let prevLogCount = null, prevPromptKey = '', endPlayed = false;
let quietSync = false;
let fxRoom = null, prevLP = null, prevChain = 0, catenaPrima = [], prevPhaseKey = '', prevAtk = '', coinShown = false;
function resetFx() { viaEffetto(); prevLogCount = null; prevPromptKey = ''; endPlayed = false; prevLP = null; prevChain = 0; prevPhaseKey = ''; prevAtk = ''; coinShown = false; A.ferma(); FI.ferma(); atkPend = atkSnd = ''; dashed = null; resolving = false; mostrati.clear(); gialli.clear(); scene = new Map(); attesa = null; catenaPrima = []; foto0 = null; M.ferma(); AT.fermaLP(); AT.mira(null); AT.finalBlow(false); }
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
  [/Lancio della moneta/, 'coinflip'], [/^— Turno/, 'nextturn'],
  [/^\[Battle/, 'battlephase'], [/^\[/, 'phase'],
  [/evoca tramite Xyz/, 'xyzsummon'], [/evoca tramite Fusione/, 'fusionsummon'], [/evoca tramite Synchro/, 'synchrosummon'], [/evoca tramite Link/, 'linksummon'],
  [/evoca normalmente/, (l, st) => { const d = nameIn(l.split('evoca normalmente')[1]); return st.trib ? ((d && d.level >= 7) ? 'bigtribute' : 'tribute') : 'summon'; }],
  [/offre come tributo/, (l, st) => { st.trib = true; return null; }],
  [/evoca per scoperta/, 'summon'], [/evoca specialmente/, 'specialsummon'],
  [/posiziona un mostro coperto/, 'set'], [/posiziona una carta coperta|piazza .* scoperta|diventa una Magia/, 'setst'],
  [/ attiva /, 'activate'], [/^Bersagli:/, 'target'],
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
// ogni suono parte con il movimento a cui appartiene: mv.tempi dice quando (millisecondi) succede ogni cosa
const QUANDO = [[/^(summon|specialsummon|tribute|bigtribute|summondef|set|setst)$/, ['arrivo', 'posa']], [/^(destroyed|destroyedbattle|fieldwipe)$/, ['rotta']], [/^banished$/, ['ban', 'cambia', 'deck']], [/^carddrop$/, ['gy']], [/^discard$/, ['scarto', 'gy']], [/^draw$/, ['pesca', 'mano']], [/^search$/, ['mano', 'pesca']]];
function soundsFromLog(lines, mv, tAtt) {
  const out = [], st = {}, T = mv.tempi;
  for (const l of lines) for (const [re, s] of SOUND_RULES) if (re.test(l)) {
    const r = typeof s === 'function' ? s(l, st) : s;
    if (r === null) break;
    if (!out.includes(r)) out.push(r);
    break;
  }
  // suoni agganciati alle animazioni: qui si tolgono e li fa partire chi disegna la scena, nel momento giusto
  const take = re => { const i = out.findIndex(x => re.test(x)); return i < 0 ? '' : out.splice(i, 1)[0]; }, kind = Object.keys(EXTRA_SND).find(k => out.includes(k + 'summon'));
  const at = [...scene].find(([u, k]) => EXTRA_SND[k] && mv.arrivi.has(u));
  if (kind) { take(/^(xyz|fusion|synchro|link)summon$/); take(/^specialsummon$/); if (!at && !scene.size) play(kind + 'summon', (T.arrivo || 0) / 1000 / M.passo(), EXTRA_SND[kind][1]); } // senza scena (replay veloce): solo l'atterraggio
  if (at) { take(/^specialsummon$/); play(at[1] + 'summon', Math.max(0, mv.arrivi.get(at[0]) / 1000 / M.passo() - .1), EXTRA_SND[at[1]][1]); }
  if (T.gy !== undefined || T.ban !== undefined || T.scarto !== undefined || T.rotta !== undefined) while (take(/^(carddrop|discard|banished)$/)); // li fa partire la carta quando il buco la inghiotte
  atkSnd = take(/attack/); while (take(/^(nextturn|phase|battlephase)$/)); take(/coinflip/); take(/^damage$|^gainlp$/);
  if (tribSnd) { take(/^bigtribute$/); tribSnd = false; }
  if (T.scena !== undefined && !at && !out.some(x => /summon$|tribute$/.test(x))) out.unshift('specialsummon');
  out.slice(0, 5).forEach((x, i) => { const q = QUANDO.find(([re]) => re.test(x)), k = q && q[1].find(z => T[z] !== undefined); play(x, (k !== undefined ? T[k] : /summon$|tribute$/.test(x) && T.scena !== undefined ? T.scena : /^(activate|effect|target)$/.test(x) ? tAtt + (x === 'target' ? 250 : 0) : i * 140) / 1000 / M.passo()); });
}
// dove stanno i momenti importanti dentro i file (secondi, misurati sulle onde)
const EXTRA_SND = { fusion: [0, 5.2], synchro: [0, 5.85], link: [0, 6.25], xyz: [.65, 6.95] }; // [inizio della scena, atterraggio]
const NOME_FASE = { 'Draw Phase': 'draw', 'Standby Phase': 'standby', 'Main Phase 1': 'main1', 'Battle Phase': 'battle', 'Main Phase 2': 'main2', 'End Phase': 'end' };
const COIN_FROM = 2.8, START_HIT = .93;                                                 // moneta che gira; colpo di «DUEL»
const HIT = { attack_terra: 1.1, attack_acqua: 1.2, attack_vento: 1.3, attack_fuoco: .45, attack_luce: .43, attack_oscurita: 1, bigattack_terra: 1.1, bigattack_acqua: 1.75, bigattack_vento: 1.5, bigattack_fuoco: 1.55, bigattack_luce: 1.2, bigattack_oscurita: 1.5, directattack: .6, bigdirectattack: .8 };
let atkSnd = '', atkPend = '', dashed = null, tribSnd = false, detto = false;
function runFx() {
  if (quietSync) { quietSync = false; resetFx(); prevPhaseKey = V.turn + ':' + V.phase; coinShown = true; endPlayed = !!V.ended; }
  const first = prevLP === null;
  if (first) setTimeout(EV.prepara, 900); // le luci delle evocazioni si preparano mentre il duello comincia
  let hold = 0, battle = false;
  const lines = newLogLines();
  const pk2 = V.prompt ? V.actions + ':' + V.prompt.type : '';
  if (pk2 && pk2 !== prevPromptKey && V.prompt.type !== 'idle' && V.prompt.type !== 'zone') play('question', 0.2);
  prevPromptKey = pk2;
  const chiuso = V.ended && !endPlayed; if (chiuso) endPlayed = true;
  if (chiuso && TUT) play(V.winner === V.me ? 'duelwin' : 'duellose', .3);
  M.setPasso(RP ? RP.speed : 1);
  // fasi passate in questo aggiornamento e momento in cui si pesca: durante la STANDBY PHASE, come nel gioco
  const nuovoT = !first && prevPhaseKey && prevPhaseKey.split(':')[0] !== String(V.turn) && V.turn > 1; let fasi = lines.map(l => NOME_FASE[(l.match(/^\[(.+?)\]/) || [])[1]]).filter(Boolean);
  if (V.turn > 0 && V.turn + ':' + V.phase !== prevPhaseKey) { if (fasi[fasi.length - 1] !== V.phase) fasi.push(V.phase); if (nuovoT || prevPhaseKey.split(':')[0] !== String(V.turn)) fasi = ['draw', 'standby', ...fasi.filter(f => f !== 'draw' && f !== 'standby')]; } else fasi = [];
  const tFasi = nuovoT ? 1500 : 0, tPesca = nuovoT ? tFasi + 960 : 0;
  // carte: arrivi, spostamenti, uscite (moti.js)
  const lampo = RP && RP.speed > 2, inizio = !first && V.turn === 1 && prevPhaseKey.startsWith('0:');
  let mv = { fine: 0, arrivi: new Map(), tempi: {}, parte: new Map(), atterra: 0 }; const risolti = catenaPrima.filter(r => r.b && ['z', 'gy', 'ban'].includes(r.b.t) && !V.chain.some(l => l.uid === r.uid)); if (inizio) lines.length = 0; // la mano di partenza ha la sua scena (apertura.js)
  if (!first && foto0 && !lampo && !inizio) {
    // cosa dice il registro di questo aggiornamento
    const names = re => { const out = new Set(); for (const l of lines) if (re.test(l)) for (const m of l.matchAll(/«([^»]+)»/g)) out.add(m[1]); return out; };
    battle = lines.some(l => l.startsWith('Calcolo danni'));
    mv = M.muovi(foto0, V, { mani: mani0, righe: lines, distrutte: names(/^Distrutte: /), normali: names(/evoca normalmente|evoca per scoperta/), scene, over: overUid, tPesca, gia: giaVia, risolte: new Set(risolti.map(r => r.uid)), colpo: dashed, nome: c => c.code ? CARDS[c.code].name : null });
    M.scivola(mani0); hold = mv.fine;
  }
  giaVia = new Set();
  const nuova = V.chain.length > prevChain && !first && !lampo ? V.chain[V.chain.length - 1] : null, tAtt = nuova && mv.arrivi.has(nuova.uid) ? mv.arrivi.get(nuova.uid) + 120 : nuova ? Math.max(0, mv.fine - 150) : 0;
  soundsFromLog(lines, mv, tAtt);
  for (const u of mv.arrivi.keys()) scene.delete(u);
  foto0 = M.foto(V);
  // attacco andato a segno: luci del colpo e ritorno della carta
  const lp = [V.players[0].lp, V.players[1].lp], colpo = dashed; dashed = null;
  if (colpo) { const r = AT.colpo(V, colpo, { resta: uidMap.has(colpo.a) && foto0.at.get(colpo.a)?.t === 'z', letale: colpo.letale }); hold = Math.max(hold, r.fine); }
  // punti vita
  const prima = prevLP; if (!first) for (const p of [0, 1]) if (lp[p] !== prevLP[p]) { const diff = lp[p] - prevLP[p]; play(diff < 0 ? 'damage' : 'gainlp', colpo ? .1 : 0); hold = Math.max(hold, diff < 0 ? AT.danno(p, -diff, V, { battaglia: !!colpo, letale: !!(colpo && colpo.letale), da: prevLP[p] }) : AT.cura(p, diff, V, prevLP[p])); }
  prevLP = lp; AT.crepe(V, first);
  // nuova attivazione: la carta si alza tra le fiamme azzurre; dal secondo anello in poi c'è la scena CHAIN
  if (nuova) { hold = Math.max(hold, M.attiva(V, nuova, V.chain.length, tAtt)); testoEffetto(nuova, tAtt); if (V.chain.length >= 2) { const ch = V.chain; M.dopo(hold, () => SC.chainStack(ch)); hold += 1340; } }
  // gli anelli appena risolti: il numero resta sul campo finché l'effetto non ha finito, poi scoppia
  if (!first && !lampo) for (const r of risolti) hold = Math.max(hold, M.scoppia(r, mv.parte.has(r.uid) ? mv.parte.get(r.uid) + 60 : mv.atterra ? mv.atterra + 230 : mv.fine ? mv.fine + 170 : 260, gialli.has(anello(r, r.n - 1)) || mv.atterra > 0, V.me));
  const vivi = new Set(V.chain.map(anello)); if (!catenaPrima.some(r => vivi.has(anello(r, r.n - 1)))) resolving = false; for (const S of [mostrati, gialli]) for (const k of S) if (!vivi.has(k)) S.delete(k);
  prevChain = V.chain.length; catenaPrima = V.chain.map((l, i) => ({ uid: l.uid, n: i + 1, b: foto0.at.get(l.uid) }));
  // fasi e turno: una fascia per ogni fase passata, come nel gioco
  const pk = V.turn + ':' + V.phase;
  if (pk !== prevPhaseKey && V.turn > 0 && !first) {
    const nuovo = prevPhaseKey.split(':')[0] !== String(V.turn), opp = V.tp !== V.me; let t = tFasi;
    if (nuovo && V.turn > 1) { play('nextturn'); SC.turnChange(opp); }
    else if (nuovo && lampo) A.ferma();
    else if (nuovo) t = A.campo(V, { nome: V.players[V.tp].name, suono: ms => play('duelstart', Math.max(0, ms / 1000 / M.passo() - START_HIT)) });
    for (const f of fasi) { play(f === 'battle' ? 'battlephase' : 'phase', t / 1000 / M.passo()); M.dopo(t, () => SC.phaseBanner(f, opp)); t += 960; }
    hold = Math.max(hold, t);
  }
  prevPhaseKey = pk;
  // attacco dichiarato: il nastro di frecce resta finché l'attacco è in corso; la carta parte in attacca()
  const ak = V.attack ? V.attack.a + '>' + V.attack.t : '';
  if (atkSnd) { atkPend = atkSnd; atkSnd = ''; }
  const fatale = !!V.attack && !V.ended && letale(V, V.attack);
  if (!ak) detto = false;
  if (ak && ak !== prevAtk) { // se nessuno risponde la carta parte subito (la scritta arriva con lo scatto); il colpo finale invece si annuncia prima
    const px = viewQ[0] ? viewQ[0].v : RP && RP.playing && RP.seq[RP.i + 1] ? RP.seq[RP.i + 1].v : null, subito = !!px && !px.attack && !px.chain.length && !fatale; detto = !V.attack.t && !subito;
    if (!first) { if (!subito) play('mirino'); if (detto) { play('lama', .05); AT.direttoScritta(); } hold = Math.max(hold, fatale ? 960 : subito ? (V.attack.t ? 420 : 60) : 700); }
  }
  if (chiuso && !TUT) {
    // aspetta che i LP arrivino a zero; con la resa scendono subito
    const p = 1 - V.winner, vinto = V.winner === V.me, vivo = !RP && !last.solo, calo = prima && prima[p] > lp[p]; if (lp[p] > 0 && /arreso|giocato/.test(V.winReason || '')) M.dopo(120, () => AT.azzera(p, V.me));
    chiudiDetail(); hold = FI.scena(V, { subito: first, t: !vivo ? 'FINISHED' : vinto ? 'VICTORY' : 'DEFEAT', tinta: !vivo ? '' : vinto ? 'vince' : 'perde', t0: colpo && colpo.letale ? 3300 : calo ? 1500 : 400, suono: vivo && !vinto ? ['duellose', 4.9] : ['duelwin', 5.6] });
  }
  if (!ak && atkPend) { if (prevAtk) play(atkPend, 0, Math.max(0, (HIT[atkPend] || .45) - .1)); atkPend = ''; } // scena saltata
  AT.mira(V, ak !== prevAtk); prevAtk = ak;
  lastHold = attesa ? 0 : hold; AT.finalBlow(fatale); // materiali già andati: la scena parte subito
  if (V.turn > 0 || RP) coinShown = true; if (!coinShown) moneta();
}
// lancio della moneta: chi vince sceglie chi comincia
function moneta() {
  coinShown = true; if (!V || !V.coin || V.turn > 0) return false; play('coinflip', 0, COIN_FROM);
  fxEl('coin', `<div class="disc"><span>TT!</span></div><div class="res">${esc(V.coin.face.toUpperCase())}! Vince ${esc(V.players[V.coin.winner].name)}</div>`); return true;
}
// l'attacco in corso può chiudere il duello?
function letale(v, at) {
  const all = [...v.emz, ...v.players.flatMap(p => p.m)].filter(Boolean), a = all.find(c => c.uid === at.a), t = at.t ? all.find(c => c.uid === at.t) : null, foe = v.players[1 - v.tp].lp; if (!a || a.atk === undefined) return false;
  return !t ? a.atk >= foe : !!(t.faceup && t.pos !== 'def' && t.atk !== undefined) && a.atk - t.atk >= foe;
}
// testo dell'effetto attivato: riquadro in alto a destra che entra di lato e poi esce
const righeDi = D => (Array.isArray(D.text) ? D.text : [D.text || '']).filter(Boolean);
function testoEffetto(l, t) {
  const D = CARDS[l.code]; if (!D) return; const e = $('#effetto'), R = righeDi(D), et = l.label && l.label !== 'Attivazione' ? l.label : '';
  // la riga giusta è quella che ha più parole in comune con l'etichetta dell'effetto
  const par = x => new Set((x.toLowerCase().match(/[a-zà-ù]{4,}/g) || [])), K = par(et); let best = R.length > 1 ? R[R.length - 1] : R[0] || '', bs = 0; for (const r of R) { let n = 0; const p = par(r); for (const w of K) if (p.has(w)) n++; if (n > bs) { bs = n; best = r; } }
  M.dopo(t + 60, () => { e.classList.remove('via', 'hidden'); e.innerHTML = `<b>${esc(D.name)}</b> ${esc(best.length > 330 ? best.slice(0, 325) + '…' : best)}`; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
    clearTimeout(effT); effT = setTimeout(() => e.classList.add('via'), 1840 / M.passo()); }); // orologio a parte: M.ferma() non deve lasciarlo appeso
}
let effT = 0;
const viaEffetto = () => { clearTimeout(effT); $('#effetto').classList.add('hidden'); };
// ---------------- attacchi ----------------
// la carta prende la rincorsa e si schianta sul bersaglio nell'istante del colpo (anche del suono); poi il campo si aggiorna e runFx disegna il colpo
async function attacca(at, nv) {
  const fine = !!nv.ended && nv.players.some((p, i) => p.lp <= 0 && V.players[i].lp > 0), snd = atkPend, T = AT.RINCORSA * (fine ? 1.25 : 1) / 1000, hit = HIT[snd] || .6; atkPend = '';
  if (snd) play(snd, Math.max(0, T / M.passo() - hit), Math.max(0, hit - T / M.passo()));
  const d = await AT.assalto(V, at, { lenta: fine, scritta: !detto }); if (d) { d.letale = fine; dashed = d; }
}

// ---------------- visore dei replay ----------------
async function openReplay(id) {
  stopReplay(); stopFrames(); RP = null; const io = entrata = {}, da = document.querySelector('.screen:not(.hidden):not(#game)'); let coperto; const coperta = new Promise(ok => { coperto = ok; });
  const pronto = (async () => {
    const rec = (await api('/api/replays/' + id)).replay; await coperta; if (entrata !== io) return;
    const mine = rec.players.findIndex(p => S.me && p.id === S.me.id);
    RP = { rec, seat: mine >= 0 ? mine : 0, seq: [], i: 0, playing: false, speed: 1, t: null };
    fxRoom = 'rp:' + id; resetFx(); chiudiDetail(); buildSeq();
    last = { t: 'state', solo: false, format: rec.format, score: rec.score || [0, 0], status: 'replay', players: rec.players.map(p => p.name), ids: rec.players.map(p => p.id), ready: [], n: 0 };
    A.prepara(); mostra(0); await immagini(RP.seq.slice(0, 3).map(x => x.v));
  })();
  pronto.catch(e => { if (entrata !== io) return; toast(e.message); PT.ferma(); location.hash = '#/replay'; });
  await PT.entra({ menu: da, pronto, apri: A.zoom, cambia: () => { show('game'); $('#replayBar').classList.remove('hidden'); document.body.classList.add('replay'); $('#waitRoom').classList.add('hidden'); $('#prompt').classList.add('hidden'); setStatus(''); coperto(); } });
  if (entrata !== io || !RP) return; entrata = null; SC.clearSkip(); rpPlay(true, A.ZOOM - 480);
}
function buildSeq() {
  const r = RP.rec, seat = RP.seat, seq = [];
  const snap = (d, frame) => { const v = d.view(seat); v.prompt = null; seq.push({ v, frame, rar: rarByUid(d.cards, r.rar || []) }); };
  replayDuel({ seed: r.seed, names: r.players.map(p => p.name), decks: r.decks, chooser: r.chooser, actions: r.actions, rv: r.rv }, (d, i) => {
    if (i === -1) d.onFrame = () => snap(d, true);
    snap(d, false);
  });
  RP.seq = seq;
}
function showStep(i, jump) { if (!RP) return; if (jump) { entrata = null; PT.ferma(); stopFrames(); resetFx(); } mostra(i); }
function mostra(i) {
  RP.i = Math.max(0, Math.min(RP.seq.length - 1, i)); rars = RP.seq[RP.i].rar;
  for (const x of RP.seq.slice(RP.i, RP.i + 4)) warmOver(x.v);
  stopFrames();
  V = RP.seq[RP.i].v;
  render();
  updRpPos();
}
// avanza di un passo con le scene (come dal vivo)
function stepAnimated(i) {
  RP.i = Math.max(0, Math.min(RP.seq.length - 1, i));
  const it = RP.seq[RP.i]; rars = it.rar;
  return new Promise(res => {
    enqueueViews([{ v: it.v, frame: it.frame }]);
    const chk = () => { if (!pumping) { if (RP) updRpPos(); res(); } else setTimeout(chk, 60); };
    chk();
  });
}
function updRpPos() {
  if (!RP || !V) return;
  const n = RP.seq.slice(0, RP.i + 1).filter(x => !x.frame).length - 1;
  const tot = RP.seq.filter(x => !x.frame).length - 1;
  $('#rpPos').textContent = 'Turno ' + V.turn + ' · ' + Math.max(0, n) + '/' + tot;
}
function rpPlay(on, dopo = 900) {
  RP.playing = on; $('#rpPlay').textContent = on ? '❚❚' : '▶';
  clearTimeout(RP.t);
  if (!on) return;
  const tick = async () => {
    if (!RP || !RP.playing) return;
    if (RP.i >= RP.seq.length - 1) { rpPlay(false); return; }
    const me = RP;
    await stepAnimated(RP.i + 1);
    if (RP !== me || !RP.playing) return;
    const nx = RP.seq[RP.i + 1];
    RP.t = setTimeout(tick, (nx && (nx.frame || attesa || nx.v.logCount === V.logCount || (V.attack && letale(V, V.attack))) ? 0 : 260) / RP.speed); // le scelte senza effetti visibili non fanno pausa
  };
  RP.t = setTimeout(tick, dopo / RP.speed);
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

// ---------------- tutorial ----------------
// Le lezioni girano tutte nel browser: partita locale (tutorial/runner.mjs) contro un fantoccio a mosse fisse,
// con spiegazioni (riquadro con "Avanti") e obiettivi (in alto) presi da tutorial/lessons.mjs.
const tutMarkDone = id => markDone([id]);
function showTutMap(again) {
  if (!again) syncWallet().then(() => { if (document.body.dataset.screen === 'tutorial') showTutMap(true); });
  const done = lessonsDone(), map = $('#tutMap'); map.innerHTML = '';
  for (const id of W.claimed) done.add(id);
  const playable = LESSONS.filter(l => !l.soon);
  $('#tutCount').innerHTML = playable.filter(l => done.has(l.id)).length + ' / ' + playable.length + ' completate · 🍺 <b>' + W.beers + '</b>';
  let n = 0;
  for (const lv of LEVELS) {
    const sec = el('section', 'tut-lv lv-' + lv.id);
    const ls = LESSONS.filter(l => l.level === lv.id);
    const nd = ls.filter(l => !l.soon && done.has(l.id)).length, nt = ls.filter(l => !l.soon).length;
    sec.append(el('div', 'tut-lvh', `<b>${esc(lv.name)}</b><span>${nd} / ${nt}</span><p>${esc(lv.about)}</p>`));
    const row = el('div', 'tut-nodes');
    for (const l of ls) {
      if (!l.soon) n++;
      const t = el('button', 'tut-node' + (done.has(l.id) ? ' done' : '') + (l.soon ? ' soon' : '') + (l.exam ? ' exam' : ''),
        `<span class="tn-n">${l.soon ? '?' : l.exam ? '★' : n}</span><span class="tn-t">${esc(l.title)}</span>${done.has(l.id) ? '<span class="tn-ok">✓</span>' : ''}${l.soon ? '<span class="tn-soon">Coming soon</span>' : ''}${!l.soon && W.loaded && !W.claimed.includes(l.id) ? '<span class="tn-pts">+' + LESSON_BEERS + ' 🍺</span>' : ''}`);
      t.onclick = () => { play('button'); tutIntro(l); };
      row.append(t);
    }
    sec.append(row); map.append(sec);
  }
}
function tutIntro(l) {
  const sp = $('#sheetPanel');
  sp.innerHTML = `<div class="tut-intro"><div class="ti-k">${l.soon ? 'Coming soon' : l.exam ? 'Esame' : 'Lezione'}</div><h3>${esc(l.title)}</h3><p>${esc(l.intro)}</p></div>`;
  const row = el('div', 'tut-btns');
  if (!l.soon) { const g = el('button', 'btn gold', 'Gioca'); g.onclick = () => { $('#sheet').classList.add('hidden'); play('button'); location.hash = '#/tutorial/' + l.id; }; row.append(g); }
  const c = el('button', 'btn ghost', l.soon ? 'Ok' : 'Annulla'); c.onclick = () => $('#sheet').classList.add('hidden'); row.append(c);
  sp.append(row); $('#sheet').classList.remove('hidden');
}
// opzione "Mondini": video di gameplay di Temple Run in un angolo durante le lezioni
const TEMPLE_RUN = 'oBTiDZ5NN6E';
const mondini = () => localStorage.getItem('tt_mondini') === '1';
function mondiniBtn() { const b = $('#mondiniBtn'); b.innerHTML = (mondini() ? '✅ ' : '⬜ ') + "Sono quell'andicappato di Mondini"; b.classList.toggle('on', mondini()); }
$('#mondiniBtn').onclick = () => { localStorage.setItem('tt_mondini', mondini() ? '0' : '1'); play('button'); mondiniBtn(); };
mondiniBtn();
function brainrot(on) {
  const b = $('#brainrot');
  if (on && mondini()) { if (!b.firstChild) b.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${TEMPLE_RUN}?autoplay=1&mute=1&loop=1&playlist=${TEMPLE_RUN}&controls=0&modestbranding=1&playsinline=1&rel=0" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" title="Temple Run"></iframe>`; b.classList.remove('hidden'); }
  else { b.innerHTML = ''; b.classList.add('hidden'); }
}
function startTut(id) {
  const L = lessonById(id);
  if (!L || L.soon) { location.hash = '#/tutorial'; return; }
  wsCode = null; last = null; V = null; lastRevealN = 0; stopFrames(); resetFx(); chiudiDetail(); fxRoom = null; rars = {};
  TUT = { id, lesson: L, game: new LocalGame(L), hint: !L.exam, savedDone: false };
  document.body.classList.add('tut'); brainrot(true);
  $('#tutEnd').classList.add('hidden'); $('#waitRoom').classList.add('hidden'); $('#sheet').classList.add('hidden');
  show('game');
  pushTut();
}
function endTut() {
  TUT = null; document.body.classList.remove('tut'); brainrot(false);
  for (const id of ['#tutGoal', '#tutBox', '#tutEnd']) $(id).classList.add('hidden');
  document.querySelectorAll('.tut-hl').forEach(e => e.classList.remove('tut-hl'));
  last = null; V = null; stopFrames();
}
window.__tut = () => TUT;
function pushTut() { if (TUT) onState(TUT.game.state()); }
function tutSend(o) {
  const g = TUT.game;
  if (o.t === 'answer') { const f = g.forced || 0; if (!g.answer(o.a)) { const w = g.now(tutName, actCap); toast(w ? 'Adesso ' + w : 'In questa lezione fai la mossa indicata in alto'); } else if ((g.forced || 0) > f) toast('Così il passo non si poteva finire: riproviamolo dall\'inizio'); }
  else if (o.t === 'undo') g.undo();
  else if (o.t === 'redo') { g.retry(); }
  else if (o.t === 'surrender') { location.hash = '#/tutorial'; return; }
  else return;
  setTimeout(pushTut, 0);
}
function tutUi(name) { if (TUT && TUT.game.uiEvent(name)) setTimeout(pushTut, 350); }
const tutName = c => short(CARDS[c].name).split(',')[0];
function tutRender() {
  const g = TUT.game, st = g.step, L = TUT.lesson;
  const goal = $('#tutGoal'), box = $('#tutBox');
  document.querySelectorAll('.tut-hl').forEach(e => e.classList.remove('tut-hl'));
  if (g.done || g.failed) { goal.classList.add('hidden'); box.classList.add('hidden'); tutEndPanel(); return; }
  $('#tutEnd').classList.add('hidden');
  const goals = L.steps.filter(s => !s.say), gi = goals.indexOf(st);
  const head = `<div class="tg-l">${esc(L.title)}${gi >= 0 && !L.exam ? ` · obiettivo ${gi + 1}/${goals.length}` : ''}</div>`;
  if (st && st.say) {
    goal.classList.add('hidden');
    box.innerHTML = `<div class="tb-who">Istruttore</div><div class="tb-t">${esc(st.say)}</div>`;
    const b = el('button', 'btn gold', 'Avanti ▸'); b.onclick = () => { play('button'); g.ack(); pushTut(); };
    box.append(b); box.classList.remove('hidden');
  } else if (st) {
    box.classList.add('hidden');
    goal.innerHTML = `${head}<div class="tg-g">🎯 ${esc(st.goal)}</div>` + (st.hint ? (TUT.hint ? `<div class="tg-h">${esc(st.hint)}</div>` : '<button class="btn mini tg-hb">Aiutino</button>') : '');
    const now = g.now(tutName, actCap); if (now) goal.append(el('div', 'tg-n', '👉 Adesso: ' + esc(now)));
    if (g.mark && g.d.actions.length > g.mark.n) { const b = el('button', 'btn mini tg-r', '↺ ' + (L.exam ? 'Ricomincia' : 'Rifai questo passo')); b.onclick = () => { play('button'); tutSend({ t: 'redo' }); }; goal.append(b); }
    const hb = goal.querySelector('.tg-hb'); if (hb) hb.onclick = () => { TUT.hint = true; tutRender(); };
    goal.classList.remove('hidden');
  }
  // carte e punti da guardare
  const hl = (st && st.hl) || [];
  for (const k of hl) {
    if (k === 'phase') $('#phaseDisc').classList.add('tut-hl');
    else if (k === 'extra' || k === 'gy') document.querySelector(`[data-pile="${V.me}${k}"]`)?.classList.add('tut-hl');
    else {
      let viste = 0; for (const e of document.querySelectorAll('#board .card[data-uid], #myHand .card[data-uid]')) { const c = uidMap.get(+e.dataset.uid); if (c && c.code === k) { e.classList.add('tut-hl'); viste++; } }
      if (!viste) for (const [t, L] of [['gy', V.players[V.me].gy], ['ban', V.players[V.me].ban], ['extra', V.players[V.me].extra]]) if (Array.isArray(L) && L.some(c => c.code === k)) { document.querySelector(`[data-pile="${V.me}${t}"]`)?.classList.add('tut-hl'); break; } // dentro una pila: si illumina la pila
    }
  }
}
function tutEndPanel() {
  const g = TUT.game, L = TUT.lesson, end = $('#tutEnd');
  if (!end.classList.contains('hidden')) return;
  const ok = g.done && !g.failed;
  if (ok && !TUT.savedDone) {
    TUT.savedDone = true; tutMarkDone(L.id);
    const T0 = TUT;
    claimLessons([L.id]).then(g => { if (g && TUT === T0) { T0.gained = '+' + g + ' 🍺 birre e +' + g * XP_BEER + ' EXP! <small>(ora ne hai ' + W.beers + ')</small>'; const p = end.querySelector('.te-pts'); if (p) { p.innerHTML = T0.gained; p.classList.remove('hidden'); } } }).catch(() => {});
  }
  const nx = nextLesson(L.id);
  end.innerHTML = `<div class="panel center tut-endp ${ok ? 'ok' : 'ko'}"><div class="te-rib">${ok ? 'COMPLETATA!' : 'NON CE L\'HAI FATTA'}</div><h3>${esc(L.title)}</h3><div class="te-pts${TUT.gained ? '' : ' hidden'}">${TUT.gained || ''}</div><p>${ok ? (nx ? 'Prossima lezione: «' + esc(nx.title) + '».' : 'Hai finito tutte le lezioni. Ora sfida i tuoi amici!') : 'Il turno è finito senza vincere. Riprova: puoi usare l\'«Aiutino».'}</p><div class="tut-btns"></div></div>`;
  const row = end.querySelector('.tut-btns');
  const add = (t, cls, fn) => { const b = el('button', 'btn ' + cls, t); b.onclick = () => { play('button'); fn(); }; row.append(b); };
  if (ok && nx) add('Prossima lezione', 'gold', () => { location.hash = '#/tutorial/' + nx.id; });
  add(ok ? 'Rifai' : 'Riprova', ok && nx ? '' : 'gold', () => startTut(L.id));
  add('Torna ai tutorial', 'ghost', () => { location.hash = '#/tutorial'; });
  setTimeout(() => { if (TUT && (TUT.game.done || TUT.game.failed)) { end.classList.remove('hidden'); play(ok ? 'duelwin' : 'duellose', 0.3); } }, ok ? 300 : 1200);
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
route();
