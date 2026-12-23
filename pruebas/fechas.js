// node pruebas/fechas.js : festivos y tipo de horario según la fecha del viaje.
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/', leer = f => JSON.parse(fs.readFileSync(W + f)), base = leer('rutas.json'), v = leer('viajes.json');
const pl = require(W + 'viajes.js')(base, v);
const y = Math.floor(v.festivos[0] / 10000), of = [...v.festivos].sort(), ca = [...new Set(pl.festivosDe(y))].sort();
console.log(y, 'solo oficial:', of.filter(x => !ca.includes(x)), 'solo calculado:', ca.filter(x => !of.includes(x)));
for (const [f, t] of [['2026-12-23', 0], ['2026-12-25', 2], ['2026-12-26', 1], ['2026-12-27', 2], ['2027-01-01', 2], ['2027-01-04', 0], ['2027-01-11', 2], ['2027-03-25', 2], ['2027-03-26', 2], ['2027-05-10', 2]]) assert.equal(pl.tipoDia(f), t, f);
// Cada bus elegido debe existir en el horario de ese tipo de día (o del día vecino, de madrugada).
const est = n => { const i = base.estaciones.findIndex(e => e[0].includes(n)), e = base.estaciones[i]; return { lat: e[1], lon: e[2], estacion: i }; };
for (const f of ['2026-12-23', '2026-12-25', '2026-12-26', '2027-01-01']) {
  const r = pl.planear(est('Portal Norte'), est('Portal Usme'), f, 600), t = pl.tipoDia(f); assert(r.opciones.length);
  for (const o of r.opciones) for (const b of o.buses) assert(pl.P[b.p][3][t], `${f} usa una ruta que ese día no opera`);
  console.log(f, 'tipo', t, r.opciones.map(o => o.buses.map(b => base.rutas[pl.P[b.p][0]][1]).join('+')).join('  '));
}
console.log('bien');
