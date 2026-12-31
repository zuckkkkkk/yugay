// Scena dell'apertura buste: tunnel di luce, busta sul palco, fulmini, strappo, pioggia di luce, bagliori delle carte rare.
// Tutto disegnato qui, su due tele: una dietro le carte e una davanti. La sequenza e i tempi ricalcano Master Duel.
// Livelli: 0 = normale (blu), 1 = oro, 2 = arcobaleno, 3 = arcobaleno con primo piano della carta (Overframe, Starlight)
import { play } from './sound.js';

const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a)), out = k => 1 - (1 - k) ** 3, inn = k => k * k * k, io = k => k * k * (3 - 2 * k);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const TEAR = .062; // altezza della banda zigrinata che si strappa
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };
const sprites = {};
function sprite(name, w, h, draw) { return sprites[name] || (sprites[name] = (c => (draw(c.getContext('2d')), c))(canvas(w, h))); }
const dot = col => sprite('dot' + col, 64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.18, col); g.addColorStop(1, 'transparent'); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const star = col => sprite('star' + col, 64, 64, x => { x.globalCompositeOperation = 'lighter'; x.drawImage(dot(col), 20, 20, 24, 24); x.fillStyle = '#fff'; for (let i = 0; i < 2; i++) { x.beginPath(); if (i) { x.moveTo(0, 32); x.quadraticCurveTo(30, 31, 32, 28); x.quadraticCurveTo(34, 31, 64, 32); x.quadraticCurveTo(34, 33, 32, 36); x.quadraticCurveTo(30, 33, 0, 32); } else { x.moveTo(32, 0); x.quadraticCurveTo(31, 30, 28, 32); x.quadraticCurveTo(31, 34, 32, 64); x.quadraticCurveTo(33, 34, 36, 32); x.quadraticCurveTo(33, 30, 32, 0); } x.fill(); } });
const streak = hue => sprite('streak' + hue, 32, 256, x => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, `hsla(${hue},100%,75%,0)`); g.addColorStop(.25, `hsla(${hue},100%,78%,.55)`); g.addColorStop(1, `hsla(${hue},100%,60%,0)`); x.fillStyle = g; for (const [w, a] of [[26, .16], [14, .3], [6, .7]]) { x.globalAlpha = a; x.fillRect(16 - w / 2, 0, w, 256); } const k = x.createLinearGradient(0, 20, 0, 230); k.addColorStop(0, '#fff0'); k.addColorStop(.3, '#fff'); k.addColorStop(1, '#fff0'); x.globalAlpha = .9; x.fillStyle = k; x.fillRect(15, 0, 2, 256); });
// colore della pioggia di luce in base alla posizione (0 sinistra, 1 destra)
const hueAt = (lv, x) => lv === 0 ? 232 + 10 * Math.sin(x * 40) : lv === 1 ? 46 + 6 * Math.sin(x * 40) : Math.round((325 - 300 * x) / 6) * 6;

export function packScene(host, { image, levels, art, onState, onCards }) {
  const back = canvas(1, 1), front = canvas(1, 1); back.className = 'po-back'; front.className = 'po-front'; host.append(back, front);
  const b = back.getContext('2d'), f = front.getContext('2d'), many = levels.length > 1;
  const img = new Image(); img.src = image; const arts = art.map(u => { if (!u) return null; const o = { c: null }, i = new Image(), m = new Image(); let n = 0;
    // ritaglia finestra e personaggio con la maschera overframe (bianco = da tenere)
    const ok = () => { if (++n < 2) return; const w = m.naturalWidth, h = m.naturalHeight, q = canvas(w, h), x = q.getContext('2d', { willReadFrequently: true }); x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, w, h); for (let j = 0; j < d.data.length; j += 4) d.data[j + 3] = d.data[j]; x.putImageData(d, 0, 0); const c = canvas(900, 1312), y = c.getContext('2d'); y.drawImage(i, 0, 0, 900, 1312); y.globalCompositeOperation = 'destination-in'; y.drawImage(q, 0, 0, 900, 1312); o.c = c; };
    i.onload = m.onload = ok; i.src = u; m.src = u.replace('.webp', '-m.webp'); return o; });
  let W = 0, H = 0, D = 1, bg = null, raf = 0, alive = true, state = 'warp', t0 = performance.now(), last = t0, k = 0, fired = 0, bolts = [], parts = [], rings = [], sweepAt = 0, cards = null;
  const lv = () => levels[k] || 0, now = () => performance.now();
  const rays = Array.from({ length: 110 }, () => ({ a: rnd(TAU), w: rnd(.004, .03), o: rnd(.35), s: rnd(.4, 1) })), conf = Array.from({ length: 60 }, () => ({ a: rnd(TAU), v: rnd(.3, 1.2), o: rnd(1), c: ['#ffd56b', '#9fe8ff', '#b88cff', '#ffffff'][rnd(4) | 0], s: rnd(3, 9) }));
  const beams = Array.from({ length: 120 }, () => ({ x: rnd(-.02, 1.02), w: rnd(.002, .022), a: rnd(.12, .6), p: rnd(TAU), v: rnd(1, 5) })), runs = Array.from({ length: 38 }, () => ({ x: rnd(1), o: rnd(1), v: rnd(.6, 1.6), h: rnd(.35, .9), w: rnd(.012, .035) }));

  function size() {
    const r = host.getBoundingClientRect(); D = Math.min(1.75, window.devicePixelRatio || 1); if (r.width * r.height * D * D > 2.6e6) D = Math.sqrt(2.6e6 / (r.width * r.height));
    W = r.width; H = r.height; for (const c of [back, front]) { c.width = W * D; c.height = H * D; } b.setTransform(D, 0, 0, D, 0, 0); f.setTransform(D, 0, 0, D, 0, 0); bg = [stage(false), stage(true)];
  }
  // il palco: buio viola, nuvole in alto, una lama di luce all'orizzonte, pavimento lucido
  function stage(warm) {
    const c = canvas(W / 2, H / 2), x = c.getContext('2d'); x.scale(.5, .5); const hy = H * .56;
    let g = x.createLinearGradient(0, 0, 0, hy); g.addColorStop(0, '#120c26'); g.addColorStop(.7, '#1c1238'); g.addColorStop(1, '#3a3050'); x.fillStyle = g; x.fillRect(0, 0, W, hy);
    x.globalCompositeOperation = 'lighter'; const col = warm ? ['255,170,90', '190,110,50'] : ['120,170,215', '60,95,150'];
    for (let i = 0; i < 150; i++) { const s = i % 2 ? 1 : -1, d = rnd() ** 1.5, px = W / 2 + s * mix(W * .62, W * .16, d), py = rnd(-.05, .24) * H * (1.2 - d), r = rnd(.05, .16) * Math.max(W, H) * .8; const q = x.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, `rgba(${col[i % 3 ? 1 : 0]},${rnd(.03, .1)})`); q.addColorStop(1, 'transparent'); x.fillStyle = q; x.save(); x.translate(px, py); x.scale(1.9, .55); x.translate(-px, -py); x.fillRect(px - r, py - r, r * 2, r * 2); x.restore(); }
    x.globalCompositeOperation = 'source-over'; for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(90,80,170,.05)'; x.fillRect(W * (.36 + i * .07), 0, W * .035, hy); }
    g = x.createLinearGradient(0, hy, 0, H); g.addColorStop(0, '#6d6d78'); g.addColorStop(.06, '#26242c'); g.addColorStop(.3, '#0a080e'); g.addColorStop(1, '#1d1033'); x.fillStyle = g; x.fillRect(0, hy, W, H - hy);
    x.strokeStyle = 'rgba(150,110,220,.10)'; for (let i = -26; i <= 26; i++) { x.beginPath(); x.moveTo(W / 2 + i * W * .03, hy + 8); x.lineTo(W / 2 + i * W * .11, H); x.stroke(); }
    x.globalCompositeOperation = 'lighter'; for (const [rx, ry, a] of [[.62, .012, 1], [.55, .035, .5], [.5, .1, .22]]) { x.save(); x.translate(W / 2, hy); x.scale(W * rx, H * ry); const q = x.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(.6, `rgba(225,225,245,${a * .5})`); q.addColorStop(1, 'transparent'); x.fillStyle = q; x.fillRect(-1, -1, 2, 2); x.restore(); }
    return c;
  }
  const paintBg = () => b.drawImage(bg[(many ? Math.max(...levels) : lv()) >= 2 ? 1 : 0], 0, 0, W, H);
  // il tunnel blu dell'inizio
  function warp(t, a) {
    if (a <= 0) return; b.save(); b.globalAlpha = a; const R = Math.hypot(W, H) / 2, cx = W / 2, cy = H * .47; b.translate(cx, cy);
    let g = b.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, '#5ff5ff'); g.addColorStop(.22, '#1595dd'); g.addColorStop(.6, '#07408f'); g.addColorStop(1, '#021238'); b.fillStyle = g; b.fillRect(-cx, -cy, W, H);
    b.globalCompositeOperation = 'lighter'; g = b.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(.35, 'rgba(90,225,255,.5)'); g.addColorStop(1, 'rgba(40,120,255,.12)'); b.fillStyle = g; b.beginPath();
    for (const r of rays) { const p = (r.o + t * r.s * 1.7) % 1, q0 = R * p * .5, q1 = R * (.35 + p), w = r.w * (1 - p * .4); b.moveTo(Math.cos(r.a) * q0, Math.sin(r.a) * q0); b.lineTo(Math.cos(r.a - w) * q1, Math.sin(r.a - w) * q1); b.lineTo(Math.cos(r.a + w) * q1, Math.sin(r.a + w) * q1); b.closePath(); } b.fill();
    for (const c of conf) { const p = (c.o + t * c.v) % 1, q = R * p; b.globalAlpha = a * (1 - p) * .9; b.save(); b.rotate(c.a); b.fillStyle = c.c; b.fillRect(q, -c.s * .2, c.s * (1 + p * 2), c.s * .4); b.restore(); }
    b.globalAlpha = a; const m = mix(.16, .5, io(seg(t, .1, .55))) * Math.min(W, H); g = b.createRadialGradient(0, 0, 0, 0, 0, m); g.addColorStop(0, '#fff'); g.addColorStop(.35, 'rgba(225,255,255,.85)'); g.addColorStop(1, 'transparent'); b.fillStyle = g; b.fillRect(-m, -m, m * 2, m * 2); b.restore();
  }
  function frame(x, y, w, h, level, t, a = 1) { // cornice luminosa delle buste fortunate
    if (!level) return; let s = '#ffe27a'; if (level > 1) { if (b.createConicGradient) { s = b.createConicGradient(t * 2.4, x, y); for (let i = 0; i <= 8; i++) s.addColorStop(i / 8, `hsl(${i * 45},100%,66%)`); } else s = `hsl(${t * 160 % 360},100%,66%)`; }
    b.save(); b.globalCompositeOperation = 'lighter'; b.strokeStyle = s; const p = .8 + .2 * Math.sin(t * 5); for (const [lw, o] of [[.16, .10], [.09, .22], [.045, .55], [.018, 1]]) { b.globalAlpha = a * o * p; b.lineWidth = Math.max(1.5, lw * w); b.strokeRect(x - w / 2, y - h / 2, w, h); } b.restore();
  }
  function pack(x, y, w, { spin = 1, white = 0, level = 0, t = 0, cut = 0, refl = 1, alpha = 1 } = {}) {
    const h = w * 1337 / 720, top = cut ? TEAR : 0, sw = w * Math.abs(spin), ok = img.complete && img.naturalWidth; b.save(); b.globalAlpha = alpha;
    if (ok) { const iw = img.naturalWidth, ih = img.naturalHeight; if (refl > 0 && y + h / 2 < H) { b.save(); b.translate(x, y + h / 2); b.scale(1, -1); b.globalAlpha = .3 * refl * alpha; b.drawImage(img, 0, ih * .6, iw, ih * .4, -sw / 2, -h * .4, sw, h * .4); b.restore(); const g = b.createLinearGradient(0, y + h / 2, 0, y + h * .9); g.addColorStop(0, 'rgba(12,9,18,.15)'); g.addColorStop(1, 'rgba(14,10,22,.96)'); b.fillStyle = g; b.fillRect(x - sw / 2 - 1, y + h / 2, sw + 2, h * .41); }
      b.drawImage(img, 0, ih * top, iw, ih * (1 - top), x - sw / 2, y - h / 2 + h * top, sw, h * (1 - top)); }
    if (white > 0) { b.globalAlpha = white * alpha; b.fillStyle = '#fff'; b.fillRect(x - sw / 2, y - h / 2 + h * top, sw, h * (1 - top)); }
    b.restore(); frame(x, y, sw, h, level, t, alpha); return h;
  }
  const packW = () => Math.min(H * .5 * 720 / 1337, W * .62);
  const slots = () => { const n = levels.length, cols = Math.ceil(n / 2), st = Math.min(W * .92 / (cols + .6), H * .27), w = st * .86; return levels.map((_, i) => { const row = i < cols ? 1 : 0, c = row ? i : i - cols; return { x: W / 2 + (c - (cols - 1) / 2 + (row ? -.2 : .3)) * st, y: H * (row ? .5 : .5 - .5 * w * .5 / H * 1.2) , w: w * (row ? 1 : .94), row }; }); };
  function openText(t, a) { b.save(); b.shadowColor = '#000'; b.shadowBlur = 8; b.globalAlpha = a * (.65 + .35 * Math.sin(t * 4)); b.fillStyle = '#fff'; b.font = `800 ${Math.max(17, Math.min(W, H) * .04)}px system-ui, sans-serif`; b.textAlign = 'center'; const y = H * .5 + (many ? slots()[0].w : packW()) * 1337 / 720 / 2 + H * .115; b.fillText('APRI', W / 2, y); const g = b.createLinearGradient(W / 2 - 120, 0, W / 2 + 120, 0); g.addColorStop(0, '#fff0'); g.addColorStop(.5, '#fff'); g.addColorStop(1, '#fff0'); b.fillStyle = g; b.fillRect(W / 2 - 120, y + 9, 240, 1.5); b.restore(); }
  function allPacks(t, sp, white, gone = 0) { const s = slots(); for (const row of [0, 1]) s.forEach((p, i) => { if (p.row !== row) return; const g = inn(seg(gone, i * .035, i * .035 + .3)); pack(mix(W / 2, p.x, sp) + g * W * 1.3, mix(H * .48, p.y, sp), p.w * mix(1.15, 1, sp), { spin: Math.min(1, .06 + sp * 1.3), white, level: sp > .6 ? levels[i] : 0, t: t + i, refl: 1 - white }); }); }
  function sparks(x, y, r, a, t) { b.save(); b.translate(x, y); b.globalCompositeOperation = 'lighter'; b.strokeStyle = '#ffdc8a'; b.lineWidth = 1.3; for (let i = 0; i < 46; i++) { const an = i * 2.399, l = r * (.7 + .5 * Math.abs(Math.sin(i * 7.7 + t * 6))); b.globalAlpha = a * (.25 + .5 * Math.abs(Math.sin(i * 3.1))); b.beginPath(); b.moveTo(Math.cos(an) * r * .35, Math.sin(an) * r * .35); b.lineTo(Math.cos(an) * l, Math.sin(an) * l); b.stroke(); } b.restore(); }
  // ---------- fulmini ----------
  function addBolt(x, y, red) { const pts = []; for (let i = 0; i <= 9; i++) pts.push([x + (i === 9 ? 0 : rnd(-.022, .022) * W * (1 - i / 14)), y * i / 9]); bolts.push({ x, y, red, pts, t: now() }); for (let i = 0; i < 26; i++) shard(x, y, red ? ['#ff2b45', '#ff5cc8', '#ffffff'] : ['#22e4ff', '#4aa0ff', '#ffffff']); }
  function shard(x, y, cols) { const a = rnd(-Math.PI, 0), v = rnd(.1, .55) * H; parts.push({ x, y, vx: Math.cos(a) * v * 1.3, vy: Math.sin(a) * v, g: H * .9, life: rnd(.4, .9), age: 0, s: rnd(3, 8), c: cols[rnd(cols.length) | 0], k: 'shard', r: rnd(TAU) }); }
  function drawBolts() {
    b.save(); b.globalCompositeOperation = 'lighter';
    for (const l of bolts) { const a = (now() - l.t) / 1000, c = l.red ? '255,40,80' : '40,110,255', v = a < .3 ? 1 - a / .3 * .5 : clamp(1 - (a - .3) / .1); if (a > .9) continue;
      if (v > 0) { let g = b.createLinearGradient(l.x - W * .06, 0, l.x + W * .06, 0); g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(.5, `rgba(${c},${.75 * v})`); g.addColorStop(1, `rgba(${c},0)`); b.fillStyle = g; b.fillRect(l.x - W * .06, 0, W * .12, l.y); b.lineJoin = 'round'; const wob = Math.sin(a * 60) * 3;
        for (const [w, s] of [[13, `rgba(${c},.5)`], [7, `rgba(${l.red ? '255,170,220' : '150,215,255'},.8)`], [3.4, '#fff']]) { b.globalAlpha = v; b.lineWidth = w * (W > 700 ? 1.2 : .75); b.strokeStyle = s; b.beginPath(); l.pts.forEach((p, i) => i ? b.lineTo(p[0] + (i % 2 ? wob : -wob) * (i < 9), p[1]) : b.moveTo(...p)); b.stroke(); }
        b.save(); b.translate(l.x, l.y); b.scale(1, .5); const R = Math.min(W, H) * .22 * out(seg(a, 0, .12)); b.fillStyle = '#fff'; b.globalAlpha = v * .9; b.beginPath(); for (let i = 0; i < 36; i++) { const q = i % 2 ? R * .16 : R * (.45 + .55 * Math.abs(Math.sin(i * 5.3))), an = i / 36 * TAU; b.lineTo(Math.cos(an) * q, Math.sin(an) * q); } b.fill(); b.drawImage(dot(l.red ? '#ff4fa8' : '#58a8ff'), -R * 1.4, -R * 1.4, R * 2.8, R * 2.8); b.restore(); }
      b.globalAlpha = clamp(1 - a / .9) * .8; b.drawImage(dot(l.red ? '#ff4fa8' : '#3f9bff'), l.x - W * .11, l.y - H * .03, W * .22, H * .06); }
    b.restore();
  }
  // ---------- pioggia di luce ----------
  function curtain(t, a, level) {
    if (a <= 0) return; b.save(); b.globalAlpha = a; const g = b.createLinearGradient(0, 0, W, 0); for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `hsl(${hueAt(level, i / 10)},${level === 1 ? 90 : 95}%,${level === 1 ? 17 : 24}%)`); b.fillStyle = g; b.fillRect(0, 0, W, H); b.globalCompositeOperation = 'lighter';
    for (const m of beams) { b.globalAlpha = a * m.a * (.55 + .45 * Math.sin(t * m.v + m.p)); b.fillStyle = `hsl(${hueAt(level, clamp(m.x))},100%,${level === 1 ? 46 : 55}%)`; b.fillRect(m.x * W, 0, m.w * W, H); }
    b.globalAlpha = a; for (const r of runs) { const p = (r.o + t * r.v) % 1, h = r.h * H, w = Math.max(9, r.w * W); b.drawImage(streak(Math.round(hueAt(level, r.x) / 6) * 6), r.x * W - w / 2, mix(H, -h, p), w, h); } b.restore();
  }
  function cone(x, y, w, a) { if (a <= 0) return; b.save(); b.globalCompositeOperation = 'lighter'; const h = H * .3; let g = b.createLinearGradient(0, y, 0, y - h); g.addColorStop(0, `rgba(255,255,255,${.75 * a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); b.fillStyle = g; b.beginPath(); b.moveTo(x - w / 2, y); b.lineTo(x - w * 1.15, y - h); b.lineTo(x + w * 1.15, y - h); b.lineTo(x + w / 2, y); b.fill(); b.globalAlpha = a; b.drawImage(dot('#dff6ff'), x - w * .75, y - w * .22, w * 1.5, w * .44); b.fillStyle = '#fff'; b.fillRect(x - w / 2, y - w * .05, w, w * .09); b.restore(); }
  const floorGlow = (a, level) => { if (a <= 0) return; b.save(); b.globalCompositeOperation = 'lighter'; const y0 = H * .72, n = 12; for (let i = 0; i < n; i++) { const hx = i / (n - 1), R = W / n * 1.9; b.save(); b.translate(hx * W, H * 1.02); b.scale(R, H - y0); const g = b.createRadialGradient(0, 0, 0, 0, 0, 1), h = hueAt(level, hx), L = level === 1 ? 40 : 50; g.addColorStop(0, `hsla(${h},95%,${L}%,${.5 * a})`); g.addColorStop(.5, `hsla(${h},95%,${L}%,${.2 * a})`); g.addColorStop(1, `hsla(${h},95%,${L}%,0)`); b.fillStyle = g; b.fillRect(-1, -1, 2, 1); b.restore(); } b.restore(); };
  // ---------- primo piano per Overframe e Starlight ----------
  function cutin(t) {
    if (t > 1.95) { b.fillStyle = `rgba(255,255,255,${.85 * (1 - seg(t, 1.95, 2.3))})`; b.fillRect(0, 0, W, H); return; }
    const i = arts[k], y0 = H * .5, bh = Math.min(H * .36, W * .72) * out(seg(t, .3, .5)), dark = seg(t, 0, .12) * (1 - seg(t, .42, .7) * .45); b.fillStyle = `rgba(0,0,0,${dark})`; b.fillRect(0, 0, W, H);
    if (t > .3) { const edge = (s, d) => { for (let j = 0; j <= 40; j++) { const q = s > 0 ? j : 40 - j; b.lineTo(q / 40 * W, y0 + s * (bh + d + (q % 2 ? 9 : -5) * Math.sin(q * 12.9 + Math.floor(t * 14)) * H / 500)); } }; b.save(); b.beginPath(); edge(-1, 9); edge(1, 9); b.closePath(); b.fillStyle = '#ffe98a'; b.fill(); b.beginPath(); edge(-1, 0); edge(1, 0); b.closePath(); b.clip(); b.fillStyle = '#fff'; b.fillRect(0, 0, W, H);
      if (i && i.c) { const S = [50, 40, 800, 880], F = 880 / 800, z = mix(1.12, 1.02, seg(t, .3, 2)), c = mix(W * .16, 0, out(seg(t, .3, .7))); b.globalAlpha = .65; b.fillStyle = '#120a26'; b.fillRect(0, 0, W, H); const q = Math.max(W, bh * 2) * 1.15; b.globalAlpha = .4; b.drawImage(i.c, 130, 260, 640, 640, W / 2 - q / 2, y0 - q * .42, q, q); b.globalAlpha = 1; const w = Math.min(W, bh * 2.25) * z, h = w * F, m = canvas(w / 2, h / 2), x = m.getContext('2d'); x.drawImage(i.c, ...S, 0, 0, m.width, m.height); if (w < W * .98) { x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, 0, m.width, 0); g.addColorStop(0, 'transparent'); g.addColorStop(.16, '#000'); g.addColorStop(.84, '#000'); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(0, 0, m.width, m.height); } b.drawImage(m, W / 2 - w / 2 + c, y0 - h * .45, w, h); }
      b.globalAlpha = 1 - seg(t, .3, .62); b.fillStyle = '#fff'; b.fillRect(0, 0, W, H); b.restore(); }
    // due fendenti di luce
    b.save(); b.globalCompositeOperation = 'lighter'; b.lineCap = 'round'; const hue = levels[k] > 1 ? t * 200 % 360 : 50; [[.02, [.1, -.1], [.2, .55], [.52, 1.12]], [.14, [-.1, .92], [.45, .9], [1.12, .12]]].forEach(([s, p, q, e]) => { const a = seg(t, s, s + .14); if (!a) return; for (const [w, col] of [[.05, `hsla(${hue},100%,60%,.35)`], [.028, `hsla(${hue},100%,75%,.6)`], [.012, '#fff']]) { b.lineWidth = w * Math.min(W, H) * 1.3; b.strokeStyle = col; b.beginPath(); for (let j = 0; j <= 18 * a; j++) { const u = j / 18, x = (1 - u) ** 2 * p[0] + 2 * u * (1 - u) * q[0] + u * u * e[0], y = (1 - u) ** 2 * p[1] + 2 * u * (1 - u) * q[1] + u * u * e[1]; b.lineTo(x * W, y * H); } b.globalAlpha = 1 - seg(t, 1.6, 1.95) * .6; b.stroke(); } }); b.restore();
    const w = seg(t, 1.7, 1.95); if (w) { b.fillStyle = `rgba(255,255,255,${w * .85})`; b.fillRect(0, 0, W, H); }
  }
  const go = s => { state = s; t0 = now(); fired = 0; onState && onState(s, k); };
  const once = (i, t, at, fn) => { if (fired === i && t >= at) { fired++; fn(); } };
  let plan = [];
  // lead = secondi già passati dall'inizio del suono di arrivo (tempi misurati: tuono a 1,08, strappo a 1,84 o 2,02 con i fulmini)
  let lead = 0;
  function strike(from = 0) { lead = from; const l = lv(), n = l === 0 ? 0 : Math.random() < (l === 1 ? .6 : .85) ? (l === 1 ? 2 : 4) : 0; plan = Array.from({ length: n }, (_, i) => [1.08 - from + i * .12, W / 2 + (i % 2 ? 1 : -1) * W * rnd(.2, .32), H * (i > 1 ? rnd(.68, .8) : rnd(.54, .62)), l > 1 && i % 3 === 2]); go('strike'); }
  function burst() { play('packtear'); play('packrise', .88); go('burst'); }

  function draw() {
    const n = now(), t = (n - t0) / 1000, dt = Math.min(.1, (n - last) / 1000); last = n; const cx = W / 2, cy = H * .47, pw = packW(), ph = pw * 1337 / 720, l = lv(); b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
    if (state === 'warp') {
      once(0, t, 0, () => play('packwarp')); if (t < .75) { b.fillStyle = '#000'; b.fillRect(0, 0, W, H); } else paintBg(); warp(t, seg(t, 0, .18) * (1 - seg(t, .72, .95)));
      if (t > .42) { const s = io(seg(t, .42, many ? 1.15 : .8)), white = 1 - io(seg(t, .8, 1.15)); const gl = (1 - seg(t, .9, 1.4)) * seg(t, .5, .7); if (gl) { b.save(); b.globalCompositeOperation = 'lighter'; b.globalAlpha = gl * .9; b.drawImage(dot('#ffe9b0'), cx - ph * .85, cy - ph * .85, ph * 1.7, ph * 1.7); b.restore(); sparks(cx, cy, ph * .75, gl, t); } if (many) allPacks(t, s, white); else pack(cx, cy, pw, { spin: Math.max(.02, s), white, level: t > 1 ? l : 0, t, refl: seg(t, .8, 1.1) }); }
      if (t >= 1.45) go('idle');
    } else if (state === 'idle') { paintBg(); if (many) allPacks(t + 1.45, 1, 0); else pack(cx, cy, pw, { level: l, t: t + 1.45 }); openText(t, seg(t, 0, .3)); }
    else if (state === 'leave') { paintBg(); allPacks(t, 1, 0, t); if (t > .72) strike(.72); }
    else if (state === 'strike') {
      paintBg(); const inX = many ? (1 - out(seg(t, 0, .25))) * W * .7 : 0; plan.forEach((p, i) => once(i, t, p[0], () => { if (!i) play('packthunder'); addBolt(p[1], p[2], p[3]); })); const end = (plan.length ? 2.02 : 1.84) - lead; floorGlow(seg(t, end - .25, end), l); drawBolts(); const sh = bolts.some(x => n - x.t < 120) ? 3 : 0; pack(cx + inX + rnd(-sh, sh), cy, pw, { level: l, t: t + 3 }); if (t >= end) { if (l === 3) { play('packcut'); go('cutin'); } else burst(); }
    } else if (state === 'cutin') { paintBg(); floorGlow(1, l); pack(cx, cy, pw, { level: l, t, refl: 1 - seg(t, 0, .1) }); cutin(t); if (t >= 2.52) burst(); }
    else if (state === 'burst') {
      paintBg(); const c = io(seg(t, .72, 1.05)) * (1 - io(seg(t, 2.75, 3.1))); floorGlow((1 - seg(t, .8, 1.1)), l); curtain(t, c, l);
      const y = mix(cy, H * .985 - ph / 2, io(seg(t, .6, 1.02))) + inn(seg(t, 2.35, 2.7)) * ph * 1.2, ty = y - ph / 2 + ph * TEAR, shot = seg(t, 1.5, 1.62) * (1 - seg(t, 2.1, 2.3));
      if (t < 2.75) { cone(cx, ty, pw, seg(t, .06, .16) * (1 + .5 * shot)); pack(cx, y, pw, { cut: t > .1, white: (1 - seg(t, .1, .5)) * .9, refl: 1 - seg(t, .1, .7) }); if (shot) { b.save(); b.globalCompositeOperation = 'lighter'; b.globalAlpha = shot; b.drawImage(dot('#d8fbff'), cx - pw * 1.5, ty - pw * 1.2, pw * 3, pw * 2.2); b.restore(); }
        // le carte, ancora bianche, schizzano fuori dall'alto
        for (let i = 0; i < 8; i++) { const q = seg(t, 1.55 + i * .07, 1.75 + i * .07); if (q > 0 && q < 1) { b.fillStyle = `rgba(255,255,255,${.95 - q * .3})`; const w = pw * .8; b.fillRect(cx - w / 2, mix(ty - w * .2, -w * 1.5, q * q * .6 + q * .4), w, w * 1.45); } } }
      const s = seg(t, .08, .62); if (s > 0 && s < 1 && img.naturalWidth) { b.save(); b.translate(cx + pw * .16 * s, cy - ph / 2 - ph * .28 * out(s)); b.rotate(.16 + s * .35); b.globalAlpha = 1 - s * s; b.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight * TEAR, -pw / 2, 0, pw, ph * TEAR); b.fillStyle = `rgba(255,255,255,${.8 - s * .4})`; b.fillRect(-pw / 2, 0, pw, ph * TEAR); b.restore(); }
      const fl = (1 - seg(t, .05, .55)) * seg(t, 0, .05); if (fl) { b.fillStyle = `rgba(255,255,255,${fl * .8})`; b.fillRect(0, 0, W, H); } const e = seg(t, 0, .3); if (e < 1) { const y = cy - ph * .42, x = e * W; b.save(); b.globalCompositeOperation = fl > .5 ? 'source-over' : 'lighter'; const g = b.createLinearGradient(0, 0, x + 40, 0); g.addColorStop(0, 'rgba(60,220,215,0)'); g.addColorStop(1, 'rgba(60,220,215,.95)'); b.fillStyle = g; b.fillRect(0, y - 1.5, x, 3); b.drawImage(dot('#35d8d0'), x - W * .07, y - H * .05, W * .14, H * .1); b.restore(); }
      if (t >= 3.15) { go('cards'); onCards && onCards(k); }
    } else { paintBg(); if (cards && t > .9) { const p = ((t - .9) % 1.6) / .55; if (p < 1) sweep(p, dt); } }
    drawFront(dt, n); raf = alive ? requestAnimationFrame(draw) : 0;
  }
  // la lama di luce che scorre sulle carte coperte
  let rows = null;
  function sweep(p, dt) {
    if (!rows) { const o = host.getBoundingClientRect(), m = new Map(); for (const c of cards) { const r = c.getBoundingClientRect(), y = Math.round(r.top / 50); if (!r.width) return; const q = m.get(y) || { x0: 1e9, x1: 0, y: r.top - o.top + r.width * .73 }; q.x0 = Math.min(q.x0, r.left - o.left); q.x1 = Math.max(q.x1, r.right - o.left); m.set(y, q); } rows = [...m.values()]; }
    for (const r of rows) { const x = mix(r.x0, r.x1, p), w = (r.x1 - r.x0) * .3; parts.push({ x: x - w * .4, y: r.y, vx: 0, vy: 0, g: 0, life: .16, age: 0, s: w, c: '#a9c4ff', k: 'blade' }); if (Math.random() < dt * 34) parts.push({ x: x + rnd(-14, 14), y: r.y + rnd(-26, 34), vx: 0, vy: 0, g: 0, life: rnd(.3, .7), age: 0, s: rnd(12, 30), c: rnd() < .4 ? '#6ff0dc' : '#fff3c4', k: 'star' }); }
  }
  let dirty = true;
  function drawFront(dt, n) {
    if (!parts.length && !rings.length) { if (dirty) { f.clearRect(0, 0, W, H); dirty = false; } return; } dirty = true; f.clearRect(0, 0, W, H); f.save(); f.globalCompositeOperation = 'lighter';
    parts = parts.filter(p => (p.age += dt) < p.life); for (const p of parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.age < 0) continue; const q = p.age / p.life, a = q < .15 ? q / .15 : 1 - (q - .15) / .85; f.globalAlpha = a;
      if (p.k === 'shard') { f.save(); f.translate(p.x, p.y); f.rotate(p.r + p.age * 5); f.fillStyle = p.c; f.beginPath(); f.moveTo(-p.s / 2, 0); f.lineTo(0, -p.s / 1.4); f.lineTo(p.s / 2, 0); f.lineTo(0, p.s / 1.8); f.fill(); f.restore(); } else if (p.k === 'ray') { f.save(); f.translate(p.x, p.y); f.rotate(Math.atan2(p.vy, p.vx)); f.drawImage(dot(p.c), -p.s / 2, -3, p.s, 6); f.restore(); } else if (p.k === 'blade') { f.globalAlpha = a * .3; f.drawImage(dot(p.c), p.x - p.s / 2, p.y - 13, p.s, 26); } else { const s = p.s * (p.k === 'star' ? .5 + .5 * a : 1); f.drawImage(p.k === 'star' ? star(p.c) : dot(p.c), p.x - s / 2, p.y - s / 2, s, s); } }
    rings = rings.filter(r => n - r.t < r.d); for (const r of rings) { const q = (n - r.t) / r.d, e = out(q), R = r.R * mix(.35, 1, e), a = 1 - q ** 3; if (q < 0) continue; const g = f.createRadialGradient(r.x, r.y, R * .55, r.x, r.y, R); g.addColorStop(0, 'transparent'); g.addColorStop(.85, `hsla(${r.h + q * r.dh},100%,60%,.10)`); g.addColorStop(1, `hsla(${r.h + q * r.dh},100%,65%,.38)`); f.globalAlpha = a; f.fillStyle = g; f.beginPath(); f.arc(r.x, r.y, R, 0, TAU); f.fill(); for (const [w, o] of [[9, .18], [4, .4], [1.6, .95]]) { f.globalAlpha = a * o; f.lineWidth = w; f.strokeStyle = `hsl(${r.h + q * r.dh},100%,78%)`; f.stroke(); } }
    f.restore();
  }
  const onSize = () => { size(); rows = null; }; window.addEventListener('resize', onSize); size(); onState && onState('warp', 0); draw();
  return {
    get state() { return state; },
    tap() { if (state !== 'idle') return; play(many ? 'packaway' : 'packin'); if (many) go('leave'); else strike(); },
    next(i) { k = i; bolts = []; parts = []; rings = []; rows = null; cards = null; strike(.26); },
    skipTo(i) { k = i; bolts = []; parts = []; rings = []; rows = null; cards = null; go('cards'); },
    cards(list) { cards = list; rows = null; t0 = now(); },
    still() { cards = null; },
    // bagliore attorno a una carta che si scopre (x, y, larghezza rispetto alla scena)
    glow(x, y, w, level) { const big = level > 1, n = level === 1 ? 46 : 70; for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(.5, 2.6) * w; parts.push({ x: x + Math.cos(a) * w * .5, y: y + Math.sin(a) * w * .8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - w * .5, g: w * 1.6, life: rnd(.5, 1.3), age: 0, s: rnd(5, 13), c: level === 3 ? `hsl(${(i * 47 % 360 / 30 | 0) * 30},100%,70%)` : big ? (i % 3 ? '#ffe680' : '#cfe9ff') : i % 3 ? '#8ff3ec' : '#ffe680' }); }
      if (level === 1) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + rnd(-.15, .15), v = rnd(1.6, 2.6) * w; parts.push({ x: x + Math.cos(a) * w * .8, y: y + Math.sin(a) * w * 1.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: rnd(.35, .6), age: -rnd(.12), s: w * rnd(.25, .5), c: '#3fb4ff', k: 'ray' }); }
      if (big) { rings.push({ x, y, R: w * 1.9, t: now() + 60, d: 620, h: 205, dh: level === 3 ? 150 : 0 }); if (level === 3) { rings.push({ x, y, R: w * 2.8, t: now() + 220, d: 800, h: 290, dh: 160 }); rings.push({ x, y, R: w * 3.7, t: now() + 380, d: 900, h: 40, dh: 160 }); } } },
    stop() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', onSize); back.remove(); front.remove(); },
  };
}
