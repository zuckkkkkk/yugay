// I due compagni sui piedistalli ai lati del campo: Nibiru il gatto dalla mia parte, un piccione delle Due Torri dall'altra.
// I fotogrammi li disegna strumenti/mate con la stessa camera e le stesse luci dell'arena, in file di 8. Posizioni nel campo in GEO.mate.
// riposo = 4 secondi che si ripetono, mossa = 2 secondi quando li tocchi o quando vinci, triste = si accucciano se perdi e restano così.
import { el } from './util.js';
import { cam, project, onLayout } from './campo.js';
import { play } from './sound.js';
import * as M from './moti.js';
import * as X from './vfx.js';

const LATO = 250, GIU = 10, FPS = 12, COL = 8, N = { riposo: 48, mossa: 24, triste: 8 };   // LATO, GIU: riquadro del disegno a 1080 e quanto è spostato sotto il centro del piedistallo
const CHI = [{ tipo: 'nibiru', k: 1.0324, verso: 'fusa' }, { tipo: 'piccione', k: .9822, verso: 'ali', scatti: true }];   // k = ingrandimento della camera dove è stato disegnato; il piccione si muove a scatti, il gatto sfuma da un fotogramma all'altro
const leggera = () => document.body.classList.contains('leggera'), rr = X.rr;

// ---------------- fogli di fotogrammi ----------------
const fogli = {};
function foglio(tipo, che) {
  const k = `${tipo}-${che}${cam.q * (devicePixelRatio || 1) > 1.15 ? '-g' : ''}`; if (fogli[k]) return fogli[k];
  const im = fogli[k] = new Image(); im.decoding = 'async'; im.onload = vai; im.src = `img/mate/${k}.webp`; return im;
}

// ---------------- i due posti ----------------
let casa = null, L = [], giro = 0, ultimo = 0, attese = [];
function apri() {
  if (casa) return true; const s = document.getElementById('sfondo'); if (!s) return false; casa = el('div'); casa.id = 'mate'; s.after(casa);
  L = CHI.map((c, i) => { const cv = el('canvas', i ? 'suo' : 'mio'), m = { ...c, i, cv, cx: cv.getContext('2d'), che: 'riposo', t0: performance.now() - i * 1700, da: null, qui: false }; casa.append(cv); return m; });
  // il campo sta sopra: si guarda se il tocco finito sul vuoto cade su un compagno
  const su = e => ['board', 'mate', 'sfondo', 'scena'].includes(e.target.id) && L.find(m => { const b = m.cv.getBoundingClientRect(); return m.qui && Math.hypot(e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height * .46) < b.width * .37; }), g = document.getElementById('scena');
  g.addEventListener('click', e => { const m = su(e); if (m && m.che === 'riposo') { cambia(m, 'mossa'); play(m.verso); } }); g.addEventListener('mousemove', e => { g.style.cursor = su(e) ? 'pointer' : ''; });
  onLayout(posti); posti(); return true;
}
function posti() {
  for (const m of L) {
    const s = m.i ? -1 : 1, [x, y] = cam.g.mate, p = project(s * x, s * y, .2), w = LATO * cam.q * p.k / m.k; m.x = s * x; m.y = s * y;
    Object.assign(m.cv.style, { width: w + 'px', height: w + 'px', left: p.x - w / 2 + 'px', top: p.y - w / 2 + GIU * w / LATO + 'px' });
  }
  vai();
}

// ---------------- movimento ----------------
const cambia = (m, che) => { const ora = performance.now(); m.da = { che: m.che, t: (ora - m.t0) / 1000 * FPS }; m.che = che; m.t0 = ora; vai(); };
function stampa(m, che, t, a) {
  const im = foglio(m.tipo, che), s = im.naturalWidth / COL; if (!s || a <= .004) return !!s;
  const n = N[che], c = m.cx, fermo = che !== 'riposo', i = fermo ? Math.min(n - 1, Math.floor(t)) : Math.floor(t) % n, j = fermo ? Math.min(n - 1, i + 1) : (i + 1) % n, f = m.scatti ? 0 : t % 1;
  for (const [q, o] of [[i, a * (1 - f)], [j, a * f]]) if (o > .004) { c.globalAlpha = o; c.drawImage(im, q % COL * s, (q / COL | 0) * s, s, s, 0, 0, m.cv.width, m.cv.height); }
  return true;
}
function disegna(m, ora) {
  const im = foglio(m.tipo, 'riposo'); if (!im.naturalWidth) return; const s = im.naturalWidth / COL; if (m.cv.width !== s) m.cv.width = m.cv.height = s;
  let t = (ora - m.t0) / 1000 * FPS; if (m.che === 'mossa' && t >= N.mossa) { m.volte = (m.volte || 1) - 1; if (m.volte > 0) m.t0 = ora; else { m.che = 'riposo'; m.t0 = ora; m.da = null; } t = 0; }
  const id = m.scatti && !m.da ? m.che + Math.floor(t) + s : ''; if (id && id === m.id) return; m.id = id; // a scatti: si ridisegna solo quando cambia fotogramma
  // "lighter" somma i due fotogrammi pesati: è una dissolvenza esatta anche dove il disegno è trasparente
  const c = m.cx; c.clearRect(0, 0, s, s); c.globalCompositeOperation = 'lighter';
  const k = m.da ? Math.min(1, (ora - m.t0) / 180) : 1; if (leggera() && m.che === 'riposo') t = 0;
  if (!stampa(m, m.che, t, k)) stampa(m, 'riposo', 0, k); if (k < 1) stampa(m, m.da.che, m.da.t, 1 - k); else m.da = null;
}
function vai() { if (!giro) giro = requestAnimationFrame(passo); }
function passo(ora) {
  giro = 0; const v = L.filter(m => m.qui); if (!v.length || !casa.offsetParent) return;
  // fermi con la grafica leggera e dietro ai riquadri finali (il campo sfocato andrebbe rifatto a ogni fotogramma), a meno che non stiano facendo qualcosa
  const fermi = leggera() || casa.closest('#game').classList.contains('sfocato'), avanti = !fermi || v.some(m => m.che === 'mossa' || m.da || (m.che === 'triste' && ora - m.t0 < 900));
  if (!avanti || ora - ultimo > 38) { ultimo = ora; for (const m of v) disegna(m, ora); }
  if (avanti) giro = requestAnimationFrame(passo);
}

// ---------------- comandi ----------------
const dopo = (ms, f) => attese.push(setTimeout(f, ms / M.passo())), mostra = (m, si) => { m.qui = si; m.cv.style.visibility = si ? 'visible' : 'hidden'; };
export function togli() { if (!apri()) return; for (const t of attese) clearTimeout(t); attese = []; for (const m of L) { mostra(m, false); m.cv.getAnimations().forEach(a => a.cancel()); foglio(m.tipo, 'riposo'); foglio(m.tipo, 'mossa'); } }
export function metti() { if (!apri()) return; for (const t of attese) clearTimeout(t); attese = []; for (const m of L) { m.cv.getAnimations().forEach(a => a.cancel()); mostra(m, true); } vai(); }
// arrivano mentre si aprono le mani: Nibiru con un balzo; l'altro scende dall'alto tra le piume, dentro un lampo dorato
export function entra(suo, ms) {
  if (!apri()) return; const m = L[suo ? 1 : 0], q = cam.q, v = M.passo(), { x, y } = m, an = (K, d) => m.cv.animate(K, { duration: d / v, fill: 'backwards' }), r = s => (ms + s) / 1000;
  if (!suo) { dopo(ms, () => { mostra(m, true); m.che = 'riposo'; m.da = null; m.t0 = performance.now(); an([{ transform: `translate(${-20 * q}px, ${-95 * q}px) scale(1.12)`, opacity: 0, easing: 'cubic-bezier(.5, 0, .9, .6)' }, { opacity: 1, offset: .25 }, { transform: 'none', offset: .56, easing: 'ease-out' }, { transform: 'scale(1.06, .90)', offset: .72, easing: 'ease-in-out' }, { transform: 'none' }], 330); vai(); }); dopo(ms + 185, () => X.fumo(x, y - .12, { w: 1.55, h: 1.1, a: .17, c: [.80, .74, .68] })); return; }
  const LUCE = [[1, .86, .42], [1, .95, .70]];
  X.sciame(3.2, Array.from({ length: X.quanti(54) }, () => { const a = rr(0, 6.283), d = rr(.05, .5); return { x: x + .25 + Math.cos(a) * d, y: y + .42 + Math.sin(a) * d * .7, z: rr(.5, 1.1), vx: rr(-.5, .5), vy: rr(-.45, .15), vz: rr(-.25, .1), at: .5, g: .10, v: rr(1.1, 2.5), r: rr(0, .32), d0: rr(6, 11), d1: rr(5, 9), a: .95, en: .06, us: .8, k: 24, c: Math.random() < .55 ? [.93, .94, 1] : [.60, .65, .76], s: rr(0, 40), ro: rr(0, 6), vr: rr(-1.4, 1.4) }; }), r(0));
  X.luce(x + .1, y + .16, .1, { r: 90, r1: 205, dur: 1.15, c: LUCE[0], a: 1.15, b: .9, picco: .22, rit: r(150) }); X.luce(x + .12, y + .20, .3, { r: 60, r1: 118, dur: .8, c: LUCE[1], a: 1.1, b: 1, picco: .16, rit: r(260) });
  X.sciame(2.4, Array.from({ length: X.quanti(40) }, () => { const a = rr(0, 6.283), w = rr(.3, 1.6); return { x: x + .1, y: y + .2, z: .4, vx: Math.cos(a) * w, vy: Math.sin(a) * w, vz: rr(.1, 1.1), at: 1.3, g: .7, v: rr(.6, 1.7), r: rr(0, .15), d0: rr(4, 8), d1: 1.5, a: 1, c: LUCE[Math.random() * 2 | 0], b: 1 }; }), r(280));
  dopo(ms + 300, () => { mostra(m, true); m.che = 'mossa'; m.da = null; m.t0 = performance.now() - 3 / FPS * 1000; an([{ transform: `translate(${74 * q}px, ${-112 * q}px) scale(1.16)`, opacity: 0, easing: 'linear' }, { opacity: 1, offset: .1 }, { transform: `translate(${66 * q}px, ${-92 * q}px) scale(1.13)`, offset: .28, easing: 'cubic-bezier(.45, 0, .5, 1)' }, { transform: 'none' }], 1330); vai(); });
}
// fine del duello: chi perde si accuccia e resta così, l'altro festeggia quando arriva la scritta
export function sconfitto(suo, ms) {
  if (!apri()) return; const p = L[suo ? 1 : 0], v = L[suo ? 0 : 1]; foglio(p.tipo, 'triste'); if (!ms) { mostra(p, true); mostra(v, true); p.che = 'triste'; p.da = null; p.t0 = performance.now() - 5000; vai(); return; }
  for (const t of attese) clearTimeout(t); attese = []; for (const m of L) if (!m.qui) mostra(m, true); // resa prima che fossero arrivati
  dopo(ms, () => cambia(p, 'triste')); dopo(ms + 2300, () => { v.volte = 2; cambia(v, 'mossa'); });
}
export function vivo() { for (const m of L) if (m.che !== 'riposo') { m.che = 'riposo'; m.volte = 0; m.da = null; m.t0 = performance.now(); } vai(); }
