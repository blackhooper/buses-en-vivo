// Rehace las horas de cada opción de viaje con los buses en vivo, para saliendo ahora: cuánto falta de verdad para el bus, y no solo el horario.
function crearEspera(base, plan, vivo) {
  const MAX = 270, ABORDAR = 6, EN_ESTACION = 12, GRACIA = 18; // unidades de 10 s: 45 min, 1 min, 2 min para llegar al vagón, 3 min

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

  /** Copia de la opción con las horas de ahora, o null si ya no hay cómo hacerla. */
  function rehacer(o, desdeEstacion, porRuta, fecha, t, ahora) {
    const buses = []; let en = t;
    for (let k = 0; k < o.buses.length; k++) {
      const b = o.buses[k], listo = en + o.aPie[k] + (k === 0 && desdeEstacion ? EN_ESTACION : ABORDAR), s = siguiente(b, listo, porRuta, fecha, t, ahora);
      if (!s) return null;
      buses.push({ ...b, falta: undefined, bus: undefined, ...s }); en = s.llega;
    }
    const llega = en + o.aPie[o.buses.length], sale = Math.max(t, buses[0].sale - o.aPie[0] - (desdeEstacion ? EN_ESTACION : ABORDAR));
    return { ...o, buses, sale, llega, total: llega - t, costo: llega - t + 36 * (buses.length - 1) + o.pieTotal / 2, enVivo: buses.some(b => b.vivo) };
  }

  /** opciones del planeador → las mismas con horas de ahora, de la mejor a la peor. */
  function ordenar(opciones, { buses, fecha, t, ahora, prefiere, desdeEstacion }) {
    const porRuta = new Map(); for (const b of buses) { if (!porRuta.has(b.ruta)) porRuta.set(b.ruta, []); porRuta.get(b.ruta).push(b); }
    return plan.ordenar(opciones.map(o => rehacer(o, desdeEstacion, porRuta, fecha, t, ahora)).filter(Boolean), prefiere);
  }
  return { ordenar };
}
if (typeof module === 'object') module.exports = crearEspera;
