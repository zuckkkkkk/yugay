// Rarità sulle carte: nome ricolorato (argento/oro/arcobaleno) disegnato su canvas a partire dall'immagine
// della carta, più gli strati di effetto (foil, stelle, schegge, rilievo...) fatti in CSS (style.css, .rfx).
// Tutto ricreato da zero: Dueling Nexus e il TCG solo come riferimento.
import { RAR, RARITIES, lessonPoints } from './shared/rarity.mjs';
import { api, cardImg } from './util.js';

// ---------- portafoglio (punti, lezioni già pagate, rarità sbloccate) ----------
export const W = { points: 0, claimed: [], owned: {}, loaded: false };
const setW = w => { Object.assign(W, { points: w.points || 0, claimed: w.claimed || [], owned: w.owned || {}, loaded: true }); document.dispatchEvent(new CustomEvent('wallet')); return W; };
export async function loadWallet() { try { return setW(await api('/api/wallet')); } catch { return W; } }
export async function claimLesson(id) { const r = await api('/api/wallet/claim', { lesson: id }); setW(r); return r.gained || 0; }
export async function buyRarity(code, rarity) { return setW(await api('/api/wallet/buy', { code, rarity })); }
export const owns = (code, r) => r === 'c' || (W.owned[code] || []).includes(r);
export { RAR, RARITIES, lessonPoints };

// ---------- nome ricolorato ----------
const NAME_BOX = [0.061, 0.040, 0.831, 0.114]; // x0,y0,x1,y1 sulla carta (cornice DuelingBook)
const STOPS = {
  gold: [[0, [255, 247, 200]], [0.42, [244, 200, 70]], [0.58, [205, 145, 30]], [1, [118, 74, 0]]],
  silver: [[0, [255, 255, 255]], [0.42, [226, 230, 238]], [0.58, [168, 176, 188]], [1, [88, 96, 110]]],
};
const lerp = (a, b, t) => a + (b - a) * t;
function grad(stops, t) {
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [t0, c0] = stops[i - 1], [t1, c1] = stops[i]; const k = (t - t0) / (t1 - t0); return c0.map((v, j) => lerp(v, c1[j], k)); }
  return stops[stops.length - 1][1];
}
function hsl(h, s, l) { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; }
const cache = new Map(), waiting = new Map();
export function nameKey(code, color, big) { return code + '|' + color + '|' + (big ? 'b' : 't'); }
export function recolored(code, color, big) {
  const key = nameKey(code, color, big);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (waiting.has(key)) return waiting.get(key);
  const p = new Promise(res => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth, h = img.naturalHeight, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
        const x0 = Math.round(NAME_BOX[0] * w), y0 = Math.round(NAME_BOX[1] * h), x1 = Math.round(NAME_BOX[2] * w), y1 = Math.round(NAME_BOX[3] * h);
        const id = g.getImageData(x0, y0, x1 - x0, y1 - y0), D = id.data, n = D.length / 4;
        const lum = new Float32Array(n); const hist = new Uint32Array(256);
        for (let i = 0; i < n; i++) { const L = 0.299 * D[i * 4] + 0.587 * D[i * 4 + 1] + 0.114 * D[i * 4 + 2]; lum[i] = L; hist[L | 0]++; }
        let acc = 0, med = 128; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n / 2) { med = v; break; } }
        let dark = 0, light = 0; for (let i = 0; i < n; i++) { if (lum[i] < med - 70) dark++; else if (lum[i] > med + 70) light++; }
        const darkText = dark >= light;
        // altezza delle lettere: righe con molti pixel di testo
        const bw = x1 - x0, bh = y1 - y0, rows = new Uint32Array(bh);
        const alpha = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const a = darkText ? (med - lum[i] - 30) / Math.max(40, med * 0.55) : (lum[i] - med - 30) / Math.max(40, (255 - med) * 0.55);
          alpha[i] = a <= 0 ? 0 : a >= 1 ? 1 : a; if (alpha[i] > 0.5) rows[(i / bw) | 0]++;
        }
        let ty0 = 0, ty1 = bh - 1; while (ty0 < bh && rows[ty0] < bw * 0.01) ty0++; while (ty1 > ty0 && rows[ty1] < bw * 0.01) ty1--;
        const th = Math.max(1, ty1 - ty0);
        // contorno scuro sottile attorno alle lettere, come i nomi argento/oro stampati
        const rad = Math.max(1, Math.round(w / 500));
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
          const i = y * bw + x; if (alpha[i] > 0.3) continue;
          let m = 0;
          for (let dy = -rad; dy <= rad && m < 0.6; dy++) { const yy = y + dy; if (yy < 0 || yy >= bh) continue; for (let dx = -rad; dx <= rad; dx++) { const xx = x + dx; if (xx < 0 || xx >= bw) continue; const v = alpha[yy * bw + xx]; if (v > m) m = v; } }
          if (m >= 0.6) { const k = i * 4, f = 0.35; D[k] = D[k] * f + 30 * (1 - f); D[k + 1] = D[k + 1] * f + 18 * (1 - f); D[k + 2] = D[k + 2] * f + 8 * (1 - f); }
        }
        for (let i = 0; i < n; i++) {
          const a = alpha[i]; if (!a) continue;
          const y = (i / bw) | 0, x = i % bw, t = Math.min(1, Math.max(0, (y - ty0) / th));
          let c;
          if (color === 'rainbow') { const s = grad(STOPS.silver, t), r = hsl((x / bw) * 300 + 180 * t, 0.85, 0.72); c = s.map((v, j) => v * 0.45 + r[j] * 0.55); }
          else c = grad(STOPS[color] || STOPS.silver, t);
          // un filo di ombra sotto le lettere chiare sulle cornici chiare
          const k = i * 4; D[k] = lerp(D[k], c[0], a); D[k + 1] = lerp(D[k + 1], c[1], a); D[k + 2] = lerp(D[k + 2], c[2], a);
        }
        g.putImageData(id, x0, y0);
        cv.toBlob(b => { const u = URL.createObjectURL(b); cache.set(key, u); waiting.delete(key); res(u); }, 'image/webp', 0.92);
      } catch (e) { waiting.delete(key); res(null); }
    };
    img.onerror = () => { waiting.delete(key); res(null); };
    img.src = cardImg(code, big);
  });
  waiting.set(key, p); return p;
}

// ---------- strati di effetto ----------
// big = usa l'immagine grande (dettagli, costruttore); el = elemento con lo sfondo della carta
export function applyRar(el, code, r, big, target) {
  el.querySelectorAll(':scope > .rfx').forEach(x => x.remove());
  for (const c of [...el.classList]) if (c.startsWith('rar-')) el.classList.remove(c);
  if (!r || r === 'c' || !RAR[r]) return el;
  el.classList.add('rar', 'rar-' + r);
  const fx = document.createElement('div'); fx.className = 'rfx';
  fx.innerHTML = '<i class="fa"></i><i class="ff"></i><i class="fr"></i>';
  fx.style.setProperty('--img', `url(${cardImg(code, big)})`);
  // posizione a caso del riflesso, così le carte vicine non brillano tutte insieme
  fx.style.setProperty('--d', (-(code.charCodeAt(code.length - 1) % 7) * 0.7).toFixed(1) + 's');
  el.append(fx);
  const col = RAR[r].nameColor;
  if (col) {
    const key = nameKey(code, col, big);
    const t = target || el, set = u => { if (!u) return; if (t.tagName === 'IMG') t.src = u; else t.style.backgroundImage = `url(${u})`; };
    if (cache.has(key)) set(cache.get(key)); else recolored(code, col, big).then(set);
  }
  return el;
}
