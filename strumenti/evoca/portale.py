#!/usr/bin/env python3
# Disegna da zero il telaio del portale Link (evoca.js): portale.webp = piastre scure viste dall'alto, portale-luci.webp = i canali che si accendono.
# Coordinate in unità del portale (1 = punta delle frecce), y verso il basso. Uso: python3 portale.py <cartella d'uscita>   (serve google-chrome)
import sys, subprocess, tempfile, os
from PIL import Image
OUT = sys.argv[1]; L = 1.0; PX = 1024
sx = lambda P: [(-x, y) for x, y in P]; sy = lambda P: [(x, -y) for x, y in P]; sc = lambda P: [(y, x) for x, y in P]
quattro = lambda P: [P, sx(P), sy(P), sx(sy(P))]
# piastra d'angolo (simmetrica rispetto alla diagonale) con due intagli
meta = [(.285, .575), (.285, .655), (.262, .68), (.262, .795), (.385, .795), (.385, .705), (.405, .685), (.465, .685), (.465, .795), (.60, .795), (.665, .735)]
ANG = meta + [(y, x) for x, y in reversed(meta)] + [(.44, .42), (.42, .44)]
LATO = [(-.232, .70), (.232, .70), (.232, .80), (.148, .80), (.148, .775), (.100, .775), (.100, .862), (-.100, .862), (-.100, .775), (-.148, .775), (-.148, .80), (-.232, .80)]
STAFFA = [(.655, .70), (.70, .655), (.775, .73), (.73, .775)]
TASSELLO = [(.505, .56), (.56, .505), (.62, .565), (.565, .62)]
piastre = quattro(ANG); lati = [LATO, sy(LATO), sc(LATO), sx(sc(LATO))]; staffe = quattro(STAFFA); tass = quattro(TASSELLO)
# telaio più basso, che si vede tra una piastra e l'altra
SOTTO = 'M-.70,-.74L.70,-.74L.74,-.70L.74,.70L.70,.74L-.70,.74L-.74,.70L-.74,-.70ZM-.625,-.27L-.625,.27L-.27,.625L.27,.625L.625,.27L.625,-.27L.27,-.625L-.27,-.625Z'
CAN = []
for P in ([(.246, .90), (.246, .69), (.118, .69)], [(.425, .86), (.425, .60), (.335, .51)], [(.425, .655), (.345, .575), (.345, .535)], [(.505, .665), (.60, .665), (.655, .61), (.655, .565)], [(.485, .85), (.485, .70), (.535, .70)]):
    CAN += quattro(P) + quattro(sc(P))
pt = lambda P: ' '.join('%.4f,%.4f' % p for p in P)
def svg(corpo, fondo='none'): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{PX}" height="{PX}" viewBox="-{L} -{L} {2*L} {2*L}" style="background:{fondo};display:block">{corpo}</svg>'
defs = '<defs><linearGradient id="t" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#4a414d"/><stop offset=".5" stop-color="#3b333f"/><stop offset="1" stop-color="#322b36"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#383b50"/><stop offset="1" stop-color="#5b607c"/></linearGradient></defs>'
def rilievo(Q, h, top='url(#t)', fianco='#5a5e79'):
    s = ''.join(f'<polygon points="{pt([(x, y + h) for x, y in P])}" fill="{fianco}" stroke="{fianco}" stroke-width=".006" stroke-linejoin="round"/>' for P in Q)
    s += ''.join(f'<polygon points="{pt([(x, y + h * .45) for x, y in P])}" fill="#747995" opacity=".55"/>' for P in Q)
    return s + ''.join(f'<polygon points="{pt(P)}" fill="{top}" stroke="#1a161d" stroke-width=".005" stroke-linejoin="round"/><polygon points="{pt(P)}" fill="none" stroke="#7d7588" stroke-width=".0035" stroke-linejoin="round" opacity=".65" transform="translate(0 -.002)"/>' for P in Q)
linee = lambda w, c, d='': ''.join(f'<polyline points="{pt(P)}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="miter" {d}/>' for P in CAN)
base = defs + f'<path d="{SOTTO}" fill="url(#b)" stroke="#23222e" stroke-width=".006" fill-rule="evenodd"/>' + rilievo(staffe, .016, '#1f1b22', '#3a3c4e') + rilievo(piastre, .020) + rilievo(lati, .018) + rilievo(tass, .008, '#463d49', '#2c2731') + linee(.034, '#191519') + linee(.024, '#e9ebe6') + linee(.024, '#2a2a30', 'stroke-dasharray=".004 .034"') + ''.join(f'<rect x="{x-.02}" y="{y-.004}" width=".04" height=".008" fill="#0f0d11"/>' for x in (-.05, 0, .05) for y in (.83, -.83))
luci = linee(.030, '#fff') + f'<path d="{SOTTO}" fill="none" stroke="#8a8a8a" stroke-width=".014" fill-rule="evenodd"/>'
def foto(s, f, trasp):
    d = tempfile.mkdtemp(); h = os.path.join(d, 'a.html'); open(h, 'w').write('<body style="margin:0">' + s); p = os.path.join(d, 'a.png')
    subprocess.run(['google-chrome', '--headless', '--no-sandbox', '--hide-scrollbars', '--default-background-color=' + ('00000000' if trasp else '000000ff'), f'--window-size={PX},{PX}', '--screenshot=' + p, 'file://' + h], check=True, capture_output=True); im = Image.open(p); im.convert('RGBA' if trasp else 'L').save(os.path.join(OUT, f), quality=86, method=6); print(f, im.size)
foto(svg(base), 'portale.webp', True); foto(svg(luci, '#000'), 'portale-luci.webp', False)
