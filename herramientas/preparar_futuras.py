"""Estaciones por abrir. Uso: python preparar_futuras.py VIAS.parquet CARPETA_WEB   (necesita pyarrow)
VIAS: segmentos de vía de Overture (ODbL, © OpenStreetMap). El IDU publica nombre y cruce de cada estación, no coordenadas:
el punto es ese cruce y la app lo dice. Al abrir una estación hay que quitarla de aquí."""
import json, math, struct, sys
import pyarrow.parquet as pq
vias, web = sys.argv[1:3]
IDU68 = "https://www.idu.gov.co/page/avenida-68"; FECHAS68 = "https://www.elespectador.com/bogota/conozca-las-rutas-que-operan-en-la-nueva-av-68-para-cuando-estan-las-demas-estaciones/"
CALI = "https://www.transmilenio.gov.co/comunicaciones/noticias-de-transmilenio/especiales-transmilenio/avenida-ciudad-cali-transforma-nueva-troncal-conecta-bosa-kennedy-futuro-movilidad"
G = {  # grupo de obra: (prevista, avance de obra)
    1: ("entre agosto y septiembre de 2027", "80,61 %"), 2: ("entre mayo y junio de 2027", "94,03 %"), 6: ("primer trimestre de 2027", "95,56 %"),
    7: ("entre agosto y septiembre de 2027", "92,56 %"), 8: ("entre agosto y septiembre de 2027", "80,85 %"), 9: ("primer trimestre de 2027", "93,54 %")}
E68 = [("Calle 42 Sur", 1, 4.59843, -74.13583), ("Calle 40 Sur", 1, 4.60075, -74.13438), ("Avenida Primero de Mayo", 1, 4.60983, -74.12941),
       ("Calle 18 Sur", 2, 4.61336, -74.12755), ("Calle 8 Sur", 2, 4.61815, -74.12646), ("Américas", 2, 4.62835, -74.12286),
       ("Calle 53", 6, 4.65705, -74.10053), ("Parque Simón Bolívar", 6, 4.66586, -74.09343), ("Calle 66", 6, 4.67169, -74.08918),
       ("Calle 72", 7, 4.67672, -74.08531), ("Calle 80", 7, 4.68416, -74.07899), ("Calle 98 (Floresta)", 7, 4.68784, -74.07397),
       ("Avenida Suba", 8, 4.68850, -74.06640), ("Carrera 53", 8, 4.6882, -74.0627), ("Avenida 19", 9, 4.68576, -74.05199), ("Carrera 11", 9, 4.68247, -74.04336)]
def puntos(b): return [struct.unpack("<dd", b[9 + 16 * i:25 + 16 * i])[::-1] for i in range(struct.unpack("<I", b[5:9])[0])]
T = [((r["names"] or {}).get("primary"), puntos(r["geometry"])) for r in pq.read_table(vias, columns=["names", "geometry"]).to_pylist()]
def m(a, b): return math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 110950)
def via(nombres):
    r = []
    for n, p in T:
        if n in nombres:
            for a, b in zip(p, p[1:]):
                k = max(1, int(m(a, b) / 15)); r += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(k)]
    return r
def linea(nombres, guia, ancho=350):
    """Eje de la vía a lo largo de unos puntos guía: promedio de las calzadas cada 60 m."""
    v = via(nombres); s = [guia[0]]
    for a, b in zip(guia, guia[1:]):
        k = max(1, round(m(a, b) / 60))
        for i in range(1, k + 1):
            q = (a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k); c = [p for p in v if m(p, q) < ancho]
            if c: d = min(m(p, q) for p in c); c = [p for p in c if m(p, q) < d + 35]; s.append((sum(p[0] for p in c) / len(c), sum(p[1] for p in c) / len(c)))
    return [[round(a, 5), round(b, 5)] for a, b in s]
def cruce(x, y):
    A, B = via(x), via(y); return min(((m(a, b), a) for a in A for b in B if abs(a[0] - b[0]) < .002 and abs(a[1] - b[1]) < .002), default=(None, None))
AV = {"Avenida Carrera 68", "Avenida 68", "Avenida Calle 100", "Calle 100"}; CC = {"Avenida Ciudad de Cali", "Avenida Carrera 86"}
cali = [("Bosa Occidental", "calle 58C Sur", (4.61885, -74.18471))]  # el cruce no está en las vías: entre las calles 55 y 62 Sur, sobre el recorrido de la A61
for n, c, y in [("Betania", "calle 53 Sur", {"Calle 53 Sur", "Avenida Calle 53 Sur"}), ("Gran Britalia", "avenida Villavicencio", {"Avenida Calle 43 Sur", "Avenida Ciudad de Villavicencio"})]:
    d, p = cruce(CC, y); print(n, d, p); cali.append((n, c, p))
p68 = [(a, b) for _, _, a, b in E68]
E = [{"nombre": n, "troncal": "Avenida 68", "zona": "P", "lat": a, "lon": b, "cruce": "", "prevista": G[g][0], "avance": G[g][1], "tramo": g} for n, g, a, b in E68]
E += [{"nombre": n, "troncal": "Avenida Ciudad de Cali", "zona": "Z", "lat": round(p[0], 5), "lon": round(p[1], 5), "prevista": "", "cruce": c} for n, c, p in cali]
json.dump({
    "revisado": "2026-12-22",
    "troncales": {
        "Avenida 68": {"zona": "P", "abierto": "Opera entre Las Américas y la calle 26 desde el 19 de diciembre de 2026.", "corte": "2026-12-14", "fuente": "IDU", "enlace": IDU68, "fuenteFecha": "IDU, citado por El Espectador", "enlaceFecha": FECHAS68},
        "Avenida Ciudad de Cali": {"zona": "Z", "abierto": "Opera en Tibanica, Laureles e Islandia.", "corte": "2026-08-24", "fuente": "TransMilenio", "enlace": CALI}},
    "abierta68": linea(AV, [(4.62835, -74.12286), (4.6327, -74.12091), (4.63837, -74.11721), (4.64327, -74.11232), (4.64802, -74.10767), (4.6525, -74.1045)]),
    "lineas": [{"zona": "P", "puntos": linea(AV, [(4.59466, -74.13782)] + p68[:6])}, {"zona": "P", "puntos": linea(AV, [(4.6525, -74.1045)] + p68[6:])}],  # en la Av. Ciudad de Cali los buses ya pasan
    "estaciones": E}, open(f"{web}/futuras.json", "w"), ensure_ascii=False, separators=(",", ":"))
