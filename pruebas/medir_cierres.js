// Lo que se saca del reporte de la Alcaldía, con textos inventados. Uso: node pruebas/medir_cierres.js
const assert = require('assert'), { cortes, evento } = require('../herramientas/medir_cierres.js');
const lee = (titulo, texto) => cortes(`<h1 class="v2024-article__title">x</h1><h2>${titulo}</h2><p>Corte: 7:47 p. m.</p><p>${texto}</p>`)[0];
let c = lee('Av. Boyacá con diagonal 68 sur', 'Hay un choque en la avenida Boyacá.'); assert.deepEqual(c.estaciones, []); assert.deepEqual(c.temas, ['siniestro']); assert.equal(c.hora, '19:47'); assert(c.lugares.length);
c = lee('Av. Caracas', 'Cerradas las estaciones Calle 72, Ricaurte y Av. Jiménez. Hay desvíos por la av. Boyacá.'); assert(['Calle 72', 'Ricaurte'].every(n => c.estaciones.includes(n)), c.estaciones.join()); assert(c.estaciones.some(n => /Jim/.test(n))); assert(!c.estaciones.includes('Boyacá')); assert.equal(c.temas, 'sin definir');
assert(lee('Suba', 'Bloqueo en la estación Boyacá').estaciones.includes('Boyacá')); assert(lee('Usme', 'Manifestación cerca del Portal Usme').estaciones.includes('Portal Usme'));
assert.equal(evento('19:47', '2026-12-23T11:03:18'), 'nuevo, hora dudosa'); assert.equal(evento('10:50', '2026-12-23T11:03:18'), 'nuevo'); console.log('bien');
