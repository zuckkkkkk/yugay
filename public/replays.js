// Menu Replay (elenco, pannello del replay scelto, finestra Dettagli), mazzo di un giocatore e profilo degli altri.
import { $, el, esc, api, toast, cardImg, short, S } from './util.js';
import { play } from './sound.js';
import { CARDS } from './carddata.mjs';
import { applyRar } from './rarity.js';
import { setArt, setAvatar, avatarOf } from './profile.js';
import { forza, TAGS, MAX_TAGS, MAX_REPS } from './shared/replay.mjs';

// scintille viola che salgono nello sfondo dei menu (solo CSS: si fermano da sole quando la schermata è nascosta)
for (const s of document.querySelectorAll('.sub-screen')) { const p = el('div', 'pulv'), a = (x, y) => (x + Math.random() * (y - x)).toFixed(2); p.innerHTML = Array.from({ length: 34 }, (_, i) => { const x = i < 24 ? a(52, 100) : a(0, 60), t = a(4.2, 8); return `<i style="--x:${x}%;--y:${a(40, 112)}%;--t:${t}s;--a:-${a(0, t)}s;--g:${a(-60, 60)}deg;--dx:${a(-60, 60)}px"></i>`; }).join(''); s.prepend(p); }

// ---------------- elenco ----------------
const CONTORNO = 'M20 1.2H786Q796.8 1.2 796.8 12V107L778 125.8H12Q1.2 125.8 1.2 115V20Z';
const LUCCHETTO = on => `<svg viewBox="0 0 24 30"><path d="${on ? 'M12 1a7 7 0 0 0-7 7v5H3.4L2 29h20l-1.400-16H19V8a7 7 0 0 0-7-7zm0 3.200A3.800 3.800 0 0 1 15.800 8v5H8.200V8A3.800 3.800 0 0 1 12 4.200z' : 'M12 0a7 7 0 0 0-7 7h3.200A3.800 3.800 0 0 1 15.800 7v6H3.400L2 29h20l-1.400-16H19V7a7 7 0 0 0-7-7z'}M12 18a2.300 2.300 0 0 0-1.100 4.300L10.300 26h3.400l-.6-3.700A2.300 2.300 0 0 0 12 18z" fill-rule="evenodd"/></svg>`;
const mio = r => r.players.findIndex(p => p.id === S.me.id);
const tipo = r => (r.solo ? 'Prova da solo' : r.bet ? `Birre Match da ${r.bet}` : r.format === 'bo3' ? `Casual Match (${r.duelNo})` : 'Partita singola');
const scade = r => { if (!r.expires) return null; const h = Math.max(0, Math.ceil((r.expires - Date.now()) / 36e5)); return { h, t: h > 36 ? Math.round(h / 24) + ' giorni' : h > 1 ? h + ' ore' : 'meno di un\'ora' }; };
const quando = t => { const d = new Date(t), z = n => String(n).padStart(2, '0'); return `${d.getDate()} ${d.toLocaleString('it-IT', { month: 'short' })} ${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
const RETRO = 'url(ui/retro-carta.webp)';

// una riga: r = scheda del replay, io = posto da cui guardarla (0 o 1), nota = scritta piccola in basso a sinistra
export function rigaReplay(r, io, nota) {
  const b = el('button', 're-riga'), vinto = r.winner === io, w = r.solo ? ['so', 'SOLO'] : vinto ? ['', 'WIN'] : ['pe', 'LOSE'], c = [0, 1].flatMap(k => { const L = r.reps[k ? 1 - io : io] || []; return [1, 0, 2].map(i => L[i]); });
  b.innerHTML = `<div class="f">${r.pub ? '<div class="pb">Pubblico</div>' : ''}</div><svg class="b" viewBox="0 0 798 127"><path class="l" d="M2 83.500H147L166 64.700H215"/><path class="t" d="M203.500 62L209.300 52L215.200 62Z"/></svg>${c.map((k, i) => `<i class="k" style="left:calc(${[281, 347.500, 413.500, 571, 637.500, 703.500][i]} * var(--r));top:calc(57 * var(--r));background-image:${k ? `url(${cardImg(k)})` : RETRO}"></i>`).join('')}<div class="wl ${w[0]}">${w[1]}</div>${nota || ''}<div class="vx">VS</div><div class="tp">${tipo(r)}</div><svg class="b" viewBox="0 0 798 127"><path class="c" d="${CONTORNO}"/></svg><div class="f" style="background:none"><div class="gl"></div></div>`;
  b.setAttribute('aria-label', `${r.players[io].name} contro ${r.players[1 - io].name}, ${w[1]}, ${tipo(r)}, ${quando(r.created)}`); return b;
}
const nota = r => { const s = scade(r); return !r.own ? `<div class="sc">di ${esc(r.players[0].name)}</div>` : s ? `<div class="sc${s.h <= 12 ? ' presto' : ''}">scade tra ${s.t}</div>` : `<div class="sc">${LUCCHETTO(true)}</div>`; };

let L = [], scelto = null, quota = 0, interi = new Map();
export async function showReplays() {
  const box = $('#replayList'); box.onscroll = () => { quota = box.scrollTop; barra(); };
  if (!L.length) { box.innerHTML = '<div class="re-vuoto">Carico…</div>'; $('#replayLato').innerHTML = ''; }
  else disegna();
  try {
    const { replays, max } = await api('/api/replays'), nuovo = !L.length; L = replays; $('#replayN b').textContent = L.length + '/' + (max || 200);
    if (document.body.dataset.screen !== 'replays') return;
    if (!L.length) { box.innerHTML = '<div class="re-vuoto">Nessun replay.<br>I tuoi duelli finiti si salvano qui da soli e restano 3 giorni; quelli col lucchetto chiuso restano finché non li cancelli.</div>'; $('#replayLato').innerHTML = ''; barra(); return; }
    disegna(nuovo);
  } catch (e) { box.innerHTML = '<div class="re-vuoto">' + esc(e.message) + '</div>'; }
}
const corrente = () => L.find(r => r.id === scelto) || L[0];
function disegna(entra) {
  const box = $('#replayList'); if (!L.some(r => r.id === scelto)) scelto = L[0] && L[0].id; box.innerHTML = ''; box.classList.toggle('entra', !!entra);
  L.forEach((r, i) => {
    const b = rigaReplay(r, Math.max(0, mio(r)), nota(r)); b.style.setProperty('--i', Math.min(i, 9)); b.dataset.id = r.id; if (r.id === scelto) b.classList.add('on');
    b.onclick = () => { if (scelto === r.id) return; play('button'); scelto = r.id; box.querySelector('.on')?.classList.remove('on'); b.classList.add('on'); lato(); };
    b.ondblclick = () => guarda(r); box.append(b);
  });
  box.scrollTop = quota; lato(); barra();
}
const guarda = r => { play('button'); location.hash = '#/replay/' + r.id; };
// barra di scorrimento disegnata a parte: si può anche trascinare
function barra() {
  const box = $('#replayList'), s = $('#replayBarra'), i = s.firstChild, h = box.clientHeight, H = box.scrollHeight, a = s.clientHeight; s.classList.toggle('via', H <= h + 2); if (H <= h + 2) return;
  const g = Math.max(28, a * h / H); i.style.height = g + 'px'; i.style.transform = `translateY(${(a - g) * box.scrollTop / (H - h)}px)`;
}
{ const s = $('#replayBarra'), box = $('#replayList'); let da = null; const vai = y => { const q = s.getBoundingClientRect(), g = s.firstChild.offsetHeight; box.scrollTop = (y - da - q.top) / Math.max(1, q.height - g) * (box.scrollHeight - box.clientHeight); };
  s.onpointerdown = e => { s.setPointerCapture(e.pointerId); const p = s.firstChild.getBoundingClientRect(); da = e.clientY >= p.top && e.clientY <= p.bottom ? e.clientY - p.top : p.height / 2; vai(e.clientY); }; s.onpointermove = e => { if (da !== null) vai(e.clientY); }; s.onpointerup = s.onpointercancel = () => { da = null; }; addEventListener('resize', () => { if (document.body.dataset.screen === 'replays') { misura(); barra(); } }); }
const misura = () => { $('#replays').style.setProperty('--lh', $('#replayLato').offsetHeight + 'px'); };

// ---------------- pannello a destra ----------------
function lato() {
  const box = $('#replayLato'), r = corrente(); if (!r) { box.innerHTML = ''; return; }
  const io = mio(r), q = Math.max(0, io), lui = r.players[1 - q], tuo = io >= 0 && !r.solo, giro = r.first === null ? null : r.first === q, D = tuo ? lui : null;
  box.innerHTML = `<div class="da">Data e ora: ${quando(r.created)}</div><div class="mo"><i class="${giro ? 'primo' : ''}"></i>${giro === null ? '' : `<span>${tuo ? (giro ? 'Inizi per primo' : 'Inizi per secondo') : 'Inizia ' + esc(r.players[r.first].name)}</span>`}<span>Turni totali: ${r.turns}</span></div>
    <button class="re-av"><span class="al"></span><span class="es"><b></b></span><span class="nm">${tuo ? esc(lui.name) : `${esc(r.players[q].name)} VS ${esc(lui.name)}`}<small>${esc(lui.deck || '')}</small></span></button>
    <button class="re-tag" aria-label="Modifica le etichette"><h4>Tag</h4><div class="pi">${[0, 1, 2, 3].map(i => `<span>${esc(r.tags[i] || '–')}</span>`).join('')}</div></button><div class="molla"></div>
    <div class="re-pub"><button class="vi"><span>Pubblico/Privato</span><b>${r.pub ? 'Pubblico' : 'Privato'}</b></button><button class="lu${r.fav ? ' on' : ''}" aria-label="${r.fav ? 'Togli il lucchetto' : 'Metti il lucchetto'}" title="${r.fav ? 'Conservato finché non lo cancelli' : 'Conserva questo replay'}">${LUCCHETTO(r.fav)}</button></div>
    <div class="re-ta"><button class="mdb"><span>Dettagli</span></button><button class="mdb si"><span>Guarda</span></button></div>`;
  const av = box.querySelector('.es b'), foto = () => { if (corrente() === r) setAvatar(av, lui.name, avatarOf(lui.id, foto)); }; foto();
  box.querySelector('.re-av').onclick = () => { play('button'); guardaProfilo(lui.id, lui.name); };
  box.querySelector('.re-tag').onclick = () => { play('button'); modifica(r); };
  const vi = box.querySelector('.vi'); vi.disabled = !r.own; if (!r.own) vi.querySelector('b').textContent = 'Condiviso con te';
  vi.onclick = async () => { play('button'); if (await scheda(r, { pub: !r.pub })) toast(r.pub ? 'Pubblico: ora chi apre il tuo profilo può guardarlo' : 'Privato: lo vede solo chi ha il link'); };
  box.querySelector('.lu').onclick = async () => { play('button'); if (await cambia(r, '/fav', { fav: !r.fav })) toast(r.fav ? 'Conservato: resta finché non lo cancelli' : `Senza lucchetto: sparisce tra ${scade(r).t}`); };
  const [d, g] = box.querySelectorAll('.mdb'); d.onclick = () => { play('button'); dettagli(r); }; g.onclick = () => guarda(r); misura();
}
async function cambia(r, dove, ch) {
  try { const { entry } = await api('/api/replays/' + r.id + dove, ch); Object.assign(r, entry); } catch (e) { toast(e.message); return false; }
  const v = $('#replayList').querySelector(`[data-id="${r.id}"]`); if (v) { const n = rigaReplay(r, Math.max(0, mio(r)), nota(r)); n.dataset.id = r.id; n.className = v.className; n.onclick = v.onclick; n.ondblclick = v.ondblclick; v.replaceWith(n); }
  if (corrente() === r) lato(); return true;
}
const scheda = (r, ch) => cambia(r, '/scheda', ch);
async function intero(r) { if (!interi.has(r.id)) interi.set(r.id, (await api('/api/replays/' + r.id)).replay); return interi.get(r.id); }

// ---------------- finestra Dettagli ----------------
function pannello(titolo, sotto) {
  const f = el('div', 're-fin'), p = el('div', 're-pan', `<div class="te"><b>${titolo}</b><span>${sotto}</span></div><div class="co"></div><div class="pie"></div>`); f.append(p); document.body.append(f);
  const chiudi = dopo => { if (f.classList.contains('giu')) return; f.classList.add('giu'); removeEventListener('hashchange', via); setTimeout(() => { f.remove(); if (dopo) dopo(); }, 190); }, via = () => f.remove(); addEventListener('hashchange', via);
  f.onclick = e => { if (e.target === f) { play('button'); chiudi(); } }; return { p, co: p.querySelector('.co'), pie: p.querySelector('.pie'), chiudi };
}
const tasto = (t, f, k) => { const b = el('button', 'mdb' + (k ? ' ' + k : ''), `<span>${t}</span>`); b.onclick = () => { play('button'); f(); }; return b; };
function dettagli(r) {
  const io = Math.max(0, mio(r)), [a, b] = [r.players[io], r.players[1 - io]], s = scade(r), W = pannello(r.solo ? 'Prova da solo' : `${esc(a.name)} VS ${esc(b.name)}`, `${r.reason ? esc(r.reason) : 'Vince ' + esc(r.players[r.winner].name)}<br>${s ? 'Sparisce tra ' + s.t : 'Conservato finché non lo cancelli'}`), voce = (t, f, k) => { const e = el('button', 'pil' + (k ? ' ' + k : ''), t); e.onclick = () => { play('button'); f(); }; W.co.append(e); };
  const mazzo = async i => { try { const R = await intero(r); guardaMazzo(R.players[i].name, R.decks[i], (R.rar || [])[i], R.players[i].deck); } catch (e) { toast(e.message); } }, mie = mio(r) >= 0;
  voce(mie ? 'Guarda il tuo mazzo' : 'Mazzo di ' + esc(a.name), () => mazzo(io)); if (!r.solo) voce('Mazzo di ' + esc(b.name), () => mazzo(1 - io));
  if (!r.solo) voce('Profilo di ' + esc(b.name), () => guardaProfilo(b.id, b.name));
  voce(mie ? 'Modifica tag e carte rappresentative' : 'Modifica tag', () => W.chiudi(() => modifica(r))); voce('Condividi il link', () => shareReplay(r.id));
  voce('Elimina', async () => { if (!window.confirm('Cancellare questo replay dalla tua lista?')) return; try { await api('/api/replays/' + r.id, null, 'DELETE'); } catch (e) { toast(e.message); return; } const i = L.indexOf(r); L.splice(i, 1); scelto = (L[i] || L[i - 1] || {}).id || null; W.chiudi(() => showReplays()); }, 'no');
  W.pie.append(tasto('CANCEL', () => W.chiudi(), 'si'));
}
async function modifica(r) {
  let R; try { R = await intero(r); } catch (e) { toast(e.message); return; }
  const io = mio(r), W = pannello(io >= 0 ? 'Modifica tag e carte rappresentative' : 'Modifica tag', 'Li vedi nella tua lista; gli altri solo se il replay è pubblico'), tag = new Set(r.tags), carte = io >= 0 ? [...r.reps[io]] : [];
  W.co.append(el('h5', '', `Tag<small>fino a ${MAX_TAGS}</small>`)); const g = el('div', 're-tt'); W.co.append(g);
  for (const t of TAGS) { const b = el('button', 'pil' + (tag.has(t) ? ' on' : ''), t); b.onclick = () => { if (!tag.has(t) && tag.size >= MAX_TAGS) { toast('Al massimo ' + MAX_TAGS + ' tag'); return; } play('button'); tag.has(t) ? tag.delete(t) : tag.add(t); b.classList.toggle('on', tag.has(t)); }; g.append(b); }
  if (io >= 0) {
    W.co.append(el('h5', '', `Carte rappresentative<small>fino a ${MAX_REPS}: la prima sta al centro</small>`)); const c = el('div', 're-tc'), segna = () => c.childNodes.forEach(b => { const i = carte.indexOf(b.dataset.c); b.classList.toggle('on', i >= 0); b.innerHTML = i >= 0 ? `<u>${i + 1}</u>` : ''; }); W.co.append(c);
    for (const [k] of [...R.decks[io]].filter(([k]) => CARDS[k]).sort(([a], [b]) => forza(b) - forza(a))) { const b = el('button'); b.dataset.c = k; b.title = short(CARDS[k].name); b.style.backgroundImage = `url(${cardImg(k)})`; b.onclick = () => { const i = carte.indexOf(k); if (i < 0 && carte.length >= MAX_REPS) { toast('Al massimo ' + MAX_REPS + ' carte: togline una'); return; } play('cardpick'); i >= 0 ? carte.splice(i, 1) : carte.push(k); segna(); }; c.append(b); } segna();
  }
  W.pie.append(tasto('CANCEL', () => W.chiudi()), tasto('SALVA', async () => { if (await scheda(r, { tags: [...tag], ...(io >= 0 ? { reps: carte } : {}) })) W.chiudi(); }, 'si'));
}
export async function shareReplay(id) {
  const link = location.origin + '/#/replay/' + id;
  try { if (navigator.share) { await navigator.share({ title: 'Replay Duelli Teletubbylandia', url: link }); return; } } catch {}
  try { await navigator.clipboard.writeText(link); toast('Link copiato: ' + link); } catch { window.prompt('Copia il link del replay:', link); }
}

// ---------------- profilo di un altro giocatore, con i suoi replay pubblici ----------------
export async function guardaProfilo(id, nome) {
  const sp = $('#sheetPanel'); sp.innerHTML = ''; sp.classList.add('largo'); const c = el('div', 'pf-card', `<div class="pf-cover"></div><div class="pf-av avatar"></div><div class="pf-t"><h2>${esc(nome)}</h2><p class="pf-m"></p></div>`), e = el('div', 'pr-re', '<p class="small">Carico…</p>'), riga = el('div', 'row'), b = el('button', 'btn', 'Chiudi');
  b.onclick = () => { play('button'); $('#sheet').classList.add('hidden'); sp.classList.remove('largo'); }; riga.append(b); sp.append(c, el('h3', 'vm-h', 'Replay pubblici'), e, riga); setAvatar(c.querySelector('.pf-av'), nome, ''); $('#sheet').classList.remove('hidden');
  try {
    const [p, { replays }] = await Promise.all([api('/api/profile/' + encodeURIComponent(id)), api('/api/replays/di/' + encodeURIComponent(id))]); setArt(c.querySelector('.pf-cover'), p.cover, true); setAvatar(c.querySelector('.pf-av'), nome, p.avatar); c.querySelector('.pf-m').textContent = p.motto ? '«' + p.motto + '»' : '';
    e.innerHTML = replays.length ? '' : '<p class="small">Nessun replay pubblico al momento.</p>';
    for (const r of replays) { const io = Math.max(0, r.players.findIndex(x => x.id === id)), v = rigaReplay({ ...r, pub: false }, io, `<div class="sc">contro ${esc(r.players[1 - io].name)}</div>`); v.onclick = () => { b.onclick(); guarda(r); }; e.append(v); }
  } catch (x) { e.innerHTML = '<p class="small">' + esc(x.message) + '</p>'; }
}

// ---------------- mazzo di un giocatore ----------------
// deck = { main, extra } (codici) oppure l'elenco [codice, copie] di un replay, rar = { codice: [rarità copia per copia] }
export function guardaMazzo(nome, deck, rar, titolo) {
  const sp = $('#sheetPanel'), chiudi = () => { $('#sheet').classList.add('hidden'); sp.classList.remove('largo'); }; sp.innerHTML = ''; sp.classList.add('largo');
  sp.append(el('h3', 'vm-t', `Mazzo di ${esc(nome)}${titolo ? ` <small>${esc(titolo)}</small>` : ''}`)); const corpo = el('div', 'vm'), guida = el('div', 'vm-c'), griglie = el('div', 'vm-g'); corpo.append(guida, griglie); sp.append(corpo);
  const scegli = (code, r, e) => { const D = CARDS[code]; if (!D) return; guida.innerHTML = ''; const c = el('div', 'card vm-big'); c.style.backgroundImage = `url(${cardImg(code, true)})`; if (r && r !== 'c') applyRar(c, code, r, true); guida.append(c, el('div', 'vm-x', `<b>${esc(D.name)}</b><p>${(Array.isArray(D.text) ? D.text : [D.text || '']).filter(Boolean).map(esc).join('<br>')}</p>`)); griglie.querySelector('.on')?.classList.remove('on'); if (e) e.classList.add('on'); };
  if (Array.isArray(deck)) { const T = deck.flatMap(([c, n]) => Array(n).fill(c)); deck = { main: T.filter(c => CARDS[c].zone !== 'extra'), extra: T.filter(c => CARDS[c].zone === 'extra') }; } // formato del motore: [codice, copie]
  let primo = null;
  for (const [k, t] of [['main', 'Main Deck'], ['extra', 'Extra Deck']]) {
    const L = (deck && deck[k]) || [], visti = {}; if (!L.length) continue; griglie.append(el('div', 'vm-h', `${t} <b>${L.length}</b>`)); const g = el('div', 'vm-r');
    for (const code of L) { const i = visti[code] = (visti[code] ?? -1) + 1, r = rar && rar[code] && rar[code][i], c = el('button', 'card'); c.title = CARDS[code] ? short(CARDS[code].name) : ''; c.style.backgroundImage = `url(${cardImg(code)})`; if (r && r !== 'c') applyRar(c, code, r); c.onclick = () => { play('cardpick'); scegli(code, r, c); }; g.append(c); if (!primo) primo = [code, r, c]; }
    griglie.append(g);
  }
  if (primo) scegli(...primo); const riga = el('div', 'row'), b = el('button', 'btn', 'Chiudi'); b.onclick = () => { play('button'); chiudi(); }; riga.append(b); sp.append(riga); $('#sheet').classList.remove('hidden');
}
