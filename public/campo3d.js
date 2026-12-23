// Carte Terreno in 3D: quando una carta Terreno è attiva, pezzi della sua illustrazione spuntano attorno al campo.
// I ritagli li fa strumenti/build_campo.py. Per una nuova carta basta aggiungere una voce a SCENE.
// Ogni pezzo sta in piedi sul piano del campo: x, y = piede, in % del campo; h = altezza in larghezze di carta;
// f = specchiato; v = movimento. tel = posizione in verticale, dove ai lati non c'è spazio.
const D = 'ui/campo/';
const SCENE = {
  12: { sfondo: D + 'sfondo.webp', luci: true, pezzi: [
    { i: 'torre1', x: -12, y: 21, h: 2.5, tel: [9, -2, 1.9] }, { i: 'torre2', x: 112, y: 21, h: 3, tel: [92, -2, 2.4] },
    { i: 'sacchi', x: -12, y: 38, h: 1.2, tel: [27, -1, .8] }, { i: 'sacchi', x: 112, y: 38, h: 1.2, f: 1, tel: [74, -1, .8] },
    { i: 'bandiera', x: -14, y: 68, h: 2.7, v: 'vento', tel: [9, 111, 1.4] }, { i: 'bandiera2', x: 121, y: 70, h: 2, v: 'vento' },
    { i: 'lanterna', x: -22, y: 88, h: 1.2, v: 'luce' }, { i: 'boccale1', x: -11, y: 95, h: 1.7, v: 'luce', tel: [92, 111, 1.1] }, { i: 'boccale2', x: 112, y: 100, h: 1.5, v: 'luce' }] },
};
let box = null, bg = null, cur = null, key = '', seen = [null, null], ro = null;
const active = V => {
  const f = V.players.map(p => (p.f && p.f.faceup !== false && !p.f.fd && SCENE[p.f.code] ? p.f : null));
  let k = f.findIndex((c, i) => c && c.uid !== seen[i]); // l'ultima attivata vince
  if (k < 0 && cur !== null && f[cur]) k = cur; if (k < 0) k = f.findIndex(Boolean);
  seen = f.map(c => c && c.uid); cur = k < 0 ? null : k; return k < 0 ? null : f[k];
};
// il campo viene ridisegnato a ogni mossa: la scena resta fuori, copia misura e inclinazione, così le animazioni non ripartono
export function renderCampo(V, board) {
  const c = active(V), k = c ? String(c.code) : '';
  if (k !== key) {
    key = k; if (box) { const o = box, b = bg; o.classList.add('via'); b.classList.add('via'); setTimeout(() => { o.remove(); b.remove(); }, 700); box = bg = null; }
    if (c) build(SCENE[c.code]);
  }
  if (box) { if (box.parentElement !== board) { board.prepend(box); board.parentElement.prepend(bg); } place(board); }
  if (!ro) { ro = new ResizeObserver(() => place(board)); ro.observe(board); }
}
export function clearCampo() { if (box) { box.remove(); bg.remove(); } box = bg = null; key = ''; cur = null; seen = [null, null]; }
function build(s) {
  bg = document.createElement('div'); bg.className = 'campo-bg'; bg.style.backgroundImage = `url(${s.sfondo})`;
  box = document.createElement('div'); box.className = 'campo3d';
  s.pezzi.forEach((p, n) => {
    const e = document.createElement('div'), t = p.tel || []; e.className = 'cp' + (p.v ? ' ' + p.v : '') + (p.tel ? '' : ' notel'); e.style.cssText = `--x:${p.x}%;--y:${p.y}%;--h:${p.h};--tx:${t[0]}%;--ty:${t[1]}%;--th:${t[2]};--n:${n}`;
    e.innerHTML = `<i class="om"></i><img src="${D + p.i}.webp" alt="" draggable="false"${p.f ? ' class="f"' : ''}>`; box.append(e);
  });
  if (s.luci) {
    const l = document.createElement('div'); l.className = 'luci'; let h = '';
    for (let i = 0; i <= 14; i++) { const x = i / 14, t = (x * 2) % 1; h += `<b style="left:${x * 100}%;top:${5 + 240 * t * (1 - t)}%;--n:${i}"></b>`; }
    l.innerHTML = '<svg viewBox="0 0 200 40" preserveAspectRatio="none"><path d="M0 2Q50 50 100 2Q150 50 200 2"/></svg>' + h; box.append(l);
  }
  const f = document.createElement('div'); f.className = 'scint'; f.innerHTML = Array.from({ length: 14 }, (_, i) => `<u style="left:${(i * 37) % 130 - 15}%;top:${(i * 53) % 90 + 10}%;--n:${i}"></u>`).join(''); box.append(f);
}
function place(board) {
  const g = board.querySelector('.grid'); if (!box || !g) return; const c = getComputedStyle(g);
  Object.assign(box.style, { left: g.offsetLeft + 'px', top: g.offsetTop + 'px', width: g.offsetWidth + 'px', height: g.offsetHeight + 'px', transform: c.transform, transformOrigin: c.transformOrigin });
}
