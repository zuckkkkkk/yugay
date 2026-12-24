// Animazioni in stile Master Duel (prese dal video di riferimento):
// distruzione = lampo + frammenti + scia azzurra verso il Cimitero con vortice;
// Cimitero = la carta vola al Cimitero con scia e vortice; bandita = luce viola che si dissolve verso la zona;
// evocazioni = carta che cala con anello di luce; Xyz/Fusione/Synchro/Link = scena al centro dello schermo.
import { el } from './util.js';

const layer = () => document.getElementById('fx');
export function fx(cls, html, x, y, ttl = 2200) {
  const e = el('div', 'fx ' + cls, html);
  if (x !== undefined) { e.style.left = x + 'px'; e.style.top = y + 'px'; }
  layer().append(e); setTimeout(() => e.remove(), ttl); return e;
}
const center = r => [r.left + r.width / 2, r.top + r.height / 2];
// carta del lato avversario: nelle animazioni resta girata verso di lui (l'immagine sta in un figlio ruotato, così gli spostamenti non si capovolgono)
let turnedNow = false;
export const setTurned = v => { turnedNow = !!v; };
export function turned(e) { const i = el('div', 'turned'); i.style.backgroundImage = e.style.backgroundImage; e.style.backgroundImage = 'none'; e.append(i); return e; }
function ghostCard(r, img, back, cls) {
  const g = fx('gcard ' + (cls || ''), '', r.left, r.top, 1600);
  g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
  if (back || !img) g.classList.add('back'); else { g.style.backgroundImage = img; if (turnedNow) turned(g); }
  return g;
}
// scia luminosa da un punto a un altro
function comet(from, to, color, delay = 0, dur = 480) {
  const [x0, y0] = center(from), [x1, y1] = center(to);
  const c = fx('comet', '', x0, y0, delay + dur + 300);
  c.style.setProperty('--c', color);
  c.animate([{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.2)', opacity: 1, offset: .15 }, { transform: `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(.8)`, opacity: 1 }],
    { duration: dur, delay, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'both' });
  return c;
}
function vortex(r, color, delay) {
  const [x, y] = center(r);
  const v = fx('vortex', '<i></i><i></i>', x, y, delay + 900);
  v.style.setProperty('--c', color); v.style.animationDelay = delay + 'ms';
  for (const i of v.querySelectorAll('i')) i.style.animationDelay = delay + 'ms';
}
function burst(r, color) { const [x, y] = center(r); const b = fx('burst', '', x, y, 900); b.style.setProperty('--c', color); }

export function destroyFx(r, img, back, toRect) {
  burst(r, '#bfefff');
  const g = ghostCard(r, img, back, 'shatter');
  // frammenti
  const n = 9;
  for (let i = 0; i < n; i++) {
    const s = fx('shard', '', r.left + r.width / 2, r.top + r.height / 2, 1100);
    s.style.width = r.width * .38 + 'px'; s.style.height = r.height * .3 + 'px';
    if (!back && img) s.style.backgroundImage = img; else s.classList.add('back');
    s.style.backgroundPosition = `${(i % 3) * 50}% ${Math.floor(i / 3) * 50}%`;
    const a = (i / n) * Math.PI * 2 + Math.random() * .5, d = 40 + Math.random() * 60;
    s.animate([{ transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) rotate(${(Math.random() - .5) * 540}deg) scale(.4)`, opacity: 0 }],
      { duration: 650 + Math.random() * 250, delay: 120, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' });
  }
  void g;
  if (toRect) { comet(r, toRect, '#7fd8ff', 380); vortex(toRect, '#4fb6ff', 780); }
}
export function toGraveFx(r, img, back, toRect) {
  const g = ghostCard(r, img, back, 'glow-blue');
  if (toRect) {
    const [x0, y0] = center(r), [x1, y1] = center(toRect);
    g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(0,-14px) scale(1.08)`, opacity: 1, offset: .25 }, { transform: `translate(${x1 - x0}px, ${y1 - y0}px) scale(.55) rotate(8deg)`, opacity: .2 }],
      { duration: 620, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'forwards' });
    vortex(toRect, '#4fb6ff', 520);
  } else g.classList.add('fade');
}
export function banishFx(r, img, back, toRect) {
  const g = ghostCard(r, img, back, 'banish');
  const [x, y] = center(r);
  for (let i = 0; i < 10; i++) {
    const p = fx('mote', '', x + (Math.random() - .5) * r.width, y + (Math.random() - .5) * r.height, 1200);
    p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${(Math.random() - .5) * 40}px), calc(-50% - ${30 + Math.random() * 50}px)) scale(.2)`, opacity: 0 }], { duration: 700, delay: 150 + i * 30, fill: 'both' });
  }
  void g;
  if (toRect) { comet(r, toRect, '#d08bff', 420); vortex(toRect, '#b05cff', 820); }
}
export function flyFx(r, img, back, toRect) {
  const g = ghostCard(r, img, back, '');
  if (!toRect) { g.classList.add('fade'); return; }
  const [x0, y0] = center(r), [x1, y1] = center(toRect);
  g.animate([{ transform: 'none' }, { transform: `translate(${(x1 - x0) / 2}px, ${(y1 - y0) / 2 - 40}px) rotateY(90deg) scale(1.1)`, offset: .5 }, { transform: `translate(${x1 - x0}px, ${y1 - y0}px) scale(.6)`, opacity: .3 }],
    { duration: 560, easing: 'ease-in-out', fill: 'forwards' });
}
// evocazione: la carta cala con anello di luce (normale bianco, speciale oro)
export function summonFx(cardEl, kind) {
  const r = cardEl.getBoundingClientRect(), [x, y] = center(r);
  cardEl.classList.add(kind === 'special' ? 'anim-ss' : kind === 'set' ? 'anim-set' : 'anim-ns');
  if (kind === 'set') return;
  const ring = fx('sring ' + (kind === 'special' ? 'gold' : ''), '', x, y, 1200);
  ring.style.width = r.width * 2.2 + 'px'; ring.style.height = r.width * 2.2 + 'px';
  if (kind === 'special') fx('pillar', '', x, y, 1200).style.width = r.width * 1.3 + 'px';
  else { const m = fx('atkmark', '⚔', x, y, 1100); m.style.fontSize = r.width * .8 + 'px'; }
}
// scena centrale delle evocazioni dall'Extra Deck
export function extraCutIn(kind, imgUrl, landEl) {
  const html = `<div class="ci-bg"></div><div class="ci-shape">${kind === 'link' ? '<b></b><b></b><b></b><b></b><b></b><b></b><b></b><b></b>' : kind === 'synchro' ? '<u></u><u></u><u></u>' : ''}</div><div class="ci-flash"></div><div class="ci-card" style="background-image:url(${imgUrl})"></div><div class="ci-name">${{ link: 'LINK SUMMON', xyz: 'XYZ SUMMON', fusion: 'FUSION SUMMON', synchro: 'SYNCHRO SUMMON' }[kind]}</div>`;
  fx('cutin ci-' + kind, html, undefined, undefined, 2000);
  if (landEl) { landEl.style.opacity = '0'; setTimeout(() => { landEl.style.opacity = ''; landEl.classList.add('anim-land'); }, 1500); }
}
export function activateFx(cardEl) {
  const r = cardEl.getBoundingClientRect(), [x, y] = center(r);
  cardEl.classList.add('anim-activate');
  const w = fx('actwave', '', x, y, 1000); w.style.width = r.width * 2.4 + 'px'; w.style.height = r.width * 2.4 + 'px';
}
export function screenShake(strong) {
  const b = document.getElementById('board'); if (!b) return;
  b.animate([{ transform: 'none' }, { transform: `translate(${strong ? -8 : -4}px, ${strong ? 5 : 2}px)` }, { transform: `translate(${strong ? 7 : 3}px, -3px)` }, { transform: 'translate(-2px, 2px)' }, { transform: 'none' }], { duration: strong ? 420 : 280 });
}
