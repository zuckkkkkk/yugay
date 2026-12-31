// Effetti di luce del campo (WebGL): una tela trasparente sopra le carte, con la stessa camera del piano di gioco.
// Ogni effetto è una funzione che a ogni fotogramma aggiunge quadrati alla lista; un solo programma li disegna tutti.
// Colori "premoltiplicati": trasparenza 0 = luce che si somma, 1 = copre. Tempi e forme misurati sui replay di Master Duel.
import { cam, U, OY, F, TILT, project, onLayout } from './campo.js';

const VS = `precision highp float; attribute vec3 aP; attribute vec2 aO, aU; attribute vec4 aC, aD; attribute float aK;
uniform vec4 uV; uniform vec2 uS; varying vec2 vU; varying vec4 vC, vD; varying float vK;
void main() { vU = aU; vC = aC; vD = aD; vK = aK;
  if (aP.z > 900.) { gl_Position = vec4(aP.xy, 0., 1.); return; }
  float y = -aP.y * ${U.toFixed(2)} - ${OY.toFixed(1)}, z = aP.z * ${U.toFixed(2)}, y2 = y * ${Math.cos(TILT).toFixed(6)} - z * ${Math.sin(TILT).toFixed(6)}, z2 = y * ${Math.sin(TILT).toFixed(6)} + z * ${Math.cos(TILT).toFixed(6)}, w = (${F.toFixed(1)} - z2) / ${F.toFixed(1)};
  vec2 p = vec2(aP.x * ${U.toFixed(2)} + aO.x, y2 + aO.y) * uV.z, c = uV.xy / uS * 2. - 1.;
  gl_Position = vec4((c * w + p * 2. / uS) * vec2(1., -1.), 0., w); }`;
export const FS = `precision highp float; varying vec2 vU; varying vec4 vC, vD; varying float vK; uniform float uT;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); } float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { return ns(p) * .55 + ns(p * 2.1 + 7.) * .29 + ns(p * 4.3 + 19.) * .16; }
float gs(float x) { return exp(-x * x); }
void main() { vec2 u = vU; vec4 D = vD; vec3 c = vC.rgb; float a = vC.a, r = length(u), k = vK, L = 0., cov = 0.; vec3 W = vec3(1.);
  if (k < .5) { L = exp(-r * r * 5.) * smoothstep(1., .6, r); c = mix(c, W, exp(-r * r * 22.) * D.x); }                                   // 0 punto di luce
  else if (k < 1.5) { float w = pow(max(0., 1. - u.x * u.x), 1.3) * (1. - .45 * u.x); L = smoothstep(w, w * .25, abs(u.y)); cov = L * D.y * a; c = mix(c, W, smoothstep(.8, .1, abs(u.y) / max(w, .001)) * D.x); } // 1 ago (D.y = copre)
  else if (k < 2.5) { float n = fb(u * 1.7 + D.xy); cov = smoothstep(1., .25, r + (n - .45) * 1.1) * a; L = cov / max(a, .001); c *= .75 + .5 * n; }                                      // 2 fumo (copre)
  else if (k < 3.5) { float e = max(abs(u.x) * (1.1 + D.x), abs(u.y) + abs(u.x) * .5); L = smoothstep(1., .9, e) * (.35 + .65 * smoothstep(.55, .95, e)) + smoothstep(.12, 0., abs(u.x + u.y * .4 - D.y)) * step(e, 1.); } // 3 scheggia
  else if (k < 4.5) { L = pow(1. - clamp(u.y, 0., 1.), D.x) * (.82 + .18 * ns(vec2(u.x * 9., uT * 5. - u.y * 3.))); cov = min(1., L * a) * D.y; }                                    // 4 parete di luce
  else if (k < 5.5) { float d = r - D.x, w = D.y; L = gs(d / w) + gs(d / (w * .28)) * .9 + smoothstep(D.x, D.x * .35, D.x * 1.35 - r) * step(r, D.x) * D.w; L *= .8 + .35 * ns(vec2(atan(u.y, u.x) * 3., D.z)); L *= smoothstep(1., .96, r); } // 5 anello
  else if (k < 6.5) { float an = atan(u.y, u.x) - D.x, T = 2.0944, q = an / T + 9., i = mod(floor(q), 3.), x = fract(q), n = ns(vec2(x * 5. + i * 9. + D.z, r * 11.)), rc = .755 + .018 * sin(x * 6. + i * 2.), w = .212 * mix(.58, 1., smoothstep(.95, .42, x)) * sqrt(max(0., 1. - pow(max(0., (x - .74) / .23), 2.2)));
    vec2 e = vec2((x - .70) * T * rc, r - rc); float o = min(length((e - vec2(.250, .050)) / vec2(.062, .046)), min(length((e - vec2(.235, -.058)) / vec2(.062, .046)), length((e - vec2(.0, .0)) / vec2(.112, .043)))), b = smoothstep(1., mix(.40, .78, smoothstep(.1, .6, x)), (abs(r - rc) + (n - .5) * .07 * (1.1 - x)) / max(w, .001)) * smoothstep(.02, .20, x);
    b *= smoothstep(.80, 1.15, o); L = b * (.92 + .16 * n) + gs((r - .76) / .20) * .16 + exp(-r * r * 8.) * D.y; cov = b * a * D.w; } // 6 tre fantasmi che si rincorrono attorno al buco
  else if (k < 7.5) { float n = fb(u * 2.6 + D.x * vec2(1.3, 2.1)); L = step(r, 1.) * (pow(r, D.z) * 1.1 + .16 * n * D.y) + gs((r - .985) / .015) * .8 * D.y; }  // 7 cupola
  else if (k < 8.5) { float y = abs(u.y), g = fract(u.x * D.x + y * .30), q = g / .86, t = fract(q * 3. - uT * .7), m = smoothstep(.80, .76, y) * step(q, 1.), o = smoothstep(.07, .03, abs(y - .97)); vec3 e = mix(vec3(.62, 1., .98), vec3(.50, .74, .97), smoothstep(.25, 1.1, u.x)); c = mix(e, vec3(.76, .92, 1.), smoothstep(.55, 1., t) * .55) * (.90 + .16 * smoothstep(.0, .25, q)); cov = max(m * .93, o * .8) * a * smoothstep(0., .01, u.x) * smoothstep(1., .99, u.x); L = cov / max(a, .001) * 1.02; } // 8 nastro di frecce: gruppi di punte celesti tra due righe
  else if (k < 9.5) { float q = (ns(vec2(u.x * D.x, uT * 22. + D.y)) - .5) * 1.1 + (ns(vec2(u.x * D.x * 3.1, uT * 31. + D.y)) - .5) * .5, e = smoothstep(0., .1, u.x) * smoothstep(1., .8, u.x); L = (gs((u.y - q * e) / .07) * 1.5 + gs((u.y - q * e) / .3) * .5) * (.5 + .5 * e); c = mix(c, W, gs((u.y - q * e) / .08) * .9); } // 9 fulmine
  else if (k < 10.5) { vec2 b = abs(u) - D.xy; float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), n = fb(vec2(u.x * 4. + D.z, u.y * 3.4 + uT * 3.4)), m = fb(vec2(u.x * 9. - D.z, u.y * 7. + uT * 6.)); L = smoothstep(.30, 0., d - (n - .35) * .34) * smoothstep(-.03, .015, d) * (.45 + .9 * m) + gs(d / .035) * .75; } // 10 fiamme attorno alla carta
  else if (k < 11.5) { float an = atan(u.y, u.x), q = an * D.y / 6.2832, i = floor(q), f = fract(q) - .5, v = h1(i + D.x), l = .35 + .65 * h1(i * 3.7 + D.x); L = smoothstep(.5 * v + .05, 0., abs(f)) * smoothstep(l, l * .2, r) * smoothstep(D.z * .5, D.z, r) * (.4 + .6 * v); }                 // 11 raggi
  else if (k < 12.5) { L = mix(1., smoothstep(.2, 1.35, r), D.x); cov = D.y * a * L; }                                                                              // 12 velo a tutto schermo
  else if (k < 13.5) { float an = atan(u.y, u.x) + D.y, s = fract(an * D.z / 6.2832), g = smoothstep(0., .06, s) * smoothstep(1., .94, s), s2 = fract(an * D.z * 3. / 6.2832); L = gs((r - D.x) / .012) * g * 1.4 + gs((r - D.x * .9) / .03) * g * .6 + gs((r - D.x * .74) / .008) + smoothstep(D.x * .72, D.x * .7, r) * smoothstep(D.x * .6, D.x * .62, r) * step(.5, s2) * .55 + gs((r - D.x * .56) / .006) * .8 + step(r, D.x) * D.w; } // 13 cerchio a segmenti
  else if (k < 14.5) { vec2 q = abs(u); float d = max(q.x, q.y); L = gs((d - .8) / .07) * 1.2 + step(d, .8) * D.x + gs(max(0., d - .8) / .12) * .5; cov = step(d, .8) * D.y * a; }                               // 14 riquadro di luce (D.y = copre)
  else if (k < 15.5) { float x = abs(u.x); L = (gs(u.x / .42) * .8 + gs(u.x / .14)) * smoothstep(0., .06, u.y) * pow(max(0., 1. - u.y), D.x) * (.7 + .5 * ns(vec2(u.x * 7., u.y * 5. - uT * 7.))) * smoothstep(1., .7, x); }     // 15 colonna
  else if (k < 16.5) { float s = max(0., 1. - abs(u.x) * abs(u.y) * 42. - r * .9) + max(0., 1. - r * 3.); L = s; c = mix(c, W, clamp(1. - r * 2.5, 0., 1.)); }                                                           // 16 stella
  else if (k < 17.5) { L = (gs(u.y / .5) + gs(u.y / .16) * 1.3) * smoothstep(0., .12, u.x) * smoothstep(1., .75, u.x) * (.75 + .4 * ns(vec2(u.x * D.x - uT * 14., 3.))); c = mix(c, W, gs(u.y / .16) * .8); } // 17 raggio
  else if (k < 18.5) { float n = fb(u * 3. + D.x); L = smoothstep(1., .0, r + (n - .5) * .8); }                                                                                  // 18 chiazza morbida
  else if (k < 19.5) { float n = fb(vec2(u.x * D.x - uT * 6., u.y * 1.7 + D.y)), w = mix(max(.12, D.w), .95, u.x), q = w - abs(u.y) - (n - .32) * 1.15; L = smoothstep(0., .5, q); cov = smoothstep(-.02, .16, q) * a * D.z; c = mix(c * .55, c * 1.5 + .12, smoothstep(.2, .75, q)); }                     // 19 fiamma lungo un nastro
  else if (k < 20.5) { float w = smoothstep(.10, .32, u.x) * smoothstep(1., .5, u.x); L = step(0., u.x) * w * smoothstep(1., .35, abs(u.y) / max(.12, u.x)); }                       // 20 striscia radiale
  else if (k < 21.5) { vec2 q = vec2(u.x + u.y * D.x, u.y + u.x * D.y); float e = max(abs(q.x) * 1.2 + abs(q.y) * .3, abs(q.y) * 1.05); cov = smoothstep(1., .9, e) * a; L = cov / max(a, .001); c *= .55 + .9 * step(q.y * D.z, q.x) + 1.1 * smoothstep(.72, .92, e) * step(0., q.x - q.y); } // 21 coccio scuro (copre)
  else if (k < 22.5) { float n = fb(vec2(u.x * 2.1 + D.y, u.y * 4.2 + D.y * 1.7)), e = exp(-r * r * 3.4) * smoothstep(1., .35, r), v = e * (.5 + 1.25 * n); L = pow(v, 1.7) * 2.3 + v * .22; vec3 h = .55 + .55 * cos(6.2832 * (u.x * .45 + D.y * .31 + vec3(0., .33, .67))); c = mix(mix(c, h * 1.2, D.z * (1. - smoothstep(.1, .6, v))), W, smoothstep(.42, .95, v) * D.x); } // 22 bagliore sfrangiato, con i bordi colorati
  else if (k > 48.5) { float d = max(abs(u.x) * 1.1547, abs(u.x) * .57735 + abs(u.y)) * 1.12; vec2 q = abs(u - D.yz) - vec2(D.w, D.w * 1.457); L = smoothstep(1. + .5 * D.x, 1., d) * smoothstep(1. - 2.2 * D.x, 1. - 1.2 * D.x, d) + gs((d - 1. + .6 * D.x) / (D.x * 3.2)) * .35; L *= smoothstep(-.02, .02, max(q.x, q.y)); } // 49 esagono che passa sotto la carta (D.yz = centro della carta, D.w = mezza larghezza)
  else if (k > 47.5) { float an = atan(u.y, u.x), g = log(r + .10), n = fb(u * 3.2 + D.z), e = smoothstep(1., .60, r + (n - .45) * .42), a1 = pow(.5 + .5 * sin(an * 2. + g * 4.6 - D.x * 13. + n * 1.6), 1.7), a2 = pow(.5 + .5 * sin(an + g * 3.0 - D.x * 9. + 2.), 7.); L = e * (mix(.80, .42 + .80 * a1, D.y) + a2 * D.w * 1.25 * smoothstep(.08, .3, r)); cov = e * a * .82; c = mix(c, W, a2 * D.w * .22 * e); } // 48 gorgo delle carte bandite: spirale (D.y), riccio chiaro (D.w)
  else if (k > 46.5) { float y = u.y + .10 * sin(u.x * 4. + D.x) * smoothstep(-.4, 1., u.x), w = mix(.80, .52, smoothstep(-.55, .9, u.x)) * sqrt(max(0., 1. - pow(max(0., (-u.x - .42) / .55), 2.))), n = fb(vec2(u.x * 2.2 - D.x, u.y * 3.)), b = smoothstep(1., .55, (abs(y) + (n - .5) * .35 * smoothstep(-.2, .8, u.x)) / max(w, .001)) * smoothstep(1., .15 - .9 * D.y, u.x + (n - .5) * .7) * step(-.97, u.x);
    float o = min(length((vec2(u.x, y) - vec2(-.52, .36)) / vec2(.20, .30)), min(length((vec2(u.x, y) - vec2(-.48, -.38)) / vec2(.19, .26)), length((vec2(u.x, y) - vec2(-.02, .0)) / vec2(.26, .19)))); b *= smoothstep(.75, 1.08, o); c = mix(c, c * vec3(.9, .8, .5) + vec3(.12, .10, .02), smoothstep(-1., -.1, u.x)); L = b * (.70 + .45 * n); cov = b * a * .8; } // 47 spettro che esce dal buco
  else if (k > 45.5) { vec2 b = abs(u) - D.xy; float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), n = fb(u * 2.3 + D.z), f = smoothstep(1., .30, r + (n - .45) * .55) * smoothstep(-.012, .012, d); L = f * (.72 + .5 * n); cov = f * a * D.w; } // 46 chiazza attorno alla carta (la carta resta libera)
  else if (k > 44.5) { float y = abs(u.y); L = (gs(y / .16) * 1.15 + gs(y / .52) * .46) * mix(1., .55 + .7 * ns(vec2(u.x * D.y, D.z)), step(.01, D.y)); c = mix(c, W, gs(y / .17) * D.x); }                      // 45 linea di luce
  else if (k > 43.5) { float x = u.x * .5 + .5, n = ns(vec2(u.x * 1.1 + D.x, u.y * 3.2 + D.x * 3.)), m = ns(vec2(u.x * 2.4 + D.x, u.y * 13. + D.x)), q = ns(vec2(u.x * 7. + D.x, u.y * 24. + D.x)), w = .92 - .42 * m - .22 * q - .35 * smoothstep(.45, 1., x) * n; float e = smoothstep(w, w - .10, abs(u.y)) * smoothstep(.0, .05 + .30 * m, x) * smoothstep(1., .97 - .42 * m, x); cov = e * a * D.y; L = e; c *= .62 + .55 * n + .45 * q; } // 44 pennellata (copre)
  else if (k > 28.5 && k < 29.5) { vec2 di = u / max(r, .001); float n = ns(di * 26. + D.y), m = ns(di * 7. + D.y + 30.), f = smoothstep(D.x, 1. - (1. - D.x) * .45, r) * smoothstep(1., .90 + .07 * n, r); L = f * mix(1., .45 + .8 * n * (.6 + .8 * m), D.z) + gs((r - .5 - D.x * .5) / .32) * .12; L *= step(r, 1.); cov = f * a * D.w; } // 29 onda larga con le fibre
  else if (k > 27.5 && k < 28.5) { float d = max(abs(u.x) * 1.1547, abs(u.x) * .57735 + abs(u.y)) * 1.12; float o = smoothstep(1. + .5 * D.x, 1., d) * smoothstep(1. - 2.2 * D.x, 1. - 1.2 * D.x, d), g = gs((d - 1. + .6 * D.x) / (D.x * 3.2)) * .35 * step(D.y, .5); L = o + g + D.y * smoothstep(1., .97, d); cov = D.z * max(o, D.y * smoothstep(1., .97, d)) * a; } // 28 esagono
  else if (k > 26.5 && k < 27.5) { float ax = abs(u.x), ay = abs(u.y), s1 = smoothstep(.085 * (1. - ax), .0, ay), s2 = smoothstep(.085 * (1. - ay), .0, ax); L = max(s1, s2) * 1.4 + gs((r - D.x) / .035) * .95 * step(.01, D.x) + exp(-r * r * 26.) * (1.3 - D.w); c = mix(c, W, clamp(max(s1, s2) + exp(-r * r * 40.), 0., 1.) * D.y); }                                                                          // 27 mirino che brilla
  else if (k > 25.5 && k < 26.5) { float q = atan(u.y, u.x) / 6.28318, n = abs(D.z), s = fract(q * n), g = D.w > .99 ? 1. : smoothstep(0., .02 * max(1., n * .12), s) * smoothstep(D.w + .001, D.w - .02 * max(1., n * .12), s); if (D.z < 0.) g *= step(.30, fract(q * n / 5.)); L = (smoothstep(D.y * 1.25, D.y * .75, abs(r - D.x)) + gs((r - D.x) / (D.y * 3. + .02)) * .22) * g; }                              // 26 cerchio in tratti (numero negativo = tratti a gruppi)
  else if (k > 24.5 && k < 25.5) { vec2 b = abs(u) - D.xy; float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), s = b.x > b.y ? u.y / (1. + max(b.x, 0.) * .9) + 7. * sign(u.x) : u.x / (1. + max(b.y, 0.) * .9) + 13. * sign(u.y), n = ns(vec2(s * 15. + 60., D.z)), m = ns(vec2(s * 58. + 90., D.z + floor(uT * 24.) * .37)), l = D.w * (.16 + .62 * m * m + .60 * n * m + .16 * n), e = d / max(l, .001); float o = smoothstep(1., .45, e) * smoothstep(-.012, .004, d); L = o * (.62 + .55 * m) + gs(d / (D.w * .7)) * .30; c = mix(c, W, smoothstep(.018, .0, abs(d)) * .45 + smoothstep(.45, .05, e) * o * m * .55); }           // 25 aura a punte attorno alla carta
  else if (k > 23.5) { float y = u.y + D.x * (u.x * u.x - .3), w = pow(max(0., 1. - u.x * u.x), .62) * mix(.55, 1., smoothstep(-1., .5, u.x)), e = abs(y) / max(w * D.y, .001); cov = smoothstep(1., .86, e) * a; L = cov / max(a, .001); c *= (.66 + .42 * smoothstep(-1., 1., y / max(w * D.y, .001))) * (.92 + .16 * ns(vec2(u.x * 14. - abs(y) * 10., 2.))) + .35 * smoothstep(.09, .03, abs(y)) * smoothstep(1., .6, abs(u.x)); } // 24 piuma (copre)
  else { float w = smoothstep(-1., -.35, u.x) * smoothstep(1., .35, u.x), y = u.y / (.35 + .65 * w); L = (exp(-y * y * 7.) * .75 + exp(-y * y * 40.) * D.x) * w; c = mix(c, W, exp(-y * y * 30.) * D.x); } // 23 raggio morbido
  L *= a; gl_FragColor = vec4(min(c * L, vec3(1.6)), clamp(cov, 0., 1.)); }`;

const N = 18, MAX = 1600; // numeri per vertice, quadrati al massimo
let cv = null, gl = null, pr = null, buf = null, loc = {}, data = new Float32Array(MAX * 6 * N), n = 0, lista = [], gira = false, T0 = 0, vel = 1;
export const setVel = v => { vel = v; };
const leggera = () => document.body.classList.contains('leggera');
function init() {
  cv = document.getElementById('vfx'); if (!cv) return false; gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return false;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); return o; };
  pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); let o = 0;
  for (const [a, s] of [['aP', 3], ['aO', 2], ['aU', 2], ['aC', 4], ['aD', 4], ['aK', 1]]) { const l = gl.getAttribLocation(pr, a); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, N * 4, o * 4); o += s; }
  for (const u of ['uV', 'uS', 'uT']) loc[u] = gl.getUniformLocation(pr, u);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); misura(); return true;
}
function misura() { if (!gl) return; const d = Math.min(devicePixelRatio || 1, leggera() ? .8 : 1.5), w = Math.round(cam.W * d), h = Math.round(cam.H * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); }
onLayout(misura);
// ---------------- quadrati ----------------
const Z4 = [0, 0, 0, 0];
function vert(P, ox, oy, u, v, c, a, k, D) { const i = n * N; data[i] = P[0]; data[i + 1] = P[1]; data[i + 2] = P[2]; data[i + 3] = ox; data[i + 4] = oy; data[i + 5] = u; data[i + 6] = v; data[i + 7] = c[0]; data[i + 8] = c[1]; data[i + 9] = c[2]; data[i + 10] = a; data[i + 11] = D[0]; data[i + 12] = D[1]; data[i + 13] = D[2]; data[i + 14] = D[3]; data[i + 15] = k; n++; }
function q4(A, B, C, E, uv, c, a, k, D, o) { if (n + 6 > MAX * 6 || a <= .002) return; const O = o || [0, 0, 0, 0, 0, 0, 0, 0]; for (const j of [0, 1, 2, 0, 2, 3]) vert([A, B, C, E][j], O[j * 2], O[j * 2 + 1], uv[j * 2], uv[j * 2 + 1], c, a, k, D); }
const UV = [-1, -1, 1, -1, 1, 1, -1, 1], UV0 = [0, 0, 1, 0, 1, 1, 0, 1];
// sul piano (unità), rivolto allo schermo (pixel a 1080), parete verticale, a tutto schermo
export function pl(x, y, z, hw, hh, rot, c, a, k, D = Z4) { const s = Math.sin(rot), o = Math.cos(rot), P = (u, v) => [x + u * hw * o - v * hh * s, y + u * hw * s + v * hh * o, z]; q4(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), UV, c, a, k, D); }
export function bb(x, y, z, hw, hh, rot, c, a, k, D = Z4) { const s = Math.sin(rot), o = Math.cos(rot), P = [x, y, z], O = []; for (let j = 0; j < 4; j++) { const u = UV[j * 2] * hw, v = UV[j * 2 + 1] * hh; O.push(u * o - v * s, u * s + v * o); } q4(P, P, P, P, UV, c, a, k, D, O); }
// come bb, ma spostato di (ox, oy) pixel a 1080 dal punto
export function bo(x, y, z, ox, oy, hw, hh, rot, c, a, k, D = Z4) { const s = Math.sin(rot), o = Math.cos(rot), P = [x, y, z], O = []; for (let j = 0; j < 4; j++) { const u = UV[j * 2] * hw, v = UV[j * 2 + 1] * hh; O.push(ox + u * o - v * s, oy + u * s + v * o); } q4(P, P, P, P, UV, c, a, k, D, O); }
export function muro(x0, y0, x1, y1, z0, z1, c, a, k, D = Z4) { q4([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], UV0, c, a, k, D); }
// su un piano qualunque dello spazio: centro e due mezzi lati
export function ds(C, A, B, c, a, k, D = Z4) { const P = (u, v) => [C[0] + u * A[0] + v * B[0], C[1] + u * A[1] + v * B[1], C[2] + u * A[2] + v * B[2]]; q4(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), UV, c, a, k, D); }
export function tutto(c, a, k, D = Z4) { const P = (x, y) => [x, y, 1000]; q4(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), UV, c, a, k, D); }
// nastro che segue una curva nello spazio, sempre rivolto a chi guarda; w = mezza larghezza in pixel a 1080
export function nastro(pts, w, c, a, k, D = Z4, u0 = 0, u1 = 1) {
  const m = pts.length - 1, S = pts.map(p => project(p[0], p[1], p[2])), N2 = S.map((s, i) => { const A = S[Math.max(0, i - 1)], B = S[Math.min(m, i + 1)], l = Math.hypot(B.x - A.x, B.y - A.y) || 1; return [-(B.y - A.y) / l, (B.x - A.x) / l]; });
  for (let i = 0; i < m; i++) { const wa = typeof w === 'function' ? w(i / m) : w, wb = typeof w === 'function' ? w((i + 1) / m) : w, x0 = u0 + (u1 - u0) * i / m, x1 = u0 + (u1 - u0) * (i + 1) / m; q4(pts[i], pts[i + 1], pts[i + 1], pts[i], [x0, -1, x1, -1, x1, 1, x0, 1], c, a, k, D, [-N2[i][0] * wa, -N2[i][1] * wa, -N2[i + 1][0] * wb, -N2[i + 1][1] * wb, N2[i + 1][0] * wb, N2[i + 1][1] * wb, N2[i][0] * wa, N2[i][1] * wa]); }
}
// ---------------- orologio ----------------
let ora = 0, prima = 0;
// quando la scena si sposta (colpi, scosse) la tela resta ferma e si spostano i disegni: niente bordi in vista
let spinta = () => 0; export const setSpinta = f => { spinta = f; };
function giro() {
  if (!gira) return; const now = performance.now(), dt = Math.min(.05, (now - prima) / 1000) * vel; prima = now; ora += dt; n = 0;
  lista = lista.filter(e => { const t = ora - e.t0; if (t < 0) return true; if (t > e.d) { if (e.fine) e.fine(); return false; } e.f(t, t / e.d, dt); return true; });
  gl.uniform4f(loc.uV, cam.cx, cam.cy + spinta(), cam.q, F); gl.uniform2f(loc.uS, cam.W, cam.H); gl.uniform1f(loc.uT, ora % 1000); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (n) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n * N)); gl.drawArrays(gl.TRIANGLES, 0, n); }
  if (lista.length) requestAnimationFrame(giro); else { gira = false; gl.clear(gl.COLOR_BUFFER_BIT); }
}
// aggiunge un effetto: f(secondi, 0..1, dt); restituisce la maniglia per fermarlo prima (via() lo fa sfumare)
export function fx(d, f, rit = 0) { if (!gl && !init()) return { via() {} }; const e = { t0: ora + rit, d, f, via(ms = .2) { if (e.o) return; e.o = 1; e.d = Math.min(e.d, Math.max(0, ora - e.t0) + ms); } }; lista.push(e); if (!gira) { gira = true; prima = performance.now(); requestAnimationFrame(giro); } return e; }
export function pulisci() { lista = []; }
if (typeof document !== 'undefined') document.addEventListener('webglcontextlost', e => { if (e.target === cv) { e.preventDefault(); gl = null; gira = false; lista = []; } }, true);

// ---------------- strumenti ----------------
const R = Math.random, h = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }, rr = (a, b) => a + (b - a) * R(), cl = x => x < 0 ? 0 : x > 1 ? 1 : x, su = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, eo = (x, p = 3) => 1 - Math.pow(1 - cl(x), p), mix = (a, b, x) => a + (b - a) * x;
export const COL = { oro: [1, .80, .30], caldo: [1, .74, .48], giallo: [1, .88, .12], bianco: [1, 1, 1], azzurro: [.30, .72, 1], ciano: [.25, .95, 1], blu: [.16, .36, 1], verde: [.35, 1, .40], viola: [.72, .30, 1], rosso: [1, .16, .16], rosa: [1, .45, .65], arancio: [1, .52, .12] };
// particelle: ognuna nasce nel punto dato e si muove con attrito e gravità
function sciame(d, L, rit = 0) {
  return fx(d, (t, p, dt) => { for (const s of L) { const q = t - (s.r || 0); if (q < 0 || q > s.v) continue; const k = q / s.v, f = Math.exp(-(s.at || 0) * dt); s.vx *= f; s.vy *= f; s.vz = s.vz * f - (s.g || 0) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.z < .01 && s.g) { s.z = .01; s.vz *= -.35; s.vx *= .6; s.vy *= .6; }
    const a = s.a * (s.en ? su(0, s.en, k) : 1) * (1 - su(s.us || .5, 1, k)), z = mix(s.d0, s.d1 === undefined ? s.d0 : s.d1, k); if (s.k === 2) bb(s.x, s.y, s.z, z, z, s.ro || 0, s.c, a, 2, [s.s, s.s * 1.7 + q * .2, 0, 0]); else if (s.k === 3) bb(s.x, s.y, s.z, z, z * s.fo, (s.ro += s.vr * dt), s.c, a * (.55 + .45 * Math.sin(q * s.vr * 1.3 + s.s)), 3, [s.fo, Math.sin(q * 9 + s.s) * .6, 0, 0]);
    else if (s.k === 24) bb(s.x + Math.sin(q * 3.1 + s.s) * .05, s.y, s.z, z, z * .62, s.ro + Math.sin(q * 3.1 + s.s) * .8 + s.vr * q, s.c, a, 24, [.35 * Math.sin(s.s * 7), .30 + .28 * Math.abs(Math.cos(q * 2.3 + s.s)), 0, 0]); else bb(s.x, s.y, s.z, z, z, 0, s.c, a, s.k || 0, [s.b === undefined ? .8 : s.b, 0, 0, 0]); } }, rit);
}
const quanti = m => Math.round(m * (leggera() ? .5 : 1));
// aghi di luce a raggiera, distesi sul piano: escono dalla carta e si assottigliano
export function aghi(X, Y, { num = 46, r0 = .45, r1 = 1.5, lun = .42, lar = .030, dur = .95, c = COL.oro, a = 1, z = .1, rit = 0, forma = 1 } = {}) {
  const L = Array.from({ length: quanti(num) }, (_, i) => ({ an: (i + R() * .8) / quanti(num) * 6.283, a: rr(r0, r0 * 1.5), b: rr(r1 * .72, r1 * 1.12), l: rr(.5, 1.25) * lun, w: rr(.6, 1.3) * lar, d: rr(.55, 1), r: R() * .05 }));
  return fx(dur, t => { for (const s of L) { const q = t - s.r, D = dur * s.d; if (q < 0 || q > D) continue; const k = q / D, r = mix(s.a, s.b, eo(k * 1.25, 3)), l = s.l * (.35 + .65 * eo(k * 4)) * (1 - .35 * k), co = Math.cos(s.an), si = Math.sin(s.an) * forma; pl(X + co * r, Y + si * r, z, l * .5, s.w * (1 - k * .75), Math.atan2(si, co), c, a * (1 - su(.45, 1, k)), 1, [1, 0, 0, 0]); } }, rit);
}
export function anello(X, Y, { r0 = .5, r1 = 1.5, th = .05, dur = .8, c = COL.caldo, a = 1, fill = .2, rit = 0, z = .04, p = 4 } = {}) { const s = R() * 9; return fx(dur, (t, k) => { const r = mix(r0, r1, eo(k * 1.6, p)), h = r * 1.35; pl(X, Y, z, h, h, 0, c, a * su(0, .06, k) * (1 - su(.35, 1, k)), 5, [.74, th / h * (1 - .4 * k), s, fill]); }, rit); }
export function luce(X, Y, Z, { r = 200, r1, dur = .5, c = COL.oro, a = .8, rit = 0, b = .5, picco = .15 } = {}) { return fx(dur, (t, k) => bb(X, Y, Z, mix(r, r1 || r, eo(k)), mix(r, r1 || r, eo(k)), 0, c, a * su(0, picco, k) * (1 - su(picco, 1, k)), 0, [b, 0, 0, 0]), rit); }
// scatola di luce che sale dai bordi della carta
export function scatola(X, Y, w, h, { alt = 1.5, dur = .62, c = COL.giallo, a = .95, rit = 0, rot = 0, sf = 1.25 } = {}) {
  const o = Math.cos(rot), s = Math.sin(rot), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [X + u * w / 2 * o - v * h / 2 * s, Y + u * w / 2 * s + v * h / 2 * o]);
  return fx(dur, (t, k) => { const H = alt * eo(k * 3, 2), al = a * su(0, .1, k) * (1 - su(.5, 1, k)); for (const [i, m] of [[2, .85], [1, .6], [3, .42], [0, .22]]) { const A = P[i], B = P[(i + 1) % 4]; muro(A[0], A[1], B[0], B[1], .02, H, c, al * m, 4, [sf, .5, 0, 0]); } pl(X, Y, .05, w * .5, h * .5, rot, c, al * .16, 14, [.9, 0, 0, 0]); }, rit);
}
// ---------------- scene sul campo ----------------
// sbuffo di fumo ad anello attorno alla carta appena posata
export function fumo(X, Y, { w = .556, h = .81, a = .34, dur = .75, c = [.86, .86, .90], num = 22 } = {}) {
  sciame(dur, Array.from({ length: quanti(num) }, (_, i) => { const an = (i + R()) / quanti(num) * 6.283, co = Math.cos(an), si = Math.sin(an); return { x: X + co * w * .45, y: Y + si * h * .45, z: .06, vx: co * rr(.5, 1.0), vy: si * rr(.5, 1.0), vz: rr(.05, .35), at: 3.2, v: dur * rr(.65, 1), d0: rr(20, 34), d1: rr(48, 74), a: a * rr(.6, 1.1), c, k: 2, s: R() * 60, us: .2, en: .08 }; }));
}
// carta che si attiva: fiamme azzurre ai lati finché resta sollevata
export function fiamme(X, Y, Z, w, h, { dur = .75, c = [.22, .42, 1], a = 1, rit = 0 } = {}) {
  const s = R() * 30; fx(dur, (t, k) => { const al = a * su(0, .12, k) * (1 - su(.78, 1, k)); pl(X, Y, Z, w * .98, h * .82, 0, c, al * 1.25, 10, [.5 / .98, .5 / .82, s, 0]); pl(X, Y, Z - .05, w * 1.5, h * 1.15, 0, c, al * .22, 0, [0, 0, 0, 0]); }, rit);
  sciame(dur + .4, Array.from({ length: quanti(16) }, () => ({ x: X + rr(-.5, .5) * w, y: Y + rr(-.5, .5) * h, z: Z, vx: rr(-.5, .5), vy: rr(.1, .8), vz: rr(.1, .8), at: 1, v: rr(.3, .7), r: R() * dur * .7, d0: rr(3, 7), d1: 1, a: .9, c: [.45, .7, 1], b: 1 })), rit);
}
// buco del Cimitero (o delle carte bandite) che risucchia una carta: tre fantasmi si rincorrono in cerchio, qualche scia cade dentro, uno spettro ne esce e svanisce
export function vortice(X, Y, r, { c = COL.ciano, dur = 1.0, a = 1, rit = 0, spettro = 1 } = {}) {
  const s = R() * 9, g0 = R() * 6.283, g = rr(.55, 1.05), q = r * U, S = [.04, .20, .30].map((t, i) => ({ t: t + R() * .06, an: g0 + 2.1 * i + R() })), c1 = [c[0] * .4, c[1], c[2]], sc = [c[0] * .3, c[1] * .53, c[2] * .8];
  fx(dur, (t, k) => {
    const al = a * su(0, .10, k) * (1 - .22 * su(.22, .36, k)) * (1 - su(.36, 1, k)), f = su(.21, .36, k), cc = c1.map((v, i) => mix(v, sc[i], f)); pl(X, Y, .13, r * 1.40, r * 1.40, 0, cc, al, 6, [g0 + t * 1.1, .42 * (1 - k), s, .86]); pl(X, Y, .12, r * 2.5, r * 2.5, 0, c, al * .30, 0, Z4);
    for (const o of S) { const z = cl((t - o.t) / .20); if (z <= 0 || z >= 1) continue; const d = mix(2.5, 1.25, z) * q, l = mix(.26, .62, su(0, .5, z)) * q; bo(X, Y, .14, Math.cos(o.an) * d, Math.sin(o.an) * d, l, 3.6, o.an, c1, a * su(0, .25, z) * (1 - su(.6, 1, z)), 1, [0, .5, 0, 0]); }
    if (spettro) { const z = cl((t - .14) / .42); if (z > 0 && z < 1) { const h = mix(.42, 1.38, eo(z, 1.6)) * q, d = mix(.05, 1.02, su(.15, 1, z)) * q; bo(X, Y, .16, Math.cos(g) * d, -Math.sin(g) * d, h, mix(.50, .72, z) * q, -g, [c[0] * .55, c[1] * .72, c[2] * .9], a * su(0, .22, z) * (1 - su(.50, 1, z)) * .95, 47, [s + t * 5, su(.45, 1, z), 0, 0]); } }
  }, rit);
}
// buco delle carte bandite: una spirale viola che gira, un riccio chiaro, poi un velo tondo che sfuma piano
export function gorgo(X, Y, r, { dur = 1.15, a = 1, rit = 0 } = {}) {
  const s = R() * 40; fx(dur, t => { const al = a * su(0, .08, t) * (1 - .30 * su(.36, .52, t)) * (1 - su(.50, dur, t)), sp = 1 - su(.32, .50, t), ch = su(.16, .27, t) * (1 - su(.32, .46, t)), c = [mix(.44, .62, ch), mix(.04, .08, ch), mix(.60, .74, ch)]; pl(X, Y, .13, r * 1.55, r * 1.55, 0, c, al, 48, [t, sp, s, ch]); pl(X, Y, .12, r * 2.7, r * 2.7, 0, [.72, .16, .95], al * .30, 0, Z4); }, rit);
}
// scia luminosa che va da A a B con una curva: testa brillante, coda di fulmine, scintille
const curva = (A, B, alto, lato) => { const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, dx = B[0] - A[0], dy = B[1] - A[1], C = [mx - dy * lato, my + dx * lato, (A[2] + B[2]) / 2 + alto]; return t => { const u = 1 - t; return [0, 1, 2].map(i => u * u * A[i] + 2 * u * t * C[i] + t * t * B[i]); }; };
export function cometa(A, B, { c = COL.ciano, dur = .36, alto = .9, lato = .18, w = 30, rit = 0, coda = .55, fine } = {}) {
  const P = curva(A, B, alto, lato), s = R() * 90, e = fx(dur + .28, t => { const h = cl(t / dur), h1 = h * h * (3 - 2 * h), b = cl((t - dur * .35) / (dur * .9)) * h1, x0 = Math.max(b, h1 - coda), m = 14, pts = []; for (let i = 0; i <= m; i++) pts.push(P(mix(x0, h1, i / m))); const al = 1 - su(dur, dur + .28, t);
    nastro(pts, u => w * (.25 + .75 * u), c, al, 9, [5, s, 0, 0]); nastro(pts, u => w * .8 * u, c, al * .5, 17, [6, 0, 0, 0]); const H = P(h1); bb(H[0], H[1], H[2], w * 2.1, w * 2.1, 0, c, al * (t < dur ? 1 : .4), 0, [1, 0, 0, 0]); }, rit);
  if (fine) e.fine = fine;
  const L = Array.from({ length: quanti(22) }, () => { const t = R() * .95, p = P(t); return { x: p[0], y: p[1], z: p[2], vx: rr(-.5, .5), vy: rr(-.5, .5), vz: rr(-.3, .5), at: 2, v: rr(.2, .5), r: t * dur, d0: rr(3, 7), d1: 1, a: .9, c }; }); sciame(dur + .5, L, rit); return e;
}
// distruzione: sfera che scoppia, schegge di vetro, cupola che sfuma
export function scoppio(X, Y, { c = COL.ciano, r = 118, dur = .95, z = .15, vetri = 26, a = 1, rit = 0 } = {}) {
  fx(dur, (t, k) => { const g = eo(k * 5, 3), al = a * (1 - su(.08, .32, k)); bb(X, Y, z, r * (.35 + .75 * g), r * (.35 + .75 * g), 0, [.9, 1, 1], al * 1.5, 0, [1, 0, 0, 0]); bb(X, Y, z, r * 2.3 * g, r * 2.3 * g, 0, c, al * .7, 11, [X * 7 + Y, 26, .2, 0]); bb(X, Y, z, r * (.6 + .7 * eo(k * 2)), r * (.6 + .7 * eo(k * 2)), 0, [c[0] * .5, c[1] * .55, 1], a * .75 * su(.03, .12, k) * (1 - su(.35, 1, k)), 7, [X, 1, 5, 0]); }, rit);
  sciame(dur * 1.2, Array.from({ length: quanti(vetri) }, () => { const an = R() * 6.283, v = rr(.8, 3.6); return { x: X + rr(-.3, .3), y: Y + rr(-.4, .4), z: z + .1, vx: Math.cos(an) * v, vy: Math.sin(an) * v, vz: rr(.6, 3.4), at: 1.6, g: 5.2, v: rr(.5, 1.1), d0: rr(7, 22), d1: rr(4, 10), a: 1.1, c: R() < .5 ? c : [.35, .55, 1], k: 3, fo: rr(.35, .9), ro: R() * 6, vr: rr(-11, 11), s: R() * 6, us: .6 }; }), rit);
}
// carta dello sconfitto che esplode a fine duello: sfera bianca col bordo celeste, cupola che si apre tra le crepe di luce, cocci scuri che cadono sul campo con la loro ombra
export function esplode(X, Y, Z, { r = 128, s = 1, rit = 0 } = {}) {
  const c = [.30, .95, .92], S = Array.from({ length: 7 }, () => ({ a: R() * 6.283, l: rr(.55, 1), s: R() * 50 }));
  const L = Array.from({ length: quanti(15) }, () => { const a = rr(.05, 3.09), v = rr(1.0, 4.2); return { x: X + Math.cos(a) * .45, y: Y - s * Math.sin(a) * .4, z: Z + rr(-.1, .3), vx: Math.cos(a) * v, vy: -s * Math.sin(a) * v * .8, vz: rr(-.4, 2.1), v: rr(.45, .95), d: rr(7, 21), f: rr(.4, .85), ro: R() * 6, vr: rr(-9, 9), k: [rr(-.6, .6), rr(-.4, .4), rr(-1, 1), 0], c: rr(.10, .24) }; });
  fx(1, (t, p, dt) => { for (const q of L) { const k = t / q.v; if (k >= 1) continue; const f = Math.exp(-1.1 * dt); q.vx *= f; q.vy *= f; q.vz -= 5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(.02, q.z + q.vz * dt); q.ro += q.vr * dt; const a = 1 - su(.72, 1, k);
    pl(q.x + q.z * .22, q.y - q.z * .55, .015, q.d / U * (1.1 + q.z * .5), q.d / U * (.8 + q.z * .4), q.ro, [0, 0, 0], a * .42, 2, [q.k[0] * 20, 3, 0, 0]); bb(q.x, q.y, q.z, q.d, q.d * q.f, q.ro, [q.c, q.c * 1.05, q.c * 1.2], a, 21, q.k); } }, rit);
  fx(.62, t => { const g = eo(t / .10, 2), R1 = r * (.62 + .42 * g + .75 * eo((t - .08) / .4, 2)), b = 1 - su(.10, .24, t), al = 1 - su(.26, .60, t);
    bb(X, Y, Z, r * 1.6 * (.5 + .5 * g), r * 1.6 * (.5 + .5 * g), 0, [.95, 1, 1], b * 2.6, 0, [1, 0, 0, 0]); bb(X, Y, Z, r * 3.1 * g, r * 3.1 * g, 0, c, b * .75, 0, Z4);
    bb(X, Y, Z, R1, R1, 0, c, al * (.55 + .5 * b), 7, [X * 3 + t, 1.3, 2.2, 0]); bb(X, Y, Z, R1 * 1.5, R1 * 1.5, 0, [.08, .50, .54], al * .55, 0, Z4);
    for (const q of S) bo(X, Y, Z, Math.cos(q.a) * R1 * .52, Math.sin(q.a) * R1 * .52, R1 * .52 * q.l, 26, q.a, [.62, 1, .98], su(.05, .09, t) * (1 - su(.20, .50, t)) * 1.5, 9, [2.6, q.s, 0, 0]);
    bb(X, Y, Z, 500, 360, 0, c, .28 * (1 - su(.12, .6, t)), 0, Z4); }, rit);
  scintille(X, Y, Z, { num: 26, c: [.6, 1, .97], v: 4.4, dur: .7, g: 4, d: 5, su: 2, rit });
}
// nastro di frecce dall'attaccante al bersaglio: resta finché non si chiama via()
export function freccia(A, B, { c = COL.ciano, w = 24, alto = .55, pronta } = {}) { const P = curva(A, B, alto, 0), S0 = project(...A), S1 = project(...B), L = Math.hypot(S1.x - S0.x, S1.y - S0.y) / cam.q / (w * 3.6); const e = fx(9999, t => { const g = pronta ? 1 : su(0, .22, t), m = 16, pts = [], al = e.o ? cl((e.d - t) / .2) : 1; for (let i = 0; i <= m; i++) pts.push(P(i / m * g)); nastro(pts, w * 2.4, c, al * .16, 17, [4, 0, 0, 0]); nastro(pts, w, c, al, 8, [Math.max(1.5, L), 0, 0, 0]); }); return e; }
// il numero della catena che scoppia a effetto finito: chiarore bianco e giallo, quattro linee di luce verticali, palline in cerchio che si allargano. g = grandezza del dischetto
export function numero(X, Y, Z, g = 1) {
  const R0 = 35 * g, P = Array.from({ length: quanti(15) }, (_, i) => ({ an: (i + R() * .9) / quanti(15) * 6.283, r: rr(.96, 1.3), d: rr(3.4, 10) * g, v: rr(.10, .30), t: rr(.34, .66), c: R() < .55 ? [1, .96, .42] : [1, .84, .60] })), L = [[-1.5, .35, 1.0, 1, .02], [-.05, .15, 2.0, 0, 0], [.10, .35, 2.2, 1, .01], [.56, 1.0, .85, 0, .05]];
  fx(.70, t => {
    const b = 1 - su(.05, .22, t), al = 1 - su(.14, .42, t); bb(X, Y, Z, R0 * 1.7, R0 * 1.7, 0, [1, 1, .92], b * 1.5, 0, [1, 0, 0, 0]); bb(X, Y, Z, R0 * 2.7, R0 * 2.7, 0, [1, .92, .22], al * .62, 0, Z4);
    for (const [x, y, l, w, r] of L) { const q = t - r, a = su(0, .03, q) * (1 - su(.09, .27, q)); if (a > 0) bo(X, Y, Z, x * R0, (y - q * 2.2) * R0, l * R0, 3.1 * g, Math.PI / 2, w ? [1, 1, .88] : [1, .95, .35], a * 1.5, 1, [1, 0, 0, 0]); }
    for (const p of P) { const k = t / p.t, r = (p.r + p.v * eo(k)) * R0, a = su(0, .06, k) * (1 - su(.45, 1, k)); if (a > 0) bo(X, Y, Z, Math.cos(p.an) * r, Math.sin(p.an) * r + t * 6 * g, p.d * (1 - .5 * k), p.d * (1 - .5 * k), 0, p.c, a * 1.35, 0, [1, 0, 0, 0]); }
  });
}
// raggio da una carta a un'altra (effetto su un bersaglio)
export function raggio(A, B, { c = COL.viola, w = 20, dur = .55, rit = 0 } = {}) { const P = curva(A, B, .7, .06); fx(dur, (t, k) => { const g = su(0, .28, k), m = 14, pts = []; for (let i = 0; i <= m; i++) pts.push(P(mix(su(.45, .9, k), g, i / m))); nastro(pts, w, c, 1 - su(.75, 1, k), 17, [9, 0, 0, 0]); nastro(pts, w * 1.6, c, .7 * (1 - su(.7, 1, k)), 9, [7, A[0] * 9, 0, 0]); if (k > .24) bb(B[0], B[1], B[2] + .05, 90, 90, 0, c, su(.24, .4, k) * (1 - su(.5, 1, k)), 0, [1, 0, 0, 0]); }, rit); }
// colpo dell'attacco diretto: cupola trasparente col bordo bianco che si gonfia in due decimi, raggiera bianca e rossa, cometa rossa verso chi attacca
export function botta(X, Y, Z, { r = 560, s = 1 } = {}) {
  const S = Array.from({ length: quanti(46) }, () => ({ a: R() * 6.283, l: rr(.35, 1.1), w: rr(3, 10), r: rr(.15, .5), k: R(), d: rr(.6, 1) }));
  fx(.40, (t, k) => { const R1 = r * (.20 + .82 * eo(t / .24, 2.2)), al = 1 - su(.17, .34, t); bb(X, Y, Z, R1, R1, 0, [1, .92, .96], al * .62, 7, [t * 2, .5, 9, 0]); bb(X, Y, Z, R1, R1, 0, [1, .45, .68], al * .42, 7, [t * 2 + 4, .6, 2.4, 0]);
    const g = 1 - su(.05, .36, t); bb(X, Y, Z, 380, 300, 0, [1, .38, .55], g * 1.1, 0, [1, 0, 0, 0]); bb(X, Y, Z, 190, 150, 0, [1, .92, .95], g * 1.1, 0, [1, 0, 0, 0]);
    for (const q of S) { const e = 1 - su(.12 * q.d, .34 * q.d, t), l = q.l * 460 * eo(t / .12); bb(X, Y, Z, l, q.w * (1 - .5 * k), q.a, q.k < .5 ? [1, .96, .97] : [1, .22, .30], e * 1.5, 20, Z4); } });
  fx(.66, t => { const a = su(0, .03, t) * (1 - su(.34, .66, t)), l = 285 * eo(t / .09), C = [0, Y - s * (.25 + l / U * .82), .12], g = s * Math.PI / 2; bb(...C, l * 1.05, 88, g, [1, .06, .06], a * 1.2, 1, Z4); bb(...C, l * .96, 46, g, [1, .30, .22], a, 1, Z4); bb(...C, l * .9, 24 * (1 - .5 * cl(t / .5)), g, [1, .90, .84], a * 1.3, 1, [1, 0, 0, 0]); });
}
export function scintille(X, Y, Z, { num = 40, c = COL.rosso, v = 4, dur = 1, g = 3, d = 6, su: sal = 2, rit = 0 } = {}) { sciame(dur * 1.2, Array.from({ length: quanti(num) }, () => { const an = R() * 6.283, w = rr(.2, 1) * v; return { x: X, y: Y, z: Z, vx: Math.cos(an) * w, vy: Math.sin(an) * w, vz: rr(.1, 1) * sal, at: 1.4, g, v: rr(.4, 1.1) * dur, d0: rr(.5, 1.3) * d, d1: 1, a: 1.1, c }; }), rit); }
export function lampo({ c = COL.bianco, a = .8, dur = .3, bordi = 0, copre = 0, picco = .1, rit = 0 } = {}) { fx(dur, (t, k) => tutto(c, a * su(0, picco, k) * (1 - su(picco, 1, k)), 12, [bordi, copre, 0, 0]), rit); }
export function colonna(X, Y, { c = COL.verde, w = 120, alt = 620, dur = .8, a = 1, rit = 0, sf = 1.1 } = {}) { fx(dur, (t, k) => { const al = a * su(0, .14, k) * (1 - su(.55, 1, k)), H = alt * eo(k * 2.6, 2), P = [X, Y, .03]; const o = [-w, 0, w, 0, w, -H, -w, -H]; q4(P, P, P, P, [-1, 0, 1, 0, 1, 1, -1, 1], c, al, 15, [sf, 0, 0, 0], o); pl(X, Y, .04, w / U * 1.2, w / U * 1.2, 0, c, al * .8, 0, [.4, 0, 0, 0]); }, rit); }
// cerchio a segmenti sul pavimento (arrivo dall'Extra Deck)
export function cerchio(X, Y, { c = COL.ciano, r = 1.5, n: seg = 12, dur = 1.4, a = 1, fill = .1, rit = 0 } = {}) { fx(dur, (t, k) => { const h = r * (.5 + .62 * eo(k * 2.4, 4)); pl(X, Y, .05, h, h, 0, c, a * su(0, .06, k) * (1 - su(.5, 1, k)), 13, [.9, t * .9, seg, fill * (1 - k)]); }, rit); }
// riquadro di luce sopra una carta (materiali di un'evocazione, carta scelta come bersaglio)
export function riquadro(X, Y, Z, w, h, { c = COL.verde, dur = .5, a = 1, rit = 0, cresce = .0, rot = 0, pieno = .7 } = {}) { fx(dur, (t, k) => { const g = 1 + cresce * eo(k * 1.5); pl(X, Y, Z, w * .625 * g, h * .625 * g, rot, c, a * su(0, .15, k) * (1 - su(.6, 1, k)), 14, [pieno * (1 - .6 * k), 0, 0, 0]); }, rit); }
// scia dello scatto di un attacco: fulmine del colore dell'attributo, oppure fiamme per OSCURITÀ e FUOCO
export function scia(A, B, { c = COL.oro, dur = .09, dura = .34, w = 30, rit = 0, fiamma } = {}) {
  const s = R() * 50, m = 18, P = t => [mix(A[0], B[0], t), mix(A[1], B[1], t), mix(A[2], B[2], t)]; fx(dur + dura, t => { const h = cl(t / dur), b = su(dur + dura * .35, dur + dura, t), al = 1 - su(dur + dura * .5, dur + dura, t), pts = []; for (let i = 0; i <= m; i++) pts.push(P(mix(b * .8, h, i / m)));
    if (fiamma) { nastro(pts, u => w * (.5 + .9 * u), c, al, 19, [2.2, s, .8, 0]); nastro(pts, u => w * .9 * u, c, al * .6, 17, [5, 0, 0, 0]); }
    else { nastro(pts, u => w * (.5 + .7 * u), c, al * 1.2, 9, [6, s, 0, 0]); nastro(pts, u => w * .62 * (.3 + .7 * u), c, al, 17, [6, 0, 0, 0]); nastro(pts, u => w * .8, c, al * .7, 9, [3.4, s + 7, 0, 0]); } }, rit);
  sciame(dura + .4, Array.from({ length: quanti(18) }, () => { const t = R(), p = P(t); return { x: p[0], y: p[1], z: p[2], vx: rr(-.9, .9), vy: rr(-.9, .9), vz: rr(-.3, .8), at: 2, v: rr(.2, .5), r: t * dur, d0: rr(3, 8), d1: 1, a: 1, c }; }), rit);
}
// fumata grigio-viola che resta un attimo sulle zone colpite
export function fumata(X, Y, { rit = 0, c = [.62, .54, .72] } = {}) { sciame(1.5, Array.from({ length: quanti(9) }, () => ({ x: X + rr(-.35, .35), y: Y + rr(-.25, .25), z: .2, vx: rr(-.15, .15), vy: rr(-.1, .1), vz: rr(.1, .4), at: .8, v: rr(.8, 1.4), d0: rr(26, 42), d1: rr(60, 92), a: rr(.16, .3), c, k: 2, s: R() * 60, us: .3, en: .22 })), rit); }
// colpo contro un mostro: lampo, taglio di luce, anello e schegge del colore dell'attributo
export function schianto(X, Y, c, { ang = 0 } = {}) {
  fx(.42, (t, k) => { const g = eo(k * 4), al = 1 - su(.12, .7, k); bb(X, Y, .4, 150 * (.4 + .8 * g), 150 * (.4 + .8 * g), 0, [1, 1, 1], al * 1.4, 0, [1, 0, 0, 0]); bb(X, Y, .4, 300 * g, 300 * g, 0, c, al * .9, 11, [X * 5 + Y, 30, .22, 0]); const l = 330 * eo(k * 3); for (const q of [.55, -.5]) bb(X, Y, .5, l, 16 * (1 - k), -ang + q, [1, 1, 1], al * 1.3, 1, [1, 0, 0, 0]); });
  anello(X, Y, { r0: .3, r1: 1.35, th: .06, dur: .6, c, a: .9, fill: .5 }); luce(X, Y, .2, { r: 260, r1: 420, dur: .6, c, a: .7 }); scintille(X, Y, .3, { num: 44, c, v: 5, dur: .9, d: 8 }); scintille(X, Y, .3, { num: 20, c: COL.bianco, v: 4, dur: .6, d: 5 });
  sciame(1.1, Array.from({ length: quanti(16) }, () => { const an = R() * 6.283, v = rr(1, 4); return { x: X, y: Y, z: .3, vx: Math.cos(an) * v, vy: Math.sin(an) * v, vz: rr(.8, 3), at: 1.6, g: 5.4, v: rr(.5, 1), d0: rr(8, 18), d1: 4, a: 1, c, k: 3, fo: rr(.4, .9), ro: R() * 6, vr: rr(-11, 11), s: R() * 6, us: .6 }; }));
}
// colpo letale, al rallentatore: buio, sfera di vetro che cresce, lance di luce bianche e rosse, rosso che si allarga, lingue arancioni, saette rosa.
// s = verso in cui si apre (1 = la mano colpita è in alto); W = colore e percorso della fiammata di chi attacca, che resta sopra a tutto
export function letale(X, Y, Z, { s = 1, dur = 3.3, da, c = COL.viola } = {}) {
  const S = Array.from({ length: quanti(130) }, (_, i) => { const n = i % 6 === 5; return { a: R() * 6.283, r: n ? rr(130, 260) : rr(170, 400), l: n ? rr(160, 420) : rr(280, 760), w: n ? rr(3, 9) : rr(8, 34), v: rr(30, 150), r0: R() * .12, n, d: rr(.62, 1), k: R() }; });
  const F = Array.from({ length: quanti(16) }, () => ({ a: R() * 6.283, r: rr(260, 480), w: rr(60, 130), v: rr(60, 200), t0: rr(.25, 1.1), d: rr(1, 1.8), s: R() * 50 })), GR = (t, L) => { let i = 1; while (i < L.length - 1 && L[i][0] < t) i++; const [p, q] = [L[i - 1], L[i]]; return mix(p[1], q[1], cl((t - p[0]) / (q[0] - p[0]))); };
  fx(dur, t => { const R1 = GR(t, [[0, 120], [.07, 320], [.14, 480], [.25, 660], [.55, 820], [.95, 895], [1.5, 1010], [2, 1090]]), f = 1 - su(dur - 1.1, dur, t), v = 1 - su(1.45, 1.95, t);
    tutto([0, 0, 0], su(.04, .16, t) * (1 - su(.55, 1.55, t)) * .97, 12, [0, 1, 0, 0]);
    const ro = su(.12, .9, t) * (1 - su(1.5, dur - .3, t)); bb(X, Y, Z, 1150 * su(0, 1.1, t) + 200, 1050 * su(0, 1.1, t) + 200, 0, [.95, .01, .07], ro * 1.0, 0, Z4); pl(0, s * 1.6, .02, 7.5, 6, 0, [1, .02, .30], su(.6, 1.5, t) * f * .75, 0);
    bb(X, Y, Z, 620, 520, 0, [1, .12, .58], f * (.55 + .45 * su(.1, .8, t)), 0, Z4);
    for (const q of F) { const k = (t - q.t0) / q.d; if (k <= 0 || k >= 1) continue; const r = q.r + q.v * k * q.d; bo(X, Y, Z, Math.cos(q.a) * r, Math.sin(q.a) * r, q.w * (.7 + .8 * k), q.w * (.5 + .5 * k), q.a, [1, .30, .03], su(0, .2, k) * (1 - su(.55, 1, k)) * 1.1, 18, [q.s + t * .5, 0, 0, 0]); }
    bb(X, Y, Z, R1, R1, 0, [1, .93, .96], v * .62, 7, [t * .6, .5, 9, 0]); bb(X, Y, Z, R1, R1, 0, [1, .10, .20], v * .42, 7, [t * .6, .8, 2.2, 0]); bb(X, Y, Z, R1 * .99, R1 * .99, 0, [1, 1, 1], v * .75, 5, [.975, .007, 3, 0]);
    for (const q of S) { const e = su(q.r0, q.r0 + .07, t) * (1 - su(dur * q.d - .9, dur * q.d, t)) * (.8 + .2 * Math.sin(t * 21 + q.a * 9)), l = q.l * (.45 + .55 * su(0, .3, t)) * .5, r = q.r + l + q.v * t; if (e > .01) bo(X, Y, Z, Math.cos(q.a) * r, Math.sin(q.a) * r, l, q.w * (1 - .25 * t / dur), q.a + Math.PI, q.n ? [0, 0, 0] : q.k < .8 ? [1, .26, .38] : [1, .05, .10], q.n ? e * .9 : e * 1.35, 1, [q.n ? 0 : q.k < .8 ? 1 : .25, q.n ? 1 : 0, 0, 0]); }
    bo(X, Y, Z, 0, -s * 70, 430 * su(0, 1, t) + 90, 190, 0, [1, .62, .90], f * su(.05, .8, t) * 1.2, 0, [1, 0, 0, 0]); const e = (t * 13) | 0; for (let i = 0; i < 6; i++) { const a = h((e + i * 17) * 1.7) * 6.283, l = 90 + 190 * h(e * 3.1 + i); bo(X, Y, Z, Math.cos(a) * (l + 40), Math.sin(a) * (l * .7 + 30), l, 40, a + h(i + e) - .5, [1, .62, .92], f * .95, 9, [3.4, e * 3 + i * 5, 0, 0]); } });
  if (da) { const s0 = R() * 50, P = u => [mix(da[0], X, u), mix(da[1], Y, u), mix(da[2], Z, u)]; fx(dur - .3, t => { const g = 1 - su(dur - 1.3, dur - .3, t), b = su(dur - 1.6, dur - .4, t) * .7, L = Array.from({ length: 15 }, (_, i) => { const u = mix(b, 1, i / 14), p = P(u); return [p[0] + Math.sin(u * 7 + t * 2.2) * .07 * (1 - u), p[1], p[2]]; }); nastro(L, u => 30 + 62 * u, c.map(x => x * .62), g, 19, [2.1, s0, .97, .45]); nastro(L, u => 16 * u, c, g * .45, 17, [4, 0, 0, 0]); }); }
  scintille(X, Y, Z, { num: 60, c: [1, .30, .24], v: 5, sal: 2, d: 7, dur: 2 });
}
export { sciame, curva, rr, su, eo, mix, cl, quanti };
