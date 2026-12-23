// Respuestas INVENTADAS con el formato de la tarjeta, para probar la lectura. node pruebas/tullave.js
const assert = require('assert'), T = require('../web/tullave.js'), h = b => b.map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase() + '9000';
const reg = (tipo, queda, valor, f) => { const b = Array(46).fill(0); b[0] = tipo; b.splice(3, 3, queda >> 16, queda >> 8 & 255, queda & 255); b.splice(11, 3, valor >> 16, valor >> 8 & 255, valor & 255); b.splice(26, 7, ...f); return h(b); };
const monedero = Array(66).fill(0), tarjeta = [...Array(8).fill(0x11), 0x10, 0x10, 0x00, 0x00, 0x12, 0x34, 0x56, 0x78, 0, 0];
const r = [h([0x6F]), h([0, 0, 0x37, 0x6E]), h(monedero), h(tarjeta), reg(1, 14190, 3550, [0x20, 0x26, 0x12, 0x22, 0x07, 0x42, 0x10]), reg(2, 17740, 10000, [0x20, 0x26, 0x12, 0x21, 0x18, 0x05, 0x00]), '6A83', ''];
let x = T.leer(r); assert.equal(x.saldo, 14190); assert.equal(x.numero, '1010000012345678'); assert.equal(T.grupos(x.numero), '1010 0000 1234 5678');
assert.deepEqual(x.movimientos.map(m => [m.tipo, m.fecha, m.valor, m.queda]), [['Viaje', '2026-12-22T07:42', 3550, 14190], ['Recarga', '2026-12-21T18:05', 10000, 17740]]);
monedero[0] = 1; monedero.splice(4, 4, 0, 0, 0x0B, 0xB8); assert.equal(T.leer([r[0], r[1], h(monedero)]).saldo, 11190); assert.equal(T.leer([r[0], r[1], h(monedero)]).numero, '');
assert.equal(T.leer(['6A82']).error, 'no-tullave'); assert.equal(T.leer([r[0], '6D00']).error, 'sin-saldo'); assert.equal(T.leer([r[0], 'FFFFFFFF9000']).error, 'saldo-raro'); assert.equal(T.leer([]).error, 'no-tullave');
assert(!T.leer([r[0], '6D00', '', r[3]]).codigo.includes('1010')); assert.equal(T.ORDENES.length, 14); console.log('lectura de la tarjeta, bien');
