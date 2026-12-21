# Rigenera public/carddata.mjs e copia le immagini dall'Archivio carte (Database carte).
#   python3 strumenti/build_carte.py "/percorso/Database carte"
import json, os, re, shutil, sys
SRC = sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/Database carte'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SETS = [('teletubbylandia', ''), ('staple', 'S')]  # (mazzo, prefisso codice)
KEEP = ['num', 'name', 'kind', 'prop', 'attr', 'race', 'sub', 'level', 'atk', 'def', 'arrows', 'text', 'zone', 'copies']
out = {}
for deck, pre in SETS:
    for c in json.load(open(os.path.join(SRC, 'data', deck + '.json'), encoding='utf-8')):
        code = pre + c['num']
        d = {k: c[k] for k in KEEP if k in c and c[k] is not None}
        d['num'] = code; d['set'] = deck
        m = re.search(r'Puoi avere (\d+) sol[oaei]', ' '.join(c['text']))
        if m: d['limit'] = int(m.group(1))
        out[code] = d
        for suf in ['', '-t']:
            s = os.path.join(SRC, 'img', deck, c['num'] + suf + '.webp')
            if os.path.exists(s): shutil.copyfile(s, os.path.join(ROOT, 'public', 'img', code + suf + '.webp'))
with open(os.path.join(ROOT, 'public', 'carddata.mjs'), 'w', encoding='utf-8') as f:
    f.write('// Generato da strumenti/build_carte.py a partire dall\'Archivio carte (Database carte/data)\n')
    f.write('export const CARDS = ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
print(len(out), 'carte')
