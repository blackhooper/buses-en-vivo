"""Convierte el GTFS estático de TransMilenio en un JSON compacto para la app.
Uso: python3 -I preparar_datos.py CARPETA_GTFS SALIDA.json FECHA"""
import csv, json, math, sys
from collections import Counter, defaultdict

src, out, fecha = sys.argv[1:4]
def leer(n): return csv.DictReader(open(f"{src}/{n}", encoding="utf-8-sig"))

def simplificar(p, tol):
    """Douglas-Peucker en metros (iterativo)."""
    k = math.cos(math.radians(4.65)) * 111320
    q = [(lo * k, la * 110574) for la, lo in p]
    keep = {0, len(p) - 1}; pila = [(0, len(p) - 1)]
    while pila:
        a, b = pila.pop()
        if b - a < 2: continue
        ax, ay = q[a]; dx, dy = q[b][0] - ax, q[b][1] - ay; L = dx * dx + dy * dy
        mejor, idx = -1, a
        for i in range(a + 1, b):
            x, y = q[i][0] - ax, q[i][1] - ay
            t = max(0, min(1, (x * dx + y * dy) / L)) if L else 0
            d = math.hypot(x - t * dx, y - t * dy)
            if d > mejor: mejor, idx = d, i
        if mejor > tol: keep.add(idx); pila += [(a, idx), (idx, b)]
    return [p[i] for i in sorted(keep)]

def codificar(p):
    s, pa, po = [], 0, 0
    for la, lo in p:
        a, o = round(la * 1e5), round(lo * 1e5)
        for v in (a - pa, o - po):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 32: s.append(chr((32 | v & 31) + 63)); v >>= 5
            s.append(chr(v + 63))
        pa, po = a, o
    return "".join(s)

rutas = {r["route_id"]: r for r in leer("routes.txt")}
ruta_de, shape_de = {}, {}
for t in leer("trips.txt"):
    ruta_de[t["trip_id"]] = t["route_id"]; shape_de.setdefault(t["route_id"], t["shape_id"])

# Viaje representativo: el que tiene más paradas de cada ruta.
cuenta = Counter()
with open(f"{src}/stop_times.txt", encoding="utf-8-sig") as f:
    col = next(csv.reader([f.readline()])); assert col[0] == "trip_id"
    iS, iQ = col.index("stop_id"), col.index("stop_sequence")
    for l in f: cuenta[l.split(",", 1)[0]] += 1
mejor = {}
for t, n in cuenta.items():
    r = ruta_de[t]
    if r not in mejor or n > cuenta[mejor[r]]: mejor[r] = t
elegidos = {t: r for r, t in mejor.items()}
seq = defaultdict(list)
with open(f"{src}/stop_times.txt", encoding="utf-8-sig") as f:
    f.readline()
    for l in f:
        t = l.split(",", 1)[0]
        if t in elegidos:
            c = next(csv.reader([l])); seq[elegidos[t]].append((int(c[iQ]), c[iS]))

puntos = defaultdict(list)
for s in leer("shapes.txt"):
    puntos[s["shape_id"]].append((int(s["shape_pt_sequence"]), float(s["shape_pt_lat"]), float(s["shape_pt_lon"])))
paradas = {s["stop_id"]: s for s in leer("stops.txt")}
ids, lista, R = {}, [], []
for rid, r in rutas.items():
    ps = []
    for _, sid in sorted(seq[rid]):
        if sid not in ids:
            s = paradas[sid]; ids[sid] = len(lista)
            lista.append([" ".join(s["stop_name"].split()), round(float(s["stop_lat"]), 5), round(float(s["stop_lon"]), 5)])
        ps.append(ids[sid])
    linea = simplificar([(a, o) for _, a, o in sorted(puntos[shape_de[rid]])], 4)
    R.append([rid, r["route_short_name"], " ".join(r["route_long_name"].split()), int(r["agency_id"]), codificar(linea), ps])
ag = {int(a["agency_id"]): a["agency_name"] for a in leer("agency.txt")}
json.dump({"fecha": fecha, "agencias": ag, "paradas": lista, "rutas": R}, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(R), "rutas", len(lista), "paradas; sin paradas:", sum(not r[5] for r in R), ag)
