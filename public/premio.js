// Premio di accesso: 1 birra al primo accesso di ogni giorno. Il giorno e il "già preso" li decide il server; qui si chiede e si festeggia.
import { S, el } from './util.js';
import { claimDaily, syncWallet } from './rarity.js';
import { XP_BEER } from './shared/level.mjs';
import { play } from './sound.js';

const oggi = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format();
let chiesto = '', messa = 0; // messa = birra già presa ma non ancora festeggiata, perché nel frattempo è cominciato un duello
const inGioco = () => document.body.dataset.screen === 'game';
// si chiama a ogni pagina del menu: la domanda parte una volta sola al giorno per account
export async function premio() {
  if (!S.me || !S.token) return; const k = S.me.id + oggi(); if (messa) { finestra(messa); messa = 0; return; } if (chiesto === k) return; chiesto = k;
  try { await syncWallet(); const n = await claimDaily(); if (n) { if (inGioco()) messa = n; else finestra(n); } } catch { chiesto = ''; }
}
// in duello non si resta con la finestra davanti
export const chiudiPremio = () => document.querySelector('.premio')?.remove();
// chi lascia la pagina aperta riceve la birra quando ci torna il giorno dopo
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.querySelector('.menu-screen:not(.hidden), .sub-screen:not(.hidden)')) premio(); });

const BOLLE = Array.from({ length: 11 }, (_, i) => `<circle cx="${52 + (i * 37) % 92}" cy="${216 - (i * 23) % 40}" r="${1.6 + i % 3 * .9}" style="--n:${i}"/>`).join('');
const BOCCALE = `<svg viewBox="0 0 230 260" aria-hidden="true"><defs>
<linearGradient id="pbB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd95a"/><stop offset=".5" stop-color="#f7a71f"/><stop offset="1" stop-color="#b9610a"/></linearGradient>
<linearGradient id="pbV" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset=".14" stop-color="#fff" stop-opacity=".10"/><stop offset=".8" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".42"/></linearGradient>
<linearGradient id="pbM" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f9ff"/><stop offset=".45" stop-color="#8fa9c4"/><stop offset="1" stop-color="#dfeaf6"/></linearGradient>
<radialGradient id="pbS" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#fdf3dc"/><stop offset="1" stop-color="#e6cfa0"/></radialGradient>
<clipPath id="pbC"><path d="M42 66h112l-6 150q-1 8-9 8H57q-8 0-9-8z"/></clipPath></defs>
<path d="M150 96q58-10 58 48t-62 50" fill="none" stroke="url(#pbM)" stroke-width="17" stroke-linecap="round"/><path d="M150 96q58-10 58 48t-62 50" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3" stroke-linecap="round"/>
<g clip-path="url(#pbC)"><rect x="36" y="60" width="124" height="170" fill="#1a2536" opacity=".55"/><g class="pb-birra"><rect x="36" y="66" width="124" height="164" fill="url(#pbB)"/><g class="pb-bolle" fill="#fff6d0">${BOLLE}</g></g></g>
<path d="M42 66h112l-6 150q-1 8-9 8H57q-8 0-9-8z" fill="url(#pbV)" stroke="#eaf4ff" stroke-opacity=".85" stroke-width="3"/><path d="M46 222h104l3 14q1 8-8 8H51q-9 0-8-8z" fill="url(#pbM)" opacity=".92"/>
<g stroke="#fff" stroke-opacity=".30" stroke-width="5" stroke-linecap="round"><path d="M72 92l3 112M98 92v112M124 92l-3 112"/></g>
<g class="pb-schiuma" fill="url(#pbS)"><circle cx="50" cy="60" r="17"/><circle cx="76" cy="49" r="22"/><circle cx="106" cy="45" r="25"/><circle cx="134" cy="52" r="20"/><circle cx="152" cy="63" r="13"/><rect x="38" y="56" width="120" height="20" rx="9"/><path d="M50 66h17v26q0 9-8.500 9t-8.500-9z"/><path d="M112 66h13v14q0 7-6.500 7t-6.500-7z"/></g></svg>`;
function finestra(n) {
  document.querySelector('.premio')?.remove();
  const o = el('div', 'premio', `<div class="pr-f"><div class="pr-t">Premio di accesso</div><div class="pr-b"><i class="raggi"></i>${BOCCALE}<b class="pr-n">+${n}</b></div><p>${n === 1 ? '1 birra' : n + ' birre'} e ${n * XP_BEER} EXP per essere passato di qui oggi.<br><small>Domani ce n'è un'altra.</small></p><button class="mdb"><span>OK</span></button></div>`);
  const via = () => { if (o.classList.contains('via')) return; o.classList.add('via'); play('button'); setTimeout(() => o.remove(), 260); };
  o.onclick = via; document.body.append(o); play('packrise', .1, 0, 1.2); setTimeout(() => o.isConnected && play('gainlp'), 950);
}
