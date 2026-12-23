# Ritaglia dall'illustrazione di una carta Terreno i pezzi da mettere in 3D attorno al campo (public/campo3d.js).
# Uso: python3 strumenti/build_campo.py <artwork 1230x1228 della Zona Demilitarizzata> [anteprima.png]
# I poligoni sono disegnati a mano; dove refine=True GrabCut rifinisce il bordo nella fascia di pochi pixel attorno.
import sys, os
import cv2, numpy as np
PEZZI = {
    'torre1': (False, 1, [(566,153),(590,141),(622,131),(640,150),(657,176),(652,215),(637,310),(617,487),(481,487),(497,432),(530,300),(548,225),(561,185)]),
    'torre2': (False, 1, [(744,34),(752,28),(764,24),(778,16),(792,9),(802,6),(815,20),(833,44),(836,90),(845,200),(855,320),(864,400),(872,475),(832,485),(753,492),(750,330),(748,150),(745,60)]),
    'boccale1': (True, 1, [(331,820),(336,808),(360,801),(440,801),(468,808),(471,830),(471,1025),(462,1040),(430,1048),(380,1050),(345,1040),(318,1028),(299,1008),(293,980),(294,930),(300,895),(314,874),(332,871)]),
    'boccale2': (True, 1, [(812,822),(818,811),(845,807),(905,810),(928,820),(930,852),(955,854),(970,870),(977,900),(973,935),(958,955),(930,952),(928,988),(900,995),(860,996),(820,987),(813,965),(813,880)]),
    'lanterna': (True, 1, [(985,655),(996,640),(1002,625),(1015,618),(1016,606),(1036,606),(1040,618),(1056,626),(1063,645),(1070,660),(1069,742),(983,740),(984,690)]),
    'bandiera': (True, 1, [(91,82),(98,70),(112,67),(121,78),(119,103),(140,130),(170,175),(205,250),(240,280),(305,293),(330,318),(354,338),(359,368),(338,347),(300,340),(277,348),(250,378),(256,446),(238,420),(180,395),(160,345),(120,337),(66,346),(56,352),(12,500),(0,500),(0,488),(14,470),(48,330),(70,235)]),
    'bandiera2': (True, 1, [(1086,374),(1099,372),(1103,394),(1125,418),(1150,437),(1200,452),(1229,476),(1229,484),(1202,500),(1206,548),(1150,506),(1110,503),(1097,512),(1097,640),(1084,640)]),
    'sacchi': (True, 1, [(92,658),(130,659),(160,665),(180,678),(190,698),(186,720),(172,738),(150,750),(118,753),(92,752)]),
}
src, out = sys.argv[1], os.path.join(os.path.dirname(__file__), '../public/ui/campo')
art = cv2.imread(src); H, W = art.shape[:2]; assert (W, H) == (1230, 1228), (W, H)
ris = []
for nome, (refine, _, pts) in PEZZI.items():
    S = 4; m = np.zeros((H * S, W * S), np.uint8); cv2.fillPoly(m, [np.array(pts) * S], 255); m = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA)
    x0, y0 = max(0, min(p[0] for p in pts) - 12), max(0, min(p[1] for p in pts) - 12); x1, y1 = min(W, max(p[0] for p in pts) + 12), min(H, max(p[1] for p in pts) + 12)
    a, k = art[y0:y1, x0:x1], m[y0:y1, x0:x1]
    if refine:
        r = 5 if nome.startswith('bandiera') else 6; e = np.ones((2 * r + 1,) * 2, np.uint8); hard = (k > 127).astype(np.uint8)
        inn, big = cv2.erode(hard, e, borderValue=1), cv2.dilate(hard, np.ones((5, 5), np.uint8))
        g = np.full(k.shape, cv2.GC_BGD, np.uint8); g[big > 0] = cv2.GC_PR_FGD; g[inn > 0] = cv2.GC_FGD
        cv2.grabCut(a, g, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK)
        k = np.where((g == 1) | (g == 3), 255, 0).astype(np.uint8); k = cv2.morphologyEx(k, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        k = cv2.GaussianBlur(k, (0, 0), 1.1); k = np.clip((k.astype(int) - 70) * 255 // 150, 0, 255).astype(np.uint8)
    if nome == 'bandiera':  # l'asta è scura come lo sfondo: si aggiunge a mano
        q = np.zeros((H, W), np.uint8); cv2.fillPoly(q, [np.array([(93,100),(110,100),(94,250),(60,400),(28,520),(8,520),(38,390),(72,240)])], 255, cv2.LINE_AA); y1b = min(H, 532); a = art[y0:y1b, x0:x1]; k = np.vstack([k, np.zeros((y1b - y1, k.shape[1]), np.uint8)]); k = np.maximum(k, q[y0:y1b, x0:x1])
        n_, lab, st, _ = cv2.connectedComponentsWithStats((k > 40).astype(np.uint8)); k[lab != 1 + st[1:, 4].argmax()] = 0
    if nome.startswith('torre'):  # la base sfuma: non si vede il taglio
        n = 26; f = np.ones(k.shape[0]); b = np.nonzero(k.max(1))[0].max(); f[b - n:b + 1] = np.linspace(1, 0, n + 1); f[b:] = 0; k = (k * f[:, None]).astype(np.uint8)
    if nome == 'sacchi':  # un sacco intero (la metà visibile più la sua specchiata), ripetuto in una pila 3-2-1
        hsv = cv2.cvtColor(a, cv2.COLOR_BGR2HSV).astype(float); hsv[..., 0] = 15 + hsv[..., 0] * .15; hsv[..., 1] *= .55; hsv[..., 2] = 255 * (hsv[..., 2] / 255) ** .72; a = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)  # color iuta
        a, k = np.hstack([a[:, ::-1], a]), np.hstack([k[:, ::-1], k]); xs = np.nonzero(k.max(0) > 8)[0]; gap = np.nonzero(k.max(0) <= 8)[0]; mid = k.shape[1] // 2; gap = gap[(gap > mid - 30) & (gap < mid + 30)]; keep = np.setdiff1d(np.arange(k.shape[1]), np.arange(gap.min() - 5, gap.max() + 6)); a, k = a[:, keep], k[:, keep]
        ys, xs = np.nonzero(k > 8); a, k = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], k[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; h, w = k.shape; px, py = int(w * .86), int(h * .74)
        A, K = np.zeros((h + 2 * py, w + 2 * px, 3), np.uint8), np.zeros((h + 2 * py, w + 2 * px), np.uint8)
        for n in (3, 2, 1):
            for i in range(n):
                dx, dy = (3 - n) * px // 2 + i * px, (n - 1) * py; p = np.clip(a * (1.04 - .11 * n + .05 * (i % 2)), 0, 255); al = k[..., None] / 255.; R = A[dy:dy + h, dx:dx + w]; R[:] = p * al + R * (1 - al); T = K[dy:dy + h, dx:dx + w]; T[:] = np.maximum(T, k)
        a, k = A, K
    ys, xs = np.nonzero(k > 8); q = np.dstack([a, k])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    cv2.imwrite(f'{out}/{nome}.webp', q, [cv2.IMWRITE_WEBP_QUALITY, 90]); ris.append(q); print(nome, q.shape[1], q.shape[0])
# sfondo: la piazza al tramonto, sfocata e piccola
cv2.imwrite(f'{out}/sfondo.webp', cv2.GaussianBlur(cv2.resize(art[:760], (640, 396), interpolation=cv2.INTER_AREA), (0, 0), 7), [cv2.IMWRITE_WEBP_QUALITY, 80])
if len(sys.argv) > 2:
    c = np.full((520, sum(q.shape[1] + 10 for q in ris), 3), (60, 110, 40), np.uint8); x = 0
    for q in ris: h, w = q.shape[:2]; al = q[..., 3:] / 255.; c[:h, x:x + w] = q[..., :3] * al + c[:h, x:x + w] * (1 - al); x += w + 10
    cv2.imwrite(sys.argv[2], c)
