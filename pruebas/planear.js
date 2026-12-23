// node pruebas/planear.js : imprime viajes conocidos.
const fs = require('fs'), W = __dirname + '/../web/', base = JSON.parse(fs.readFileSync(W + 'rutas.json')), v = JSON.parse(fs.readFileSync(W + 'viajes.json'));
let t = performance.now(); const pl = require(W + 'viajes.js')(base, v); console.log('carga', Math.round(performance.now() - t), 'ms');
const est = n => { const i = base.estaciones.findIndex(e => e[0].toLowerCase().includes(n.toLowerCase())); if (i < 0) throw Error(n); const e = base.estaciones[i]; return { lat: e[1], lon: e[2], estacion: i, n: e[0] }; };
const pt = (lat, lon, n) => ({ lat, lon, n }), h = x => { x = ((x % 8640) + 8640) % 8640; return `${Math.floor(x / 360)}:${String(Math.floor(x % 360 / 6)).padStart(2, '0')}`; };
const casos = [[est('Portal Norte'), est('Portal Suba'), '2026-12-23', 480], [est('Portal El Dorado'), est('Universidades'), '2026-12-23', 480], [est('Portal Suba'), est('Portal Sur'), '2026-12-23', 1050], [est('Portal Usme'), est('Portal Norte'), '2026-12-25', 600],
  [pt(4.7016, -74.1469, 'Aeropuerto El Dorado'), pt(4.5981, -74.0758, 'Plaza de Bolívar'), '2026-12-23', 600], [pt(4.7110, -74.1120, 'Engativá (Quirigua)'), pt(4.6951, -74.0310, 'Unicentro'), '2026-12-23', 420], [pt(4.5503,-74.1590,'Mirador del Paraíso (cable)'), est('Portal Tunal'), '2026-12-23', 480], [pt(4.6382, -74.0840, 'U. Nacional'), pt(4.6486, -74.0628, 'Chapinero'), '2026-12-23', 0 + 90]];
if (require.main === module) for (const [a, b, f, m] of casos) {
  t = performance.now(); const r = pl.planear(a, b, f, m); console.log(`\n== ${a.n} → ${b.n} ${f} ${h(m * 6)}  [${Math.round(performance.now() - t)} ms] a pie ${r.pie / 6 | 0}`);
  for (const o of r.opciones) console.log(` ${h(o.sale)}–${h(o.llega)} ${Math.round((o.llega - o.sale) / 6)} min, pie ${Math.round(o.pieTotal / 6)}: ` + o.buses.map(x => { const q = base.rutas[pl.P[x.p][0]]; return `${q[1]} ${q[2]} [${base.paradas[x.sube][0]} ${h(x.sale)} → ${base.paradas[x.baja][0]} ${h(x.llega)}]`; }).join(' + '));
}
module.exports = { pl, base, est, pt };
