// Compara los datos nuevos con los publicados y falla si parecen dañados o incompletos. Uso: node revisar_datos.js WEB_ACTUAL WEB_NUEVA
const fs = require('fs'), path = require('path'), [actual, nueva] = process.argv.slice(2).map(d => path.resolve(d)), leer = (d, n) => JSON.parse(fs.readFileSync(path.join(d, n)));
const fallas = [], exige = (bien, que) => { if (!bien) fallas.push(que); };
function medir(d) {
  const b = leer(d, 'rutas.json'), v = leer(d, 'viajes.json'), planeador = require(path.join(d, 'viajes.js'))(b, v), vagon = require(path.join(d, 'vagones.js'))(b);
  const salidas = [0, 1, 2].map(k => v.patrones.reduce((t, p) => t + (p[3][k] ? planeador.crecientes(p[3][k][0]).length : 0), 0));
  return { b, v, planeador, cuenta: { rutas: b.rutas.length, troncales: b.rutas.filter(r => r[3] === 1).length, sitp: b.rutas.filter(r => r[3] === 3).length, paradas: b.paradas.length, estaciones: b.estaciones.length, 'salidas hábil': salidas[0], 'salidas sábado': salidas[1], 'salidas domingo': salidas[2], 'puntos con vagón': b.paradas.filter((p, i) => (vagon(i) || {}).numero).length } };
}
const a = medir(actual), n = medir(nueva);
// El horario del propio día puede cambiar más que los otros (vacaciones, puentes), y en un festivo especial como el 25 de diciembre no salen muchas rutas. Al volver a lo normal, sube otra vez.
const propio = ['salidas hábil', 'salidas sábado', 'salidas domingo'][n.planeador.tipoDia(n.b.fecha)], festivo = n.planeador.esFestivo(n.b.fecha), holgados = [propio, ...(festivo ? ['rutas', 'sitp'] : [])];
for (const k in a.cuenta) { const x = n.cuenta[k] / a.cuenta[k]; console.log(k, a.cuenta[k], '→', n.cuenta[k]); exige(x > (holgados.includes(k) ? .75 : .9) && x < 1.35, `${k}: de ${a.cuenta[k]} a ${n.cuenta[k]}`); }
const fuera = d => d.b.paradas.filter(p => !(p[1] > 4.4 && p[1] < 4.9 && p[2] > -74.4 && p[2] < -73.9)).length; exige(fuera(n) <= fuera(a) + 5, `paradas fuera de Bogotá y Soacha: de ${fuera(a)} a ${fuera(n)}`);
exige(n.v.festivos.length >= 10, 'faltan los festivos');
// Viajes entre portales: tienen que existir y durar algo razonable en un día hábil próximo.
const est = q => { const i = n.b.estaciones.findIndex(e => e[0].startsWith(q)), e = n.b.estaciones[i]; return e && { lat: e[1], lon: e[2], estacion: i }; };
let dia = new Date(n.b.fecha + 'T00:00:00Z'); while (n.planeador.tipoDia(dia.toISOString().slice(0, 10))) dia = new Date(+dia + 864e5);
for (const [de, a] of [['Portal Norte', 'Portal Sur'], ['Portal Suba', 'Portal 20 de Julio'], ['Portal Américas', 'Portal Norte'], ['Portal Usme', 'Portal 80'], ['Portal Tunal', 'Portal El Dorado'], ['Terreros', 'Universidades']]) {
  const x = est(de), y = est(a), o = x && y ? n.planeador.planear(x, y, dia.toISOString().slice(0, 10), 480).opciones : [], m = o.length ? Math.min(...o.map(v => v.llega - v.sale)) / 6 : 0;
  console.log(de, 'a', a, Math.round(m), 'min'); exige(m > 15 && m < 150, `${de} a ${a}: ${o.length ? Math.round(m) + ' min' : 'sin viaje'}`);
}
if (fallas.length) { console.error('NO se publica:\n- ' + fallas.join('\n- ')); process.exit(1); }
console.log('Datos revisados');
