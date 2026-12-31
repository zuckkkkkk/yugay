// Classificata (idea e regole di Mattia): stagioni di un mese, punti, serie, testa a testa, «gioca subito» e sfide su WhatsApp.
// Esiste solo dove il server la gestisce (S.me.ranked): altrove la casella del menu resta «Coming soon».
import { $, esc, S, api, toast } from './util.js';
import { loadDecks, selectedDeck, fillDeckSelect, deckPayload } from './menus.js';

const MESE = s => { const [y, m] = s.split('-').map(Number); return new Intl.DateTimeFormat('it-IT', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, 1)); };
const riga = (r, me) => `<div class="rk-row${r.id === me ? ' me' : ''}${r.pos < 4 ? ' p' + r.pos : ''}"><b>${r.pos}</b><span class="n">${esc(r.name)}<small>${esc(r.title)}</small></span><span class="wl">${r.w} V · ${r.l} S</span><span class="st">${r.streak > 1 ? '🔥 ' + r.streak : ''}</span><strong>${r.pts}</strong></div>`;
export const waLink = t => 'https://wa.me/?text=' + encodeURIComponent(t);
export const waSfida = m => waLink((m.ranked ? 'Classificata su Duelli Teletubbylandia. Chi ha il coraggio? ' : 'Ti sfido a Duelli Teletubbylandia: ') + location.origin + '/#/r/' + m.code);

export async function menuClassifica() {
  const on = !!(S.me && S.me.ranked), t = $('#dmTile'); $('#homeRank').classList.toggle('hidden', !on);
  t.classList.toggle('soon', !on); if (!on) { t.removeAttribute('href'); return; } t.href = '#/classificata';
  if (document.body.dataset.screen !== 'duelmenu') return;
  try {
    const s = await api('/api/ranked');
    $('#dmSeason').textContent = 'Stagione di ' + MESE(s.season);
    $('#dmRank').textContent = s.me.pos ? `Sei ${s.me.pos}° con ${s.me.pts} punti` : 'Gioca la prima e entri in classifica';
    $('#dmHead').textContent = 'In testa adesso'; $('#dmTop').className = '';
    $('#dmTop').innerHTML = s.table.length ? s.table.slice(0, 5).map(r => riga(r, S.me.id)).join('') : '<p class="small">Nessuno ha ancora giocato. Il primo posto è libero.</p>';
  } catch {}
}
export async function showRanked() {
  await loadDecks(); fillDeckSelect($('#rkDeck'));
  let s; try { s = await api('/api/ranked'); } catch (e) { toast(e.message); return; }
  const m = s.me, t = s.table, sopra = m.pos > 1 ? t[m.pos - 2] : null, sotto = m.pos && t[m.pos];
  $('#rkTitle').textContent = 'Classificata, stagione di ' + MESE(s.season);
  $('#rkLeft').textContent = s.daysLeft ? (s.daysLeft === 1 ? 'Manca 1 giorno' : 'Mancano ' + s.daysLeft + ' giorni') : 'Ultimo giorno';
  const meta = !m.pos ? 'Gioca la prima e entri in classifica.' : sopra ? `${sopra.pts - m.pts || 1} punti per prendere ${esc(sopra.name)}.` : sotto ? `Primo. ${esc(sotto.name)} è a ${m.pts - sotto.pts} punti.` : 'Primo. Per ora da solo.';
  $('#rkMe').innerHTML = `<div class="em">♛</div><div><b>${m.pts}</b><span>${esc(m.title)}${m.pos ? ', ' + m.pos + '°' : ''}</span></div><p>${meta}${m.streak > 1 ? ' ' + m.streak + ' vittorie di fila.' : ''}</p>`;
  $('#rkTable').innerHTML = (t.length ? t.map(r => riga(r, S.me.id)).join('') : '<p class="rk-empty">Il primo posto è libero. Prendilo tu.</p>') + (s.champion ? `<p class="small">Campione di ${MESE(s.champion.season)}: <b>${esc(s.champion.name)}</b> con ${s.champion.pts} punti</p>` : '');
  $('#rkRivals').innerHTML = s.rivals.map(r => `<div class="rk-h2h"><span>${esc(r.name)}</span><b class="${r.w > r.l ? 'up' : r.w < r.l ? 'down' : ''}">${r.w}–${r.l}</b></div>`).join('') || '<p class="small">Ancora nessuno.</p>';
  $('#rkLast').innerHTML = s.last.map(r => `<div class="rk-h2h"><span><b>${esc(r.win)}</b> batte ${esc(r.lose)}</span><b>${r.delta ? '+' + r.delta : '='}</b></div>`).join('') || '<p class="small">Ancora nessuna.</p>';
}
$('#rkPlay').onclick = async () => {
  const b = $('#rkPlay'); b.disabled = true;
  try { const r = await api('/api/ranked/play', { deck: deckPayload(selectedDeck()) }); location.hash = '#/r/' + r.code; } catch (e) { toast(e.message); }
  b.disabled = false;
};
// punti presi o persi, sorpassi e serie, sotto il risultato
export function rankLine(r) {
  if (!r) return '';
  if (!r.delta) return 'Più di tre partite oggi tra voi due: punti fermi';
  const posto = r.was && r.pos < r.was ? ' · sali al ' + r.pos + '° posto' : r.pos ? ' · ' + r.pos + '° posto' : '';
  return `<b class="rk-delta ${r.delta > 0 ? 'up' : 'down'}">${r.delta > 0 ? '+' : '−'}${Math.abs(r.delta)}</b> ${r.pts} punti${posto}${r.streak > 1 ? ' · ' + r.streak + ' di fila' : ''}`;
}
export const vanto = (r, foe) => waLink(`Ho battuto ${foe} su Duelli Teletubbylandia. +${r.delta}, ${r.pos}° in classifica${r.streak > 1 ? ', ' + r.streak + ' di fila' : ''}. Il prossimo? ${location.origin}/#/classificata`);
