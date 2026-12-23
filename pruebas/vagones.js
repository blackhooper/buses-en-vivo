// Compara la letra de cada parada con el vagón que publicaron TransMilenio y la prensa (A = vagón 1, B = vagón 2...). Uso: node pruebas/vagones.js
// Fuentes: boletines de transmilenio.gov.co (Calle 53, San Diego y San Victorino, Calle 100, Pepe Sierra y Prado) e Infobae y Semana, que los citan.
const assert = require('assert'), base = JSON.parse(require('fs').readFileSync(__dirname + '/../web/rutas.json')), vagon = require('../web/vagones.js')(base, JSON.parse(require('fs').readFileSync(__dirname + '/../web/accesos.json')));
const CASOS = {
  'Calle 53 - Universidad': { 1: 'H15 H20 H27 A60 A61 B23', 2: '8 B18 B27 F60 Z61 L18', 3: '8 J24 K23 C15 D20 D24' }, 'Avenida Jiménez': { 1: 'C15 J76 K54 H15 H27 L18', 2: '3 5 8 H54 H75 H76', 3: 'B18 B27 B75 3 5 8' },
  Universidades: { 1: 'C73 B74 J24 J73 J74', 2: 'D24 H76 J76' }, 'Calle 72': { 1: 'B18 B23 B75 6 K23 8' }, 'Zona Industrial': { 1: '5 Z61 A61' }, 'San Facon': { 2: 'M51' }, 'CDS Carrera 32': { 2: 'E32' },
  'Pepe Sierra': { 1: 'B28 D55', 2: '8 F28' }, Prado: { 1: 'B55 B74', 3: 'B28 F28' }, 'Calle 100': { 1: 'B12 B46 G12 G46', 2: 'B10 B75 8 H27 H75', 3: '8 B27 B26 D10 F26' },
  'San Diego': { 1: '2 M51 M82 L82', 2: 'M47 M83 M86 F51 H83 G47' }, 'San Victorino': { 1: 'M82 G47', 2: '2 L82', 3: 'M47 M83 H83' }
};
let bien = 0; const distintos = [];
for (const [e, v] of Object.entries(CASOS)) for (const n in v) for (const c of v[n].split(' ')) {
  const letras = new Set(base.rutas.filter(r => [1, 6].includes(r[3]) && r[6].includes(c)).flatMap(r => r[5]).filter(i => base.paradas[i][4] >= 0 && base.estaciones[base.paradas[i][4]][0].startsWith(e)).map(i => (vagon(i) || {}).numero).filter(Boolean));
  if (letras.size) letras.has(n) ? bien++ : distintos.push(`${e} ${c}: vagón ${n}, datos ${[...letras]}`);
}
const est = new Map(); base.paradas.forEach((p, i) => { const m = vagon(i); if (m) est.set(p[4], m.numero); });
console.log('coinciden', bien, 'distintos', distintos, '| estaciones con vagón', [...est.values()].filter(Boolean).length, 'de', est.size); // las rutas cambian de vagón de vez en cuando
assert(bien >= 60 && distintos.length <= 3);
for (const e of ['Calle 187', 'Terminal', 'Calle 142']) base.paradas.forEach((p, i) => { if (p[4] >= 0 && base.estaciones[p[4]][0] === e && vagon(i)) assert.equal(vagon(i).numero, ''); });

// Terreros, según lo que Juan vio en la estación (2026-12-22), y el sentido de cada lado.
const P = JSON.parse(require('fs').readFileSync(__dirname + '/../web/viajes.json')).patrones, de = n => vagon.deEstacion(base.estaciones.findIndex(e => e[0].startsWith(n)), P);
const rutas = i => new Set(P.filter(p => p[1].includes(i)).map(p => base.rutas[p[0]][1])), tiene = (v, r) => v.lados.some(l => rutas(l.parada).has(r));
const [A, B, C] = de('Terreros'); for (const [v, l] of [[A, 'K43 L41'], [B, 'E48 G45'], [C, 'B46 E42']]) for (const r of l.split(' ')) assert(tiene(v, r) || r === 'G45' && tiene(v, 'S45'), r);
for (const e of ['Terreros', 'Calle 53', 'Ricaurte', 'Portal Sur', 'Universidades']) console.log(e, de(e).map(v => `${v.nombre}${v.extremo && ' ' + v.extremo}: ${v.lados.map(l => `[${l.hacia}] ${[...rutas(l.parada)].join(' ')}`).join(' / ')}`));
// Entradas: Terreros la confirmó Juan; Av. 39 y Calle 72 tienen acceso norte y sur en los boletines.
assert.deepEqual(de('Terreros').map(v => v.guia), ['desde la entrada, hacia el occidente', 'desde la entrada, hacia el oriente, el primero', 'desde la entrada, hacia el oriente, el del fondo']);
for (const e of ['Av. 39', 'Calle 72']) assert.deepEqual(de(e).entradas, [0, 3]);
for (const e of ['Perdomo', 'Prado', 'Virrey', 'Calle 53', 'San Mateo', 'Ricaurte', 'Suba TV 91']) console.log(e, de(e).map(v => `${v.nombre}: ${v.guia}`));
let sin = 0, con = 0; base.estaciones.forEach((e, i) => vagon.deEstacion(i, P).forEach(v => v.nombre.length === 1 && v.lados.length > 1 && (v.lados.every(l => l.hacia) ? con++ : sin++))); console.log('vagones con los dos sentidos claros', con, 'sin', sin);
console.log('bien');
