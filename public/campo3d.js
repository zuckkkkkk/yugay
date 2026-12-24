// Carte Terreno in 3D: finché una carta Terreno è attiva, pezzi della sua illustrazione stanno attorno al campo.
// Con un solo terreno in gioco tutto il campo ha la sua estetica; con due, ogni giocatore veste la SUA metà.
// I ritagli li fa strumenti/build_campo.py. Per una nuova carta si aggiunge una voce a SCENE; se manca, la metà prende
// comunque cielo e colore dall'illustrazione della carta.
// lato 'op' = metà in alto, 'me' = metà in basso. Ogni pezzo sta in piedi sul piano del campo: x, y = piede, in % del campo;
// h = altezza in larghezze di carta; f = specchiato; v = movimento. tel = posizione sul telefono in verticale (ai lati non c'è posto).
// due = solo se in gioco ci sono due terreni (se no la metà in alto ha già lo stesso pezzo).
import { cardImg } from './util.js';
const D = 'ui/campo/';
const SCENE = {
  12: { sfondo: D + 'sfondo.webp', tinta: '#ff8a3a',
    op: { luci: true, pezzi: [
      { i: 'torre1', x: -12, y: 21, h: 2.5, tel: [9, -2, 1.9] }, { i: 'torre2', x: 112, y: 21, h: 3, tel: [92, -2, 2.4] },
      { i: 'sacchi', x: -12, y: 38, h: 1.2, tel: [27, -1, .8] }, { i: 'sacchi', x: 112, y: 38, h: 1.2, f: 1, tel: [74, -1, .8] },
      { i: 'lanterna', x: -24, y: 41, h: 1, v: 'luce' }, { i: 'bandiera2', x: 124, y: 41, h: 1.7, v: 'vento' }] },
    me: { pezzi: [
      { i: 'torre1', x: -24, y: 72, h: 2.4, due: 1 }, { i: 'torre2', x: 126, y: 72, h: 2.8, due: 1 },
      { i: 'bandiera', x: -12, y: 76, h: 2, v: 'vento', tel: [9, 111, 1.4] }, { i: 'sacchi', x: 113, y: 80, h: 1.2, f: 1 },
      { i: 'lanterna', x: -23, y: 93, h: 1.1, v: 'luce' }, { i: 'boccale1', x: -11, y: 98, h: 1.5, v: 'luce', tel: [92, 111, 1.1] }, { i: 'boccale2', x: 112, y: 101, h: 1.4, v: 'luce' }] } },
};
const auto = code => ({ sfondo: cardImg(code), carta: true, tinta: '#7fd0ff', op: { pezzi: [] }, me: { pezzi: [] } });
const lati = { op: null, me: null }; let ro = null; // { code, box, bg }
// il campo viene ridisegnato a ogni mossa: le scene restano fuori e copiano misura e inclinazione, così le animazioni non ripartono
export function renderCampo(V, board) {
  const di = i => { const f = V.players[i].f; return f && f.code && f.faceup !== false ? String(f.code) : ''; }, mio = di(V.me), suo = di(1 - V.me);
  for (const l of ['op', 'me']) {
    const code = l === 'me' ? mio || suo : suo || mio, old = lati[l];
    if ((old ? old.code : '') !== code) {
      if (old) { for (const e of [old.box, old.bg]) { e.classList.add('via'); setTimeout(() => e.remove(), 700); } }
      lati[l] = code ? build(SCENE[code] || auto(code), l, code) : null;
    }
    const n = lati[l]; if (!n) continue;
    n.box.classList.toggle('uno', !(mio && suo));
    if (n.box.parentElement !== board) { board.prepend(n.box); board.parentElement.prepend(n.bg); }
    const t = document.createElement('div'); t.className = 'mat-t ' + l; t.style.setProperty('--ti', n.tinta); board.querySelector('.grid').prepend(t);
  }
  place(board); if (!ro) { ro = new ResizeObserver(() => place(board)); ro.observe(board); }
}
export function clearCampo() { for (const l of ['op', 'me']) { if (lati[l]) { lati[l].box.remove(); lati[l].bg.remove(); } lati[l] = null; } }
function build(s, l, code) {
  const bg = document.createElement('div'), box = document.createElement('div'); bg.className = 'campo-bg ' + l + (s.carta ? ' carta' : ''); bg.innerHTML = '<i></i>'; bg.firstChild.style.backgroundImage = `url(${s.sfondo})`; box.className = 'campo3d ' + l;
  s[l].pezzi.forEach((p, n) => {
    const e = document.createElement('div'), t = p.tel || []; e.className = 'cp' + (p.v ? ' ' + p.v : '') + (p.tel ? '' : ' notel') + (p.due ? ' due' : ''); e.style.cssText = `--x:${p.x}%;--y:${p.y}%;--h:${p.h};--tx:${t[0]}%;--ty:${t[1]}%;--th:${t[2]};--n:${n}`;
    e.innerHTML = `<i class="om"></i><img src="${D + p.i}.webp" alt="" draggable="false"${p.f ? ' class="f"' : ''}>`; box.append(e);
  });
  if (s[l].luci) {
    const l = document.createElement('div'); l.className = 'luci'; let h = '';
    for (let i = 0; i <= 14; i++) { const x = i / 14, t = (x * 2) % 1; h += `<b style="left:${x * 100}%;top:${5 + 240 * t * (1 - t)}%;--n:${i}"></b>`; }
    l.innerHTML = '<svg viewBox="0 0 200 40" preserveAspectRatio="none"><path d="M0 2Q50 50 100 2Q150 50 200 2"/></svg>' + h; box.append(l);
  }
  const f = document.createElement('div'); f.className = 'scint'; f.innerHTML = Array.from({ length: 14 }, (_, i) => `<u style="left:${(i * 37) % 130 - 15}%;top:${(i * 53) % 45 + (l === 'me' ? 55 : 8)}%;--n:${i}"></u>`).join(''); box.append(f); return { code, box, bg, tinta: s.tinta };
}
function place(board) {
  const g = board.querySelector('.grid'); if (!g) return; const c = getComputedStyle(g);
  for (const n of [lati.op, lati.me]) if (n) Object.assign(n.box.style, { left: g.offsetLeft + 'px', top: g.offsetTop + 'px', width: g.offsetWidth + 'px', height: g.offsetHeight + 'px', transform: c.transform, transformOrigin: c.transformOrigin });
}
