// Comprueba el orden de las opciones con buses en vivo. Los buses son inventados: el horario con atrasos al azar. Uso: node pruebas/espera.js
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/', base = JSON.parse(fs.readFileSync(W + 'rutas.json')), plan = require('../web/viajes.js')(base, JSON.parse(fs.readFileSync(W + 'viajes.json')));
const dec = s => { const o = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); o.push([a / 1e5, b / 1e5]); } return o; };
const crear = () => { const vivo = require('../web/llegadas.js')(base, plan, dec); return { vivo, ...require('../web/espera.js')(base, plan, vivo) }; };
let semilla = 7; const azar = () => (semilla = semilla * 16807 % 2147483647) / 2147483647;
const est = n => { const i = base.estaciones.findIndex(e => e[0].startsWith(n)); assert(i >= 0, n); return { nombre: n, lat: base.estaciones[i][1], lon: base.estaciones[i][2], estacion: i }; };
const fecha = '2026-12-23', HORA = 1.79e9, ruta = o => o.buses.map(b => base.rutas[plan.P[b.p][0]][1]).join('+');

// 1. El caso de la opción más corta cuyo bus viene lejos.
{
  const d = est('Portal Norte'), h = est('Calle 100'), t = 3000, op = plan.planear(d, h, fecha, t / 6, { candidatas: 10 }).opciones.filter(o => o.buses.length === 1), [A, B] = [op[0], op.find(o => ruta(o) !== ruta(op[0]))];
  assert(A && B, 'hacen falta dos rutas directas');
  // Los tiempos se fijan aquí para que la prueba dependa solo de la regla y no de la geografía.
  const falso = m => ({ ubicar: () => 1, hacia: (p, i, buses) => buses.map(bus => ({ bus, u: m[bus.ruta] * 6 })) }), id = o => base.rutas[plan.P[o.buses[0].p][0]][0];
  const con = (a, b) => require('../web/espera.js')(base, plan, falso({ [id(A)]: a, [id(B)]: b })).ordenar([A, B], { buses: [{ id: 1, ruta: id(A) }, { id: 2, ruta: id(B) }], fecha, t, ahora: HORA, prefiere: 'rapido', desdeEstacion: true });
  const dura = o => o.buses[0].llega - o.buses[0].sale; console.log('A', ruta(A), dura(A) / 6, 'min; B', ruta(B), dura(B) / 6, 'min');
  assert.equal(ruta(con(3, 14)[0]), ruta(A)); assert.equal(ruta(con(14, 3)[0]), ruta(B), 'gana la que tiene el bus cerca');
  const tarde = con(1, 6).find(o => ruta(o) === ruta(A)); assert(!(tarde.buses[0].vivo && tarde.buses[0].falta === 6), 'un bus que llega antes de que alcances el vagón no se cuenta');
}
// 2. Sin buses en vivo, las horas salen del horario y nada se marca en vivo.
{ const { ordenar } = crear(), r = plan.planear(est('Portal Norte'), est('Ricaurte'), fecha, 500, { candidatas: 10 }), v = ordenar(r.opciones, { buses: [], fecha, t: 3000, ahora: HORA, prefiere: 'rapido', desdeEstacion: true }); assert(v.length && v.every(o => !o.enVivo && o.buses.every(b => b.falta === undefined))); for (const o of v) o.buses.forEach((b, k) => k && assert(b.sale >= o.buses[k - 1].llega + o.aPie[k], 'no alcanza el transbordo')); }

// 3. Mundo inventado: cada bus va de 4 min antes a 10 min después de su horario. ¿Con cuál orden se llega antes?
const todas = new Set(base.rutas.flatMap((r, i) => r[3] === 7 ? [] : [i])), pares = [['Portal Norte', 'Ricaurte'], ['Portal Américas', 'Calle 72'], ['Portal Suba', 'Universidad Nacional'], ['Portal 80', 'Calle 100'], ['Portal Usme', 'Flores'], ['Portal Sur', 'Calle 85'], ['Portal Tunal', 'Calle 57'], ['Modelia', 'Calle 100'], ['Banderas', 'Virrey'], ['Alcalá', 'Universidades'], ['Calle 100', 'Ricaurte'], ['Banderas', 'Calle 72'], ['Ricaurte', 'Calle 100'], ['Flores', 'Portal Norte'], ['Calle 57', 'Portal Suba'], ['Alcalá', 'Flores'], ['Calle 72', 'Portal Sur'], ['Virrey', 'Portal Usme']];
let n = 0, conHorario = 0, conVivo = 0, cambia = 0, peor = 0, error = [];
for (const t of [2700, 3400, 4500, 5400, 6480]) {
  const calle = plan.enLaCalle(todas, fecha, t - 60, 900).map((x, k) => ({ ...x, k, atraso: Math.round(-24 + azar() * 84) })), { vivo, ordenar } = crear(); let buses;
  for (const antes of [12, 6, 0]) { buses = []; for (const x of calle) { const s = vivo.segunHorario(x, t - antes - x.atraso); if (s === null) continue; const [lat, lon] = vivo.punto(x.ruta, s); buses.push({ id: 'v' + x.k, ruta: base.rutas[x.ruta][0], lat, lon, hora: HORA - antes * 10 }); } vivo.anotar({ buses }); }
  const porRuta = new Map(); for (const x of calle) { if (!porRuta.has(x.ruta)) porRuta.set(x.ruta, []); porRuta.get(x.ruta).push(x); }
  const deVerdad = o => { let en = t; o.buses.forEach((b, k) => { const listo = en + o.aPie[k] + (k ? 6 : 12); let m = Infinity, l; for (const [p, i, j] of plan.variantes(plan.P[b.p][0], b.sube, b.baja)) for (const x of porRuta.get(plan.P[b.p][0]) || []) { if (x.p !== p) continue; const pasa = x.sale + x.atraso + x.perfil[i] * x.escala; if (pasa >= listo && pasa < m) { m = pasa; l = x.sale + x.atraso + x.perfil[j] * x.escala; } } en = l === undefined ? Infinity : l; }); return en + o.aPie[o.buses.length] - t; };
  for (const [a, b] of pares) {
    const r = plan.planear(est(a), est(b), fecha, t / 6, { candidatas: 10 }), v = ordenar(r.opciones, { buses, fecha, t, ahora: HORA, prefiere: 'rapido', desdeEstacion: true }); if (!v.length) continue;
    const costo = o => deVerdad(o) + 36 * (o.buses.length - 1) + o.pieTotal / 2, x = costo(r.opciones[0]), y = costo(v[0]); if (!isFinite(x + y)) continue;
    n++; conHorario += x; conVivo += y; cambia += ruta(r.opciones[0]) !== ruta(v[0]); peor += y > x + 6; error.push(Math.abs(v[0].costo - y) / 6);
  }
}
error.sort((a, b) => a - b); console.log(`${n} viajes con atrasos inventados: promedio (con 6 min de castigo por transbordo) ${(conHorario / n / 6).toFixed(1)} min con el orden del horario y ${(conVivo / n / 6).toFixed(1)} con los buses en vivo; cambió la primera en ${cambia} y salió peor en ${peor}; error al calcular la llegada: ${error[error.length >> 1].toFixed(1)} min`);
assert(conVivo <= conHorario); console.log('bien');
