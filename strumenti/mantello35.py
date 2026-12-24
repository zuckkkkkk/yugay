# Sagoma di Tortellino Man (35): toglie il cielo rimasto nell'angolo in alto a sinistra e prolunga il mantello,
# che nell'illustrazione finisce tagliato dal bordo, fino a una punta. uso: mantello35.py entrata.png uscita.png
import sys, numpy as np, cv2
a = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED); H, W = a.shape[:2]
top = np.array([(0, 173), (10, 159), (20, 146), (40, 121), (60, 102), (80, 87), (100, 71), (120, 58), (140, 48), (160, 37), (180, 32), (200, 30), (270, 29)], np.float32)
bot = np.array([(0, 575), (10, 561), (20, 547), (40, 522), (60, 504), (80, 495), (100, 489), (120, 483)], np.float32)
# raggi di luce del cielo che passano sopra la stoffa
r = np.zeros((H, W), np.uint8)
for p, q in (((0, 144), (62, 206)), ((0, 162), (40, 192)), ((18, 162), (62, 206))): cv2.line(r, p, q, 255, 5)
rgb = cv2.inpaint(a[..., :3].copy(), r, 4, cv2.INPAINT_TELEA)
big = 4; m = np.zeros((H * big, W * big), np.uint8); cv2.fillPoly(m, [np.round(np.vstack([top, [(270, 0), (0, 0)]]) * big).astype(np.int32)], 255)
out = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA); al = np.minimum(a[..., 3], 255 - out)
# lembo nuovo: la striscia x 0..J viene stirata a sinistra e chiusa a punta seguendo l'onda della stoffa
E, J = 250, 100
X = np.arange(-E, J, dtype=np.float32); t = (J - X) / (J + E); sx = J * (1 - t)
def ys(p, x): return np.interp(x, p[:, 0], p[:, 1])
ts, bs = ys(top, sx), ys(bot, sx)
P = lambda y0, d0, y1, d1: (2 * t**3 - 3 * t**2 + 1) * y0 + (t**3 - 2 * t**2 + t) * d0 + (3 * t**2 - 2 * t**3) * y1 + (t**3 - t**2) * d1
L = J + E; td = P(71, .7 * L, 520, .6 * L); bd = P(489, .3 * L, 528, .1 * L)
C = np.zeros((H, W + E, 4), np.uint8); C[:, E:, :3] = rgb; C[:, E:, 3] = al; C[:, :E + J] = 0
Y = np.arange(H, dtype=np.float32)[:, None]; v = (Y - td) / np.maximum(bd - td, 1)
mx = np.repeat(sx[None], H, 0).astype(np.float32); my = (ts + np.clip(v, 0, 1) * (bs - ts)).astype(np.float32)
C[:, :E + J, :3] = cv2.remap(rgb, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
C[:, :E + J, 3] = (np.clip(np.minimum(Y - td, bd - Y) + .5, 0, 1) * 255)
low = al[:, :J].copy(); low[:int(600)] = 0                       # sotto al mantello resta quello che c'era (gambe)
k = low > 0; C[:, E:E + J][k] = np.dstack([rgb[:, :J], low])[k]
C[C[..., 3] == 0] = 0; cv2.imwrite(sys.argv[2], C)
