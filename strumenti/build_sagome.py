# Sagome dei mostri overframe per la scena di evocazione (public/overin.js): public/img/over/NN-s.webp
# Parte da NN.png con trasparenza (illustrazione scontornata, le mie stanno in project-files/Simulatore duelli/sorgenti/sagome).
# uso: build_sagome.py cartella_con_NN.png
import sys, glob, os, numpy as np, cv2
src = sys.argv[1]; pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'img', 'over')
for p in sorted(glob.glob(src + '/*.png')):
    k = os.path.basename(p)[:2]; a = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    m = np.clip((a[..., 3].astype(np.float32) / 255 - .12) / .76, 0, 1)                     # via l'alone
    n, lab, st, _ = cv2.connectedComponentsWithStats((m > .3).astype(np.uint8))              # via i pezzetti isolati
    keep = np.isin(lab, [i for i in range(1, n) if st[i, 4] > .004 * st[1:, 4].max()]); m *= cv2.dilate(keep.astype(np.uint8), np.ones((9, 9))) > 0
    ys, xs = np.where(m > .1); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    c = np.dstack([a[y0:y1, x0:x1, :3], (m[y0:y1, x0:x1] * 255).astype(np.uint8)]); h, w = c.shape[:2]
    # niente tagli netti dove il soggetto finisce col bordo dell'illustrazione: ai lati e in basso sfuma
    H, W = a.shape[:2]; f = np.ones((h, w), np.float32); X = np.arange(w)[None]; Y = np.arange(h)[:, None]; s = .05 * W
    if x0 <= 2: f *= np.clip(X / s, 0, 1)
    if x1 >= W - 2: f *= np.clip((w - 1 - X) / s, 0, 1)
    if y0 <= 2: f *= np.clip(Y / (s * .6), 0, 1)
    f *= np.clip((h - 1 - Y) / (.05 * h), 0, 1); c[..., 3] = (c[..., 3] * f).astype(np.uint8); c[c[..., 3] == 0] = 0
    q = min(1, 1100 / h, 1300 / w); c = cv2.resize(c, (round(w * q), round(h * q)), interpolation=cv2.INTER_AREA)
    o = f'{pub}/{k}-s.webp'; cv2.imwrite(o, c, [cv2.IMWRITE_WEBP_QUALITY, 84]); print(k, c.shape[1::-1], os.path.getsize(o) // 1024, 'KB', 'lati tagliati:', [z for z, b in (('sx', x0 <= 2), ('dx', x1 >= W - 2), ('su', y0 <= 2)) if b])
