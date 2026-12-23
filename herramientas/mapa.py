"""Arma web/calles.json, el mapa propio, con los datos abiertos de Overture Maps (vienen de OpenStreetMap, licencia ODbL).
Uso: python3 mapa.py VERSION   (por ejemplo 2026-12-16.0). Necesita pyarrow y shapely.

cerca: por cuadros de CELDA grados, para acercamientos de 14 en adelante. lejos: toda la ciudad simplificada.
Cada renglón de v es "clase nombre línea"; las líneas van en el formato de polilíneas de Google, y las zonas llevan un anillo por palabra."""
import collections, json, math, os, pathlib, re, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely
from shapely.ops import linemerge

ZONA, CELDA = (-74.27, 4.45, -73.98, 4.84), .02
CLASES = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3, 'residential': 4, 'unclassified': 4, 'living_street': 4, 'pedestrian': 5}
VERDE = {'park', 'grass', 'pitch', 'recreation_ground', 'golf_course', 'garden', 'cemetery', 'forest', 'wood', 'protected', 'nature_reserve', 'playground', 'grassland', 'scrub', 'wetland'}
LUGAR = {'university': 0, 'college': 0, 'hospital': 0, 'park': 1, 'cemetery': 0, 'golf_course': 1}

def capa(version, tema, tipo, columnas):
    kw = dict(anonymous=True, region='us-west-2')
    if os.environ.get('HTTPS_PROXY'): kw['proxy_options'] = os.environ['HTTPS_PROXY']
    if os.environ.get('SSL_CERT_FILE'): kw['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    d = ds.dataset(f'overturemaps-us-west-2/release/{version}/theme={tema}/type={tipo}/', filesystem=fs.S3FileSystem(**kw), format='parquet')
    caja = lambda a, b: pc.field('bbox', a) < b
    f = caja('xmin', ZONA[2]) & (pc.field('bbox', 'xmax') > ZONA[0]) & caja('ymin', ZONA[3]) & (pc.field('bbox', 'ymax') > ZONA[1])
    return d.to_table(columns=['geometry'] + columnas, filter=f).to_pylist()

def linea(puntos):
    s, a, b = [], 0, 0
    for x, y in puntos:
        for v, u in ((round(y * 1e5), a), (round(x * 1e5), b)):
            d = v - u; d = ~(d << 1) if d < 0 else d << 1
            while d >= 32: s.append(chr((32 | d & 31) + 63)); d >>= 5
            s.append(chr(d + 63))
        a, b = round(y * 1e5), round(x * 1e5)
    return ''.join(s)
def partes(g, tipo): return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == tipo and not p.is_empty]
def anillos(p): return ' '.join(linea(r.coords) for r in [p.exterior, *[h for h in p.interiors if h.length > .0004]])
def corto(n): return re.sub(r'\s+', ' ', n.replace('Avenida Carrera', 'Av. Carrera').replace('Avenida Calle', 'Av. Calle').replace('Avenida ', 'Av. ').replace('Transversal ', 'Transv. ').replace('Diagonal ', 'Diag. ')).strip()

def main(version, salida):
    zona = shapely.box(*ZONA); nombres, indice = [], {}
    def nombre(n):
        if not n: return -1
        if n not in indice: indice[n] = len(nombres); nombres.append(n)
        return indice[n]
    juntas = collections.defaultdict(list)
    for r in capa(version, 'transportation', 'segment', ['class', 'subtype', 'names']):
        n = r['names'] and r['names']['primary']; k = CLASES.get(r['class'], 4 if n and r['class'] in ('service', 'unknown') else None)
        if r['subtype'] == 'road' and k is not None: juntas[k, corto(n) if n else ''] += partes(shapely.from_wkb(r['geometry']).intersection(zona), 'LineString')
    vias = [(k, n, l) for (k, n), ls in juntas.items() for l in partes(linemerge(ls) if len(ls) > 1 else ls[0] if ls else shapely.LineString(), 'LineString')]
    verdes, aguas, rios, lugares = [], [], [], []
    for tipo in ('land_use', 'land'):
        for r in capa(version, 'base', tipo, ['class', 'subtype', 'names']):
            if r['class'] not in VERDE and r['class'] not in LUGAR: continue
            g = shapely.make_valid(shapely.from_wkb(r['geometry'])); n = r['names'] and r['names']['primary']
            if n and r['class'] in LUGAR and g.area > (3e-7 if LUGAR[r['class']] else 1e-7): c = g.representative_point(); lugares.append((LUGAR[r['class']], g.area, n, c))
            if r['class'] in VERDE: verdes += partes(g.intersection(zona), 'Polygon')
    for r in capa(version, 'base', 'water', ['class', 'subtype', 'names']):
        g = shapely.from_wkb(r['geometry']).intersection(zona)
        if r['class'] in ('swimming_pool', 'reflecting_pool', 'wastewater'): continue
        aguas += partes(shapely.make_valid(g), 'Polygon'); rios += [(r['class'] in ('river', 'canal'), l) for l in partes(g, 'LineString')]
    for r in capa(version, 'divisions', 'division', ['class', 'subtype', 'names']):
        n = r['names'] and r['names']['primary']; g = shapely.from_wkb(r['geometry'])
        t = {'locality': 4 if r['class'] in ('town', 'city') else 2, 'macrohood': 3, 'neighborhood': 2}.get(r['subtype'], -1)
        if n and '(' not in n and not n.startswith(('Comuna', 'UPZ')) and not n.endswith(' ciudad') and zona.contains(g): lugares.append((t, 0, n, g))
    verdes = partes(shapely.unary_union([p.buffer(0) for p in verdes if p.area > 1.5e-8]), 'Polygon')

    cuadros = collections.defaultdict(lambda: {'v': [], 'p': [], 'a': [], 'r': [], 'l': []})
    def repartir(g, tipo, borde, pone):
        x0, y0, x1, y1 = g.bounds
        for i in range(math.floor((x0 - ZONA[0]) / CELDA), math.floor((x1 - ZONA[0]) / CELDA) + 1):
            for j in range(math.floor((y0 - ZONA[1]) / CELDA), math.floor((y1 - ZONA[1]) / CELDA) + 1):
                a, b = ZONA[0] + i * CELDA, ZONA[1] + j * CELDA
                for p in partes(shapely.clip_by_rect(g, a - borde, b - borde, a + CELDA + borde, b + CELDA + borde), tipo): pone(cuadros[f'{i},{j}'], p)
    for k, n, l in sorted(vias, key=lambda x: (-x[0], x[1])):
        m = nombre(n); repartir(l.simplify(.00002), 'LineString', 0, lambda c, p: c['v'].append(f'{k} {m} {linea(p.coords)}'))
    for g in verdes: repartir(g.simplify(.00003), 'Polygon', .0001, lambda c, p: c['p'].append(anillos(p)) if p.area > 1e-9 else None)
    for g in aguas: repartir(g.simplify(.00003), 'Polygon', .0001, lambda c, p: c['a'].append(anillos(p)) if p.area > 1e-9 else None)
    for _, l in rios: repartir(l.simplify(.00003), 'LineString', 0, lambda c, p: c['r'].append(linea(p.coords)))
    vistos = set()
    for t, area, n, c in sorted(lugares, key=lambda x: (-x[0], -x[1])):
        clave = (n.lower(), round(c.x * 50), round(c.y * 50))
        if t < 0 or clave in vistos: continue
        vistos.add(clave); cuadros[f'{math.floor((c.x - ZONA[0]) / CELDA)},{math.floor((c.y - ZONA[1]) / CELDA)}']['l'].append([t, n, round(c.y, 5), round(c.x, 5)])
    lejos = {'v': [f'{k} {nombre(n)} {linea(l.simplify(.0001).coords)}' for k, n, l in sorted(vias, key=lambda x: -x[0]) if k <= 3 and l.length > .0012],
             'p': [anillos(p) for g in verdes if g.area > 2e-6 for p in partes(g.simplify(.0002), 'Polygon')], 'a': [anillos(p) for g in aguas if g.area > 1e-6 for p in partes(g.simplify(.0002), 'Polygon')],
             'r': [linea(l.simplify(.0002).coords) for grande, l in rios if grande and l.length > .005], 'l': [x for c in cuadros.values() for x in c['l'] if x[0] >= 3]}
    une = lambda c: {k: '\n'.join(v) if k != 'l' else v for k, v in c.items() if v}
    d = {'fuente': 'Overture Maps ' + version, 'zona': ZONA, 'celda': CELDA, 'nombres': nombres, 'lejos': une(lejos), 'cerca': {k: une(c) for k, c in sorted(cuadros.items())}}
    pathlib.Path(salida).write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
    print(len(vias), 'vías,', len(nombres), 'nombres,', len(verdes), 'zonas verdes,', len(cuadros), 'cuadros')

if __name__ == '__main__': main(sys.argv[1], pathlib.Path(__file__).resolve().parent.parent / 'web' / 'calles.json')
