// El tiquete contra viajes simulados en los que se sabe la hora de verdad. Uso: node tiquete.js
const fs = require('fs'), assert = require('assert'), os = require('os'), path = require('path'), W = __dirname + '/../web/', Q = require(W + 'tiquete.js');
const f = path.join(os.tmpdir(), 'viajes-tiquete.json'); require('child_process').execFileSync('node', [__dirname + '/viajes_simulados.js', f]); const viajes = JSON.parse(fs.readFileSync(f)); fs.unlinkSync(f);
const KX = Math.cos(4.65 * Math.PI / 180) * 111320, KY = 110574; let semilla = 11; const azar = () => (semilla = semilla * 16807 % 2147483647) / 2147483647, normal = () => Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());
const en = (p, t) => { let i = 1; while (i < p.length - 1 && p[i][2] < t) i++; const a = p[i - 1], b = p[i], L = b[2] - a[2], g = L <= 0 ? 1 : Math.max(0, Math.min(1, (t - a[2]) / L)); return [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g]; };
const lejos = (a, b) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX);
/** Un viaje: sale a pie desde 400 m, espera, viaja, cambia y camina 300 m al final. hay(s, abordo): si en ese segundo hay señal. */
function anda(v, { ruido = 12, cada = 12, hay = () => true } = {}) {
  const T = v.tramos, m = [], real = []; let t = T[0].sale - 20 * 60000, prox = t, pos = [T[0].puntos[0][0] + 400 / KY, T[0].puntos[0][1]]; const ini = t + 120000;
  const paso = (hasta, donde, bordo) => { const a = t; for (; t < hasta; t += 1000) { pos = donde((t - a) / 1000); if (t >= prox && hay(t - ini, bordo)) { m.push([t, pos[0] + normal() * ruido / KY, pos[1] + normal() * ruido / KX, ruido * 1.5]); prox = t + cada * 1000; } } };
  const camina = a => { const de = pos, s = lejos(de, a) / 1.3; paso(t + s * 1000, x => [de[0] + (a[0] - de[0]) * x / s, de[1] + (a[1] - de[1]) * x / s]); pos = a; };
  paso(ini, () => pos);
  for (const x of T) { camina(x.puntos[0]); const llega = t; paso(t + (60 + azar() * 900) * 1000, () => x.puntos[0]); const sale = t, vel = .9 + azar() * .6; paso(t + x.dura * vel * 1000, s => en(x.puntos, s / vel), true); pos = en(x.puntos, x.dura); real.push({ llega, sale, baja: t }); paso(t + 20000, () => pos); }
  const casa = [pos[0] + 300 / KY, pos[1]]; camina(casa); const fin = t; paso(t + 60000, () => casa); return { m, real, ini, fin, casa };
}
const q = (l, p) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * p)];
for (const [nombre, op, maximo, minimo] of [['buena señal', {}, 90, .97], ['señal regular', { ruido: 35, cada: 15 }, 150, .85], ['cada 30 s', { cada: 30 }, 120, .95]]) {
  const e = { sale: [], baja: [], llega: [], ini: [], fin: [] }; let n = 0, falta = 0;
  for (const v of viajes) { const a = anda(v, op), T = Q.tiempos(v.tramos, a.m, a.casa); if (process.env.VER) T.buses.forEach((b, k) => { for (const c of ['llega', 'sale', 'baja']) if (b[c] && !(b.ahi && c === 'llega') && Math.abs(b[c] - a.real[k][c]) > 150000) console.log(nombre, viajes.indexOf(v), k, v.tramos[k].bus, c, Math.round((b[c] - a.real[k][c]) / 1000), 'dura', Math.round(v.tramos[k].dura), 'espera', (a.real[k].sale - a.real[k].llega) / 1000, 'S-B', Math.round(lejos(v.tramos[k].puntos[0], v.tramos[k].puntos[v.tramos[k].paradas.slice(-1)[0]])), 'antes a S', k && Math.round(lejos(v.tramos[k].puntos[0], v.tramos[k-1].puntos[v.tramos[k-1].paradas.slice(-1)[0]]))); }); T.buses.forEach((b, k) => { const t = v.tramos[k]; if (lejos(t.puntos[0], t.puntos[t.paradas[t.paradas.length - 1]]) < 500) return; for (const c of ['sale', 'baja']) { n++; b[c] ? e[c].push(Math.abs(b[c] - a.real[k][c]) / 1000) : falta++; } if (b.llega && !b.ahi) e.llega.push(Math.abs(b.llega - a.real[k].llega) / 1000); }); if (T.ini) e.ini.push(Math.abs(T.ini - a.ini) / 1000); if (T.fin) e.fin.push(Math.abs(T.fin - a.fin) / 1000); }
  console.log(nombre.padEnd(14), 'medidas', (100 * (1 - falta / n)).toFixed(1) + ' %', Object.entries(e).map(([k, l]) => `${k} ${Math.round(q(l, .5))}/${Math.round(q(l, .95))}/${Math.round(q(l, 1))}`).join('  '), 's (mitad/95 %/peor)');
  assert(1 - falta / n >= minimo, nombre); for (const c of ['sale', 'baja', 'llega']) assert(q(e[c], .95) <= maximo, `${nombre} ${c}`);
}
// Sin señal no se inventa nada
{ let mal = 0, nulos = 0; for (const v of viajes) { const a = anda(v, { hay: (t, bordo) => !bordo && (t / 1000) % 900 < 500 }), T = Q.tiempos(v.tramos, a.m, a.casa); T.buses.forEach((b, k) => { for (const c of ['llega', 'sale', 'baja']) b[c] === null ? nulos++ : b.ahi && c === 'llega' || Math.abs(b[c] - a.real[k][c]) > 240000 && mal++; }); } console.log('con huecos: sin medir', nulos, ', mal por más de 4 min', mal); assert(nulos > 100 && mal <= 8); }
assert.deepStrictEqual(Q.tiempos(viajes[0].tramos, [], null).buses[0], { llega: null, sale: null, baja: null, antes: false }); assert(!Q.resumen(Q.tiempos(viajes[0].tramos, [], null), Q.pedazos(Q.tiempos(viajes[0].tramos, [], null), viajes[0].tramos)).medido);
// La tarjeta corrige la hora de entrada, y un pago de otro momento no cambia nada
{ const M = 60000, t = [{ tm: true, dura: 600 }], T = { ini: 0 + M, buses: [{ llega: 10 * M, sale: 20 * M, baja: 32 * M, antes: false }], fin: 35 * M }; let r = Q.conPagos(T, t, [11 * M]); assert.strictEqual(r.buses[0].llega, 11 * M); assert.strictEqual(Q.conPagos(T, t, [2 * M]).buses[0].llega, 10 * M);
  const p = Q.pedazos(r, t); assert.deepStrictEqual(p.map(x => [x.que, x.ms / M]), [['pie', 10], ['espera', 9], ['bus', 12], ['pie', 3]]); assert.strictEqual(p[2].demas, 2 * M); assert.strictEqual(Q.resumen(r, p).total, 34 * M);
  r = Q.conPagos(T, [{ tm: false, dura: 600 }], [19 * M]); assert.strictEqual(r.buses[0].sale, 19 * M); }
console.log('bien');
