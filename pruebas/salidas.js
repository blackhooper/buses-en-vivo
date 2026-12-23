// Avisarme antes de salir y datos del widget: planes, alternas que evitan una estación cerrada y horas que sí conectan.
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/', base = JSON.parse(fs.readFileSync(W + 'rutas.json')), app = fs.readFileSync(W + 'app.js', 'utf8');
const partesDe = new Function(app.slice(app.indexOf('const PORTALES'), app.indexOf('const nombre =')) + ';return partesDe')(), g = require(W + 'grupos.js')(base.rutas, partesDe), plan = require(W + 'viajes.js')(base, JSON.parse(fs.readFileSync(W + 'viajes.json')), i => g[i]);
const deco = new Function(app.slice(app.indexOf('function decodificar'), app.indexOf('const ubicado')) + ';return decodificar')(), vivo = new Function(fs.readFileSync(W + 'llegadas.js', 'utf8') + ';return crearLlegadas')()(base, plan, deco);
const S = require(W + 'salidas.js')(base, plan, b => { const r = base.rutas[plan.P[b.p][0]]; return { letrero: r[6].join('/'), color: '#000000', tinta: '#ffffff', ids: g[plan.P[b.p][0]].map(i => base.rutas[i][0]) }; });
const est = n => { const i = base.estaciones.findIndex(e => e[0].startsWith(n)), e = base.estaciones[i]; return { nombre: e[0], lat: e[1], lon: e[2], estacion: i }; };
const F = ['2026-12-23', '2026-12-26', '2026-12-27'], casa = { lat: 4.5895, lon: -74.2018 }, trabajo = { lat: 4.6576, lon: -74.0606 };
for (const [a, b, h] of [[est('Modelia'), est('Universidades'), 840], [casa, trabajo, 390]]) {
  const t = Date.now(), v = S.planes(a, b, F[0], h, {}), ms = Date.now() - t; assert(v.length >= 3); console.log(v.map(p => `${p.l} ${p.m} min`).join(' | '), ms + ' ms');
  for (const p of v) { assert.equal(p.r.length, p.rl.length); assert(Object.keys(p.e).every(k => p.p.includes(k))); assert(p.m > 0); }
  const donde = Object.keys(v[0].e); assert(v.slice(1).some(p => !p.p.some(x => donde.slice(0, 1).includes(x))), 'hay una forma que no usa la primera estación');
  const w = S.llegadas(a, b, F, {}, vivo.muestras); assert(w.length); const n = JSON.stringify(w).length; console.log(w.map(o => `${o.l} ${o.sale.map(x => x.length)} ${o.v.length}`).join(' | '), n + ' letras'); assert(n < 90000);
  for (const o of w) { assert(o.sale.every(d => d.every((x, i) => x >= 0 && x < 1440 && (!i || x > d[i - 1])))); assert(o.v.some(x => x[2] === 0 || x[2] > 0 && x[2] < 200)); assert(o.v.filter(x => x[2] >= 0).every((x, i, t) => !i || x[2] <= t[i - 1][2])); }
}
console.log('salidas bien');
