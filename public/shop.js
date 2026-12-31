// Shop: buste (1 birra l'una, 8 carte foil), frammenti e ticket. Le carte le estrae il server.
import { CARDS } from './carddata.mjs';
import { $, el, esc, short, cardImg, toast } from './util.js';
import { play, packMusic, packStop } from './sound.js';
import { packScene } from './packfx.js';
import { W, RAR, RARITIES, applyRar, syncWallet, openPacks, makeTicket, redeemTicket, owned } from './rarity.js';
import { XP_BEER } from './shared/level.mjs';
import { PACKS, PACK_COST, MAX_OPEN, FRAG_TICKET, LESSON_BEERS, WIN_BEERS, DAILY_BEERS, MIN_MINUTES, MAX_COPIES, packRates, packCards, canHave } from './shared/rarity.mjs';

const pct = x => x.toLocaleString('it-IT', { maximumFractionDigits: 2 }) + '%';
const left = (pack, id) => RAR[id].pity - ((W.pity[pack] || {})[id] || 0);
const FOILS = RARITIES.filter(r => r.id !== 'c');

export function showShop() { draw(); syncWallet().then(() => { if (document.body.dataset.screen === 'shop') draw(); }); }
function draw() {
  $('#shopBeers').innerHTML = '🍺 <b>' + W.beers + '</b> birre';
  const box = $('#shopBody'); box.innerHTML = `<p class="shop-how">Guadagni <b>${LESSON_BEERS} 🍺</b> per ogni tutorial completato, <b>${WIN_BEERS} 🍺</b> per ogni partita 1 contro 1 vinta che dura almeno ${MIN_MINUTES} minuti e <b>${DAILY_BEERS} 🍺</b> al primo accesso di ogni giorno. Le partite da solo non danno birre. Ogni birra guadagnata vale anche ${XP_BEER} EXP per salire di livello.</p>`;
  const row = el('div', 'packs');
  for (const p of PACKS) {
    const g = packRates(p.id).filter(([id]) => RAR[id].pity);
    const t = el('div', 'pack', `<button class="pack-img" style="background-image:url(ui/busta-${p.id}.webp)" aria-label="Apri una busta ${esc(p.name)}"></button><div class="pack-t"><h3>${esc(p.name)}</h3><p>${esc(p.sub)} · ${packCards(p.id).length} carte diverse</p>${g.length ? '<ul>' + g.map(([id]) => `<li><span class="rr-sw rsw-${id}"></span>${esc(RAR[id].name)} garantita entro <b>${left(p.id, id)}</b> ${left(p.id, id) === 1 ? 'busta' : 'buste'}</li>`).join('') + '</ul>' : ''}<div class="pack-b"></div></div>`);
    const btns = t.querySelector('.pack-b');
    for (const n of [1, MAX_OPEN]) { const b = el('button', 'btn' + (n === 1 ? ' gold' : ''), `Apri ${n} · 🍺 ${n * PACK_COST}`); b.disabled = W.loaded && W.beers < n * PACK_COST; b.onclick = () => buy(p, n); btns.append(b); }
    const i = el('button', 'btn ghost', 'Probabilità'); i.onclick = () => rates(p); btns.append(i);
    const im = t.querySelector('.pack-img'), v = el('button', 'btn ghost', 'Guarda il retro'); v.onclick = () => { const r = im.classList.toggle('back'); im.style.backgroundImage = `url(ui/busta-${p.id}${r ? '-retro' : ''}.webp)`; v.textContent = r ? 'Guarda il fronte' : 'Guarda il retro'; }; btns.append(v);
    t.querySelector('.pack-img').onclick = () => buy(p, 1); row.append(t);
  }
  box.append(row, el('h3', 'shop-h', 'Frammenti e ticket'), el('p', 'shop-how', `Di ogni carta tieni al massimo ${MAX_COPIES} copie per rarità: quelle in più diventano 20 frammenti. Con ${FRAG_TICKET} frammenti della stessa rarità prendi un ticket, che vale una carta a tua scelta in quella rarità.`));
  const fr = el('div', 'frags');
  for (const r of FOILS) {
    const f = W.frags[r.id] || 0, tk = W.tickets[r.id] || 0;
    const c = el('div', 'frag' + (f || tk ? '' : ' none'), `<div class="fg-h"><span class="rr-sw rsw-${r.id}"></span><b>${esc(r.name)}</b><span>🎟 ${tk}</span></div><div class="fg-bar"><i style="width:${Math.min(100, f / FRAG_TICKET * 100)}%"></i><em>${f} / ${FRAG_TICKET} frammenti</em></div>`);
    const b = el('div', 'fg-b');
    if (f >= FRAG_TICKET) { const x = el('button', 'btn gold', 'Prendi 1 ticket'); x.onclick = async () => { x.disabled = true; try { await makeTicket(r.id); play('gainlp'); toast('Hai preso 1 ticket ' + r.name); } catch (e) { toast(e.message); } draw(); }; b.append(x); }
    if (tk) { const x = el('button', 'btn', 'Usa ticket'); x.onclick = () => chooser(r); b.append(x); }
    if (b.children.length) c.append(b); fr.append(c);
  }
  box.append(fr);
}
function rates(p) {
  const sp = $('#sheetPanel'); sp.innerHTML = `<h3>Probabilità · ${esc(p.name)}</h3><table class="rates"><tr><th>Rarità</th><th>Per carta</th><th>Garanzia</th></tr>${packRates(p.id).map(([id, x]) => `<tr><td><span class="rr-sw rsw-${id}"></span>${esc(RAR[id].name)}</td><td>${pct(x)}</td><td>${RAR[id].pity ? 'entro ' + RAR[id].pity + ' buste' : '–'}</td></tr>`).join('')}</table>`;
  const b = el('button', 'btn', 'Chiudi'); b.onclick = () => $('#sheet').classList.add('hidden'); sp.append(b); $('#sheet').classList.remove('hidden');
}
// carta a scelta con un ticket
function chooser(r) {
  const sp = $('#sheetPanel'); sp.innerHTML = `<h3>Ticket ${esc(r.name)}</h3><p class="small">Scegli la carta che vuoi in questa rarità.</p>`; const g = el('div', 'tk-grid');
  for (const code of PACKS.flatMap(p => packCards(p.id))) {
    if (!canHave(code, r.id)) continue; const n = owned(code, r.id), c = el('button', 'mc tk' + (n >= MAX_COPIES ? ' maxed' : ''), `<span class="mcb">${n}/${MAX_COPIES}</span>`);
    c.title = CARDS[code].name; c.style.backgroundImage = `url(${cardImg(code)})`; applyRar(c, code, r.id); c.disabled = n >= MAX_COPIES;
    c.onclick = async () => { if (!window.confirm(`Usare 1 ticket ${r.name} per «${short(CARDS[code].name)}»?`)) return; try { await redeemTicket(code, r.id); play('gainlp'); toast(short(CARDS[code].name) + ' ' + r.name + ' aggiunta!'); $('#sheet').classList.add('hidden'); } catch (e) { toast(e.message); } draw(); };
    g.append(c);
  }
  const b = el('button', 'btn', 'Chiudi'); b.onclick = () => $('#sheet').classList.add('hidden'); sp.append(g, b); $('#sheet').classList.remove('hidden');
}

// ---------- apertura ----------
let busy = false;
const rank = r => RARITIES.findIndex(x => x.id === r), TOP = rank('scr');
async function buy(p, n) {
  if (busy) return; if (W.beers < n * PACK_COST) { toast('Ti servono ' + n * PACK_COST + ' birre (ne hai ' + W.beers + ')'); return; }
  busy = true; try { const packs = await openPacks(p.id, n); draw(); showPack(p, packs); } catch (e) { toast(e.message); } busy = false;
}
const O = $('#packOpen'); let scene = null, run = 0;
// prima si nasconde e si svuota, poi si ferma il resto: un errore di scena o suoni non può lasciare la schermata aperta
const close = () => { run++; O.classList.add('hidden'); O.innerHTML = ''; O.onclick = null; const s = scene; scene = null; for (const f of [() => s && s.stop(), () => packMusic(false), packStop]) try { f(); } catch (e) { console.warn(e); } };
// Esc chiude il riepilogo; durante l'apertura no, per non saltare le carte per sbaglio
window.addEventListener('keydown', e => { if (e.key === 'Escape' && O.classList.contains('sum') && !O.classList.contains('hidden')) close(); });
window.addEventListener('hashchange', close);
// livello di spettacolo della carta: 0 normale, 1 oro, 2 blu, 3 arcobaleno
const tier = r => RAR[r].over ? 3 : rank(r) >= TOP ? 2 : rank(r) >= rank('ur') ? 1 : 0;
function cardBox(g, cls) {
  const c = el('div', 'pk ' + cls + (rank(g.r) >= TOP ? ' top' : '')), f = el('div', 'pk-f'), tag = g.frag ? `<em class="fr">+${g.frag} frammenti</em>` : g.n === 1 ? '<em>NUOVA</em>' : `<em class="x">${g.n}/${MAX_COPIES}</em>`;
  f.style.backgroundImage = `url(${cardImg(g.code)})`; applyRar(f, g.code, g.r);
  const i = el('div', 'pk-i'); i.append(f, el('div', 'pk-b')); c.append(i, el('div', 'pk-l', `<b>${esc(RAR[g.r].name)}</b>${tag}`)); c.title = CARDS[g.code].name + ' · ' + RAR[g.r].name; return c;
}
// Apertura come in Master Duel: la scena (packfx.js) porta alle carte coperte, poi si girano le normali e per ultime le rare
function showPack(p, packs) {
  close(); O.classList.remove('hidden', 'sum', 'open'); O.classList.add('po-fx'); const id = run, live = () => id === run, wait = ms => new Promise(r => setTimeout(r, ms));
  O.innerHTML = '<div class="po-n"></div><div class="po-cards"></div><div class="po-btns"></div><button class="btn po-skip">SALTA ▸▸</button>';
  const head = O.querySelector('.po-n'), cards = O.querySelector('.po-cards'), btns = O.querySelector('.po-btns'), skip = O.querySelector('.po-skip'), many = packs.length > 1; let k = 0, all = [], going = 0;
  const btn = (t, cls, fn, snd = 'button') => { const b = el('button', 'btn ' + cls, t); b.onclick = e => { e.stopPropagation(); play(snd); fn(); }; btns.append(b); return b; };
  const build = () => {
    cards.innerHTML = ''; btns.innerHTML = ''; going = 0; cards.classList.add('wait'); head.textContent = many ? `${k + 1}/${packs.length}` : p.name;
    // ogni tanto una carta rara si nasconde dietro un retro normale, e la sorpresa arriva quando si gira
    all = packs[k].map(g => { const c = cardBox(g, 'down'); c.t = tier(g.r); c.dataset.t = c.t && Math.random() < .15 ? 0 : c.t; c.onclick = e => { e.stopPropagation(); flip(c); }; c.addEventListener('animationend', e => { if (e.target === c) c.classList.remove(e.animationName === 'pkDeal' ? 'deal' : e.animationName === 'pkBig' ? 'big' : 'wig'); }); return c; });
    const mixed = all.slice(); for (let i = mixed.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [mixed[i], mixed[j]] = [mixed[j], mixed[i]]; } all = mixed; cards.append(...all);
  };
  const last = () => k === packs.length - 1;
  const end = () => {
    btns.innerHTML = ''; skip.classList.toggle('hidden', last());
    if (!last()) btn('AVANTI', 'po-open', next, 'packin'); else if (many) btn('RIEPILOGO', 'po-open', () => summary(p, packs));
    else { if (W.beers >= PACK_COST) btn('Aprine un\'altra · 🍺 ' + PACK_COST, 'gold', () => buy(p, 1)); btn('Chiudi', '', close); }
  };
  const next = async () => { const n = run; btns.innerHTML = ''; cards.classList.add('leave'); scene.still(); await wait(260); if (n !== run) return; k++; build(); cards.classList.remove('leave', 'on'); scene.next(k); };
  const flip = c => {
    if (!c.classList.contains('down') || cards.classList.contains('wait')) return; if (c.t) c.dataset.t = c.t; c.classList.remove('down', 'wig', 'twitch', 'deal'); play(['packflip', 'packsr', 'packur', 'packof'][c.t]); // i suoni delle rare contengono già il giro della carta
    if (c.t) {
      const r = c.firstChild.getBoundingClientRect(), o = O.getBoundingClientRect(), z = [1, 1.5, 1.85, 2.15][c.t], over = r.width * (z - 1) / 2 + 8;
      const dx = Math.max(0, over - (r.left - o.left)) - Math.max(0, r.right - o.left + over - o.width), hy = r.height * (z - 1) / 2 + 8, dy = Math.max(0, hy - (r.top - o.top)) - Math.max(0, r.bottom - o.top + hy - o.height);
      c.style.setProperty('--z', z); c.style.setProperty('--dx', dx + 'px'); c.style.setProperty('--dy', dy + 'px'); c.classList.add('big');
      setTimeout(() => { if (live()) scene.glow(r.left - o.left + r.width / 2 + dx, r.top - o.top + r.height / 2 + dy, r.width, c.t); }, 170);
    }
    if (all.every(x => !x.classList.contains('down'))) { scene.still(); setTimeout(() => { if (live() && all.includes(c)) end(); }, [300, 850, 1000, 1500][c.t]); }
  };
  const down = c => c.classList.contains('down');
  const reveal = async () => {
    if (going) return; going = 1; const list = all, ok = () => live() && all === list && going === 1; btns.innerHTML = ''; scene.still();
    for (const c of list) { if (!ok()) return; if (!down(c)) continue; if (c.t) { c.classList.add('wig'); play('packrattle'); await wait(430); } else { flip(c); await wait(330); } }
    await wait(180);
    for (const c of list.filter(down).sort((a, b) => a.t - b.t)) { if (!ok()) return; if (!down(c)) continue; if (c.t > 1) { c.classList.remove('wig'); c.classList.add('twitch'); play('packrattle'); await wait(c.t === 3 ? 650 : 420); if (!ok()) return; } flip(c); await wait([330, 850, 1050, 1600][c.t]); }
  };
  skip.onclick = e => {
    e.stopPropagation(); packStop(); play('button'); if (many) { summary(p, packs); return; }
    going = 2; if (cards.classList.contains('wait')) { scene.skipTo(0); deal(true); } scene.still(); all.filter(down).forEach(c => c.classList.remove('down', 'wig', 'twitch')); end();
  };
  const deal = quick => { cards.classList.remove('wait'); cards.classList.add('on'); all.forEach((c, i) => { c.style.setProperty('--i', i); if (!quick) c.classList.add('deal'); }); };
  build(); packMusic(true);
  scene = packScene(O, { image: `ui/busta-${p.id}.webp`, levels: packs.map(x => Math.max(...x.map(g => tier(g.r)))), art: packs.map(x => { const g = x.find(y => RAR[y.r].over); return g ? `img/over/${g.code}.webp` : null; }), onCards: async () => {
    const list = all; scene.cards(list); deal(); await wait(850); if (live() && all === list && !going && list.some(down)) btn('GIRA', 'po-open', reveal, 'packok');
  } });
  O.onclick = () => { if (!scene) return; if (scene.state === 'idle') scene.tap(); };
}
function summary(p, packs) {
  const L = packs.flat().sort((a, b) => rank(b.r) - rank(a.r)); close(); O.onclick = null; O.classList.remove('hidden', 'po-fx'); O.classList.add('sum');
  O.innerHTML = `<div class="po-n">Riepilogo · ${packs.length} buste</div><div class="po-cards"></div><div class="po-btns"></div>`; const g = O.querySelector('.po-cards');
  // i modi per uscire prima delle carte: Chiudi, la ✕ in alto, un tocco sullo sfondo, Esc
  const b = el('button', 'btn gold', 'Chiudi'), x = el('button', 'po-x', '✕'); x.setAttribute('aria-label', 'Chiudi'); b.onclick = x.onclick = close; O.querySelector('.po-btns').append(b); O.append(x);
  O.onclick = e => { if (e.target === O) close(); };
  for (const c of L) g.append(cardBox(c, ''));
}
