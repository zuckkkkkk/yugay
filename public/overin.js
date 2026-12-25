// Evocazione dei mostri overframe (rarità Overframe e Starlight), rifatta da zero sui tempi del video di Federico (Master Duel):
// la carta esce dalla luce ondeggiando, diventa bianca, il mostro ne esce a tutto schermo mentre le linee della cornice si allargano,
// fulmini, nome e stelle; poi la carta vola sopra la sua zona, barcolla e si schianta sul Terreno.
// Le sagome dei mostri sono public/img/over/NN-s.webp (strumenti/build_sagome.py).
import { el, esc, cardImg } from './util.js';
import { CARDS } from './carddata.mjs';
import { baseFor } from './rarity.js';
import { RAR, OVER } from './shared/rarity.mjs';
import { wait } from './scene.js';

export const isOver = (code, r) => !!(r && RAR[r] && RAR[r].over && OVER.includes(code) && (CARDS[code] || {}).kind === 'monster');
const COL = { fusion: '#c45cff', link: '#4ac8ff', synchro: '#3cffd2', xyz: '#ffd23a', normal: '#ffb84a' };
export const TIME = { flutter: 260, cut: 1560, fade: 170, cutBreve: 1440, fadeBreve: 130 }; // millisecondi, misurati sui video (breve = dentro un'evocazione dall'Extra Deck)

// immagini pronte prima che servano: sagoma, carta grande e carta piccola già ricolorate
const ready = new Map();
export function preload(code, r) {
  if (!isOver(code, r)) return Promise.resolve();
  const k = code + r; if (ready.has(k)) return ready.get(k);
  const subj = subject(code), p = Promise.all([subj.decode().catch(() => {}), baseFor(code, r, true), baseFor(code, r, false)]).then(([, u]) => u);
  ready.set(k, p); return p;
}
const shapes = new Map();
function subject(code) { let i = shapes.get(code); if (!i) { i = new Image(); i.src = `img/over/${code}-s.webp`; shapes.set(code, i); } return i; }

// linee della cornice (misure della carta 900x1312)
const FRAME = '<svg class="fr" viewBox="0 0 900 1312" preserveAspectRatio="none"><path d="M6 6H894V1306H6ZM58 54H842V134H58ZM104 236H796V924H104ZM48 966H852V1244H48Z"/></svg>';
const rnd = (a, b) => a + Math.random() * (b - a);

// anello di energia: si disegna una volta sola e poi si ingrandisce, così anche i telefoni non fanno fatica
function ring(col) {
  const c = document.createElement('canvas'); c.className = 'ring'; c.width = c.height = 420; const g = c.getContext('2d');
  g.translate(210, 210); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  // ciuffi di fumo luminoso: ogni arco è fatto di tanti fili vicini che si aprono verso la coda
  for (let i = 0; i < 22; i++) {
    const a = rnd(0, 6.3), R = rnd(132, 176), l = rnd(.5, 1.5), m = rnd(-22, 26), f = rnd(0, 6);
    for (let j = 0; j < 9; j++) {
      g.strokeStyle = j === 4 ? '#fff' : col; g.globalAlpha = j === 4 ? .3 : .16; g.lineWidth = j === 4 ? 1.6 : 5; g.beginPath();
      for (let k = 0; k <= 22; k++) { const u = k / 22, t = a + l * u, q = R + Math.sin(u * 3.1 + f) * 9 + m * u * u + (j - 4) * 4.4 * u; g.lineTo(Math.cos(t) * q, Math.sin(t) * q); } g.stroke();
    }
  }
  return c;
}
// un fulmine a segmenti spezzati
function bolt(g, x, y, a, len) {
  const P = [[x, y]]; for (let d = 0; d < len;) { const s = rnd(8, 26); d += s; const b = a + rnd(-.9, .9); x += Math.cos(b) * s; y += Math.sin(b) * s; P.push([x, y]); }
  for (const [w, c] of [[7, '#9fc4ff55'], [2.4, '#ffffff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); P.forEach(p => g.lineTo(...p)); g.stroke(); }
}
// la carta che sventola come un foglio: strisce orizzontali spostate da un'onda che si spegne
function flutter(cv, img, t) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, h = H * .62, w = h * 900 / 1312, N = 40, k = 1 - t, e = k * k;
  g.clearRect(0, 0, W, H); if (!img) return;
  g.save(); g.translate(W / 2, H / 2); g.rotate(e * 1.5); g.scale(1 - .35 * e, 1);
  for (let i = 0; i < N; i++) {
    const v = i / N, off = Math.sin(v * 6.5 + t * 5) * w * .17 * k, sh = 1 - .2 * k * Math.cos(v * 6.5 + t * 5);
    g.drawImage(img, 0, v * img.naturalHeight, img.naturalWidth, img.naturalHeight / N, -w / 2 * sh + off, -h / 2 + v * h, w * sh, h / N + 1);
  }
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(255,255,255,${.35 + .65 * e})`; g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, W, H); g.restore();
}

// la scena; mount(classe, html) crea l'elemento, wait è l'attesa che si può saltare
export async function cutIn({ code, r, kind, mount, wait, play, breve }) { // breve: la carta è già uscita dalla luce nella scena di evocazione
  const D = CARDS[code], sub = D.sub || [], link = sub.includes('Link'), xyz = sub.includes('Xyz'), n = Math.min(13, D.level || 0);
  const url = await Promise.race([preload(code, r), new Promise(ok => setTimeout(ok, 900))]);
  const img = new Image(); if (url) { img.src = url; await img.decode().catch(() => {}); }
  const sj = subject(code); if (!sj.naturalWidth) await sj.decode().catch(() => {});
  const sc = mount('overin scene k-' + kind, `<div class="bg"></div><canvas class="fly"></canvas><div class="wisps"></div>
    <div class="frames">${FRAME.repeat(4)}</div><div class="mon"><div class="wc"></div></div><canvas class="zap"></canvas><div class="fl"></div>
    <div class="plate"><div class="lv">${link ? `<span class="lk">LINK-${D.level}</span>` : Array.from({ length: n }, (_, i) => `<b class="${xyz ? 'rk' : ''}" style="--i:${i}">${xyz ? '✪' : '★'}</b>`).join('')}</div>
    <div class="nm"><span>${esc(D.name)}</span></div><div class="sv"><span>ATK ${D.atk ?? 0}${link ? '' : ' DEF ' + (D.def ?? 0)}</span></div></div>`);
  sc.style.setProperty('--c', COL[kind] || COL.normal);
  const W = innerWidth, H = innerHeight, mon = sc.querySelector('.mon'), wc = sc.querySelector('.wc');
  // il mostro riempie lo schermo, il più grande possibile senza uscire; in basso lo copre la targa col nome
  const iw = sj.naturalWidth || 1, ih = sj.naturalHeight || 1, q = Math.min(W * (W > H ? .82 : 1.06) / iw, H * (W > H ? .86 : .72) / ih), bot = W > H ? H * .93 : Math.min(H * .84, H * .5 + ih * q * .56);
  Object.assign(mon.style, { width: iw * q + 'px', height: ih * q + 'px', left: (W - iw * q) / 2 + 'px', top: bot - ih * q + 'px' });
  const pic = sj.cloneNode(); pic.className = 'pic'; mon.prepend(pic); wc.style.webkitMaskImage = wc.style.maskImage = `url(${sj.src})`;
  sc.style.setProperty('--pb', Math.max(H * .02, H - bot - H * .015) + 'px'); mon.before(ring(COL[kind] || COL.normal));
  const w = sc.querySelector('.wisps'); for (let i = 0; i < 26; i++) { const s = el('i'); s.style.cssText = `--a:${rnd(0, 360)}deg;--d:${rnd(0, 1.2)}s;--l:${rnd(.8, 1.8)}s;--s:${rnd(2, 6)}px;--q:${rnd(16, 60)}vmax`; w.append(s); }
  const fly = sc.querySelector('.fly'), z = sc.querySelector('.zap'), dpr = Math.min(1.5, devicePixelRatio || 1);
  fly.width = fly.height = Math.round(Math.min(W, H) * dpr); z.width = Math.round(W * .7); z.height = Math.round(H * .7);
  const g = z.getContext('2d'); g.lineJoin = 'round'; let t0 = performance.now(), done = false, shot = -1;
  const step = now => {
    if (done || !sc.isConnected) return; const t = now - t0;
    if (!breve && t < TIME.flutter + 60) flutter(fly, url ? img : null, Math.max(0, Math.min(1, t / TIME.flutter)));
    // tre scariche di fulmini, come nel video
    const u = t - (breve ? 30 : TIME.flutter), on = [330, 660, 1010].findIndex(x => u >= x && u < x + 90);
    if (on >= 0) { const f = (u / 45) | 0; if (f !== shot) { shot = f; g.clearRect(0, 0, z.width, z.height); const m = mon.getBoundingClientRect(); for (let i = 0; i < 7; i++) bolt(g, (m.left + m.width * rnd(.15, .85)) * .7, (m.top + m.height * rnd(.15, .8)) * .7, rnd(0, 6.3), rnd(40, 170)); } }
    else if (shot >= 0) { shot = -1; g.clearRect(0, 0, z.width, z.height); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  try {
    sc.classList.add('a'); await wait(breve ? 30 : TIME.flutter);
    if (play) play(); sc.classList.add('b'); await wait(breve ? TIME.cutBreve : TIME.cut);
    sc.classList.add('c'); await wait(breve ? TIME.fadeBreve : TIME.fade);
  } finally { done = true; if (!sc.classList.contains('c')) sc.remove(); else setTimeout(() => sc.remove(), 60); }
}

// la carta grande al centro vola sopra la zona, resta sospesa barcollando con la sua ombra sotto, poi si schianta
export const LAND_OVER = 1.12; // secondi fino allo schianto
export function overLand(cardEl, code, kind, foil, fx) {
  const r = cardEl.getBoundingClientRect(); if (!r.width) return 0;
  const h = Math.min(innerHeight * .6, innerWidth * .46 * 1312 / 900 * (innerWidth < innerHeight ? 1.5 : 1)), w = h * 900 / 1312, L = LAND_OVER * 1000, cx = innerWidth / 2, cy = innerHeight * .46;
  const def = cardEl.classList.contains('def'), k = Math.max(r.width, r.height * 900 / 1312) / w * (def ? .8 : 1), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, up = r.height * .85;
  const f = fx('flycard over', '', L + 260); f.style.backgroundImage = `url(${cardImg(code, true)})`; foil(f, code, +cardEl.dataset.uid);
  Object.assign(f.style, { left: cx - w / 2 + 'px', top: cy - h / 2 + 'px', width: w + 'px', height: h + 'px' });
  const T = (x, y, s, a = 0, b = 0, c = 0) => `translate(${x}px, ${y}px) perspective(700px) rotateX(${a}deg) rotateY(${b}deg) rotateZ(${c}deg) scale(${s})`, d = (def ? 90 : 0) + (cardEl.classList.contains('vs') ? 180 : 0); // sul lato avversario è girata verso di lui
  cardEl.style.visibility = 'hidden';
  f.animate([
    { transform: T(0, 0, .82), filter: 'brightness(2.6)', offset: 0, easing: 'ease-out' }, { transform: T(0, 0, .96, 4, -5), filter: 'none', offset: .27, easing: 'cubic-bezier(.5,0,.3,1)' },
    { transform: T(dx, dy - up, k * 1.32, 16, 10, d - 3), offset: .56, easing: 'ease-in-out' }, { transform: T(dx, dy - up * 1.08, k * 1.36, 8, -14, d + 4), offset: .72, easing: 'ease-in-out' },
    { transform: T(dx, dy - up * 1.02, k * 1.34, 18, 9, d - 2), offset: .86, easing: 'cubic-bezier(.7,0,1,.6)' }, { transform: T(dx, dy, k, 0, 0, d), filter: 'brightness(1.5)', offset: 1 }], { duration: L, fill: 'forwards' });
  const sh = fx('oshadow', '', L); Object.assign(sh.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  sh.animate([{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 0, transform: 'scale(1.3)', offset: .42 }, { opacity: .6, transform: 'scale(1)', offset: .58 }, { opacity: .6, transform: 'scale(1)', offset: .86 }, { opacity: .9, transform: 'scale(1.03)' }], { duration: L, fill: 'forwards' });
  setTimeout(() => {
    cardEl.style.visibility = ''; f.remove();
    const b = fx('overburst k-' + kind, `<i class="ri"></i><i class="sp"></i><i class="bx"></i><i class="x1"></i><i class="x2"></i>${Array.from({ length: 16 }, (_, i) => `<s style="--a:${i * 22.5 + rnd(-8, 8)}deg;--h:${rnd(.7, 1.35)}"></s>`).join('')}`, 1300);
    b.style.setProperty('--c', COL[kind] || COL.normal); b.style.setProperty('--w', r.width + 'px'); b.style.setProperty('--h0', r.height + 'px');
    Object.assign(b.style, { left: r.left + r.width / 2 + 'px', top: r.top + r.height / 2 + 'px' });
    wobble(cardEl);
  }, L);
  return L + 1150;
}
// la carta appena caduta barcolla sul Terreno e poi si ferma
export function wobble(cardEl) {
  const base = getComputedStyle(cardEl).transform, b = base === 'none' ? '' : base + ' ', K = [[0, 0, 0, 1.12], [20, -20, -8, 1.16], [-16, 19, 7, 1.14], [14, -15, -6, 1.11], [-10, 12, 4.5, 1.08], [7, -8, -3, 1.05], [-4, 4, 1.5, 1.02], [0, 0, 0, 1]];
  // translateZ: nel campo in 3D la carta inclinata non deve infilarsi sotto il tappeto
  return cardEl.animate(K.map(([x, y, z, s]) => ({ transform: `${b}translateZ(${s === 1 ? 0 : 16}px) perspective(400px) rotateX(${x}deg) rotateY(${y}deg) rotateZ(${z}deg) scale(${s})` })), { duration: 1200, easing: 'ease-in-out' });
}
// la scena sopra al campo; intera = parte dalla carta ferma, altrimenti la carta è appena uscita dalla luce dell'evocazione
const sopra = (cls, html) => { const e = el('div', 'fx ' + cls, html); document.getElementById('fx').append(e); return e; };
export const taglio = (code, r, kind, play, intera) => cutIn({ code, r, kind, wait, play, breve: !intera, mount: sopra });
