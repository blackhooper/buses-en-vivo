// Comprueba lo que la app dice para moverse por dentro de una estación. Uso: node pruebas/guia.js
const assert = require('assert'), fs = require('fs'), W = process.env.WEB || __dirname + '/../web/', lee = f => JSON.parse(fs.readFileSync(W + f));
const base = lee('rutas.json'), datos = lee('viajes.json'), plan = require(W + 'viajes.js')(base, datos), vagones = require(W + 'vagones.js')(base, lee('accesos.json')), P = base.paradas;
const decodificar = s => { const r = []; let i = 0, a = 0, o = 0; const n = () => { let v = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << d; d += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < s.length) { a += n(); o += n(); r.push([a / 1e5, o / 1e5]); } return r; };
const guia = require(W + 'guia.js')(base, plan, vagones, decodificar), KY = 110574, KX = 110950, est = n => base.estaciones.findIndex(e => e[0].startsWith(n));

// 1. La regla: el punto de parada queda a la derecha del centro de la estación, mirando hacia donde va el bus; o sea, la estación queda a la izquierda del bus.
const puntos = new Map(); plan.P.forEach((p, k) => { if (![1, 6].includes(base.rutas[p[0]][3])) return; p[1].forEach((q, i) => { if (P[q][4] >= 0 && !puntos.has(q)) puntos.set(q, [k, i]); }); });
let izquierda = 0, igual = 0; const derecha = [];
base.estaciones.forEach((e, i) => { if (!guia.fila(i).length) return; for (const u of vagones.deEstacion(i, datos.patrones)) {
  const l = u.lados.filter(x => x.hacia), h = [...new Set(l.map(x => x.hacia))]; if (h.length < 2) continue;
  const c = h.map(k => { const q = l.filter(x => x.hacia === k).map(x => P[x.parada]); return [q.reduce((t, x) => t + x[2], 0) / q.length * KX, q.reduce((t, x) => t + x[1], 0) / q.length * KY]; }), x = (c[0][0] + c[1][0]) / 2, y = (c[0][1] + c[1][1]) / 2;
  for (const { parada } of l) { const r = puntos.has(parada) && guia.rumbo(...puntos.get(parada)); if (!r) continue; const d = r[0] * (y - P[parada][1] * KY) - r[1] * (x - P[parada][2] * KX); Math.abs(d) < 1 ? igual++ : d > 0 ? izquierda++ : derecha.push(`${e[0]} ${u.nombre} (${d.toFixed(1)} m)`); }
} });
console.log(`la estación queda a la izquierda del bus en ${izquierda} puntos y a la derecha en ${derecha.length}: ${derecha.join(', ')}. En ${igual} los dos lados salen en el mismo sitio y no se puede saber`);
assert(izquierda > 450 && derecha.length <= 12);

// 2. Cuánto se puede explicar.
const vistos = new Set(); let pares = 0, con = 0, lado = 0, completo = 0;
plan.P.forEach((p, k) => { if (![1, 6].includes(base.rutas[p[0]][3])) return; p[1].forEach((q, i) => { if (P[q][4] < 0 || i === p[1].length - 1) return; const c = `${p[0]}|${q}`; if (vistos.has(c)) return; vistos.add(c); pares++; const v = guia.fila(P[q][4]); if (!v.some(u => u.lados.some(l => l.parada === q))) return; con++; const s = guia.subir({ p: k, i, sube: q }); if (s.some(x => x.lado)) lado++; if (v.length === 1 || s.some(x => x.entrada)) completo++; }); });
console.log(`de ${pares} pares de ruta y estación: ${Math.round(100 * con / pares)} % con vagón, ${Math.round(100 * lado / pares)} % también con el lado y ${Math.round(100 * completo / pares)} % con el camino desde la entrada`); assert(con / pares > .8 && completo / pares > .6);

// 3. Casos conocidos. Terreros está confirmado en la estación.
const patron = (letrero, a, b) => { const e = est(a), f = est(b); for (let p = 0; p < plan.P.length; p++) { const q = plan.P[p]; if (base.rutas[q[0]][1] !== letrero || ![1, 6].includes(base.rutas[q[0]][3])) continue; const i = q[1].findIndex(s => P[s][4] === e), j = q[1].findIndex(s => P[s][4] === f); if (i >= 0 && j > i) return { p, i, j, sube: q[1][i], baja: q[1][j] }; } };
const E42 = patron('E42', 'Terreros', 'Paloquemao'), B72 = patron('B72', 'Paloquemao', 'Avenida Chile'), B46 = patron('B46', 'Terreros', 'La Despensa');
assert.equal(guia.subir(E42).map(x => x.texto).join(), 'Para en el vagón 3. Desde la entrada, camina hacia el oriente: es el segundo que encuentras, el del fondo. La puerta queda a tu derecha.');
assert.equal(guia.cambiar(E42, B72, 'B72').texto, 'Al bajar, gira a la derecha. El B72 para en el siguiente vagón, el 2, a unos 70 metros. La puerta queda a tu derecha.');
assert.equal(guia.cambiar(B46, patron('E42', 'La Despensa', 'Paloquemao'), 'E42').texto, 'Quédate ahí mismo. El E42 para en ese mismo punto.');
assert.equal(guia.describir(est('Terreros')), 'Tiene 3 vagones en fila: el 1 queda al occidente y el 3 al oriente. Se entra entre el vagón 1 y el 2.');
for (const e of ['Terreros', 'Paloquemao', 'Avenida Chile', 'Calle 72', 'Av. 39', 'Calle 100', 'Ricaurte']) console.log(`${e}: ${guia.describir(est(e)) || 'sin vagones'}`);
console.log('Avenida Chile, al bajar del B72:', guia.salir(B72).map(x => x.texto).join(' '));

// 4. Donde los datos no alcanzan, se calla.
const largo = (e, a, b) => { const v = guia.fila(est(e)), q = n => v.find(u => u.nombre === n).lados.map(l => l.parada), de = l => l.map(s => puntos.has(s) && { s, c: puntos.get(s) }).find(Boolean), x = de(q(a)), y = de(q(b)); return guia.cambiar({ p: x.c[0], j: x.c[1], baja: x.s }, { p: y.c[0], i: y.c[1], sube: y.s }); };
for (const e of ['Ricaurte', 'Avenida Jiménez']) assert.equal(largo(e, '3', '4'), null, `${e}: el pasillo entre las dos plataformas va escrito a mano`);
assert.equal(guia.fila(est('Portal Sur')).length, 0); assert.equal(guia.describir(est('Ricaurte')), '');

// 5. El vagón por GPS, con errores inventados: habla poco y no se equivoca.
let z = 7; const azar = () => (z = (z * 1103515245 + 12345) % 2147483648) / 2147483648, campana = () => Math.sqrt(-2 * Math.log(Math.max(azar(), 1e-9))) * Math.cos(2 * Math.PI * azar());
for (const [r, minimo] of [[8, .99], [16, .98], [30, .95]]) {
  let habla = 0, ok = 0, t = 0; base.estaciones.forEach((e, i) => { const v = guia.fila(i); if (v.length < 2) return; for (let k = 0; k < 40; k++) { const u = v[Math.floor(azar() * v.length)], w = v[v.length - 1], m = Math.hypot((w.lon - v[0].lon) * KX, (w.lat - v[0].lat) * KY), a = (azar() - .5) * 40 / m; t++;
    const g = guia.porGps(i, u.lat + (w.lat - v[0].lat) * a + campana() * r / 1.51 / KY, u.lon + (w.lon - v[0].lon) * a + campana() * r / 1.51 / KX, r); if (g) { habla++; if (g.vagon === u.nombre) ok++; } } });
  console.log(`GPS con ${r} m de error: contesta en ${Math.round(100 * habla / t)} % y acierta en ${(100 * ok / habla).toFixed(1)} %`); assert(ok / habla > minimo);
}
const T = guia.fila(est('Terreros')); assert.equal(guia.porGps(est('Terreros'), T[0].lat + .003, T[0].lon, 10), null); // en la calle, lejos de la estación
console.log('bien');
