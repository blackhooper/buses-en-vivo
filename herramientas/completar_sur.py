"""Completa el "Sur" que les falta a muchas direcciones de web/direcciones.json. Se corre después de preparar_direcciones.py.
Uso: python completar_sur.py CARPETA_WEB

En los datos del DANE, casi la mitad de las cuadras del sur vienen sin la S: "Calle 40A # 40-90" en Kennedy es Calle 40A Sur.
Como la app separa Calle 40A de Calle 40A Sur, quien escribe "sur" no las encuentra o llega a otra parte de la ciudad.
Regla: si a menos de 300 m al menos una de cada cinco cuadras de calle o diagonal trae la S, ahí todo es sur. Entre las calles 1 y 5
no se toca nada, porque a esa distancia de la Calle 1 hay de las dos."""
import json, sys
from collections import defaultdict

ruta = f"{sys.argv[1]}/direcciones.json"; datos = json.load(open(ruta, encoding="utf-8"))
if datos.get("sur"): sys.exit("Ya estaba completo.")  # correrlo dos veces marcaría cuadras de más
KX, KY, CERCA, CELDA = 11.0950, 11.0574, 300, 300  # metros por diezmilésima de grado

def numeros(s):
    r = []; v = d = 0
    for c in s:
        c = ord(c) - 63; v |= (c & 31) << d; d += 5
        if c < 32: r.append(~(v >> 1) if v & 1 else v >> 1); v = d = 0
    return r
def texto(n):
    s = []
    for v in n:
        v = ~(v << 1) if v < 0 else v << 1
        while v >= 32: s.append(chr((32 | v & 31) + 63)); v >>= 5
        s.append(chr(v + 63))
    return "".join(s)

calles = {via: [(k, [n[i:i + 7] for i in range(0, len(n), 7)]) for k, n in ((x.split(";")[0], numeros(x.split(";")[1])) for x in t.split(","))] for via, t in datos["calles"].items()}
celdas = defaultdict(list)
for via, cruces in calles.items():
    if via[0] in "CD":
        for _, v in cruces:
            for c in v: x, y = c[1] * KX, c[0] * KY; celdas[int(x // CELDA), int(y // CELDA)].append((x, y, c[6] >> 1 & 1))
def es_sur(c):
    x, y = c[1] * KX, c[0] * KY; a, b = int(x // CELDA), int(y // CELDA); n = s = 0
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for u, v, m in celdas.get((a + i, b + j), ()):
                if (u - x) ** 2 + (v - y) ** 2 < CERCA ** 2: n += 1; s += m
    return n and s / n >= .2
def numero(s): return int("".join(c for c in s[:3] if c.isdigit()))

marcas = {}; juntas = 0
for via, cruces in calles.items():
    for k, v in cruces:
        for c in v:
            if not c[6] & 2 and numero(via[1:] if via[0] in "CD" else k) > 5 and es_sur(c): marcas[id(c)] = 1
for via, cruces in calles.items():
    for k, v in cruces:
        for c in v:
            if id(c) in marcas: c[6] |= 2
        w = []  # la misma cuadra venía dos veces, con S y sin S: queda una, de la placa más baja a la más alta
        for c in v:
            for q in w:
                if q[6] & 3 == c[6] & 3 == q[6] & 3 and c[6] & 2 and abs(q[0] - c[0]) < 32 and abs(q[1] - c[1]) < 32:
                    a, b = (q, c) if q[4] <= c[4] else (c, q); f = a if a[5] >= b[5] else b
                    q[:] = [a[0], a[1], f[0] + f[2] - a[0], f[1] + f[3] - a[1], a[4], f[5], q[6]]; juntas += 1; break
            else: w.append(c)
        v[:] = w
datos["sur"] = 1; datos["calles"] = {via: ",".join(f"{k};{''.join(texto(c) for c in v)}" for k, v in cruces) for via, cruces in calles.items()}
json.dump(datos, open(ruta, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(marcas), "cuadras quedaron con Sur;", juntas, "repetidas se juntaron")
