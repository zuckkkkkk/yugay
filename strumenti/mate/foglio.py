# Mette in fila i fotogrammi di un compagno (8 per riga) e salva i due fogli del sito: 250 px per fotogramma e "-g" da 375 per gli schermi grandi.
# Uso: python foglio.py <cartella dei fotogrammi> <nome> [riposo mossa triste]     scrive public/img/mate/<nome>-<posa>[-g].webp
import sys, os, glob
import numpy as np
from PIL import Image
d, nome = sys.argv[1:3]; POSE = sys.argv[3:] or ['riposo', 'mossa', 'triste']; COL = 8; qui = os.path.dirname(os.path.abspath(__file__)); fuori = os.path.join(qui, '..', '..', 'public', 'img', 'mate'); os.makedirs(fuori, exist_ok=True)
def pulisci(f):
    """l'ombra deve finire prima del bordo del riquadro, e il velo uniforme che la copre tutta va tolto"""
    a = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; S = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    bordo = S(np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / (.13 * w)); al = a[..., 3] / 255; ombra = (al < .985) & (a[..., :3].max(2) < 40); m = np.clip((al - .035) / .965, 0, 1) * bordo; a[..., 3] = np.where(ombra, m, al * np.where(al < .985, .35 + .65 * bordo, 1)) * 255
    return Image.fromarray(a.round().astype(np.uint8), 'RGBA')
def giu(im, l):   # riduzione su colori premoltiplicati, altrimenti restano bordi scuri
    return im.convert('RGBa').resize((l, l), Image.LANCZOS).convert('RGBA')
for p in POSE:
    F = sorted(glob.glob(f'{d}/{p}-*.png'))
    if not F: continue
    I = [pulisci(f) for f in F]; righe = -(-len(I) // COL)
    for suf, l, q in (('', 250, 64), ('-g', 375, 62)):
        s = Image.new('RGBA', (COL * l, righe * l))
        for i, m in enumerate(I): s.paste(m if m.width == l else giu(m, l), (i % COL * l, i // COL * l))
        o = os.path.join(fuori, f'{nome}-{p}{suf}.webp'); s.save(o, quality=q, alpha_quality=75, method=6); print(os.path.basename(o), len(I), s.size, os.path.getsize(o) // 1024, 'KB')
