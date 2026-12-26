// Movimientos INVENTADOS. node pruebas/copito.js
const assert = require('assert'), C = require('../web/copito.js'), v = (fecha, valor, queda, tipo = 'Viaje') => ({ tipo, fecha: `2026-12-${fecha}`, valor, queda });
const A = [v('24T08:00', 0, 10000), v('24T07:00', 3550, 10000), v('23T18:00', 20000, 13550, 'Recarga'), v('23T08:00', 3550, -6450)];
let g = C.nuevo(); assert.equal(C.deQuien(g, '1'), 'propia', 'la primera tarjeta es la suya');
let r = C.sumar(g, '1', A); assert.deepEqual([r.gana, r.pasajes, r.transbordos], [25, 2, 1], 'las recargas no dan puntos'); g = r.estado;
assert.equal(C.sumar(g, '1', A).gana, 0, 'leerla otra vez no suma'); assert(!JSON.stringify(g).includes('2026'), 'no guarda cuándo viajó');
r = C.sumar(g, '1', [v('25T07:00', 3550, 6450), ...A.slice(0, 3)]); assert.equal(r.gana, 10, 'solo lo nuevo'); g = r.estado; assert.equal(g.puntos, 35);
// Cientos de lecturas, de a un viaje: cada uno se cuenta una vez
{ const todos = Array.from({ length: 300 }, (_, i) => ({ tipo: 'Viaje', fecha: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}T07:00`, valor: i % 3 ? 3550 : 0, queda: i })); let x = C.nuevo(); for (let i = 1; i <= 300; i += 1 + i % 4) { const l = todos.slice(Math.max(0, i - 10), i).reverse(); x = C.sumar(x, '1', l).estado; x = C.sumar(x, '1', l).estado; } const n = 1 + Math.max(...todos.map((_, i) => i).filter(i => i < 300)); const hasta = (() => { let i = 1, u = 1; for (; i <= 300; i += 1 + i % 4) u = i; return u; })(); assert.equal(x.puntos, todos.slice(0, hasta).reduce((s, m) => s + (m.valor ? 10 : 5), 0)); assert(JSON.stringify(x).length < 600 && n === 300); }
assert.equal(C.deQuien(g, '2'), undefined, 'otra tarjeta: se pregunta'); g = C.anotar(g, '2', false); assert.equal(C.deQuien(g, '2'), 'ajena'); g = C.anotar(g, '3', true); assert.equal(C.sumar(g, '3', [v('25T09:00', 3550, 1)]).gana, 10);
g = C.olvidar(g, '2026-12-25T12:00'); assert.equal(g.puntos, 35, 'borrar las tarjetas no quita puntos'); assert.equal(C.sumar(g, '1', [v('25T07:00', 3550, 6450), ...A]).gana, 0, 'ni deja contarlo todo otra vez'); assert.equal(C.sumar(g, '1', [v('25T13:00', 3550, 2900)]).gana, 10);
assert.deepEqual([0, 49, 50, 299, 300, 1000, 3999, 4000, 1e6].map(C.etapa), [0, 0, 1, 1, 2, 3, 3, 4, 4]); console.log('bien');
