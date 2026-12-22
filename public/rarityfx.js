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
  r: [[12, 42]], sr: [[12.6, 40], [55.6, 75]], ur: [[12.6, 40], [55.6, 75]], gr: [[12.6, 40], [55.6, 75]],
  scr: [[0, 7], [68, 75]], pr: [[0, 7], [43, 44.5], [72, 75]], ult: [[0, 8.5], [60.2, 75]],
};
// fotogramma "in posa" per chi ha chiesto meno animazioni
const POSE = { r: 5, sr: 47, ur: 47, shr: 20, stf: 0, scr: 22, pr: 20, ult: 33, gr: 47, gh: 60, an: 17, pl: 17, cr: 60 };

const COMMON = `
precision highp float;
varying vec2 v;
uniform float uPx, f, N;
uniform sampler2D uTex;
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
// puntini luminosi: x = forza, y = caso
vec2 specks(vec2 p, float cell, float prob, float rmin, float rmax) {
  vec2 g = floor(p / cell), o = vec2(0.); float best = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = g + vec2(float(i), float(j)), h = h2(c + 13.7); float k = h1(c * 1.7 + 5.1); if (k > prob) continue;
    float r = mix(rmin, rmax, h1(c + 91.3) * h1(c + 41.7)); float d = length(p - (c + .15 + .7 * h) * cell);
    float a = sat((r - d) / max(uPx, .8) + .5); if (a > best) { best = a; o = vec2(a, h.x); }
  }
  return o;
}
vec4 ov(vec4 a, vec4 b) { return b + a * (1. - b.a); } // b sopra a (premoltiplicati)
vec4 pm(vec3 c, float a) { a = sat(a); return vec4(c * a, a); }
`;

const SH = {};

// RARA: cornice d'argento, lampo bianco che corre solo lungo la cornice
SH.r = `
vec4 fx(vec2 p) {
  float b = mBorder(p); if (b <= 0.) return vec4(0.);
  vec2 q = min(p, SZ - p) / vec2(14.8, 14.5); float e = sat(min(q.x, q.y)), side = q.x < q.y ? p.y : p.x + 700.;
  float n = .6 * ns(vec2(side * .021, 3.)) + .4 * ns(vec2(side * .06, 17.));
  vec3 m = mix(vec3(.545, .57, .645), vec3(.29, .315, .39), pow(e, 1.15)) * (.70 + .62 * n);
  m += .10 * smoothstep(.10, .0, e); m *= 1. - .55 * smoothstep(.84, .95, e);
  float s = p.x + p.y, L = 130. * f - 203., d = L - s;
  float g = f < 12.5 ? pow(sat(1. - d / 195.), .85) * edge(d) : 0.;
  return pm(mix(m, vec3(.985, .985, .955), g), b);
}`;

// SUPER / ULTRA: fasce arcobaleno in diagonale dentro l'immagine (una, poi due)
const BANDS = `
float band(float s, float L) { float u = (s - L + 137.) / 137.; return u > 0. ? sin(1.5708 * min(1., u / .87)) * edge(L - s) : 0.; }
float bands(float s) { float a = band(s, 105. + 68.5 * f); return max(a, max(band(s, 105. + 68.5 * (f - 40.)), band(s, 105. + 68.5 * (f - 43.)))); }
`;
SH.sr = BANDS + `
vec4 fx(vec2 p) { return pm(pal(p.x / 635. - f / 75. + .15), bands(p.x + p.y) * bx(p, AI)); }`;
SH.ur = SH.sr;

// SHATTERFOIL: schegge grandi e irregolari su tutta la carta, ognuna si accende e si spegne cambiando colore
SH.shr = `
vec4 one(vec2 p) {
  vec4 t = texture2D(uTex, p / SZ); float an = t.b * 6.2832; float g = dot(p, vec2(cos(an), sin(an)));
  float th = 6.2832 * (f / 75. + t.r + g * .0021); float a = .57 * max(0., (cos(th) + .5) / 1.5);
  vec3 c = mix(pal(t.g - f / 75. - g * .0013), vec3(1.), .20);
  return pm(c, a);
}
vec4 fx(vec2 p) { float o = uPx * .25; return (one(p + vec2(o, o * .5)) + one(p + vec2(-o * .5, o)) + one(p - vec2(o, o * .5)) + one(p - vec2(-o * .5, o))) * .25; }`;

// STARFOIL: centinaia di stelline a quattro punte che brillano ognuna per conto suo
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
    vec2 h = h2(c * 1.3 + seed), q = (c + h) * cell; float hy = mix(hmin, hmax, pow(h1(c * 2.1 + seed + 3.), 1.6));
    vec2 d = abs(p - q); float hx = hy * (.56 + .16 * h.y); if (d.x > hx || d.y > hy) continue;
    float z = 1. - pow(d.x / hx, .56) - pow(d.y / hy, .56); if (z <= 0.) continue;
    float dl = (fract(f / 75. + h1(c * 3.7 + seed + 8.)) - .5) * 75.; float k = abs(dl) < 27. ? cos(1.5708 * dl / 27.) : 0.;
    float a = sat(z * hy / (uPx * 1.5)) * (.13 + .87 * k * k);
    o = ov(o, pm(spal(.425 - .00103 * q.x + .00066 * q.y + (h.x - .5) * .09 + dl / 75.), a));
  }
  return o;
}
vec4 fx(vec2 p) { return ov(stars(p, 17.5, .60, 3.6, 8.5, 21.), stars(p, 30., .50, 8.5, 18.5, 57.)); }`;

// SEGRETA: trama fittissima in diagonale con puntini, scoperta da un riflesso che attraversa l'immagine e sfuma
SH.scr = `
float ev(float s, float L, float W) { float d = (L - s) / W; if (d > 1. || d < -.02) return 0.; float c = cos(1.5708 * max(d, 0.)); return c * c * edge(L - s); }
vec4 fx(vec2 p) {
  float m = bx(p, AI); if (m <= 0.) return vec4(0.);
  float s = p.x + p.y, e = max(ev(s, 38. * f - 142., 760.), ev(s, 34. * (f - 42.) + 385., 459.)); if (e <= 0.) return vec4(0.);
  float pt = lod(4.6, 2.7), t = rope(p, pt, .34); vec2 k = specks(p, max(12.5, 4.5 * uPx), .42, .5, 2.3);
  vec3 c = mix(pal(p.x / 635. - f / 75. + .15), vec3(1.), .8 * k.x);
  return pm(c, .96 * e * m * max(.13 + .82 * t, k.x));
}`;

// PRISMATICA: colonnine di pastiglie e pallini su tutta la carta, scoperte da due passate (da sinistra e dall'alto)
SH.pr = `
float gap(float c, float j) { return step(h1(vec2(c, j) + 3.3), .46); }
float pills(vec2 p, float pt) {
  float c = floor(p.x / pt), x = (fract(p.x / pt) - .5) * pt, H = pt * .92, y = p.y + h1(vec2(c, 7.)) * H, j = floor(y / H);
  float a = j, b = j + 1.;
  if (gap(c, a) < .5) { a -= 1.; if (gap(c, a) < .5) { a -= 1.; if (gap(c, a) < .5) a -= 1.; } }
  if (gap(c, b) < .5) { b += 1.; if (gap(c, b) < .5) { b += 1.; if (gap(c, b) < .5) b += 1.; } }
  float r = pt * .315, g = pt * .14, y0 = a * H + g + r, y1 = b * H - g - r; y1 = max(y0, y1);
  return sat((r - length(vec2(x, y - clamp(y, y0, y1)))) / max(uPx, .9) + .5);
}
float w1(float d, float D) { if (d < -1. || d > D) return 0.; float c = cos(1.5708 * max(d, 0.) / D); return c * c; }
vec4 fx(vec2 p) {
  float m = bx(p, FR + vec4(1.)*vec4(-.5,-.5,.5,.5)) * (1. - mArtRing(p)) * (1. - mTextRing(p) * .9); if (m <= 0.) return vec4(0.);
  float A, B, u;
  if (f < 44.) { float la = 30. * f - 205., lb = 44.5 * f - 345.;
    A = w1((la - p.x) / 30., 24.) * edge(la - p.x); B = w1((lb - p.y) / 44.5, 24.) * sat((lb - p.y) / 9. + .5); u = p.x / 842. - f / 75. + .23; }
  else { float la = 45. + 36. * (f - 46.), lb = 200. + 42. * (f - 50.);
    A = w1((la - p.x) / 36., 15.) * edge(la - p.x); B = w1((lb - p.y) / 42., 14.6) * sat((lb - p.y) / 9. + .5); u = p.x / 842. - f * .0189 + .664; }
  if (A + B <= 0.) return vec4(0.);
  float t = pills(p, lod(8.05, 3.6));
  float a = .98 * max(A * t, B * (1. - t));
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
  float L = rings(p, lod(3.75, 3.0)); vec4 o = pm(vec3(.012, .01, .02), .42 * L * m);
  vec2 d = p - vec2(210.4, 271.8); float a = degrees(atan(-d.y, d.x)), th = mod(9.6 * f - 90. - a, 180.);
  float I = f < 8.2 || f > 60.2 ? 0. : pow(sin(PI * (f - 8.2) / 52.), .62);
  float fan = pow(sat(1. - th / 108.), 1.2) * sat(th * length(d) * .0175 / (uPx * 1.6) + .3);
  vec3 col = mix(vec3(.80, .66, .22), vec3(.995, .995, .50), I);
  o = ov(o, pm(col, I * fan * (.16 + .68 * L) * art));
  return ov(o, pm(vec3(.42, .39, .15), I * fan * (.10 + .42 * L) * bd));
}`;

// GOLD: cornice, listello dell'immagine e riquadro del testo in oro; fasce d'oro chiaro in diagonale
SH.gr = BANDS + `
vec4 fx(vec2 p) {
  float b = mBorder(p), ar = mArtRing(p), tr = mTextRing(p), ai = bx(p, AI); float s = p.x + p.y, g = bands(s);
  vec3 gc = mix(vec3(.945, .80, .41), vec3(.99, 1., .755), .5 + .5 * cos(6.2832 * (p.x / 318. - f / 75. - .637)));
  vec4 o = pm(gc, g * ai);
  vec2 q = min(p, SZ - p) / vec2(14.8, 14.5); float e = sat(min(q.x, q.y)), side = q.x < q.y ? p.y : p.x + 700.;
  float n = .6 * ns(vec2(side * .024, 5.)) + .4 * ns(vec2(side * .07, 11.));
  vec3 m = mix(vec3(.78, .575, .085), vec3(.33, .225, .02), pow(e, 1.25)) * (.62 + .78 * n); m += vec3(.16, .13, .05) * smoothstep(.12, 0., e); m *= 1. - .5 * smoothstep(.86, .97, e);
  o = ov(o, pm(mix(m, gc * 1.02, g * .95), b));
  vec2 aq = min(p - AO.xy, AO.zw - p); float ae = sat(min(aq.x, aq.y) / 6.4); bool tl = min(p.x - AO.x, p.y - AO.y) < min(AO.z - p.x, AO.w - p.y);
  vec3 am = (tl ? mix(vec3(.90, .69, .13), vec3(.74, .54, .07), ae) : mix(vec3(.55, .38, .05), vec3(.74, .53, .09), ae)) * (.88 + .24 * ns(p * .05));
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
  float t = rope(p, lod(4.15, 2.6), .22), T = 6.2832 * f / 75.; vec2 mv = vec2(cos(T), sin(T)); vec4 o = vec4(0.);
  if (ai > 0.) {
    vec2 d = p - vec2(210.4, 271.8); float r = length(d);
    float n = fb(p * .0085 + mv * .55 + 4.), n2 = ns(p * .011 - mv * .5 + 21.);
    float B = sat(r / 185.) * sat(1.75 * n - .12), s = p.x + p.y;
    float w = max(tail(s, 778. - 45.1 * (f - 10.), 270.), tail(s, 786. - 52. * (f - 49.2), 270.));
    vec3 c = hue(.667 + f / 75. + (n2 - .5) * .16, .42 * sat(1.5 - 1.3 * B) + .10) * (.35 + .75 * sat(B * 1.7));
    c = mix(c, vec3(1.), sat(w * w * 1.25 - .25) * sat(.15 + 1.5 * B));
    vec3 dk = c * .22 + vec3(.02, .02, .035);
    o = pm(mix(dk, c, t), max(.62 * B, w * .985) * ai);
  }
  float m = max(b, max(ar, tr)); if (m > 0.) {
    float n = fb(p * .010 + mv * .7 + 40.), k = ns(p * .0062 - mv * .6 + 9.), a = b > 0. ? sat(.30 + 1.25 * n) : .92;
    float wh = smoothstep(.45, .72, k + .18 * sin(T * 2. - (p.x - p.y) * .012));
    vec3 c = mix(hue(f / 75. + p.y * .00028 + (n - .5) * .12, .40), vec3(1.), wh);
    o = ov(o, pm(mix(c * .20 + vec3(.02, .02, .03), c, t), m * a));
  }
  return o;
}`;

// ANNIVERSARY: righine verticali e brillantini su un velo iridescente, scoperto da due passate; stella nel riquadro del testo
SH.an = `
float net(vec2 p, float pt) { float c = floor(p.x / pt), x = (fract(p.x / pt) - .5) * pt, H = pt * 1.45, y = (fract(p.y / H + h1(vec2(c, 4.)) ) - .5) * H;
  vec2 q = abs(vec2(x, y)) - vec2(.0, .20 * H); float d = length(max(q, 0.)) - pt * .27; return sat(d / max(uPx, .9) + .5); }
float w1(float d, float D) { if (d < -1. || d > D) return 0.; float c = cos(1.5708 * max(d, 0.) / D); return c * c; }
float star4(vec2 p) { // stella a X nel riquadro del testo
  vec2 d = abs(p - vec2(210.2, 519.)); if (d.x > 124. || d.y > 56.) return 0.; bool up = p.y < 519.; vec2 tip = up ? vec2(98., 50.) : vec2(122., 53.);
  float e1 = (d.x - 36.) * tip.y - d.y * (tip.x - 36.), e2 = d.x * (tip.y - 17.) - (d.y - 17.) * tip.x;
  return sat(-e1 / length(vec2(tip.y, tip.x - 36.)) / uPx + .5) * sat(e2 / length(vec2(tip.y - 17., tip.x)) / uPx + .5);
}
vec4 fx(vec2 p) {
  float b = mBorder(p), ai = bx(p, AI), ar = mArtRing(p), tr = mTextRing(p), at = mAttr(p), sr = bx(p, TO + vec4(3.9, 3.9, -3.9, -3.9)) * star4(p);
  if (b + ai + ar + tr + at + sr <= 0.) return vec4(0.);
  float T = 6.2832 * f / 75., pt = lod(5.05, 2.7), t = net(p, pt); vec2 mv = vec2(cos(T), sin(T)); vec4 o = vec4(0.);
  vec2 k = specks(p, max(10.5, 4. * uPx), .55, .45, 1.9); float tw = .45 + .55 * sin(T * 3. + k.y * 40.);
  vec3 kc = k.y > .82 ? vec3(1., .45, .95) : k.y < .12 ? vec3(.5, 1., 1.) : vec3(1.);
  if (ai > 0.) {
    float A, B; if (f < 34.3) { float la = 30.5 * f + 8., lb = 47. * f - 180.; A = w1((la - p.x) / 30.5, 34.) * edge(la - p.x); B = w1((lb - p.y) / 47., 33.) * sat((lb - p.y) / 16. + .5); }
    else { float la = 31. * (f - 36.) + 98., lb = 48. * (f - 38.) + 190.; float x = p.x, od = 1. - edge(la - x);
      A = max(w1((la - x) / 31., 31.) * edge(la - x), w1((30.5 * f + 8. - x) / 30.5, 34.) * od); B = max(w1((lb - p.y) / 48., 29.) * sat((lb - p.y) / 16. + .5), w1((47. * f - 180. - p.y) / 47., 33.) * step(lb, p.y)); }
    float an = -.35 + .75 * sin(T + .6); vec2 d = p - vec2(210.4, 271.8);
    float w = .5 - dot(d, vec2(cos(an), sin(an))) / 330. + .55 * (fb(p * .0052 + mv * .35 + 2.) - .5) + .00000145 * d.y * d.y * d.x * .6 + 2. * f / 75.;
    vec3 c = holo(w, .95); float l = dot(c, vec3(.3, .5, .2)); c = mix(vec3(.60, .57, .68), c, .70) + .06;
    float a = max(A * t, B * (.55 + .45 * (1. - t))) * (.40 + .36 * l);
    o = pm(min(c, 1.), a * ai); o = ov(o, pm(kc, k.x * (.35 + .6 * tw) * ai));
  }
  if (b > 0. || ar > 0. || tr > 0.) {
    float w = p.y / 330. - p.x / 290. + 4. * f / 75. + .7 * (fb(p * .008 + mv * .3 + 11.) - .5); vec3 c = holo(w, .9);
    c = mix(vec3(.45, .44, .53), c, .62); c = mix(c * .62, min(c * 1.28 + .05, 1.), t); if (b <= 0.) c = mix(c, vec3(.86, .87, .93), .35);
    float m = max(b, max(ar, tr)); o = ov(o, pm(c, m)); if (b > 0.) o = ov(o, pm(kc, k.x * (.3 + .7 * tw) * b));
  }
  if (at > 0.) { vec3 c = holo(4. * f / 75. + (p.y - p.x) / 160., 1.); float l = dot(c, vec3(.33)); o = ov(o, pm(c, at * (.10 + .52 * l) * (.55 + .45 * t))); o = ov(o, pm(vec3(1.), k.x * tw * at)); }
  if (sr > 0.) { vec3 c = holo(4. * f / 75. + (p.y - p.x) / 170., 1.); float l = dot(c, vec3(.33)); o = ov(o, pm(mix(c, vec3(1.), .1), sr * (.05 + .26 * l) * (.45 + .55 * t))); o = ov(o, pm(kc, k.x * tw * sr * .9)); }
  return o;
}`;

// COLLECTOR'S: cornici in arcobaleno liquido, griglia luminosa e veli di colore sull'immagine
SH.cr = `
vec3 marble(vec2 p, float k) {
  float T = 6.2832 * f / 125.; vec2 mv = vec2(cos(T), sin(T));
  float n = fb(p * .0068 * k + mv * .32), n2 = fb(p * .0085 * k - mv * .38 + 31.);
  float w = (p.y / 300. - p.x / 275.) * k + 4. * f / 125. + 1.5 * (n - .5);
  float sp = .55 + 1.1 * n2; vec3 c = sat(.52 + .72 * cos(6.2832 * (vec3(w) + vec3(-.12, .10 * sin(n2 * 9. + T), .16) * sp)));
  return .17 + .83 * c;
}
vec4 fx(vec2 p) {
  float b = mBorder(p), ai = bx(p, AI), ar = mArtRing(p), tr = mTextRing(p), at = mAttr(p); if (b + ai + ar + tr + at <= 0.) return vec4(0.);
  float T = 6.2832 * f / 125.; vec2 mv = vec2(cos(T), sin(T)); vec4 o = vec4(0.);
  if (ai > 0.) {
    vec2 d = p - vec2(210.4, 271.8); float r = length(d) / 190., rr = smoothstep(.05, .95, r);
    float an = atan(d.y, d.x), n = fb(p * .006 + mv * .5 + 5.);
    // velo di colore: tinte diverse attorno al centro, che girano piano
    vec3 wc = holo(an / 6.2832 * 1. - 1. * f / 125. + .5 * n + r * .35, 1.25); wc = mix(wc, vec3(dot(wc, vec3(.33))), -.35);
    o = pm(sat(wc), ai * rr * (.12 + .36 * n));
    // griglia: righe con alone, accese a zone
    float gp = 33.6; vec2 q = abs(fract((p - vec2(50.5 + 24.9, 112.3 + 25.)) / gp + .5) - .5) * gp; float gx = max(1.55, .62 * uPx);
    vec2 l = exp(-q * q / (gx * gx * 1.15)); float g = max(l.x, l.y);
    float z = fb(p * .0078 - mv * .75 + 17.), li = sat(rr * 1.25 - .12) * smoothstep(.22, .62, z + .16 * sin(an * 2. + 3. * T));
    vec3 gc = holo(-an / 6.2832 * 2. + 2. * f / 125. + z * 1.6, .85); gc = mix(vec3(dot(gc, vec3(.33))), gc, .8) * .75 + .30;
    o = ov(o, pm(min(gc, 1.), ai * g * (.10 * rr + .86 * li)));
  }
  if (b > 0.) { vec2 q = min(p, SZ - p) / vec2(14.8, 14.5); float e = min(q.x, q.y); vec3 c = marble(p, 1.); c *= 1. - .35 * smoothstep(.88, 1., e); o = ov(o, pm(c, b)); }
  float m = max(ar, tr); if (m > 0.) o = ov(o, pm(min(marble(p + 140., 1.25) * .9 + .16, 1.), m));
  if (at > 0.) { vec3 c = holo(5. * f / 125. + (p.y - p.x) / 170., 1.05); float l = dot(c, vec3(.34)); o = ov(o, pm(c, at * (.18 + .36 * l))); }
  return o;
}`;

const MAIN = `
void main() { vec4 c = fx(vec2(v.x, 1. - v.y) * SZ); gl_FragColor = c; }`;
const VERT = 'attribute vec2 a; varying vec2 v; void main() { v = a; gl_Position = vec4(a * 2. - 1., 0., 1.); }';

// ---------- mappa delle schegge (Shatterfoil): poligoni irregolari sovrapposti, un valore piatto per scheggia ----------
function shardMap(W, H) {
  let s = 20261222; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const out = new Uint8Array(W * H * 4), polys = [], cols = 8, rows = 12, cw = W / cols, ch = H / rows;
  for (let j = -1; j <= rows; j++) for (let i = -1; i <= cols; i++) {
    const cx = (i + .5 + (rnd() - .5) * .9) * cw, cy = (j + .5 + (rnd() - .5) * .9) * ch, n = 3 + Math.floor(rnd() * 3), R = cw * (.55 + rnd() * .55), a0 = rnd() * 6.283, sq = .55 + rnd() * .45, tilt = rnd() * 3.1416;
    const pts = []; for (let k = 0; k < n; k++) { const a = a0 + (k + (rnd() - .5) * .55) / n * 6.283, x = Math.cos(a) * R * 1.25, y = Math.sin(a) * R * 1.25 * sq; pts.push([cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]); }
    polys.push({ pts, v: [rnd() * 256 | 0, rnd() * 256 | 0, rnd() * 256 | 0], o: rnd() });
  }
  polys.sort((a, b) => a.o - b.o);
  // fondo: ogni punto prende la scheggia dal centro più vicino, così non restano buchi
  const cen = polys.map(p => [p.pts.reduce((q, r) => q + r[0], 0) / p.pts.length, p.pts.reduce((q, r) => q + r[1], 0) / p.pts.length]);
  const idx = new Int16Array(W * H).fill(-1);
  polys.forEach((p, id) => {
    let x0 = W, x1 = 0, y0 = H, y1 = 0; for (const [x, y] of p.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(W - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1)); const n = p.pts.length;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let ok = true; for (let k = 0; k < n && ok; k++) { const a = p.pts[k], b = p.pts[(k + 1) % n]; if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) ok = false; }
      if (ok) idx[y * W + x] = id;
    }
  });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let id = idx[y * W + x];
    if (id < 0) { let bd = 1e9; for (let k = 0; k < cen.length; k++) { const dx = cen[k][0] - x, dy = cen[k][1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; id = k; } } const v = polys[id].v, q = (y * W + x) * 4; out[q] = v[2]; out[q + 1] = v[0]; out[q + 2] = v[1]; out[q + 3] = 255; continue; }
    const v = polys[id].v, q = (y * W + x) * 4; out[q] = v[0]; out[q + 1] = v[1]; out[q + 2] = v[2]; out[q + 3] = 255;
  }
  return out;
}

// ---------- WebGL ----------
let GL = null, glc = null, dead = false; const progs = new Map();
function initGL() {
  if (GL || dead) return GL;
  try {
    glc = document.createElement('canvas'); glc.width = glc.height = 512;
    GL = glc.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!GL) { dead = true; return null; }
    const b = GL.createBuffer(); GL.bindBuffer(GL.ARRAY_BUFFER, b); GL.bufferData(GL.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), GL.STATIC_DRAW);
    GL.enableVertexAttribArray(0); GL.vertexAttribPointer(0, 2, GL.FLOAT, false, 0, 0); GL.disable(GL.BLEND); GL.enable(GL.SCISSOR_TEST);
    glc.addEventListener('webglcontextlost', e => { e.preventDefault(); GL = null; progs.clear(); shard = null; }, { once: true });
  } catch { dead = true; GL = null; }
  return GL;
}
let shard = null;
function program(r) {
  if (progs.has(r)) return progs.get(r);
  const g = GL, mk = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error('rarità', r, g.getShaderInfoLog(s)); return s; };
  const p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, VERT)); g.attachShader(p, mk(g.FRAGMENT_SHADER, COMMON + SH[r] + MAIN)); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p);
  const o = g.getProgramParameter(p, g.LINK_STATUS) ? { p, px: g.getUniformLocation(p, 'uPx'), f: g.getUniformLocation(p, 'f'), N: g.getUniformLocation(p, 'N') } : null;
  progs.set(r, o); return o;
}
function shardTex() {
  if (shard) return shard; const g = GL, W = 632, H = 921; shard = g.createTexture(); g.bindTexture(g.TEXTURE_2D, shard);
  g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, shardMap(W, H));
  for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
  return shard;
}

// ---------- carte sullo schermo ----------
const live = new Set(); let raf = 0, last = 0, fresh = false, step = 1000 / 24, slow = 0;
const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const seen = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { for (const e of es) e.target._vis = e.isIntersecting; }) : null;
const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(es => { for (const e of es) e.target._cw = e.contentRect.width; }) : null;
const drop = c => { live.delete(c); seen && seen.unobserve(c); sized && sized.unobserve(c); };

// crea il foglio trasparente con l'effetto; va messo dentro un elemento position:relative grande come la carta
export function rarCanvas(r) {
  const c = document.createElement('canvas'); c.className = 'rfx'; c.width = c.height = 1; c._r = r; c._new = true; c._vis = true; c._cw = 0;
  live.add(c); seen && seen.observe(c); sized && sized.observe(c); fresh = true; if (!raf) raf = requestAnimationFrame(tick); return c;
}
const clock = () => globalThis.__rarT !== undefined ? globalThis.__rarT : performance.now();
export const frameOf = (r, ms) => { const [n, d] = LOOP[r]; return (ms / d) % n; };
const isStill = (r, f) => (STILL[r] || []).some(([a, b]) => f >= a && f < b);

function tick(now) {
  raf = live.size ? requestAnimationFrame(tick) : 0;
  const due = now - last >= step; if (!due && !fresh) return;
  const t0 = performance.now(), ms = clock(), jobs = new Map(); let area = 0;
  for (const c of live) {
    if (!c.isConnected) { if (!c._new || now - (c._born = c._born || now) > 4000) drop(c); continue; }
    if (!due && !c._new) continue; if (!c._vis && !c._new) continue;
    const cw = c._cw || (c._cw = c.clientWidth); if (!cw) continue;
    const r = c._r, f = still ? POSE[r] : frameOf(r, ms), idle = still || isStill(r, f);
    if (idle && c._idle && c._iw === cw) continue; c._idle = idle; c._iw = cw;
    const w = Math.min(720, Math.max(64, Math.ceil(cw * Math.min(2, devicePixelRatio || 1) * 1.1 / 16) * 16)), h = Math.round(w * 1312 / 900), key = r + w;
    let j = jobs.get(key); if (!j) { jobs.set(key, j = { r, w, h, f, to: [] }); area += w * h; } j.to.push(c);
  }
  if (due) { last = now; fresh = false; } else fresh = false;
  if (!jobs.size) return;
  if (initGL()) paint([...jobs.values()], area);
  // computer lento: meno fotogrammi al secondo, mai scatti nel gioco
  if (due) { const dt = performance.now() - t0; slow = slow * .9 + dt * .1; step = slow > 14 ? 1000 / 10 : slow > 7 ? 1000 / 15 : 1000 / 24; }
}

function paint(jobs, area) {
  const g = GL; jobs.sort((a, b) => b.h - a.h);
  // tutte le figure in un foglio solo, a scaffali
  const W = Math.min(4096, Math.max(512, jobs[0].w, 2 ** Math.ceil(Math.log2(Math.sqrt(area * 1.25))))); let x = 0, y = 0, sh = 0;
  for (const j of jobs) { if (x + j.w > W) { x = 0; y += sh; sh = 0; } j.x = x; j.y = y; x += j.w; sh = Math.max(sh, j.h); }
  const H = Math.min(4096, 2 ** Math.ceil(Math.log2(y + sh)));
  if (glc.width < W || glc.height < H) { glc.width = Math.max(glc.width, W); glc.height = Math.max(glc.height, H); }
  for (const j of jobs) {
    const o = program(j.r); if (!o) continue; const vy = glc.height - j.y - j.h; if (vy < 0) continue;
    g.viewport(j.x, vy, j.w, j.h); g.scissor(j.x, vy, j.w, j.h); g.useProgram(o.p); g.uniform1f(o.px, 421 / j.w); g.uniform1f(o.f, j.f); g.uniform1f(o.N, LOOP[j.r][0]);
    if (j.r === 'shr') g.bindTexture(g.TEXTURE_2D, shardTex()); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
  for (const j of jobs) for (const c of j.to) {
    if (c.width !== j.w || c.height !== j.h) { c.width = j.w; c.height = j.h; c._x = null; }
    const k = c._x || (c._x = c.getContext('2d')); if (!k) continue; k.globalCompositeOperation = 'copy'; k.drawImage(glc, j.x, j.y, j.w, j.h, 0, 0, j.w, j.h); c._new = false;
  }
}

// disegna una rarità a un fotogramma preciso (anteprime e prove)
export function drawFrame(r, f, w) {
  if (!initGL()) return null; const h = Math.round(w * 1312 / 900), c = document.createElement('canvas'); c._r = r; paint([{ r, w, h, f, to: [c] }], w * h); return c;
}
