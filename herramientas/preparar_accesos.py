"""Por dónde se entra a cada estación, con los caminos peatonales de OpenStreetMap (por Overture Maps, ODbL).
Uso: python preparar_accesos.py VIAS.parquet CARPETA_WEB     (necesita pyarrow y numpy; VIAS trae geometry, class y bbox de transportation/segment)

accesos.json: {"código de estación": [vagones, n, ...]}. n es cuántos vagones quedan antes de la entrada: 0 es la punta del vagón 1,
el total de vagones es la otra punta, y un número del medio es una entrada entre dos vagones.
Una entrada es un camino que corre a lo largo de la plataforma, llega cerca de un punto de parada y sale a la calle."""
import json, re, struct, sys
from collections import defaultdict
import numpy as np, pyarrow.parquet as pq

vias, web = sys.argv[1:3]
KY, KX, ANCHO, LARGO = 110574, 110950, 8, 66  # metros por grado; medio ancho de la plataforma; largo de un vagón
base = json.load(open(f"{web}/rutas.json"))

def linea(w):
    o = "<" if w[0] else ">"
    return np.frombuffer(w, o + "f8", struct.unpack_from(o + "I", w, 5)[0] * 2, 9).reshape(-1, 2)
filas = [f for f in pq.read_table(vias, columns=["geometry", "class", "bbox"]).to_pylist() if f["class"] in ("footway", "steps", "pedestrian", "path")]
caja = np.array([[f["bbox"][k] for k in ("xmin", "xmax", "ymin", "ymax")] for f in filas]); lineas = [linea(f["geometry"]) for f in filas]

estaciones = defaultdict(lambda: defaultdict(list))
for p in base["paradas"]:
    m = p[4] >= 0 and re.match(r"^(.*?)\s+([A-H])\s*-?\s*\d", p[0])
    if m: estaciones[p[4]][m[2]].append((p[2] * KX, p[1] * KY))

def entradas(vagones):
    letras = sorted(vagones); P = np.array([p for v in vagones.values() for p in v])
    if len(letras) < 2: return None
    c = P.mean(0); u = np.linalg.svd(P - c)[2][0]; centro = [float(np.mean([(np.array(p) - c) @ u for p in vagones[l]])) for l in letras]
    if centro[0] > centro[-1]: u, centro = -u, [-x for x in centro]
    n = np.array([-u[1], u[0]]); s = (P - c) @ u
    # Solo estaciones de una plataforma recta y con los vagones en orden.
    if np.abs((P - c) @ n).max() > 14 or centro != sorted(centro) or max(np.hypot(a[0] - b[0], a[1] - b[1]) for v in vagones.values() for a in v for b in v) > LARGO: return None
    pos, une = {}, defaultdict(set); M = 150
    for i in np.where((caja[:, 1] > (P[:, 0].min() - M) / KX) & (caja[:, 0] < (P[:, 0].max() + M) / KX) & (caja[:, 3] > (P[:, 1].min() - M) / KY) & (caja[:, 2] < (P[:, 1].max() + M) / KY))[0]:
        k = [(round(a, 6), round(b, 6)) for a, b in lineas[i]]
        for a in k: z = np.array([a[0] * KX, a[1] * KY]) - c; pos[a] = (z @ u, z @ n)
        for a, b in zip(k, k[1:]): une[a].add(b); une[b].add(a)
    dentro = lambda a: abs(pos[a][1]) <= ANCHO and s.min() - 110 <= pos[a][0] <= s.max() + 110
    vistos, r = set(), set()
    for a in list(une):
        if a in vistos or not dentro(a): continue
        grupo, pila = [], [a]; vistos.add(a)
        while pila:
            x = pila.pop(); grupo.append(x)
            for y in une[x]:
                if y not in vistos and dentro(y): vistos.add(y); pila.append(y)
        largo = [pos[t][0] for x in grupo for y in une[x] if dentro(y) and abs(pos[x][0] - pos[y][0]) > max(6, 2.5 * abs(pos[x][1] - pos[y][1])) for t in (x, y)]
        if not largo or min(max(0, min(largo) - z, z - max(largo)) for z in s) > 45: continue
        for x in grupo:
            if all(dentro(y) for y in une[x]): continue
            z = pos[x][0]; k = int(np.searchsorted(centro, z))
            if k in (0, len(centro)): 
                if z < s.min() or z > s.max(): r.add(k)
            elif centro[k] - centro[k - 1] > 100 and np.abs(s - z).min() > 25: r.add(k)
    # Con mucho espacio entre dos vagones suele haber un puente. Si no aparece, mejor no decir nada.
    if any(b - a > 120 and i + 1 not in r for i, (a, b) in enumerate(zip(centro, centro[1:]))): return None
    return [len(centro), *sorted(r)] if r else None

r = {base["estaciones"][e][3]: x for e, v in sorted(estaciones.items()) if (x := entradas(v))}
open(f"{web}/accesos.json", "w").write(json.dumps(r, separators=(",", ":")))
print(len(r), "estaciones con entrada, de", len(estaciones))
