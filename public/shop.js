// Shop: buste (1 birra l'una, 8 carte foil), frammenti e ticket. Le carte le estrae il server.
import { CARDS } from './carddata.mjs';
import { $, el, esc, short, cardImg, toast } from './util.js';
import { play } from './sound.js';
import { W, RAR, RARITIES, applyRar, syncWallet, openPacks, makeTicket, redeemTicket, owned } from './rarity.js';
import { PACKS, PACK_COST, MAX_OPEN, FRAG_TICKET, LESSON_BEERS, WIN_BEERS, MIN_MINUTES, MAX_COPIES, packRates, packCards, canHave } from './shared/rarity.mjs';

const pct = x => x.toLocaleString('it-IT', { maximumFractionDigits: 2 }) + '%';
const left = (pack, id) => RAR[id].pity - ((W.pity[pack] || {})[id] || 0);
const FOILS = RARITIES.filter(r => r.id !== 'c');

export function showShop() { draw(); syncWallet().then(() => { if (document.body.dataset.screen === 'shop') draw(); }); }
function draw() {
  $('#shopBeers').innerHTML = '🍺 <b>' + W.beers + '</b> birre';
  const box = $('#shopBody'); box.innerHTML = `<p class="shop-how">Guadagni <b>${LESSON_BEERS} 🍺</b> per ogni tutorial completato e <b>${WIN_BEERS} 🍺</b> per ogni partita 1 contro 1 vinta che dura almeno ${MIN_MINUTES} minuti. Le partite da solo non danno birre.</p>`;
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
  busy = true; try { const packs = await openPacks(p.id, n); draw(); showPack(p, packs, 0); } catch (e) { toast(e.message); } busy = false;
}
const O = $('#packOpen'), close = () => { O.classList.add('hidden'); O.innerHTML = ''; };
window.addEventListener('hashchange', close);
function cardBox(g, cls) {
  const c = el('div', 'pk ' + cls + (rank(g.r) >= TOP ? ' top' : '')), f = el('div', 'pk-f'), tag = g.frag ? `<em class="fr">+${g.frag} frammenti</em>` : g.n === 1 ? '<em>NUOVA</em>' : `<em class="x">${g.n}/${MAX_COPIES}</em>`;
  f.style.backgroundImage = `url(${cardImg(g.code)})`; applyRar(f, g.code, g.r);
  const i = el('div', 'pk-i'); i.append(f, el('div', 'pk-b')); c.append(i, el('div', 'pk-l', `<b>${esc(RAR[g.r].name)}</b>${tag}`)); c.title = CARDS[g.code].name + ' · ' + RAR[g.r].name; return c;
}
function showPack(p, packs, k) {
  const more = packs.length - k - 1; O.classList.remove('hidden');
  O.innerHTML = `<div class="po-n">${packs.length > 1 ? 'Busta ' + (k + 1) + ' di ' + packs.length : esc(p.name)}</div><button class="po-pack" aria-label="Strappa la busta"><i style="background-image:url(ui/busta-${p.id}.webp)"></i><i style="background-image:url(ui/busta-${p.id}.webp)"></i></button><div class="po-hint">Tocca la busta per aprirla</div><div class="po-cards"></div><div class="po-btns"></div><div class="po-flash"></div>`;
  const cards = O.querySelector('.po-cards'), btns = O.querySelector('.po-btns'), all = packs[k].map(g => { const c = cardBox(g, 'down'); c.onclick = () => flip(c); cards.append(c); return c; });
  const btn = (t, cls, fn) => { const b = el('button', 'btn ' + cls, t); b.onclick = () => { play('button'); fn(); }; btns.append(b); return b; };
  const end = () => {
    btns.innerHTML = '';
    if (more) { btn('Prossima busta', 'gold', () => showPack(p, packs, k + 1)); btn('Vai al riepilogo', '', () => summary(p, packs)); }
    else if (packs.length > 1) btn('Riepilogo', 'gold', () => summary(p, packs));
    else { if (W.beers >= PACK_COST) btn('Aprine un\'altra · 🍺 ' + PACK_COST, 'gold', () => buy(p, 1)); btn('Chiudi', '', close); }
  };
  const flip = c => { if (!c.classList.contains('down')) return; c.classList.remove('down'); play(c.classList.contains('top') ? 'specialsummon' : 'draw'); if (all.every(x => !x.classList.contains('down'))) end(); };
  O.querySelector('.po-pack').onclick = () => {
    if (O.classList.contains('open')) return; O.classList.add('open'); play('shuffle');
    btn('Gira tutte', 'gold', () => { btns.innerHTML = ''; all.filter(c => c.classList.contains('down')).forEach((c, i) => setTimeout(() => flip(c), i * 170)); });
    if (packs.length > 1) btn('Vai al riepilogo', 'ghost', () => summary(p, packs));
  };
  O.classList.remove('open', 'sum');
}
function summary(p, packs) {
  const L = packs.flat().sort((a, b) => rank(b.r) - rank(a.r)); O.classList.remove('hidden'); O.classList.add('open', 'sum');
  O.innerHTML = `<div class="po-n">Riepilogo · ${packs.length} buste</div><div class="po-cards"></div><div class="po-btns"></div>`; const g = O.querySelector('.po-cards'); for (const c of L) g.append(cardBox(c, ''));
  const b = el('button', 'btn gold', 'Chiudi'); b.onclick = close; O.querySelector('.po-btns').append(b);
}
