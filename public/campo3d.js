// Carte Terreno: finché una carta Terreno è attiva, la sua illustrazione copre il piano di gioco e pezzi della scena stanno attorno.
// Con un solo terreno in gioco tutto il campo ha la sua estetica; con due, ogni giocatore veste la SUA metà.
// I ritagli li fa strumenti/build_campo.py. Per una nuova carta si aggiunge una voce a SCENE; se manca, resta comunque
// l'illustrazione sul piano. Posizioni in unità del campo (campo.js): [x, y del piede, altezza]; o = orizzontale, v = telefono in verticale.
// f = specchiato; m = movimento; due = solo se in gioco ci sono due terreni (se no la metà in alto ha già lo stesso pezzo).
import { cardImg } from './util.js';
import { U, OY, cam, onLayout } from './campo.js';
const D = 'ui/campo/';
const SCENE = {
  12: { tinta: '#ff8a3a', arte: D + 'arte-12.webp',
    op: { luci: true, pezzi: [
      { i: 'bandiera2', o: [4.72, 1.45, 1.35], v: [2.95, 3.95, 1.5], m: 'vento' }, { i: 'lanterna', o: [-4.75, 1.02, .5], v: [-2.95, 3.95, .55], m: 'luce' }, { i: 'sacchi', o: 0, v: [-2.1, 3.8, .7] }] },
    me: { pezzi: [
      { i: 'bandiera', o: [-4.72, -1.95, 1.3], v: 0, m: 'vento' }, { i: 'lanterna', o: [4.12, -.9, .5], v: 0, m: 'luce' }, { i: 'sacchi', o: 0, v: [-1.9, -3.95, .7], f: 1 }, { i: 'sacchi', o: 0, v: [1.9, -3.95, .7] }] } },
};
const auto = { tinta: '#7fd0ff', op: { pezzi: [] }, me: { pezzi: [] } };
const lati = { op: null, me: null }; let campo = null, corn = null, crepe = null;
// il campo viene ridisegnato a ogni mossa: le scene restano fuori, così le animazioni non ripartono
export function renderCampo(V, board) {
  const di = i => { const f = V.players[i].f; return f && f.code && f.faceup !== false ? String(f.code) : ''; }, mio = di(V.me), suo = di(1 - V.me), uno = !(mio && suo);
  if (!campo) { campo = document.createElement('div'); campo.className = 'piano campo3d'; }
  if (campo.parentElement !== board || board.firstChild !== campo) board.prepend(campo);
  // le cornici dorate delle zone restano sopra all'illustrazione
  if (!corn) { corn = document.createElement('div'); corn.className = 'cornici'; } if (!crepe) { crepe = document.createElement('div'); crepe.className = 'crepate'; crepe.innerHTML = '<div class="crepe op"></div><div class="crepe me"></div>'; } // le crepe dei punti vita bassi (attacco.js) si vedono anche sopra a un terreno
  if (crepe.previousSibling !== campo) campo.after(crepe); if (corn.previousSibling !== crepe) crepe.after(corn); corn.classList.toggle('si', !!(mio || suo));
  for (const l of ['op', 'me']) {
    const code = l === 'me' ? mio || suo : suo || mio, gira = uno ? !mio : l === 'op', k = code + (uno ? 'u' : 'd') + (gira ? 'g' : ''), old = lati[l];
    if ((old ? old.k : '') !== (code ? k : '')) {
      if (old) { old.box.classList.add('via'); setTimeout(() => old.box.remove(), 700); }
      lati[l] = code ? build(SCENE[code] || auto, l, code, k, uno, gira) : null; if (lati[l]) campo.append(lati[l].box);
    }
  }
}
export function clearCampo() { for (const l of ['op', 'me']) { if (lati[l]) lati[l].box.remove(); lati[l] = null; } }
function build(s, l, code, k, uno, gira) {
  const box = document.createElement('div'); box.className = 'lato ' + l;
  // con un terreno solo ogni metà mostra la sua parte della stessa illustrazione
  box.innerHTML = `<div class="tappeto ${l}${uno ? ' uno' : ''}${gira ? ' gira' : ''}${s.arte ? ' piena' : ''}" style="--ti:${s.tinta}"><i style="background-image:url(${s.arte || cardImg(code)})"></i></div>`; box._uno = uno;
  s[l].pezzi.forEach((p, n) => {
    const e = document.createElement('div'); e.className = 'cp' + (p.m ? ' ' + p.m : '') + (p.due ? ' due' : ''); e.style.setProperty('--n', n); e._p = p;
    e.innerHTML = `<i class="om"></i><img src="${D + p.i}.webp" alt="" draggable="false"${p.f ? ' class="f"' : ''}>`; box.append(e);
  });
  if (s[l].luci) {
    const c = document.createElement('div'); c.className = 'luci'; let h = '';
    for (let i = 0; i <= 14; i++) { const x = i / 14, t = (x * 2) % 1; h += `<b style="left:${x * 100}%;top:${5 + 240 * t * (1 - t)}%;--n:${i}"></b>`; }
    c.innerHTML = '<svg viewBox="0 0 200 40" preserveAspectRatio="none"><path d="M0 2Q50 50 100 2Q150 50 200 2"/></svg>' + h; box.append(c);
  }
  const f = document.createElement('div'); f.className = 'scint'; f.innerHTML = Array.from({ length: 10 }, (_, i) => `<u style="--x:${((i * 37) % 80 - 40) / 10 * U};--y:${(l === 'me' ? 1 : -1) * (((i * 53) % 28) / 10 + .2) * U - OY};--n:${i}"></u>`).join(''); box.append(f);
  posa(box); return { code, box, k };
}
// l'illustrazione ha la sagoma del tavolo e lascia scoperti i pozzi di Cimitero e carte bandite
function sagoma(t, me, uno) {
  const T = cam.g.tav, X0 = T[T.length - 1][0], Y0 = T[0][1], u = U * cam.q, y = v => (me ? v : Y0 - v) * u, D1 = T.map(([a, b]) => [a * .972, b * .962]), P = [...D1.map(([a, b]) => [a, b]).reverse(), ...D1.slice(1).map(([a, b]) => [-a, b])];
  Object.assign(t.style, { left: -X0 * u + 'px', width: 2 * X0 * u + 'px', height: Y0 * u + 'px', top: (me ? 0 : -Y0 * u) - OY * cam.q + 'px', clipPath: `polygon(${P.map(([a, b]) => `${((a + X0) * u).toFixed(1)}px ${y(b).toFixed(1)}px`).join(',')})` });
  const M = [cam.g.gy, cam.g.ban].map(([a, b, r]) => `radial-gradient(circle ${(r * 1.37 * u).toFixed(1)}px at ${(((me ? a : -a) + X0) * u).toFixed(1)}px ${y(-b).toFixed(1)}px, #0000 96%, #000)`); if (!uno) M.push(`linear-gradient(${me ? 180 : 0}deg, #0000, #000 7%)`);
  t.style.setProperty('-webkit-mask-image', M.join(',')); t.style.setProperty('mask-image', M.join(',')); t.style.setProperty('-webkit-mask-composite', M.map(() => 'source-in').join(',')); t.style.setProperty('mask-composite', 'intersect');
}
function posa(box) {
  sagoma(box.querySelector('.tappeto'), box.classList.contains('me'), box._uno);
  for (const e of box.querySelectorAll('.cp')) { const p = cam.v ? e._p.v : e._p.o; e.style.display = p ? '' : 'none'; if (p) { e.style.setProperty('--x', p[0] * U); e.style.setProperty('--y', -p[1] * U - OY); e.style.setProperty('--h', p[2] * U); } }
}
onLayout(() => { for (const l of ['op', 'me']) if (lati[l]) posa(lati[l].box); });
