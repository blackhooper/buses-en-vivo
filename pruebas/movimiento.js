// Comprueba los buses simulados y el avance estimado. Uso: node pruebas/movimiento.js
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/', base = JSON.parse(fs.readFileSync(W + 'rutas.json')), plan = require('../web/viajes.js')(base, JSON.parse(fs.readFileSync(W + 'viajes.json')));
const dec = s => { const o = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); o.push([a / 1e5, b / 1e5]); } return o; };
const vivo = require('../web/llegadas.js')(base, plan, dec), metros = (a, b) => Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 110950);
const todas = new Set(base.rutas.flatMap((r, i) => r[3] === 7 ? [] : [i])), fecha = '2026-12-23', t = 3000; // miércoles, 8:20 a. m.
const v = plan.enLaCalle(todas, fecha, t, 0); let saltos = 0, max = 0;
for (const x of v) for (let k = 0; k < 6; k++) { const a = vivo.segunHorario(x, t + k), b = vivo.segunHorario(x, t + k + 1); if (a === null || b === null) continue; assert(b >= a, 'un bus simulado se devolvió'); const d = b - a; max = Math.max(max, d); if (d > 250) saltos++; }
console.log(v.length, 'buses en la calle según el horario; pasos de más de 90 km/h:', saltos, '; máximo en 10 s:', Math.round(max), 'm');
// A la hora de una parada, el bus simulado está en esa parada.
let peor = 0; for (const x of v.slice(0, 2000)) { const i = x.perfil.length >> 1, s = vivo.segunHorario(x, x.sale + x.perfil[i] * x.escala), p = base.paradas[plan.P[x.p][1][i]]; if (x.perfil[i] > x.perfil[i - 1]) peor = Math.max(peor, metros(vivo.punto(x.ruta, s), [p[1], p[2]])); }
console.log('metros entre el bus simulado y la parada, peor caso:', Math.round(peor));
// Bus real: reportes cada 30 s tomados del horario. La estimación entre reportes debe acercarse más que quedarse quieto.
let quieto = [], mueve = []; const t0 = 1.79e9;
for (const [n, x] of v.filter((_, i) => i % 7 === 0).entries()) {
  const id = 'r' + n, ruta = base.rutas[x.ruta][0]; let b;
  for (let k = 0; k <= 12; k++) { const s = vivo.segunHorario(x, t + k); if (s === null) break; const [lat, lon] = vivo.punto(x.ruta, s); if (k % 6 === 0) { b = { id, ruta, lat, lon, hora: t0 + k * 10 }; vivo.anotar({ buses: [b] }); } else if (k > 6) { const e = vivo.estimar(b, fecha, t + k, t0 + k * 10); if (e !== null) { mueve.push(Math.abs(e - s)); quieto.push(metros([b.lat, b.lon], [lat, lon])); } } }
}
const med = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length); console.log('error medio en metros: quieto', med(quieto), '; estimando', med(mueve)); assert(med(mueve) < med(quieto)); console.log('bien');
