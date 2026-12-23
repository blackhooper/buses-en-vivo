"""Genera web/direcciones.json (direcciones, barrios y lugares para buscar sin internet) con datos de Overture Maps.
Uso: python preparar_direcciones.py CARPETA_WEB [VERSION]     (necesita pyarrow, duckdb y numpy)

Direcciones: DANE, CC BY 4.0, por OpenAddresses. Lugares: Meta, Microsoft y otros, CDLA Permissive 2.0 / Apache 2.0.
Barrios y localidades: © colaboradores de OpenStreetMap, ODbL.

calles: {"C72": "10;<números>,11;<números>"}. Por cada cruce, en diezmilésimas de grado y comprimidos como una
polilínea: lat, lon de la placa más baja; lat, lon (diferencia) de la más alta; placa baja, placa alta, zona."""
import concurrent.futures as cf, io, json, re, sys, tempfile, time, unicodedata, urllib.request
from collections import defaultdict
import duckdb, numpy as np, pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq

web = sys.argv[1]; VERSION = sys.argv[2] if len(sys.argv) > 2 else "2026-12-16.0"
BASE = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"
OESTE, ESTE, SUR, NORTE = -74.27, -73.98, 4.44, 4.86

def bajar(u, h={}):
    for i in range(6):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=60).read()
        except OSError as e: err = e; time.sleep(1 + i)
    raise err
class Remoto(io.RawIOBase):
    """Archivo por HTTP del que solo se bajan los pedazos necesarios."""
    def __init__(s, u, n): s.u, s.n, s.p = u, n, 0
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.p
    def seek(s, o, w=0): s.p = o + (0, s.p, s.n)[w]; return s.p
    def read(s, k=-1):
        k = s.n - s.p if k < 0 else k
        if not k: return b""
        d = bajar(s.u, {"Range": f"bytes={s.p}-{s.p + k - 1}"}); s.p += len(d); return d
    def readinto(s, b): d = s.read(len(b)); b[:len(d)] = d; return len(d)
def capa(tema, columnas):
    x = bajar(f"{BASE}?list-type=2&prefix=release/{VERSION}/{tema}/").decode()
    def uno(a):
        f = pq.ParquetFile(Remoto(BASE + a[0], int(a[1])), pre_buffer=False); m = f.metadata
        ix = {m.schema.column(i).path: i for i in range(m.num_columns)}; g = []
        for r in range(m.num_row_groups):
            s = lambda c: m.row_group(r).column(ix["bbox." + c]).statistics
            if s("xmin").min <= ESTE and s("xmax").max >= OESTE and s("ymin").min <= NORTE and s("ymax").max >= SUR: g.append(r)
        if not g: return None
        t = f.read_row_groups(g, columns=columnas + ["bbox"]); b = lambda c: pc.struct_field(t["bbox"].combine_chunks(), c)
        return t.filter(pc.and_(pc.and_(pc.less_equal(b("xmin"), ESTE), pc.greater_equal(b("xmax"), OESTE)), pc.and_(pc.less_equal(b("ymin"), NORTE), pc.greater_equal(b("ymax"), SUR))))
    with cf.ThreadPoolExecutor(12) as e: r = [t for t in e.map(uno, re.findall(r"<Key>(.*?)</Key>.*?<Size>(\d+)</Size>", x)) if t is not None and len(t)]
    return pa.concat_tables(r)

import struct
def poligonos(w):
    """Anillos de un WKB (Polygon o MultiPolygon)."""
    o = "<" if w[0] else ">"; t = struct.unpack_from(o + "I", w, 1)[0] % 1000; p = 5; r = []
    def pol(p):
        n = struct.unpack_from(o + "I", w, p)[0]; p += 4
        for _ in range(n):
            k = struct.unpack_from(o + "I", w, p)[0]; r.append(np.frombuffer(w, o + "f8", k * 2, p + 4).reshape(-1, 2)); p += 4 + k * 16
        return p
    if t == 3: pol(p)
    elif t == 6:
        n = struct.unpack_from(o + "I", w, p)[0]; p += 4
        for _ in range(n): p = pol(p + 5)
    return r
def dentro(anillos, x, y):
    d = np.zeros(len(x), bool)
    for a in anillos:
        for (x1, y1), (x2, y2) in zip(a, a[1:]):
            if y1 != y2: d ^= ((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1)
    return d

rutas = json.load(open(f"{web}/rutas.json", encoding="utf-8")); P = np.array([(p[2], p[1]) for p in rutas["paradas"]])
celdas = {(int(a) + i, int(b) + j) for a, b in P / 0.005 for i in (-1, 0, 1) for j in (-1, 0, 1)}  # a menos de unos 800 m de una parada
servida = lambda x, y: np.fromiter(((int(a), int(b)) in celdas for a, b in zip(x / 0.005, y / 0.005)), bool, len(x))

LOCALIDADES = ["Usaquén", "Chapinero", "Santa Fé", "San Cristóbal", "Usme", "Tunjuelito", "Bosa", "Kennedy", "Fontibón", "Engativá", "Suba", "Barrios Unidos", "Teusaquillo", "Los Mártires", "Antonio Nariño", "Puente Aranda", "La Candelaria", "Rafael Uribe Uribe", "Ciudad Bolívar", "Soacha"]
areas = capa("theme=divisions/type=division_area", ["geometry", "names", "subtype"]).to_pylist(); figuras = defaultdict(list)
for a in areas:
    n = a["names"]["primary"]; n = "Soacha" if n.startswith("Soacha") else n
    if a["subtype"] in ("county", "locality") and n in LOCALIDADES: figuras[n] += [(a["bbox"], poligonos(a["geometry"]))]
print("localidades:", len(figuras), "faltan", [l for l in LOCALIDADES if l not in figuras])
ZONAS = LOCALIDADES + ["Bogotá"]
def zona(x, y):
    z = np.full(len(x), len(LOCALIDADES))
    for i, l in enumerate(LOCALIDADES):
        for b, f in sorted(figuras[l], key=lambda v: -(v[0]["xmax"] - v[0]["xmin"]))[:1]:
            m = (x >= b["xmin"]) & (x <= b["xmax"]) & (y >= b["ymin"]) & (y <= b["ymax"]); k = np.flatnonzero(m); k = k[dentro(f, x[k], y[k])]; z[k] = i
    return z

# Una S, E o N separada del número es el lado (sur, este, norte), no una letra de la vía.
VIA = re.compile(r"^(CL|AC|KR|AK|TV|DG)\s*(\d+)\s*((?<=\d)[A-Z]|(?<=\s)[A-DF-MO-RT-Z])?(?:\s*(BIS)\s*([A-Z]?))?\s*(S|E|N)?$")
CRUCE = re.compile(r"^(\d+)\s*((?<=\d)[A-Z]|(?<=\s)[A-DF-MO-RT-Z])?(?:\s*(BIS)\s*([A-Z]?))?\s*(S|E)?\s+(\d+)\s*(S|E)?$")
TIPO = {"CL": "C", "AC": "C", "KR": "K", "AK": "K", "TV": "T", "DG": "D"}
def numero(n, l, b, lb): return f"{int(n)}{l or ''}{'b' + (lb or '') if b else ''}"
adr = capa("theme=addresses/type=address", ["street", "number"]); bx = adr["bbox"].combine_chunks()
X, Y = (np.array(pc.struct_field(bx, c), float) for c in ("xmin", "ymin")); S = servida(X, Y); Z = zona(X, Y)
via = {s: VIA.match(s) for s in set(adr["street"].to_pylist()) if s}; cru = {s: CRUCE.match(s) for s in set(adr["number"].to_pylist()) if s}
g = defaultdict(list); fuera = 0
for i, (s, n) in enumerate(zip(adr["street"].to_pylist(), adr["number"].to_pylist())):
    if not S[i]: continue
    v, c = via.get(s), cru.get(n)
    if not v or not c or int(c[6]) > 199: fuera += 1; continue
    lado = (v[6] or "") + (c[5] or "") + (c[7] or "")
    g[TIPO[v[1]] + numero(v[2], v[3], v[4], v[5]), numero(c[1], c[2], c[3], c[4]), v[6] or ''].append((int(c[6]), X[i], Y[i], "S" in lado, "E" in lado, Z[i]))

def num(v, s):
    v = ~(v << 1) if v < 0 else v << 1
    while v >= 32: s.append(chr((32 | v & 31) + 63)); v >>= 5
    s.append(chr(v + 63))
calles = defaultdict(lambda: defaultdict(list)); total = 0
for (c, k, _), v in g.items():
    grupos = []  # la misma nomenclatura se repite en el sur, en el oriente y en Soacha
    for p in sorted(v):
        for q in grupos:
            if abs(q[0][1] - p[1]) < 0.0032 and abs(q[0][2] - p[2]) < 0.0032: q.append(p); break
        else: grupos.append([p])
    s = []
    for q in grupos:
        if len(q) < 2 and max(map(len, grupos)) > 1: continue  # una sola casa lejos de las demás suele ser un error
        a, b = q[:max(1, len(q) // 5)], q[-max(1, len(q) // 5):]; m = lambda t, j: float(np.median([p[j] for p in t]))
        la, lo, la2, lo2 = (round(x * 1e4) for x in (m(a, 2), m(a, 1), m(b, 2), m(b, 1)))
        sur, este = (sum(p[j] for p in q) * 2 > len(q) for j in (3, 4)); z = max(set(p[5] for p in q), key=[p[5] for p in q].count)
        for x in (la - 46000, lo + 741000, la2 - la, lo2 - lo, round(m(a, 0)), round(m(b, 0)), int(z) * 4 + sur * 2 + este): num(int(x), s)
        total += 1
    calles[c][k] += s

db = duckdb.connect(); limpio = lambda s: " ".join(s.split())
plano = lambda s: re.sub(r"[^a-z0-9]+", " ", unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode()).strip()
CLASES = {"hospital": "Hospital o clínica", "shopping_mall": "Centro comercial", "college_university": "Universidad", "high_school": "Colegio", "elementary_school": "Colegio", "middle_school": "Colegio", "education": "Educación", "park": "Parque", "public_plaza": "Plaza", "government_office": "Oficina pública", "museum": "Museo", "library": "Biblioteca", "stadium_arena": "Estadio o coliseo", "theatre_venue": "Teatro", "movie_theater": "Cine", "cultural_center": "Centro cultural", "event_venue": "Eventos", "airport": "Aeropuerto", "superstore": "Supermercado", "warehouse_club_store": "Supermercado", "department_store": "Almacén", "embassy": "Embajada", "police_station": "Policía", "amusement_park": "Parque de diversiones", "monument": "Monumento", "historic_site": "Sitio histórico", "hotel": "Hotel"}
lug = []
def agregar(n, clase, x, y, vistos=defaultdict(list)):
    k = plano(n)
    if len(k) < 3 or len(n) > 70 or any(abs(a - x) < .004 and abs(b - y) < .004 for a, b in vistos[k]): return
    vistos[k].append((x, y)); lug.append([limpio(n), clase, round(y, 4), round(x, 4)])
for a in capa("theme=divisions/type=division", ["names", "subtype"]).to_pylist():
    if a["subtype"] in ("neighborhood", "microhood", "macrohood"): agregar(a["names"]["primary"], "Barrio", a["bbox"]["xmin"], a["bbox"]["ymin"])
pl = capa("theme=places/type=place", ["names", "basic_category", "confidence", "operating_status"]).to_pylist()
for a in sorted(pl, key=lambda a: -(a["confidence"] or 0)):
    if a["basic_category"] in CLASES and (a["confidence"] or 0) >= .77 and a["operating_status"] != "permanently_closed" and a["names"]: agregar(a["names"]["primary"], CLASES[a["basic_category"]], a["bbox"]["xmin"], a["bbox"]["ymin"])
sv = servida(np.array([l[3] for l in lug]), np.array([l[2] for l in lug])); lug = [l for l, s in zip(lug, sv) if s]
clases = sorted({l[1] for l in lug}); lug = [[l[0], clases.index(l[1]), l[2], l[3]] for l in lug]
json.dump({"fecha": VERSION[:10], "zonas": ZONAS, "calles": {c: ",".join(f"{k};{''.join(s)}" for k, s in sorted(v.items(), key=lambda t: (int(re.match(r"\d+", t[0])[0]), t[0])) if s) for c, v in sorted(calles.items())}, "clases": clases, "lugares": lug},
          open(f"{web}/direcciones.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(calles), "calles;", total, "cuadras;", fuera, "direcciones sin formato conocido;", len(lug), "lugares")
