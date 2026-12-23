// Movimientos INVENTADOS. node pruebas/transbordo.js
const assert = require('assert'), T = require('../web/transbordo.js'), A = h => Date.parse(`2026-12-23T${h}:00-05:00`);
const v = (h, valor = 3550) => ({ tipo: 'Viaje', fecha: `2026-12-23T${h}`, valor }), rec = h => ({ tipo: 'Recarga', fecha: `2026-12-23T${h}`, valor: 10000 }), b = (m, h) => T.buscar(m, A(h), 125, 2);
let x = b([v('14:00')], '15:27'); assert.equal(x.estado, 'hay'); assert.equal((x.vence - A('15:27')) / 6e4, 38); assert.equal(x.usados, 0);
assert.equal(b([v('14:00')], '16:04').estado, 'hay'); assert.equal(b([v('14:00')], '16:05').estado, 'vencido');
x = b([v('14:40', 0), v('14:00')], '15:00'); assert.equal(x.estado, 'hay'); assert.equal(x.usados, 1); assert.equal(x.vence, A('16:05'));
assert.equal(b([v('15:10', 0), v('14:40', 0), v('14:00')], '15:20').estado, 'usados');
assert.equal(b([v('14:40'), v('14:00')], '15:00').estado, 'dudoso'); assert.equal(b([v('14:40'), v('09:00')], '15:00').estado, 'hay');
assert.equal(b([rec('14:30'), v('14:00')], '15:00').estado, 'hay'); assert.equal(b([v('15:30')], '15:00').estado, 'hora'); assert.equal(b([v('15:01')], '15:00').estado, 'hay'); assert.equal(b([rec('14:30')], '15:00').estado, 'nada');
const g = (...u) => { const r = T.gratis(u); return (r.sitp ? 'S' : '') + (r.tm ? 'T' : ''); };
assert.equal(g('tm'), 'S'); assert.equal(g('sitp'), 'ST'); assert.equal(g('tm', 'sitp'), 'S'); assert.equal(g('sitp', 'sitp'), 'ST'); assert.equal(g('sitp', 'tm'), 'S');
assert(T.personalizada([v('14:00', 0)])); assert(!T.personalizada([v('14:00')])); console.log('transbordos, bien');
