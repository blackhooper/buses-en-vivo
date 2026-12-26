"""Convierte el GTFS estático de TransMilenio en los datos compactos de la app.
Uso: python preparar_datos.py CARPETA_GTFS CARPETA_WEB FECHA [SERVICIO=OTRA_CARPETA ...]     (necesita duckdb y numpy)
SERVICIO=OTRA_CARPETA toma los viajes de ese tipo de día (1 hábil, 2 sábado, 4 domingo o festivo) de otro archivo.

rutas.json   rutas, recorridos simplificados, paradas y estaciones.
viajes.json  horarios para calcular viajes. Unidad de tiempo: 10 segundos.
De cada bus se guardan la salida y la duración total exactas; las paradas intermedias siguen la forma
típica (mediana) de su franja horaria, estirada a la duración de ese bus."""
import csv, json, math, sys
from collections import defaultdict
import duckdb, numpy as np

src, out, fecha = sys.argv[1:4]; otras = dict(a.split("=", 1) for a in sys.argv[4:])
fuentes = list(dict.fromkeys([*otras.values(), src])) # la del día va de última: es la que manda si algo se repite
def leer(n, d=src): return list(csv.DictReader(open(f"{d}/{n}", encoding="utf-8-sig")))
KX, KY = math.cos(math.radians(4.65)) * 111320, 110574
# Franjas (hora de salida del bus) por tipo de día: hábil, sábado, domingo o festivo.
FRANJAS = {"1": [0, 5, 6, 7, 9, 12, 15, 17, 19, 21], "2": [0, 6, 9, 12, 16, 20], "4": [0, 8, 12, 17]}

def simplificar(q, tol):
    keep = {0, len(q) - 1}; pila = [(0, len(q) - 1)]
    while pila:
        a, b = pila.pop()
        if b - a < 2: continue
        v = q[b] - q[a]; w = q[a + 1:b] - q[a]; L = v @ v
        t = np.clip(w @ v / L, 0, 1) if L else np.zeros(len(w))
        d = np.hypot(*(w - t[:, None] * v).T); i = int(d.argmax())
        if d[i] > tol: keep.add(a + 1 + i); pila += [(a, a + 1 + i), (a + 1 + i, b)]
    return sorted(keep)

def num(v, s):
    while v >= 32: s.append(chr((32 | v & 31) + 63)); v >>= 5
    s.append(chr(v + 63))
def codificar_linea(p):
    s, pa, po = [], 0, 0
    for la, lo in p:
        a, o = round(la * 1e5), round(lo * 1e5)
        for v in (a - pa, o - po): num(~(v << 1) if v < 0 else v << 1, s)
        pa, po = a, o
    return "".join(s)
def codificar_crecientes(vs):
    s, ant = [], 0
    for v in vs: assert v >= ant; num(int(v - ant), s); ant = v
    return "".join(s)

def ubicar(linea, pts):
    """Punto del recorrido para cada parada, sin devolverse: minimiza la distancia total al cuadrado."""
    costo = ((linea[None] - pts[:, None]) ** 2).sum(2)
    atras, ac = [], costo[0]
    for c in costo[1:]:
        m = np.minimum.accumulate(ac)
        idx = np.maximum.accumulate(np.where(ac == m, np.arange(len(ac)), 0)); atras.append(idx); ac = m + c
    i = int(ac.argmin()); r = [i]
    for idx in reversed(atras): i = int(idx[i]); r.append(i)
    r.reverse(); return r, np.sqrt(costo[np.arange(len(r)), r])

db = duckdb.connect()
viajes = []
for d in fuentes:
    servicios = [s for s in "124" if otras.get(s, src) == d]
    if not servicios: continue
    db.execute(f"create or replace table trips as select * from read_csv('{d}/trips.txt',header=true,all_varchar=true)")
    vacios, todos = db.execute(f"select count(*) filter (trip_id not in (select trip_id from read_csv('{d}/stop_times.txt',header=true,all_varchar=true))), count(*) from trips").fetchone()
    if vacios > todos * .002: sys.exit(f"Archivo incompleto: {vacios} de {todos} viajes sin paradas")
    db.execute(f"""create or replace table st as select trip_id, stop_id, stop_sequence::int seq, stop_headsign letrero,
      split_part(departure_time,':',1)::int*3600+split_part(departure_time,':',2)::int*60+split_part(departure_time,':',3)::int t
      from read_csv('{d}/stop_times.txt',header=true,all_varchar=true)""")
    viajes += [(d, *v) for v in db.execute(f"""select route_id, any_value(shape_id), service_id, st.trip_id, list(stop_id order by seq), list(t order by seq), list(letrero order by seq)
      from st join trips using(trip_id) where service_id in ({",".join(f"'{s}'" for s in servicios)}) group by route_id, service_id, st.trip_id order by route_id, st.trip_id""").fetchall()]

rutas = {r["route_id"]: r for d in fuentes for r in leer("routes.txt", d)}
paradas = {s["stop_id"]: s for d in fuentes for s in leer("stops.txt", d)}
frec = defaultdict(list)
seg = lambda h: sum(int(x) * k for x, k in zip(h.split(":"), (3600, 60, 1)))
for d in fuentes:
    for f in leer("frequencies.txt", d): frec[d, f["trip_id"]].append((seg(f["start_time"]), seg(f["end_time"]), int(f["headway_secs"])))
puntos = defaultdict(list)
for d in fuentes:
    for s in leer("shapes.txt", d): puntos[d, s["shape_id"]].append((int(s["shape_pt_sequence"]), float(s["shape_pt_lat"]), float(s["shape_pt_lon"])))

patrones, forma, letreros = defaultdict(lambda: defaultdict(list)), {}, {}
for d, rid, shp, serv, tid, ss, ts, le in viajes:
    letreros[rid, tuple(ss)] = le
    forma[rid] = d, shp; ts = np.array(ts)
    ini = [ts[0]] if (d, tid) not in frec else [x for a, b, h in frec[d, tid] for x in range(a, b, h)]
    patrones[rid, tuple(ss)][serv] += [(x, ts - ts[0]) for x in ini]

lista, ids, estaciones, eids = [], {}, [], {}
limpio = lambda s: " ".join(s.split())
def parada(sid):
    if sid not in ids:
        s = paradas[sid]; e = -1; p = s["parent_station"]
        if p:
            if p not in eids: eids[p] = len(estaciones); q = paradas[p]; estaciones.append([limpio(q["stop_name"]), round(float(q["stop_lat"]), 5), round(float(q["stop_lon"]), 5), p])
            e = eids[p]
        cod = "" if p else (s["stop_code"] or "").removesuffix("_TM")
        ids[sid] = len(lista); lista.append([limpio(s["stop_name"]), round(float(s["stop_lat"]), 5), round(float(s["stop_lon"]), 5), cod, e, sid])
    return ids[sid]

R, idx, lineas = [], {}, {}
principal = {}
for (rid, ss), sv in patrones.items():
    if rid not in principal or len(ss) > len(principal[rid]): principal[rid] = ss
for rid, r in rutas.items():
    if rid not in forma: print('Ruta sin viajes, se deja por fuera:', rid, r['route_short_name'], r['route_long_name']); continue
    p = [(a, o) for _, a, o in sorted(puntos[forma[rid]])]; q = np.array([(o * KX, a * KY) for a, o in p]); k = simplificar(q, 4)
    lineas[rid] = (q, k); idx[rid] = len(R)
    R.append([rid, r["route_short_name"], limpio(r["route_long_name"]), int(r["agency_id"]), codificar_linea([p[i] for i in k]), [parada(s) for s in principal[rid]], list(dict.fromkeys(letreros[rid, principal[rid]]))])

def corte(le):
    """Letrero del bus en cada tramo: [código, posición del cambio, código, ...]. Las rutas de ida y vuelta lo cambian en el camino."""
    r = [le[0]]
    for i in range(1, len(le)):
        if le[i] != le[i - 1]: r += [i, le[i]]
    return r
P, errores, lejos = [], [], []
for (rid, ss), sv in patrones.items():
    q, k = lineas[rid]; pts = np.array([(float(paradas[s]["stop_lon"]) * KX, float(paradas[s]["stop_lat"]) * KY) for s in ss])
    pos, dd = ubicar(q, pts); lejos += dd.tolist()
    donde = np.searchsorted(k, pos, side="right") - 1
    dias = []
    for serv in "124":
        v = sorted(sv.get(serv, []), key=lambda x: x[0])
        if not v: dias.append(0); continue
        ini = np.array([x[0] for x in v]); fr = np.searchsorted(np.array(FRANJAS[serv]) * 3600, ini, side="right") - 1
        perf, dif = {}, np.zeros(len(v), int)
        for f in np.unique(fr):
            cu = np.flatnonzero(fr == f); M = np.array([v[i][1] for i in cu]); dur = np.maximum(M[:, -1], 1)
            m = np.maximum.accumulate(np.round(np.median(M / dur[:, None], 0) * np.median(dur) / 10)).astype(int); m[-1] = max(m[-1], 1)
            dif[cu] = np.round(dur / 10).astype(int) - m[-1]
            perf[int(f)] = codificar_crecientes(m); errores.append(np.abs(M - m * 10 * (m[-1] + dif[cu])[:, None] / m[-1]).ravel())
        sd = []
        for x in dif.tolist(): num(~(x << 1) if x < 0 else x << 1, sd)
        dias.append([codificar_crecientes(np.round(ini / 10).astype(int)), perf, "".join(sd)])
    P.append([idx[rid], [parada(s) for s in ss], codificar_crecientes(donde), dias, corte(letreros[rid, ss])])

fest = sorted(int(c["date"]) for c in leer("calendar_dates.txt") if c["service_id"] == "4" and c["exception_type"] == "1")
ag = {int(a["agency_id"]): a["agency_name"] for a in leer("agency.txt")}
def guardar(n, d): json.dump(d, open(f"{out}/{n}", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
guardar("rutas.json", {"fecha": fecha, "agencias": ag, "paradas": lista, "estaciones": estaciones, "rutas": R})
guardar("viajes.json", {"fecha": fecha, "festivos": fest, "franjas": [FRANJAS[s] for s in "124"], "patrones": P})
e = np.concatenate(errores)
print(len(R), "rutas;", len(lista), "paradas;", len(estaciones), "estaciones;", len(P), "variantes")
print("diferencia con el horario exacto, segundos (50/90/99 %):", np.percentile(e, [50, 90, 99]))
print("metros entre parada y recorrido (50/95/99/100 %):", np.percentile(lejos, [50, 95, 99, 100]).round())
