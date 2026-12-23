// Rutas que TransMilenio publica con varios códigos: salen una sola vez y con el horario completo.
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/', base = JSON.parse(fs.readFileSync(W + 'rutas.json')), datos = JSON.parse(fs.readFileSync(W + 'viajes.json')), app = fs.readFileSync(W + 'app.js', 'utf8');
const partesDe = new Function(app.slice(app.indexOf('const PORTALES'), app.indexOf('const nombre =')) + ';return partesDe')();
const g = require(W + 'grupos.js')(base.rutas, partesDe), R = base.rutas, clase = r => r[3] === 6 ? 1 : r[3], filas = [...new Set(g.map(x => x[0]))];
g.forEach((x, i) => { assert(x.includes(i)); assert.deepEqual(g[x[0]], x); for (const j of x) { assert.equal(clase(R[j]), clase(R[i])); assert.deepEqual([...R[j][6]].sort(), [...R[i][6]].sort()); } });
const de = c => filas.filter(i => R[i][1] === c); for (const c of ['S42', 'E42', 'S43', 'S46']) assert.equal(de(c).length, R.some(r => r[1] === c) ? 1 : 0, c);
const C25 = filas.filter(i => R[i][6].includes('C25')); assert.deepEqual(C25.map(i => clase(R[i])).sort(), [1, 3]); // la troncal y la del SITP son distintas
for (const c of ['1', '3']) { const v = filas.filter(i => R[i][1] === c && clase(R[i]) === 1); if (v.length) assert.equal(v.length, 2, `${c}: ida y vuelta`); }
const junto = require(W + 'viajes.js')(base, datos, i => g[i]), solo = require(W + 'viajes.js')(base, datos), f = '2026-12-23';
for (const i of filas) { const h = junto.horario(i), v = g[i].map(j => solo.horario(j)); for (const d of [0, 1, 2]) { const x = v.map(y => y[d]).filter(Boolean); assert.equal(!!h[d], x.length > 0); if (h[d]) { assert.equal(h[d].primero, Math.min(...x.map(y => y.primero))); assert.equal(h[d].ultimo, Math.max(...x.map(y => y.ultimo))); } } }
// En la estación queda una fila por ruta y parada, y ningún bus se pierde
let antes = 0, luego = 0;
base.estaciones.forEach((_, e) => { const ps = junto.estacion(e); if (!ps.length) return; const a = solo.servicios(ps, f, 9 * 360), b = junto.servicios(ps, f, 9 * 360); antes += a.length; luego += b.length; assert.equal(new Set(b.map(x => [g[x.ruta][0], x.letrero, x.parada].join())).size, b.length); assert.equal(b.reduce((s, x) => s + x.en.length, 0), a.reduce((s, x) => s + x.en.length, 0)); });
const s43 = de('S43')[0], v = g[s43].map(i => R[i][0]); console.log(`${R.length} códigos, ${filas.length} rutas; filas en estaciones ${antes} → ${luego}; S43: ${v.join(', ')}`, junto.horario(s43)[0]);
// Las que funcionan por franjas no se muestran como si salieran todo el día, y se sabe cuándo vuelven
const s46 = de('S46')[0], h46 = junto.horario(s46), min = h => h * 360;
assert.deepEqual(h46[0].franjas.map(x => [x.primero, x.ultimo]), [[min(5), min(9)], [min(15), min(20)]]); assert.equal(h46[2], null);
const ya = (fecha, h) => junto.ahora(s46, fecha, min(h)); // 2026-12-23 es miércoles; el 25, viernes, es festivo; el 26, sábado; el 27, domingo
assert.deepEqual(ya('2026-12-23', 6), { pasa: true, hasta: min(9), vuelve: { dias: 0, u: min(15) } }); assert.deepEqual(ya('2026-12-23', 12), { pasa: false, hasta: null, vuelve: { dias: 0, u: min(15) } });
assert.deepEqual(ya('2026-12-23', 23).vuelve, { dias: 1, u: min(5) }); assert.deepEqual(ya('2026-12-24', 23).vuelve, { dias: 2, u: min(5) }); assert.deepEqual(ya('2026-12-27', 12), { pasa: false, hasta: null, vuelve: { dias: 1, u: min(5) } });
for (const i of filas) for (const h of junto.horario(i)) if (h) h.franjas.forEach((x, k, v) => { assert(x.primero <= x.ultimo); if (k) assert(x.primero - v[k - 1].ultimo > 720); });
console.log('franjas bien');
