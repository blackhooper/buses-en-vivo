// Arma viajes de verdad (rutas y horarios publicados) para pruebas/Acompanar.java. Uso: node viajes_simulados.js SALIDA.json
const fs = require('fs'), W = __dirname + '/../web/', base = JSON.parse(fs.readFileSync(W + 'rutas.json')), plan = require(W + 'viajes.js')(base, JSON.parse(fs.readFileSync(W + 'viajes.json'))), armar = require(W + 'acompanar.js');
const decodificar = s => { const o = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); o.push([a / 1e5, b / 1e5]); } return o; };
const fecha = '2026-12-23', cero = Date.parse(fecha + 'T00:00:00-05:00');
let x = 7; const azar = () => (x = x * 16807 % 2147483647) / 2147483647, sale = [], vistos = new Set();
const usables = base.paradas.map((p, i) => i).filter(i => plan.conServicio(i)), est = usables.filter(i => base.paradas[i][4] >= 0);
while (sale.length < 120) {
  const de = sale.length % 3 ? usables : est, punto = i => ({ lat: base.paradas[i][1], lon: base.paradas[i][2], parada: i, estacion: base.paradas[i][4] }), a = de[Math.floor(azar() * de.length)], b = de[Math.floor(azar() * de.length)];
  const o = plan.planear(punto(a), punto(b), fecha, 390 + Math.floor(azar() * 600), { servicio: ['todos', 'tm', 'sitp'][sale.length % 3] }).opciones[0]; if (!o || !o.buses.length) continue;
  const v = armar(o, { plan, base, decodificar, cero, fecha, lugar: i => ({ lugar: base.paradas[i][0] }), letrero: b => plan.letrero(b.p, b.i), destino: 'destino' });
  for (const t of v.tramos) { const k = Math.max(...t.paradas.slice(1).map((p, i) => t.puntos[p][2] - t.puntos[t.paradas[i]][2])); if (!(t.dura > 0) || t.puntos.some((p, i) => i && p[2] < t.puntos[i - 1][2])) throw Error('tiempos'); if (k > 420) vistos.add(t.bus); }
  sale.push(v);
}
fs.writeFileSync(process.argv[2], JSON.stringify(sale));
console.log(sale.length, 'viajes,', sale.reduce((s, v) => s + v.tramos.length, 0), 'buses. Con más de 7 min entre paradas:', [...vistos].join(' '), '. El más largo pesa', Math.round(Math.max(...sale.map(v => encodeURIComponent(JSON.stringify(v)).length)) / 1024), 'KB');
