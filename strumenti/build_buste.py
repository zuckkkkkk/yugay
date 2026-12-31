"""Converte fronte e retro delle buste (PNG) nelle immagini dello shop.
Uso: python3 strumenti/build_buste.py "<cartella con teletubbylandia-fronte.png, staple-retro.png, ...>" """
import sys, os
from PIL import Image
src, out = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'public', 'ui')
for p in ('teletubbylandia', 'staple'):
    for lato, nome in (('fronte', f'busta-{p}'), ('retro', f'busta-{p}-retro')):
        Image.open(os.path.join(src, f'{p}-{lato}.png')).convert('RGB').resize((720, 1337), Image.LANCZOS).save(os.path.join(out, nome + '.webp'), quality=88, method=6)
