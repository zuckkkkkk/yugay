// Motore grafico delle rarità: ogni effetto è un piccolo shader disegnato in tempo reale (WebGL) sopra la carta,
// con gli stessi tempi delle animazioni di Dueling Nexus (viste solo come riferimento: qui è tutto ricreato da zero).
// Tutte le carte con la stessa rarità e la stessa grandezza condividono un unico disegno, poi copiato su ognuna.
//
// Le misure negli shader sono in "unità carta": 421 di larghezza x 613.7 di altezza, origine in alto a sinistra.
// f = fotogramma (con decimali) dentro il ciclo; N fotogrammi da ms millisecondi l'uno.

export const LOOP = {
  r: [42, 80], sr: [75, 60], ur: [75, 60], shr: [75, 70], stf: [75, 80], scr: [75, 60], pr: [75, 80],
  ult: [75, 60], gr: [75, 60], gh: [75, 60], an: [75, 80], pl: [75, 70], cr: [125, 80],
};
// tratti del ciclo in cui l'effetto è fermo: si disegna una volta sola
const STILL = {
  r: [[12.5, 42]], sr: [[12.6, 40], [55.6, 75]], ur: [[16.5, 38.4], [59.5, 73.4]], gr: [[15.7, 38.4], [58.7, 73.4]],
  scr: [[0, 7], [68, 75]], pr: [[0, 6.8], [74, 75]], ult: [[0, 8.2], [60.2, 75]],
};
// fotogramma "in posa" per chi ha chiesto meno animazioni
const POSE = { r: 5, sr: 47, ur: 47, shr: 20, stf: 0, scr: 22, pr: 20, ult: 33, gr: 47, gh: 60, an: 17, pl: 17, cr: 60 };

const COMMON = `
precision highp float;
varying vec2 v;
uniform float uPx, f;
uniform sampler2D uTex;
uniform float uOv; // 1 = carta overframe: uTex è la sagoma del soggetto
float subj;       // quanto questo punto sta sul soggetto che esce dalla cornice
const vec2 SZ = vec2(421., 613.7);
const vec4 FR = vec4(14.7, 13.8, 406., 598.3);
const vec4 AO = vec4(44.2, 105.7, 376.6, 437.4);
const vec4 AI = vec4(50.5, 112.3, 370.3, 431.3);
const vec4 TO = vec4(24.1, 454.2, 396.2, 580.9);
const vec3 AT = vec3(371.6, 48.9, 19.7);
const float PI = 3.14159265;
#define sat(x) clamp(x, 0., 1.)
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float ns(vec2 p) { vec2 i = floor(p), u = fract(p); u = u * u * (3. - 2. * u); return mix(mix(h1(i), h1(i + vec2(1, 0)), u.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), u.x), u.y); }
float fb(vec2 p) { return ns(p) * .55 + ns(p * 2.03 + 7.1) * .3 + ns(p * 4.1 + 3.7) * .15; }
float bx(vec2 p, vec4 r) { vec2 a = sat(min(p - r.xy, r.zw - p) / uPx + .5); return a.x * a.y; }
float st(float a, float b, float x) { return sat((x - a) / (b - a)); }
// cornice esterna, listello dell'immagine, listello del riquadro del testo
float mBorder(vec2 p) { return 1. - bx(p, FR); }
float mArtRing(vec2 p) { return bx(p, AO) * (1. - bx(p, AI)); }
float mTextRing(vec2 p) {
  float i = bx(p, TO + vec4(3.9, 3.9, -3.9, -3.9)); vec2 q = min(p - TO.xy, TO.zw - p);
  return bx(p, TO) * max(1. - i, sat((8.7 - max(q.x, q.y)) / uPx + .5));
}
float aw(vec2 p) { return bx(p, AI + vec4(-1., -1., 1., 1.) * uPx); }
float mAttr(vec2 p) { return sat((AT.z - length(p - AT.xy)) / uPx + .5); }
// arcobaleno pastello: 0 giallo, .13 verde, .3 ciano, .48 blu, .7 magenta, .78 rosa, .89 pesca
vec3 pal(float u) {
  u = fract(u); vec3 c = vec3(.996, .992, .533);
  c = mix(c, vec3(.70, .998, .54), st(0., .13, u)); c = mix(c, vec3(.455, .984, .988), st(.13, .30, u));
  c = mix(c, vec3(.455, .494, .988), st(.30, .48, u)); c = mix(c, vec3(.56, .44, .976), st(.48, .56, u));
  c = mix(c, vec3(.914, .502, .925), st(.56, .70, u)); c = mix(c, vec3(.996, .518, .851), st(.70, .78, u));
  c = mix(c, vec3(.988, .79, .706), st(.78, .89, u)); return mix(c, vec3(.996, .992, .533), st(.89, 1., u));
}
// pellicola iridescente: bianco, giallo, arancio, vinaccia, scuro, blu, ciano, bianco
vec3 holo(float w, float sp) { return sat(.5 + .64 * cos(6.2832 * (vec3(w) + vec3(-.115, 0., .15) * sp))); }
float edge(float d) { return sat(d / (uPx * 1.6) + .5); }
// trama "a corda" in diagonale: 1 sulla riga chiara, 0 sullo scuro; passo in unità (si allarga sulle carte piccole)
float rope(vec2 p, float pitch, float k) {
  float q = dot(p, vec2(.768, .64)) / pitch, r = dot(p, vec2(.64, -.768)) / (pitch * 1.7);
  float id = floor(q); float w = fract(r + id * .49) - .5;
  float t = fract(q + w * .30) - .5; float a = .5 + .5 * cos(6.2832 * t);
  a *= .80 + .20 * cos(6.2832 * w);
  return smoothstep(.5 - k, .5 + k, a);
}
float lod(float pitch, float px) { return max(pitch, px * uPx); }
// quando una riga occupa pochi pixel il contrasto cala, così la trama resta un velo fine e non "sgrana"
float crisp(float pitch) { return mix(.28, 1., smoothstep(2.4, 5., pitch / uPx)); }
// puntini luminosi: x = forza, y = caso
vec2 specks(vec2 p, float cell, float prob, float rmin, float rmax) {
  vec2 g = floor(p / cell), o = vec2(0.); float best = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = g + vec2(float(i), float(j)), h = h2(c + 13.7); float k = h1(c * 1.7 + 5.1); if (k > prob) continue;
    float r = mix(rmin, rmax, h1(c + 91.3) * h1(c + 41.7)); float d = length(p - (c + .15 + .7 * h) * cell);
    float a = (1. - smoothstep(max(0., r - .85 * uPx), r + .95 * uPx, d)) * min(1., 1.3 * r / uPx); if (a > best) { best = a; o = vec2(a, h.x); }
  }
  return o;
}
vec4 ov(vec4 a, vec4 b) { return b + a * (1. - b.a); } // b sopra a (premoltiplicati)
vec4 pm(vec3 c, float a) { a = sat(a); return vec4(c * a, a); }
// sul soggetto overframe l'effetto dell'immagine continua anche fuori dalla finestra, più leggero dove c'è da leggere
// (uOv 2: la sagoma lascia già fuori le lettere del nome, quindi lì non serve)
float onSubj(vec2 p) { return subj * mix(1., .22, max(bx(p, TO), uOv > 1.5 ? 0. : bx(p, vec4(24., 24., 396., 72.)))); }
`;

const SH = {};

// RARA: cornice d'argento, lampo bianco che corre solo lungo la cornice
const SILVER = `
vec3 silver(vec2 p) {
  vec2 q = min(p, SZ - p) / vec2(14.8, 14.5); float e = sat(min(q.x, q.y)), side = q.x < q.y ? p.y : p.x + 700.;
  float n = .6 * ns(vec2(side * .021, 3.)) + .4 * ns(vec2(side * .06, 17.));
  vec3 m = mix(vec3(.545, .57, .645), vec3(.29, .315, .39), pow(e, 1.15)) * (.70 + .62 * n);
  m += .10 * smoothstep(.10, .0, e); return m * (1. - .55 * smoothstep(.84, .95, e));
}
// lampo col fronte netto in L e la coda che sfuma dietro
float flash(float s, float L) { float d = L - s; return pow(sat(1. - d / 195.), .85) * edge(d); }
`;
SH.r = SILVER + `
vec4 fx(vec2 p) {
  float b = mBorder(p); if (b <= 0.) return vec4(0.);
  return pm(mix(silver(p), vec3(.985, .985, .955), f < 12.5 ? flash(p.x + p.y, 130. * f - 203.) : 0.), b);
}`;

// SUPER: fasce arcobaleno in diagonale dentro l'immagine (una, poi due)
const BANDS = `
// fronte delle tre fasce: la prima entra dall'angolo già alla fine del giro prima
vec3 lead() { return 105. + 68.5 * vec3(f > 66. ? f - 75. : f, f - 40., f - 43.); }
float band(float s, float L) { float u = (s - L + 137.) / 137.; return u > 0. ? sin(1.5708 * min(1., u / .87)) * edge(L - s) : 0.; }
float bands(float s) { vec3 l = lead(); return max(band(s, l.x), max(band(s, l.y), band(s, l.z))); }
`;
SH.sr = BANDS + `
vec4 fx(vec2 p) { return pm(pal(p.x / 635. - f / 75. + .15), bands(p.x + p.y) * bx(p, AI)); }`;

// ULTRA (scelta di Federico): fasce della Super più cornice d'argento della Rara, col lampo che corre insieme alle fasce
SH.ur = SILVER + BANDS + `
vec4 fx(vec2 p) {
  float s = p.x + p.y; vec3 l = lead();
  float g = max(flash(s, l.x), max(flash(s, l.y), flash(s, l.z)));
  return ov(pm(pal(p.x / 635. - f / 75. + .15), bands(s) * bx(p, AI)), pm(mix(silver(p), vec3(.985, .985, .955), g), mBorder(p)));
}`;

// SHATTERFOIL: schegge di vetro irregolari su tutta la carta; ognuna si accende, passa da rosa a viola a ciano e si spegne
SH.shr = `
vec4 one(vec2 p) {
  vec4 t = texture2D(uTex, p / SZ); float an = t.b * 6.2832; float g = dot(p - SZ * .5, vec2(cos(an), sin(an)));
  float dl = fract(f / 75. + t.r + g * .0026 + .5) - .5, a = .58 * max(0., (cos(6.2832 * dl) + .5) / 1.5);
  vec3 c = mix(pal(.52 - dl * .92 + (t.g - .5) * .46 + .20 * (p.x / SZ.x - .5) - .10 * (p.y / SZ.y - .5)), vec3(1.), .17);
  return pm(c, a);
}
vec4 fx(vec2 p) { float o = uPx * .25; return (one(p + vec2(o, o * .5)) + one(p + vec2(-o * .5, o)) + one(p - vec2(o, o * .5)) + one(p - vec2(-o * .5, o))) * .25; }`;

// STARFOIL: centinaia di stelline a quattro punte, sottili e allungate, che brillano ognuna per conto suo;
// da spente restano come sagome scure
SH.stf = `
vec3 spal(float w) {
  w = fract(w); vec3 c = vec3(.985, 1., .60);
  c = mix(c, vec3(1., 1., .97), st(0., .10, w)); c = mix(c, vec3(.98, .75, .985), st(.10, .19, w)); c = mix(c, vec3(1., .49, 1.), st(.19, .29, w));
  c = mix(c, vec3(.57, .44, .985), st(.29, .45, w)); c = mix(c, vec3(.475, .69, 1.), st(.45, .57, w)); c = mix(c, vec3(.45, .99, 1.), st(.57, .68, w));
  c = mix(c, vec3(.79, .99, .89), st(.68, .85, w)); return mix(c, vec3(.985, 1., .60), st(.85, 1., w));
}
vec4 stars(vec2 p, float cell, float prob, float hmin, float hmax, float seed) {
  vec2 g = floor(p / cell); vec4 o = vec4(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = g + vec2(float(i), float(j)); if (h1(c + seed) > prob) continue;
    vec2 h = h2(c * 1.3 + seed), q = (c + h) * cell; float hy = max(mix(hmin, hmax, pow(h1(c * 2.1 + seed + 3.), 1.5)), 2.5 * uPx);
    vec2 d = abs(p - q); float hx = hy * (.58 + .20 * h.y); if (d.x > hx || d.y > hy) continue;
    float z = 1. - pow(d.x / hx, .49) - pow(d.y / hy, .49);
    // le più grandi hanno anche quattro raggi corti in diagonale
    if (hy > 11.) { vec2 e = vec2(d.x + d.y, abs(d.x - d.y)) / (hy * .62); z = max(z, .8 * (1. - pow(min(e.x, 1.), .6) - pow(min(e.y * 1.6, 1.), .6))); }
    if (z <= 0.) continue;
    float dl = (fract(f / 75. + h1(c * 3.7 + seed + 8.)) - .5) * 75.; float k = abs(dl) < 27. ? cos(1.5708 * dl / 27.) : 0.; k *= k;
    float a = sat(z * hy / (uPx * 1.15)) * (.15 + .85 * k);
    vec3 sc = spal(.425 - .00103 * q.x + .00066 * q.y + (h.x - .5) * .09 + dl / 75.) * smoothstep(-.12, .5, k);
    o = ov(o, pm(sc, a));
  }
  return o;
}
vec4 fx(vec2 p) { return ov(stars(p, max(19., 5. * uPx), .68, 5.5, 12.5, 21.), stars(p, max(31., 8. * uPx), .45, 11., 23., 57.)); }`;

// SEGRETA: trama fittissima in diagonale con puntini, scoperta da un riflesso che attraversa l'immagine e sfuma
SH.scr = `
float ev(float s, float L, float W) { float d = (L - s) / W; if (d > 1. || d < -.02) return 0.; float c = cos(1.5708 * max(d, 0.)); return c * c * edge(L - s); }
vec4 fx(vec2 p) {
  float m = bx(p, AI); if (m <= 0.) return vec4(0.);
  float s = p.x + p.y, e = max(ev(s, 38. * f - 142., 760.), ev(s, 34. * (f - 42.) + 385., 459.)); if (e <= 0.) return vec4(0.);
  float pt = lod(4.6, 2.7), t = mix(.55, rope(p, pt, .50), crisp(pt)); vec2 k = specks(p, max(9.5, 4.2 * uPx), .55, .7, 2.7);
  vec3 c = mix(pal(p.x / 635. - f / 75. + .15), vec3(1.), .80 * k.x);
  return pm(c, .94 * e * m * max(.16 + .82 * t, k.x));
}`;

// PRISMATICA: colonnine di pastiglie e pallini su tutta la carta, scoperte da due passate (da sinistra e dall'alto)
SH.pr = `
// ogni colonna alterna file di pallini e pastiglie lunghe: 1 = qui la pastiglia si stacca
float gap(float c, float j) {
  float o = floor(h1(vec2(c, 9.)) * 7.), k = floor((j + o) / 3.), m = mod(j + o, 3.);
  if (h1(vec2(c, k) + 3.3) < .36) return 1.;
  return m < .5 && h1(vec2(k, c) + 8.8) < .62 ? 1. : 0.;
}
float pills(vec2 p, float pt) {
  float c = floor(p.x / pt), x = (fract(p.x / pt) - .5) * pt, H = pt * .84, y = p.y + h1(vec2(c, 7.)) * H, j = floor(y / H), a = j, b = j + 1.;
  for (int i = 0; i < 6; i++) { if (gap(c, a) > .5) break; a -= 1.; }
  for (int i = 0; i < 6; i++) { if (gap(c, b) > .5) break; b += 1.; }
  float r = pt * .345, g = pt * .075, y0 = a * H + g + r, y1 = max(y0, b * H - g - r);
  float d = r - length(vec2(x, y - clamp(y, y0, y1))), w = max(uPx, .9); return smoothstep(-.75 * w, .75 * w, d);
}
float w1(float d, float D) { if (d < -1. || d > D) return 0.; float c = cos(1.5708 * max(d, 0.) / D); return c * c; }
vec4 fx(vec2 p) {
  float m = bx(p, FR) * (1. - mArtRing(p)) * (1. - mTextRing(p) * .9); if (m <= 0.) return vec4(0.);
  float A, B, u;
  if (f < 44.) { float la = 30. * f - 205., lb = 44.5 * f - 345.;
    A = w1((la - p.x) / 30., 24.) * edge(la - p.x); B = w1((lb - p.y) / 44.5, 24.) * sat((lb - p.y) / 9. + .5); u = p.x / 842. - f / 75. + .23; }
  else { float la = 45. + 36. * (f - 46.), lb = 200. + 42. * (f - 50.);
    A = w1((la - p.x) / 36., 15.) * edge(la - p.x); B = w1((lb - p.y) / 42., 14.6) * sat((lb - p.y) / 9. + .5); u = p.x / 842. - f * .0189 + .664; }
  if (A + B <= 0.) return vec4(0.);
  float pt = lod(8., 3.6), t = pills(p, pt), k = crisp(pt * .62);
  float a = .98 * mix((A + B) * .5, max(A * t, B * (1. - t)), k);
  a *= mix(1., .60, bx(p, vec4(27., 27., 394., 69.))) * mix(1., .30, bx(p, TO + vec4(3.9, 3.9, -3.9, -3.9)));
  return pm(pal(u), a * m);
}`;

// ULTIMATE: rilievo a cerchi concentrici su immagine e cornici; un ventaglio di luce dorata gira attorno al centro
SH.ult = `
float cir(vec2 p, vec3 c) { return length(p - c.xy) - c.z; }
float rings(vec2 p, float pt) {
  float d = length(p - vec2(236., 262.));
  if (cir(p, vec3(372., 128., 112.)) < 0.) d = length(p - vec2(372., 128.));
  if (cir(p, vec3(362., 412., 104.)) < 0.) d = length(p - vec2(362., 412.));
  if (cir(p, vec3(166., 486., 128.)) < 0.) d = length(p - vec2(166., 486.));
  if (cir(p, vec3(124., 208., 118.)) < 0.) d = length(p - vec2(124., 208.));
  if (cir(p, vec3(-8., 520., 60.)) < 0.) d = length(p - vec2(-8., 520.));
  if (cir(p, vec3(214., -36., 74.)) < 0.) d = length(p - vec2(214., -36.));
  return .5 + .5 * cos(6.2832 * d / pt);
}
vec4 fx(vec2 p) {
  float art = bx(p, AO), bd = max(mBorder(p), mTextRing(p)), m = max(art, bd); if (m <= 0.) return vec4(0.);
  float pt = lod(3.75, 2.9), L = mix(.5, smoothstep(.12, .88, rings(p, pt)), crisp(pt)); vec4 o = pm(vec3(.012, .01, .02), .43 * L * m);
  vec2 d = p - vec2(210.4, 271.8); float a = degrees(atan(-d.y, d.x)), th = mod(9.6 * f - 90. - a, 180.);
  float I = f < 8.2 || f > 60.2 ? 0. : pow(sin(PI * (f - 8.2) / 52.), .62);
  float fan = pow(sat(1. - th / 108.), 1.2) * sat(th * length(d) * .0175 / (uPx * 1.6) + .3);
  vec3 col = mix(vec3(.80, .66, .22), vec3(.995, .995, .50), I);
  o = ov(o, pm(col, I * fan * (.36 + .47 * L) * art));
  return ov(o, pm(vec3(.46, .43, .16), I * fan * (.12 + .42 * L) * bd));
}`;

// GOLD: cornice, listello dell'immagine e riquadro del testo in oro; fasce d'oro chiaro in diagonale
SH.gr = BANDS + `
vec4 fx(vec2 p) {
  float b = mBorder(p), ar = mArtRing(p), tr = mTextRing(p), ai = bx(p, AI); float s = p.x + p.y, g = bands(s);
  vec3 gc = mix(vec3(.945, .80, .41), vec3(.99, 1., .755), .5 + .5 * cos(6.2832 * (p.x / 318. - f / 75. - .637)));
  vec4 o = pm(gc, g * aw(p));
  vec2 q = min(p, SZ - p) / vec2(14.8, 14.5); float e = sat(min(q.x, q.y)), side = q.x < q.y ? p.y : p.x + 700.;
  float n = .6 * ns(vec2(side * .024, 5.)) + .4 * ns(vec2(side * .07, 11.));
  vec3 m = mix(vec3(.69, .53, .155), vec3(.315, .225, .045), pow(e, 1.1)) * (.66 + .62 * n); m += vec3(.15, .12, .05) * smoothstep(.12, 0., e); m *= 1. - .5 * smoothstep(.86, .97, e);
  o = ov(o, pm(mix(m, gc * 1.02, g * .95), b));
  vec2 aq = min(p - AO.xy, AO.zw - p); float ae = sat(min(aq.x, aq.y) / 6.4); bool tl = min(p.x - AO.x, p.y - AO.y) < min(AO.z - p.x, AO.w - p.y);
  vec3 am = (tl ? mix(vec3(.88, .69, .20), vec3(.66, .49, .11), ae) : mix(vec3(.47, .34, .07), vec3(.66, .49, .13), ae)) * (.88 + .24 * ns(p * .05));
  o = ov(o, pm(mix(am, gc, g * .95), ar));
  float w = .5 + .5 * sin((p.x + p.y) * 1.1); vec3 tm = mix(vec3(.60, .36, .04), vec3(.86, .60, .13), w);
  return ov(o, pm(mix(tm, gc, g * .95), tr * .96));
}`;

// GHOST: l'immagine sbiadisce in un velo iridescente quasi bianco che scorre dal viola all'azzurro
SH.gh = `
vec3 G(float w) {
  vec3 c = vec3(.392, .412, .576); c = mix(c, vec3(.49, .46, .695), st(0., .13, w)); c = mix(c, vec3(.61, .52, .855), st(.13, .29, w)); c = mix(c, vec3(.685, .59, .977), st(.29, .42, w));
  c = mix(c, vec3(.718, .67, 1.), st(.42, .50, w)); c = mix(c, vec3(.72, .81, 1.), st(.50, .60, w)); c = mix(c, vec3(.71, .975, .995), st(.60, .72, w)); c = mix(c, vec3(.75, .992, 1.), st(.72, .80, w));
  return mix(c, vec3(.915, .995, 1.), st(.80, 1., w));
}
vec4 fx(vec2 p) {
  float w = fract(p.x / 1290. - f / 75. + .21 + .012 * sin(p.y * .02)); w = 1. - abs(2. * w - 1.);
  return pm(G(w), .895 * bx(p, AI));
}`;

// PLATINUM: tratteggio metallico inciso su cornice, immagine e listelli; lampo bianco dal basso a destra verso l'alto a sinistra
SH.pl = `
vec3 hue(float h, float s) { return mix(vec3(1.), sat(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1.), s); }
float tail(float s, float L, float W) { float d = (s - L) / W; if (d < -.02 || d > 1.) return 0.; float c = cos(1.5708 * max(d, 0.)); return c * c * edge(s - L); }
vec4 fx(vec2 p) {
  float ai = bx(p, AI), b = mBorder(p), ar = mArtRing(p), tr = mTextRing(p); if (ai + b + ar + tr <= 0.) return vec4(0.);
  float pt = lod(4.15, 2.6), t = mix(.68, smoothstep(.08, .66, rope(p, pt, .5)), crisp(pt)), T = 6.2832 * f / 75.; vec2 mv = vec2(cos(T), sin(T)); vec4 o = vec4(0.);
  if (ai > 0.) {
    vec2 d = p - vec2(210.4, 271.8); float r = length(d), s = p.x + p.y;
    // velo fermo: trasparente al centro, più denso agli angoli, con macchie scure colorate che si spostano piano
    float n = smoothstep(.22, .62, ns(p * .0066 + mv * .42 + 4.) * .8 + ns(p * .014 - mv * .3 + 9.) * .2), B = sat(r / 175.) * mix(.55, 1., n);
    vec3 tint = hue(.667 + f / 75. + (ns(p * .010 - mv * .5 + 21.) - .5) * .12, 1.);
    vec3 c = mix(tint * .30 + .24, vec3(.78, .79, .82), smoothstep(.0, .72, n));
    vec4 v1 = pm(c * mix(.36, 1., t), .46 * B);
    // lampo: bordo bianco netto, poi le stesse macchie colorate a piena forza, poi sfuma
    float w = max(tail(s, 778. - 45.1 * (f - 10.), 270.), tail(s, 786. - 52. * (f - 49.2), 270.));
    float q = n * .80 + w * w * .50; vec3 cw = mix(tint * .34 + .12, tint * .30 + .54, smoothstep(.04, .46, q)); cw = mix(cw, vec3(.97), smoothstep(.46, 1.04, q));
    o = ov(v1, pm(cw * mix(.30, 1., t), .985 * pow(w, .72)));
    o *= ai;
  }
  float m = max(b, max(ar, tr)); if (m > 0.) {
    // argento bianco che scorre; dove non è bianco resta una tinta tenue e mezza trasparente
    float n = fb(p * .0105 + mv * .7 + 40.), k = ns(p * .0062 - mv * .6 + 9.);
    float wh = smoothstep(.40, .74, .62 * k + .38 * n + .13 * sin(T * 2. - (p.x - p.y) * .011));
    vec3 c = mix(hue(f / 75. + p.y * .00028 + (n - .5) * .10, .40), vec3(.97), wh);
    float a = b > 0. ? mix(.34 + .30 * n, .95, wh) : mix(.34, .80, wh);
    o = ov(o, pm(c * mix(.16, 1., t), m * a));
  }
  return o;
}`;

// OVERFRAME (id an): righine verticali e brillantini su un velo iridescente, scoperto da due passate; stella nel riquadro del testo
SH.an = `
// 1 sulle righine chiare, 0 dentro le cellette scure allungate
float net(vec2 p, float pt) { float c = floor(p.x / pt), x = (fract(p.x / pt) - .5) * pt, H = pt * 1.45, y = (fract(p.y / H + h1(vec2(c, 4.)) ) - .5) * H;
  vec2 q = abs(vec2(x, y)) - vec2(.0, .20 * H); float d = length(max(q, 0.)) - pt * .27, w = max(uPx, .9); return smoothstep(-.7 * w, .7 * w, d); }
float w1(float d, float D) { if (d < -1. || d > D) return 0.; float c = cos(1.5708 * max(d, 0.) / D); return c * c; }
float star4(vec2 p) { // stella a X nel riquadro del testo
  vec2 d = abs(p - vec2(210.2, 519.)); if (d.x > 124. || d.y > 56.) return 0.; bool up = p.y < 519.; vec2 tip = up ? vec2(98., 50.) : vec2(122., 53.);
  float e1 = (d.x - 36.) * tip.y - d.y * (tip.x - 36.), e2 = d.x * (tip.y - 17.) - (d.y - 17.) * tip.x;
  return sat(-e1 / length(vec2(tip.y, tip.x - 36.)) / uPx + .5) * sat(e2 / length(vec2(tip.y - 17., tip.x)) / uPx + .5);
}
// riflessi d'argento: bianco, giallo pallido, pesca, rosa acceso, viola grigio, acciaio, azzurro, bianco
vec3 silk(float w) {
  w = fract(w); vec3 c = vec3(1.); c = mix(c, vec3(1., .985, .64), st(.02, .10, w)); c = mix(c, vec3(.985, .76, .50), st(.10, .19, w)); c = mix(c, vec3(.89, .40, .62), st(.19, .29, w));
  c = mix(c, vec3(.47, .38, .55), st(.29, .41, w)); c = mix(c, vec3(.40, .42, .62), st(.41, .53, w)); c = mix(c, vec3(.44, .80, .92), st(.53, .65, w)); c = mix(c, vec3(.70, .97, .99), st(.65, .77, w));
  return mix(c, vec3(1.), st(.77, .88, w));
}
// luce iridescente: dove è scura è anche trasparente, così resta sempre un velo chiaro
vec4 film(float w, float k) { vec3 c = silk(w); float l = max(c.r, max(c.g, c.b)); return vec4(c * l, l * l) * k; }
vec4 fx(vec2 p) {
  float fr = 1. - subj, b = mBorder(p) * fr, ai = max(bx(p, AI), onSubj(p)), ar = mArtRing(p) * fr, tr = mTextRing(p) * fr, at = mAttr(p) * fr, sr = bx(p, TO + vec4(3.9, 3.9, -3.9, -3.9)) * star4(p) * fr;
  if (b + ai + ar + tr + at + sr <= 0.) return vec4(0.);
  float T = 6.2832 * f / 75., pt = lod(5.05, 2.7), th = net(p, pt), cr = crisp(pt), t = mix(.6, th, cr); vec2 mv = vec2(cos(T), sin(T)); vec4 o = vec4(0.);
  vec2 k = specks(p, max(9., 3.8 * uPx), .62, .5, 1.75); float tw = .5 + .5 * sin(T * 3. + k.y * 40.);
  vec3 kc = k.y > .85 ? vec3(1., .45, .95) : k.y < .10 ? vec3(.5, 1., 1.) : vec3(1.);
  if (ai > 0.) {
    float A, B; if (f < 34.3) { float la = 30.5 * f + 8., lb = 47. * f - 180.; A = w1((la - p.x) / 30.5, 34.) * edge(la - p.x); B = w1((lb - p.y) / 47., 33.) * sat((lb - p.y) / 16. + .5); }
    else { float la = 31. * (f - 36.) + 98., lb = 48. * (f - 38.) + 190.; float x = p.x, od = 1. - edge(la - x);
      A = max(w1((la - x) / 31., 31.) * edge(la - x), w1((30.5 * f + 8. - x) / 30.5, 34.) * od); B = max(w1((lb - p.y) / 48., 29.) * sat((lb - p.y) / 16. + .5), w1((47. * f - 180. - p.y) / 47., 33.) * step(lb, p.y)); }
    float an = -.78 + .16 * sin(T + .6); vec2 d = p - vec2(210.4, 271.8);
    float w = .30 - dot(d, vec2(cos(an), sin(an))) / 385. + dot(d, d) * .0000042 + .22 * (fb(p * .0052 + mv * .35 + 2.) - .5) + 2. * f / 75.;
    o = film(w, mix(.6 * max(A, .52 * B) + .37 * B, max(A * th, B * (.52 + .40 * (1. - th))), cr) * .80 * ai); o = ov(o, pm(kc, k.x * (.40 + .6 * tw) * ai));
  }
  if (b > 0. || ar > 0. || tr > 0.) {
    // cornice e listelli d'argento con riflessi pastello
    float w = p.y / 330. - p.x / 300. + 4. * f / 75. + .55 * (fb(p * .008 + mv * .3 + 11.) - .5); vec3 c = silk(w);
    c = b > 0. ? mix(vec3(.31, .33, .46), c, .22 + .72 * smoothstep(.34, .66, ns(p * .0125 - mv * .8 + 60.))) : mix(vec3(.66, .68, .79), c, .50); c *= mix(.64, 1.03, t);
    float m = max(b, max(ar, tr)); o = ov(o, pm(min(c, 1.), m)); if (b > 0.) o = ov(o, pm(kc, k.x * (.4 + .6 * tw) * b));
  }
  if (at > 0.) { o = ov(o, film(4. * f / 75. + (p.y - p.x) / 160., at * .72 * (.45 + .55 * t))); o = ov(o, pm(vec3(1.), k.x * tw * at)); }
  if (sr > 0.) { vec3 c = silk(4. * f / 75. + (p.y - p.x) / 170.); float l = max(c.r, max(c.g, c.b)); c = mix(c, c * c * c, .55); o = ov(o, pm(c / max(max(c.r, max(c.g, c.b)), .3), sr * (.02 + .34 * l * l) * (.40 + .60 * t))); o = ov(o, pm(k.y > .5 ? vec3(1., .5, .85) : vec3(1.), k.x * tw * sr * .8)); }
  return o;
}`;

// STARLIGHT (id cr): cornici in arcobaleno liquido, griglia luminosa e veli di colore sull'immagine
// GRIGLIA = forza della griglia sull'immagine: 1 = com'era fino alla v2.9, 0 = senza
const GRIGLIA = .32;
SH.cr = `
// colori della cornice: bianco, giallo, arancio, vinaccia, viola scuro, acciaio, ciano, bianco
vec3 liq(float w) {
  w = fract(w); vec3 c = vec3(1.); c = mix(c, vec3(1., .985, .60), st(.03, .13, w)); c = mix(c, vec3(.995, .76, .28), st(.13, .23, w)); c = mix(c, vec3(.84, .38, .32), st(.23, .32, w));
  c = mix(c, vec3(.55, .22, .44), st(.32, .41, w)); c = mix(c, vec3(.36, .30, .52), st(.41, .49, w)); c = mix(c, vec3(.42, .58, .74), st(.49, .58, w)); c = mix(c, vec3(.48, .89, .96), st(.58, .69, w));
  return mix(c, vec3(1.), st(.69, .82, w));
}
vec3 marble(vec2 p, float k) {
  float T = 6.2832 * f / 125.; vec2 mv = vec2(cos(T), sin(T));
  float n = fb(p * .0072 * k + mv * .32), n2 = ns(p * .0105 * k - mv * .45 + 31.);
  float w = (p.y / 262. - p.x / 250.) * k + 4. * f / 125. + 1.20 * (n - .5); vec3 c = liq(w);
  // qua e là il bianco vira al rosa e al lilla
  float l = min(c.r, min(c.g, c.b)); return mix(c, vec3(.975, .60, .965), smoothstep(.60, .90, n2) * smoothstep(.55, 1., l) * .62);
}
vec3 tone(float h) { vec3 c = sat(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1.); return mix(vec3(1.), c, .66); }
vec4 fx(vec2 p) {
  float fr = 1. - subj, b = mBorder(p) * fr, ai = max(aw(p), onSubj(p)), ar = mArtRing(p) * fr, tr = mTextRing(p) * fr, at = mAttr(p) * fr; if (b + ai + ar + tr + at <= 0.) return vec4(0.);
  float T = 6.2832 * f / 125.; vec2 mv = vec2(cos(T), sin(T)); vec4 o = vec4(0.);
  if (ai > 0.) {
    vec2 d = p - vec2(210.4, 271.8); float r = length(d) / 190., rr = smoothstep(.06, .98, r), an = atan(d.y, d.x), n = fb(p * .0062 + mv * .5 + 5.);
    // velo di colore: tinte diverse attorno al centro, che girano piano
    float h = an / 6.2832 - f / 125. + .55 * (n - .5) + .18 * r; vec3 wc = mix(tone(h), vec3(.95), smoothstep(.55, .80, ns(p * .008 - mv * .6 + 50.)) * .8);
    o = pm(wc, ai * rr * (.24 + .42 * n));
    // griglia: righe con alone, accese a zone
    float gp = 33.6; vec2 q = abs(fract((p - vec2(50.5 + 24.9, 112.3 + 25.)) / gp + .5) - .5) * gp; float gx = max(1.75, .62 * uPx);
    vec2 l = exp(-pow(q / gx, vec2(2.4))); float g = max(l.x, l.y), hl = exp(-min(q.x, q.y) / 4.5) * .22;
    float z = ns(p * .0085 - mv * .75 + 17.), li = sat(rr * 1.35 - .10) * smoothstep(.26, .70, z + .17 * sin(an * 2. + 3. * T));
    vec3 gc = liq(-an / 6.2832 * 2. + 2. * f / 125. + z * 1.3); gc = sat(mix(gc, gc / max(max(gc.r, max(gc.g, gc.b)), .4), .75) + .06);
    o = ov(o, pm(gc, ai * max(g, hl * li) * (.13 * rr + .87 * li) * mix(1., .55, smoothstep(1.6, 4.5, uPx)) * ${GRIGLIA.toFixed(3)}));
  }
  if (b > 0.) { vec2 q = min(p, SZ - p) / vec2(14.8, 14.5); float e = min(q.x, q.y); vec3 c = marble(p, 1.); c *= 1. - .38 * smoothstep(.86, 1., e); o = ov(o, pm(c, b)); }
  float m = max(ar, tr); if (m > 0.) o = ov(o, pm(min(marble(p + 140., 1.25) * .88 + .15, 1.), m));
  if (at > 0.) { vec3 c = liq(4. * f / 125. + (p.y - p.x) / 170.); float l = dot(c, vec3(.34)); o = ov(o, pm(c, at * (.06 + .30 * l * l))); }
  return o;
}`;

const MAIN = `
void main() { subj = uOv > 0. ? texture2D(uTex, vec2(v.x, 1. - v.y)).g : 0.; gl_FragColor = fx(vec2(v.x, 1. - v.y) * SZ); }`;
const VERT = 'attribute vec2 a; varying vec2 v; void main() { v = a; gl_Position = vec4(a * 2. - 1., 0., 1.); }';

// ---------- mappa delle schegge (Shatterfoil) ----------
// Si spacca il foglio in due con un taglio storto, poi ogni pezzo in due, e così via: restano triangoli, quadrilateri e
// pentagoni di misure diverse, senza buchi. Un po' di schegge sopra le altre spezzano i tagli più lunghi.
function shardMap(W, H) {
  let s = 20261222; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const out = new Uint8Array(W * H * 4), K = W / 421, leaves = [];
  const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const [x, y] = p[i], [u, v] = p[(i + 1) % p.length]; a += x * v - u * y; } return Math.abs(a) / 2; };
  const mid = p => [p.reduce((q, r) => q + r[0], 0) / p.length, p.reduce((q, r) => q + r[1], 0) / p.length];
  const half = (p, c, nx, ny) => { // parte del poligono dal lato della normale
    const q = [], d = p.map(([x, y]) => (x - c[0]) * nx + (y - c[1]) * ny);
    for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; if (d[i] >= 0) q.push(p[i]); if (d[i] * d[j] < 0) { const t = d[i] / (d[i] - d[j]); q.push([p[i][0] + (p[j][0] - p[i][0]) * t, p[i][1] + (p[j][1] - p[i][1]) * t]); } }
    return q;
  };
  const crack = p => {
    if (area(p) < K * K * (1050 + 3300 * rnd() * rnd()) || p.length < 3) { leaves.push(p); return; }
    let best = 0, ang = 0; for (const a of p) for (const b of p) { const l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l > best) { best = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
    const m = mid(p), off = (rnd() - .5) * .34 * best, c = [m[0] + Math.cos(ang) * off, m[1] + Math.sin(ang) * off], k = ang + (rnd() - .5) * 1.75;
    crack(half(p, c, Math.cos(k), Math.sin(k))); crack(half(p, c, -Math.cos(k), -Math.sin(k)));
  };
  crack([[-20, -20], [W + 20, -20], [W + 20, H + 20], [-20, H + 20]]);
  for (let i = 0; i < 30; i++) { // schegge sopra le altre
    const cx = rnd() * W, cy = rnd() * H, n = 3 + (rnd() * 2.6 | 0), R = K * (20 + 24 * rnd()), a0 = rnd() * 6.283, sq = .45 + rnd() * .5, tl = rnd() * 3.1416, p = [];
    for (let k = 0; k < n; k++) { const a = a0 + (k + (rnd() - .5) * .6) / n * 6.283, x = Math.cos(a) * R * 1.2, y = Math.sin(a) * R * 1.2 * sq; p.push([cx + x * Math.cos(tl) - y * Math.sin(tl), cy + x * Math.sin(tl) + y * Math.cos(tl)]); }
    leaves.push(p);
  }
  const px = new Uint32Array(out.buffer);
  for (const p of leaves) { // i pezzi sono convessi: per ogni riga basta sapere dove si entra e dove si esce
    const v = (rnd() * 256 | 0) | (rnd() * 256 | 0) << 8 | (rnd() * 256 | 0) << 16 | 255 << 24, ys = p.map(q => q[1]), y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)));
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= y1; y++) {
      let a = 1e9, b = -1e9;
      for (let i = 0; i < p.length; i++) { const [x, t] = p[i], [u, w] = p[(i + 1) % p.length]; if ((t <= y) !== (w <= y)) { const c = x + (y - t) / (w - t) * (u - x); a = Math.min(a, c); b = Math.max(b, c); } }
      if (b >= a) px.fill(v, y * W + Math.max(0, Math.ceil(a)), y * W + Math.min(W, Math.floor(b) + 1));
    }
  }
  return out;
}

// ---------- WebGL ----------
let GL = null, glc = null, par = null, dead = false; const progs = new Map();
function initGL() {
  if (GL || dead) return GL;
  try {
    glc = document.createElement('canvas'); glc.width = glc.height = 512;
    GL = glc.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
    if (!GL) { dead = true; return null; }
    par = GL.getExtension('KHR_parallel_shader_compile');
    const b = GL.createBuffer(); GL.bindBuffer(GL.ARRAY_BUFFER, b); GL.bufferData(GL.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), GL.STATIC_DRAW);
    GL.enableVertexAttribArray(0); GL.vertexAttribPointer(0, 2, GL.FLOAT, false, 0, 0); GL.disable(GL.BLEND); GL.enable(GL.SCISSOR_TEST);
    glc.addEventListener('webglcontextlost', e => { e.preventDefault(); GL = null; progs.clear(); shard = null; }, { once: true });
  } catch { dead = true; GL = null; }
  return GL;
}
let shard = null;
// Gli effetti si preparano in sottofondo (il browser li compila in parallelo): finché uno non è pronto torna null
// e la carta resta normale per un attimo, senza bloccare il gioco. Se ne avvia uno per giro (budget), così non c'è lo
// scatto quando ne compaiono tanti insieme. now = lo voglio subito, anche aspettando.
let budget = 0;
function program(r, now) {
  const g = GL; let o = progs.get(r);
  if (!o) {
    if (!now && budget-- <= 0) return null;
    const mk = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); return s; }, p = g.createProgram();
    o = { p, sh: [mk(g.VERTEX_SHADER, VERT), mk(g.FRAGMENT_SHADER, COMMON + SH[r] + MAIN)], ok: false, bad: false }; progs.set(r, o);
    for (const s of o.sh) g.attachShader(p, s); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!now) return null;
  }
  if (o.ok) return o; if (o.bad) return null;
  if (!now && (par && !g.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR) || budget-- <= 0)) return null;
  if (!g.getProgramParameter(o.p, g.LINK_STATUS)) { o.bad = true; console.error('rarità', r, g.getProgramInfoLog(o.p), g.getShaderInfoLog(o.sh[1])); return null; }
  o.px = g.getUniformLocation(o.p, 'uPx'); o.f = g.getUniformLocation(o.p, 'f'); o.ov = g.getUniformLocation(o.p, 'uOv'); o.ok = true; return o;
}
function shardTex() {
  if (shard) return shard; const g = GL, W = 632, H = 921; shard = g.createTexture(); g.bindTexture(g.TEXTURE_2D, shard);
  g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, shardMap(W, H));
  for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
  return shard;
}

// sagome dei soggetti overframe: si caricano la prima volta che servono
const shapes = new Map();
function loadShape(code) {
  let s = shapes.get(code); if (s) return s; shapes.set(code, s = { img: null, tex: null, bad: false });
  const i = new Image(); s.ready = new Promise(ok => { i.onload = () => { s.img = i; ok(); }; i.onerror = () => { s.bad = true; ok(); }; }); i.src = `img/over/${code}-m.webp`; return s;
}
export const overReady = code => loadShape(code).ready;
function shapeTex(s) {
  const g = GL; if (s.tex && s.gl === g) return s.tex; s.gl = g; s.tex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, s.tex); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, s.img);
  for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
  return s.tex;
}

// ---------- carte sullo schermo ----------
const live = new Set(); let raf = 0, last = 0, fresh = false, step = 1000 / 24, slow = 0;
const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const seen = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { for (const e of es) e.target._vis = e.isIntersecting; }) : null;
const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(es => { for (const e of es) e.target._cw = e.contentRect.width; }) : null;
const drop = c => { live.delete(c); seen && seen.unobserve(c); sized && sized.unobserve(c); };

// crea il foglio trasparente con l'effetto; va messo dentro un elemento position:relative grande come la carta
// over = codice della carta overframe (per la sua sagoma)
export function rarCanvas(r, over) {
  const c = document.createElement('canvas'); c.className = 'rfx'; c.width = c.height = 1; c._r = r; c._over = over || ''; c._new = true; c._vis = true; c._cw = 0;
  live.add(c); seen && seen.observe(c); sized && sized.observe(c); fresh = true; if (!raf) raf = requestAnimationFrame(tick); return c;
}
const clock = () => globalThis.__rarT !== undefined ? globalThis.__rarT : performance.now();
export const frameOf = (r, ms) => { const [n, d] = LOOP[r]; return (ms / d) % n; };
const isStill = (r, f) => (STILL[r] || []).some(([a, b]) => f >= a && f < b);

let prev = 0;
function tick(now) {
  raf = live.size ? requestAnimationFrame(tick) : 0; const gap = prev && now - prev < 400 ? now - prev : 0; prev = now;
  const due = now - last >= step; if (!due && !fresh) return;
  const t0 = performance.now(), ms = clock(), jobs = new Map(); let area = 0;
  for (const c of live) {
    if (!c.isConnected) { if (now - (c._off = c._off || now) > 1000) { drop(c); c.width = c.height = 0; } continue; } c._off = 0;
    if (!due && !c._new) continue; if (!c._vis && !c._new) continue;
    const cw = c._cw || (c._cw = c.clientWidth); if (!cw) continue;
    const r = c._r, f = still ? POSE[r] : frameOf(r, ms), idle = still || isStill(r, f);
    if (idle && c._idle && c._iw === cw) continue; c._idle = idle; c._iw = cw;
    const w = Math.min(720, Math.max(64, Math.ceil(cw * Math.min(2, devicePixelRatio || 1) * 1.1 / 16) * 16)), h = Math.round(w * 1312 / 900), key = r + c._over + '|' + w;
    let j = jobs.get(key); if (!j) { jobs.set(key, j = { r, w, h, f, over: c._over, to: [] }); area += w * h; } j.to.push(c);
  }
  if (due) { last = now; fresh = false; } else fresh = false;
  if (!jobs.size) return;
  if (initGL()) { budget = 1; paint([...jobs.values()], area); }
  else { for (const c of live) { c.classList.add('nogl'); drop(c); } return; }
  // computer lento: meno fotogrammi al secondo, mai scatti nel gioco
  if (due) { const dt = Math.max(performance.now() - t0, (gap - 24) / 2); slow = slow * .9 + dt * .1; step = slow > 14 ? 1000 / 10 : slow > 7 ? 1000 / 15 : 1000 / 24; }
}

function paint(jobs, area, now) {
  const g = GL; jobs.sort((a, b) => b.h - a.h);
  // tutte le figure in un foglio solo, a scaffali
  const W = Math.min(4096, Math.max(512, jobs[0].w, 2 ** Math.ceil(Math.log2(Math.sqrt(area * 1.25))))); let x = 0, y = 0, sh = 0;
  for (const j of jobs) { if (x + j.w > W) { x = 0; y += sh; sh = 0; } j.x = x; j.y = y; x += j.w; sh = Math.max(sh, j.h); }
  const H = Math.min(4096, 2 ** Math.ceil(Math.log2(y + sh)));
  if (glc.width < W || glc.height < H) { glc.width = Math.max(glc.width, W); glc.height = Math.max(glc.height, H); }
  for (const j of jobs) {
    const S = j.over ? loadShape(j.over) : null, o = program(j.r, now), vy = glc.height - j.y - j.h; j.ok = !!o && vy >= 0 && (!S || !!S.img || S.bad); if (!j.ok) continue;
    g.viewport(j.x, vy, j.w, j.h); g.scissor(j.x, vy, j.w, j.h); g.useProgram(o.p); g.uniform1f(o.px, 421 / j.w); g.uniform1f(o.f, j.f);
    const ov = !!(S && S.img); if (o.ov) g.uniform1f(o.ov, ov ? j.over === '12' ? 2 : 1 : 0); if (ov) g.bindTexture(g.TEXTURE_2D, shapeTex(S)); else if (j.r === 'shr') g.bindTexture(g.TEXTURE_2D, shardTex()); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
  for (const j of jobs) for (const c of j.to) {
    if (!j.ok) { c._idle = false; continue; }
    if (c.width !== j.w || c.height !== j.h) { c.width = j.w; c.height = j.h; c._x = null; }
    const k = c._x || (c._x = c.getContext('2d')); if (!k) continue; k.globalCompositeOperation = 'copy'; k.drawImage(glc, j.x, j.y, j.w, j.h, 0, 0, j.w, j.h); c._new = false;
  }
}

// disegna una rarità a un fotogramma preciso (anteprime e prove)
export function drawFrame(r, f, w, over) {
  if (!initGL()) return null; const h = Math.round(w * 1312 / 900), c = document.createElement('canvas'); c._r = r; paint([{ r, w, h, f, over, to: [c] }], w * h, true); return c;
}
