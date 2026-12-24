// Rehace las horas de cada opción de viaje con los buses en vivo, para saliendo ahora: cuánto falta de verdad para el bus, y no solo el horario.
function crearEspera(base, plan, vivo) {
  const MAX = 270, ABORDAR = 6, EN_ESTACION = 12, GRACIA = 18, ANTES = 12, DE_MAS = 30; // unidades de 10 s: 45 min, 1 min, 2 min para llegar al vagón, 3 min. Otro bus vale la pena si llega 2 min antes y no alarga el viaje más de 5

  /** El primer bus que alcanzas a tomar de esa ruta entre dos paradas, si estás listo en el momento listo. */
  function siguiente(b, listo, porRuta, fecha, t, ahora) {
    const r = plan.P[b.p][0], buses = plan.juntas(r).flatMap(x => porRuta.get(base.rutas[x][0]) || []);
    // Si la ruta reporta buses y se sabe dónde va cada uno, un bus del horario que ya debería ir en camino y no aparece, no se cuenta.
    const seVe = buses.length > 0 && buses.every(x => vivo.ubicar(x) !== null);
    let mejor = null;
    for (const [p, i, j] of plan.variantes(r, b.sube, b.baja)) {
      const suyos = porRuta.get(base.rutas[plan.P[p][0]][0]) || [], x = suyos.length && vivo.hacia(p, i, suyos, fecha, t, ahora).find(x => t + x.u >= listo && x.u <= MAX);
      if (x) { const q = plan.tiempos(p, fecha, t + x.u), sale = t + x.u; if (q && (!mejor || sale < mejor.sale)) mejor = { p, i, j, sale, llega: sale + q[j] - q[i], vivo: true, falta: x.u, bus: x.bus.id }; }
      const h = plan.pasaDesde(p, i, j, fecha, listo, seVe ? t - GRACIA : -Infinity);
      if (h && (!mejor || h.sale < mejor.sale)) mejor = { p, i, j, ...h, vivo: false };
    }
    return mejor;
  }

  /** Los buses del viaje desde el número k, con las horas de ahora: { buses, llega }. listo: desde cuándo se puede tomar el primero. null si ya no hay cómo. */
  function cadena(o, k, listo, porRuta, fecha, t, ahora) {
    const buses = []; let en = listo;
    for (let n = k; n < o.buses.length; n++) {
      const b = o.buses[n], s = siguiente(b, n === k ? listo : en + o.aPie[n] + ABORDAR, porRuta, fecha, t, ahora); if (!s) return null;
      buses.push({ ...b, falta: undefined, bus: undefined, ...s }); en = s.llega;
    }
    return { buses, llega: en + o.aPie[o.buses.length] };
  }
  /** Copia de la opción con las horas de ahora, o null si ya no hay cómo hacerla. */
  function rehacer(o, desdeEstacion, porRuta, fecha, t, ahora) {
    const c = cadena(o, 0, t + o.aPie[0] + (desdeEstacion ? EN_ESTACION : ABORDAR), porRuta, fecha, t, ahora); if (!c) return null;
    const { buses, llega } = c, sale = Math.max(t, buses[0].sale - o.aPie[0] - (desdeEstacion ? EN_ESTACION : ABORDAR));
    return { ...o, buses, sale, llega, total: llega - t, costo: llega - t + 36 * (buses.length - 1) + o.pieTotal / 2, enVivo: buses.some(b => b.vivo) };
  }

  const agrupar = buses => { const m = new Map(); for (const b of buses) { if (!m.has(b.ruta)) m.set(b.ruta, []); m.get(b.ruta).push(b); } return m; };
  /** opciones del planeador → las mismas con horas de ahora, de la mejor a la peor. */
  function ordenar(opciones, { buses, fecha, t, ahora, prefiere, desdeEstacion }) {
    const porRuta = agrupar(buses); return plan.ordenar(opciones.map(o => rehacer(o, desdeEstacion, porRuta, fecha, t, ahora)).filter(Boolean), prefiere);
  }

  /** Para quien ya espera el bus k del viaje o: { mio, otros }.
   *  mio: el viaje con las horas de ahora desde ese bus, o null si ya no pasa.
   *  otros: hasta dos viajes con otro bus en vivo de la misma estación que llega antes y no demora el viaje más de DE_MAS, el que llega primero al destino de primero.
   *  Pueden dejar en la misma bajada o más adelante, sin alguno de los transbordos que faltan. */
  function esperando(o, k, { buses, fecha, t, ahora }) {
    const porRuta = agrupar(buses), b = o.buses[k], S = base.paradas, e = S[b.sube][4], misma = (x, y) => x === y || S[x][4] >= 0 && S[x][4] === S[y][4];
    const con = (v, x) => x && { ...v, buses: [...v.buses.slice(0, k), ...x.buses], llega: x.llega }, mio = con(o, cadena(o, k, t, porRuta, fecha, t, ahora)), mejores = new Map();
    for (const f of plan.servicios(e >= 0 ? plan.estacion(e) : [b.sube], fecha, t)) for (const [p, i] of f.en) {
      if (f.letrero === plan.letrero(b.p, b.i)) continue;
      const s = plan.P[p][1][i], suyos = porRuta.get(base.rutas[plan.P[p][0]][0]); if (!suyos) continue;
      const listo = t + plan.pie(b.sube, s) + (s === b.sube ? 0 : ABORDAR), x = vivo.hacia(p, i, suyos, fecha, t, ahora).find(x => t + x.u >= listo && x.u <= MAX); if (!x || mio && t + x.u > mio.buses[k].sale - ANTES) continue;
      const q = plan.tiempos(p, fecha, t + x.u); if (!q) continue;
      for (let m = k; m < o.buses.length; m++) {
        const fin = o.buses[m].baja, j = plan.P[p][1].findIndex((y, n) => n > i && misma(y, fin)); if (j < 0) continue;
        const baja = plan.P[p][1][j], sig = o.buses[m + 1], otro = { p, i, j, sube: s, baja, sale: t + x.u, llega: t + x.u + q[j] - q[i], vivo: true, falta: x.u, bus: x.bus.id };
        const ultimo = o.aPie[o.buses.length], aPie = [...o.aPie.slice(0, k), k ? plan.pie(o.buses[k - 1].baja, s) : o.aPie[0], sig ? plan.pie(baja, sig.sube) : ultimo && ultimo + plan.pie(baja, fin), ...o.aPie.slice(m + 2)];
        const v = { ...o, buses: [...o.buses.slice(0, k), otro, ...o.buses.slice(m + 1)], aPie, pieTotal: aPie.reduce((a, c) => a + c, 0) };
        const r = sig ? cadena(v, k + 1, otro.llega + aPie[k + 1] + ABORDAR, porRuta, fecha, t, ahora) : { buses: [], llega: otro.llega + aPie[k + 1] }; if (!r || mio && r.llega > mio.llega + DE_MAS) continue;
        const va = { ...v, buses: [...v.buses.slice(0, k + 1), ...r.buses], llega: r.llega }, ya = mejores.get(f.letrero); if (!ya || va.llega < ya.llega || va.llega === ya.llega && va.buses.length < ya.buses.length) mejores.set(f.letrero, va);
      }
    }
    return { mio, otros: [...mejores.values()].sort((x, y) => x.llega - y.llega || x.buses[k].falta - y.buses[k].falta).slice(0, 2) };
  }
  return { ordenar, esperando };
}
if (typeof module === 'object') module.exports = crearEspera;
