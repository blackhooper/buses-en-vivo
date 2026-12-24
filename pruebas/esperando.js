// Comprueba lo que se dice al esperar un bus del viaje: cuánto falta para el suyo y qué otro de la misma estación llega antes sin alargar el viaje. Buses inventados: el horario con atrasos al azar. Uso: node pruebas/esperando.js
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/', base = JSON.parse(fs.readFileSync(W + 'rutas.json')), plan = require('../web/viajes.js')(base, JSON.parse(fs.readFileSync(W + 'viajes.json')));
const dec = s => { const o = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); o.push([a / 1e5, b / 1e5]); } return o; };
let semilla = 11; const azar = () => (semilla = semilla * 16807 % 2147483647) / 2147483647;
const est = n => { const i = base.estaciones.findIndex(e => e[0].startsWith(n)); assert(i >= 0, n); return { nombre: n, lat: base.estaciones[i][1], lon: base.estaciones[i][2], estacion: i }; };
const fecha = '2026-12-23', HORA = 1.79e9, L = b => plan.letrero(b.p, b.i), S = base.paradas, misma = (a, b) => a === b || S[a][4] >= 0 && S[a][4] === S[b][4];
const todas = new Set(base.rutas.flatMap((r, i) => r[3] === 7 ? [] : [i])), nombres = ['Portal Norte', 'Ricaurte', 'Portal Américas', 'Calle 72', 'Portal Suba', 'Portal 80', 'Calle 100', 'Portal Usme', 'Portal Sur', 'Portal Tunal', 'Terreros', 'Avenida Chile', 'Comuneros', 'Calle 45'].filter(n => base.estaciones.some(e => e[0].startsWith(n)));
let casos = 0, conOtro = 0, pierde = 0, ahorra = 0, menos = 0, ms = 0;
for (const t of [2700, 3400, 4500, 6480]) {
  const calle = plan.enLaCalle(todas, fecha, t - 60, 900).map((x, k) => ({ ...x, k, atraso: Math.round(-24 + azar() * 84) })), vivo = require('../web/llegadas.js')(base, plan, dec), E = require('../web/espera.js')(base, plan, vivo); let buses;
  for (const antes of [12, 6, 0]) { buses = []; for (const x of calle) { const s = vivo.segunHorario(x, t - antes - x.atraso); if (s === null) continue; const [lat, lon] = vivo.punto(x.ruta, s); buses.push({ id: 'v' + x.k, ruta: base.rutas[x.ruta][0], lat, lon, hora: HORA - antes * 10 }); } vivo.anotar({ buses }); }
  for (const a of nombres) for (const z of nombres) {
    if (a === z) continue; const o = plan.planear(est(a), est(z), fecha, t / 6, { ligera: true }).opciones[0]; if (!o) continue;
    for (let k = 0; k < o.buses.length; k++) {
      const i0 = Date.now(), r = E.esperando(o, k, { buses, fecha, t, ahora: HORA }); ms += Date.now() - i0; casos++; const b = o.buses[k];
      if (r.mio) { assert.equal(L(r.mio.buses[k]), L(b)); assert(r.mio.buses[k].sale >= t); assert.equal(r.mio.buses.length, o.buses.length); }
      assert(r.otros.length <= 2); if (r.otros.length) conOtro++;
      for (const x of r.otros) {
        const c = x.buses[k]; assert(c.vivo && c.falta >= 0, 'solo se ofrece un bus que se ve venir'); assert.notEqual(L(c), L(b)); assert(misma(c.sube, b.sube), 'desde la misma estación');
        assert.equal(x.aPie.length, x.buses.length + 1); assert(x.aPie.every(u => u >= 0)); assert.deepEqual(x.buses.slice(0, k), o.buses.slice(0, k)); assert(x.buses.length <= o.buses.length, 'sin más transbordos');
        x.buses.forEach((y, n) => { assert.equal(plan.P[y.p][1][y.i], y.sube); assert.equal(plan.P[y.p][1][y.j], y.baja); assert(y.j > y.i && y.llega > y.sale); if (n > k) { assert(y.sale >= x.buses[n - 1].llega + x.aPie[n], 'alcanza a cambiar'); } });
        const f = o.buses[o.buses.length - 1].baja; assert(misma(x.buses[x.buses.length - 1].baja, f), 'llega a donde iba');
        if (c.sube !== b.sube) assert(c.falta >= plan.pie(b.sube, c.sube), 'alcanza a cambiar de vagón');
        if (r.mio) { assert(c.sale <= r.mio.buses[k].sale - 12); const d = x.llega - r.mio.llega; assert(d <= 30, 'no alarga más de 5 minutos'); d < 0 ? (ahorra += -d, menos++) : pierde++; }
      }
    }
  }
}
assert(conOtro > casos / 20); console.log(`${casos} esperas: en ${conOtro} había otro bus que servía y llegaba antes. De los ofrecidos, ${menos} llegan antes al destino (${(ahorra / menos / 6).toFixed(1)} min en promedio) y ${pierde} igual o hasta 5 min después. ${(ms / casos).toFixed(1)} ms cada una`);
// Sin buses en vivo no se ofrece nada y lo suyo sale del horario
{ const vivo = require('../web/llegadas.js')(base, plan, dec), E = require('../web/espera.js')(base, plan, vivo), o = plan.planear(est('Portal Norte'), est('Ricaurte'), fecha, 500, { ligera: true }).opciones[0], r = E.esperando(o, 0, { buses: [], fecha, t: 3000, ahora: HORA }); assert(r.mio && !r.mio.buses[0].vivo && r.mio.buses[0].falta === undefined); assert.deepEqual(r.otros, []); }
console.log('bien');
