// Menu Replay e finestra col mazzo di un giocatore.
import { $, el, esc, cardImg, short } from './util.js';
import { play } from './sound.js';
import { CARDS } from './carddata.mjs';
import { applyRar } from './rarity.js';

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
