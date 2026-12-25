#!/usr/bin/env python3
# Disegni vettoriali dei menu: la fascia di una riga dei replay e i circuiti negli angoli dello sfondo.
# Uso: python3 strumenti/menu/sfondi.py   -> public/ui/menu/*.svg
import math, os, random
QUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'ui', 'menu'); os.makedirs(QUI, exist_ok=True)
def salva(nome, s): open(os.path.join(QUI, nome), 'w').write(s); print(nome, len(s))
n = lambda v: ('%.1f' % v).rstrip('0').rstrip('.')

# ---------- riga di un replay: 798 x 127, da nero a verde acqua, blu e cremisi, tagliata da strisce oblique ----------
W, H, PEND = 798, 127, math.tan(math.radians(26.5))
r = random.Random(7); strisce = []
def striscia(x, w, c, a):  # x = dove tocca il bordo basso
    d = H / PEND; strisce.append(f'<path d="M{n(x)} {H}h{n(w)}L{n(x + w + d)} 0h{n(-w)}z" fill="{c}" fill-opacity="{a}"/>')
x = -200
while x < W + 20:
    k = r.random(); w = r.choice([7, 11, 16, 24, 34, 48]) * (0.8 + r.random() * .5)
    if k < .5: striscia(x, w, '#000', round(.34 + r.random() * .5, 2))
    elif k < .74: striscia(x, w * .8, '#fff', round(.05 + r.random() * .1, 2))
    x += w * (.72 + r.random() * .7)
colori = [(150, '#00242b'), (235, '#045a64'), (330, '#07808c'), (395, '#0a6f95'), (450, '#1450a0'), (500, '#2f3a86'), (548, '#5c1c44'), (596, '#96102a'), (690, '#b01428'), (798, '#8c0c1c')]
g = ''.join(f'<stop offset="{x / W:.3f}" stop-color="{c}"/>' for x, c in colori)
salva('replay-fascia.svg', f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="none"><defs><linearGradient id="c">{g}</linearGradient><linearGradient id="n"><stop offset=".178" stop-color="#000"/><stop offset=".225" stop-color="#000" stop-opacity=".78"/><stop offset=".3" stop-color="#000" stop-opacity="0"/></linearGradient><linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".07"/></linearGradient><pattern id="r" width="8" height="5.4" patternUnits="userSpaceOnUse"><path d="M0 0h8v2.6h-8z" fill="#000" fill-opacity=".16"/></pattern></defs><path d="M0 0h{W}v{H}h-{W}z" fill="url(#c)"/>{''.join(strisce)}<path d="M0 0h{W}v{H}h-{W}z" fill="url(#o)"/><path d="M0 0h{W}v{H}h-{W}z" fill="url(#r)"/><path d="M0 0h{W}v{H}h-{W}z" fill="url(#n)"/></svg>''')

# ---------- circuiti: linee grigie a 45 gradi, tratti bianchi spessi, triangolini ----------
L = 'fill="none" stroke="#8f8fa0" stroke-opacity=".42" stroke-width="2"'
def triangolo(x, y): return f'<path d="M{x} {y}v24l13-12z" fill="#6d6480" fill-opacity=".38"/>'
def tratto(x, y, x2, y2, a=1): return f'<path d="M{x} {y}L{x2} {y2}" stroke="#ececf2" stroke-opacity="{a}" stroke-width="6" fill="none"/>'
salva('circuiti-a.svg', f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 280"><g {L}><path d="M52 0L7 45v40L0 92"/><path d="M122 0l-9 9v42L46 118L0 164"/><path d="M241 0L83 158v28L0 269"/></g>{tratto(8, 43, 21, 30)}{tratto(113, 8, 123, -2)}{tratto(69, 197, 82, 184, .35)}{triangolo(11, 62)}{triangolo(116, 28)}</svg>''')
salva('circuiti-b.svg', f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><g {L}><path d="M300 16l-34 34v42L90 268l-32 32"/><path d="M300 104L208 196v42l-62 62"/><path d="M300 220L220 300"/><path d="M130 223l-10 10H82L14 300"/></g><path d="M250 128l38-38v12l-38 38z" fill="#6a5a8a" fill-opacity=".28"/><path d="M234 262l42-42v12l-42 42z" fill="#6a5a8a" fill-opacity=".28"/>{tratto(266, 51, 280, 37)}{tratto(208, 197, 222, 183)}{triangolo(270, 72)}{triangolo(212, 218)}</svg>''')
