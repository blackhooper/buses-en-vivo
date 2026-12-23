// Comprueba el filtro de servicios y el aviso de último bus. Uso: node pruebas/servicios.js
const assert = require('assert'), { pl, base, est } = require('./planear.js'), tipo = b => base.rutas[pl.P[b.p][0]][3], TM = [1, 2, 6, 7], SITP = [3, 4, 5], f = '2026-12-23';
const pares = [['Portal Norte', 'Portal Sur'], ['Portal Américas', 'Calle 72'], ['Portal Suba', 'Ricaurte'], ['Portal Usme', 'Calle 100'], ['Calle 72', 'Portal El Dorado'], ['Banderas', 'Alcalá'], ['Portal Tunal', 'Virrey']];
const hay = { tm: 0, sitp: 0, todos: 0 };
for (const [a, b] of pares) for (const llegar of [false, true]) for (const servicio of ['todos', 'tm', 'sitp']) for (const prefiere of ['rapido', 'pie']) {
  const o = pl.planear(est(a), est(b), f, 500, { servicio, llegar, prefiere }).opciones; hay[servicio] += !!o.length;
  if (servicio !== 'todos') for (const v of o) for (const x of v.buses) assert((servicio === 'tm' ? TM : SITP).includes(tipo(x)), `${a} ${b} ${servicio}: ${tipo(x)}`);
  if (llegar) for (const v of o) assert(v.llega <= 3000);
}
console.log('viajes con respuesta, de', pares.length * 4, hay);
// El corte se compara con las horas de paso del horario, contadas aparte.
assert.deepEqual(pl.corte([100, 160, 220, 2000], 110), { ultimo: 220, vuelve: 2000, es: false }); assert.deepEqual(pl.corte([100, 160, 220, 2000], 215), { ultimo: 220, vuelve: 2000, es: true });
assert.equal(pl.corte([2000], 100), null); assert.equal(pl.corte([], 100), null); assert.equal(pl.corte([100, 160], 158).vuelve, null);
let ult = 0; for (const [a, b] of pares) for (const m of [540, 1290, 1330]) for (const o of pl.planear(est(a), est(b), f, m).opciones) for (const x of o.buses) {
  const h = pl.pases(pl.P[x.p][0], x.sube, x.baja, f); assert(h.includes(x.sale)); const c = pl.corte(h, x.sale); assert(c && c.ultimo >= x.sale && !h.some(y => y > c.ultimo && y <= c.ultimo + 720)); ult += c.es;
}
console.log('buses que eran el último:', ult); assert(ult);
// "Es el último que alcanza a conectar": se toma el siguiente bus de ese tramo y se sigue la cadena aparte, siempre con el primero que pase.
const siguiente = (b, t) => pl.variantes(pl.P[b.p][0], b.sube, b.baja).map(([p, i, j]) => pl.pasaDesde(p, i, j, f, t, -Infinity)).filter(Boolean).reduce((x, y) => !x || y.sale < x.sale ? y : x, null);
const alcanza = (o, lim, k) => { let en = o.buses[k].sale + 7; for (let n = k; n < o.buses.length; n++) { const x = siguiente(o.buses[n], en); if (!x || x.sale > lim[n].ultimo) return false; en = x.llega + o.aPie[n + 1] + 6; } return true; };
let unen = 0, raros = 0; for (const [a, b] of pares) for (const m of [540, 1290, 1330, 1350]) for (const o of pl.planear(est(a), est(b), f, m).opciones) {
  const lim = pl.limites(o, f); lim.forEach((x, k) => { if (x.conecta) { unen++; assert(!alcanza(o, lim, k)); } else if (!x.es && !alcanza(o, lim, k)) raros++; });
}
console.log('últimos que alcanzan a conectar:', unen, 'por otra variante:', raros); assert(unen);
// Viajes conocidos de noche y una ruta que va terminando.
const nombres = (a, b, servicio) => pl.planear(est(a), est(b), '2026-12-22', 1362, { servicio }).opciones.map(o => o.buses.map(x => pl.letrero(x.p, x.i)).join('+'));
console.log(nombres('Terreros', 'Portal Norte', 'todos'), nombres('Terreros', 'Portal Norte', 'tm'), nombres('Terreros', 'Portal Norte', 'sitp'));
const v = pl.porParada(base.rutas.findIndex(r => r[1] === 'B16'), f, 8172); console.log('B16 a las 10:42 p. m.: ya no pasa por', v.filter(x => x.paso).length, 'y sí por', v.filter(x => x.ultimo).length);
assert(v.findIndex(x => x.ultimo) === v.filter(x => x.paso).length); console.log('bien');
