# Overframe per il simulatore: da PNG 1626x2370 a public/img/over/NN.webp (900x1312) più NN-m.webp,
# la sagoma del soggetto fuori dalla finestra (bianco = soggetto), che serve agli effetti di Overframe e Starlight.
# Se accanto a NN.png ci sono NN-maschera.png (grigi, bianco = soggetto) e NN-scritte.png (RGBA, nome e simboli), la sagoma
# si fa da quelle: soggetto meno scritte, fino al box dell'effetto.
# uso: build_over.py cartella_con_NN.png   (poi aggiornare OVER in public/shared/rarity.mjs)
import sys, glob, os
import numpy as np, cv2
src = sys.argv[1]; pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'img')
NOME = {  # contorni del soggetto dietro al nome (misure 900x1312)
    '13': [[(124, 60), (127, 74), (136, 84), (164, 86), (160, 112), (163, 142), (290, 142), (296, 100), (296, 60)], [(352, 142), (358, 122), (372, 104), (392, 90), (420, 80), (460, 78), (490, 88), (520, 106), (545, 124), (560, 142)]],
    '15': [[(294, 60), (240, 122), (226, 142), (238, 142), (252, 122), (312, 60)], [(328, 142), (334, 116), (344, 98), (362, 82), (396, 74), (420, 78), (440, 92), (458, 114), (464, 142)]],
}
W, H = 900, 1312; codes = sorted(os.path.basename(p)[:-4] for p in glob.glob(src + '/*.png') if '-' not in os.path.basename(p))
im = {k: cv2.resize(cv2.imread(f'{src}/{k}.png'), (W, H), interpolation=cv2.INTER_AREA) for k in codes}
med = np.median(np.stack([im[k] for k in codes if k in ('09', '11', '12', '13', '35')] or list(im.values())), 0).astype(np.uint8)  # bordo arcobaleno, uguale per tutte: da carte coi lati liberi
for k in codes:
    a = im[k]
    if os.path.exists(f'{src}/{k}-maschera.png'):
        big = cv2.imread(f'{src}/{k}-maschera.png', 0).astype(np.float32) / 255; txt = cv2.imread(f'{src}/{k}-scritte.png', cv2.IMREAD_UNCHANGED)[..., 3].astype(np.float32) / 255
        big[434:1662, 198:1428] = 1; big *= 1 - txt; big[1742:] = 0
        cv2.imwrite(f'{pub}/over/{k}.webp', a, [cv2.IMWRITE_WEBP_QUALITY, 88]); cv2.imwrite(f'{pub}/over/{k}-m.webp', (cv2.resize(big, (450, 656), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80]); continue
    ref = cv2.imread(f'{pub}/{k}.webp').copy(); L, T, R, B = 31, 30, W - 32, H - 33
    border = np.ones((H, W), bool); border[T:B, L:R] = False; ref[border] = med[border]
    d = cv2.absdiff(cv2.GaussianBlur(a, (0, 0), 2), cv2.GaussianBlur(ref, (0, 0), 2)).max(2); m = (d > 26).astype(np.uint8)
    seam = np.zeros((H, W), np.uint8); cv2.rectangle(seam, (L, T), (R, B), 1, 5)
    m[240:922, 108:792] = 1  # la finestra è tutta illustrazione: serve per collegare le parti che escono
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); m[seam > 0] &= cv2.dilate(m, np.ones((5, 5), np.uint8))[seam > 0]
    if k in ('10', '12'): m[968:1272, 51:848] = 0  # testo riscritto con un altro carattere: non è soggetto
    if k in NOME:  # nome ricolorato (nero col bordo oro): in quella fascia il soggetto è disegnato a mano, senza le lettere
        m[62:140, 60:760] = 0; f = np.zeros_like(m)
        for poly in NOME[k]: cv2.fillPoly(f, [np.array(poly, np.int32)], 1)
        m[62:140] |= f[62:140]
    if k == '35': m[226:] = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((41, 41), np.uint8))[226:]  # mantello nero sul nero della cornice
    n, lab, st, _ = cv2.connectedComponentsWithStats(m); main = lab[500, 450]; keep = np.zeros_like(m)
    for i in range(1, n):
        if i == main or st[i, 4] > 1500: keep[lab == i] = 1
    keep = cv2.morphologyEx(keep, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(1 - keep)
    for i in range(1, n):
        if st[i, 4] < 1500: keep[lab == i] = 1  # forellini dentro al soggetto
    g = cv2.resize(cv2.GaussianBlur(keep * 255, (0, 0), 1.5), (450, 656), interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{pub}/over/{k}.webp', a, [cv2.IMWRITE_WEBP_QUALITY, 88]); cv2.imwrite(f'{pub}/over/{k}-m.webp', g, [cv2.IMWRITE_WEBP_QUALITY, 80])
print(' '.join(codes))
