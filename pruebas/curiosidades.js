// Las curiosidades de la notificación caben, no se repiten y salen primero las del viaje. Uso: node pruebas/curiosidades.js
const assert = require('assert'), C = require('../web/curiosidades.js'), T = C.LISTA.map(c => c.t);
assert.equal(new Set(T).size, T.length); for (const t of T) assert(t.length >= 40 && t.length <= 150 && t.endsWith('.'), `${t.length}: ${t}`);
const v = C.para(['Terreros', 'Ricaurte', 'Calle 100']); assert(v.slice(0, 3).filter(t => /Ricaurte/.test(t)).length === 2 && v.slice(0, 3).some(t => /35 tótems/.test(t)), v.slice(0, 3).join(' | '));
assert(!C.para(['Terreros']).some(t => /^En (Banderas|Ricaurte)/.test(t)), 'la de una estación solo sale si el viaje pasa por ahí'); assert(C.para([]).length >= 14);
assert(C.para(['Portal 80']).slice(0, 1)[0].startsWith('TransMilenio arrancó')); console.log(T.length, 'curiosidades. bien');
