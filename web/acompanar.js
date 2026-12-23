// Arma lo que el celular necesita para avisar antes de cada bajada: por dónde va cada bus, sus paradas y el tiempo de una a otra.
/** o: viaje elegido. cero: medianoche de ese día, en milisegundos. lugar(parada) y letrero(bus): textos. */
function armarSeguimiento(o, { plan, base, decodificar, cero, fecha, lugar, letrero, destino }) {
  const KX = Math.cos(4.65 * Math.PI / 180) * 111320, KY = 110574, S = base.paradas;
  const metros = (a, b) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX), red = x => Math.round(x * 1e5) / 1e5, hora = u => cero + u * 1e4;
  const tramos = o.buses.map((b, k) => {
    const P = plan.P[b.p], ps = P[1], donde = P.donde || (P.donde = plan.crecientes(P[2])), via = decodificar(base.rutas[P[0]][4]);
    const h = plan.tiempos(b.p, fecha, b.sale), dura = (b.llega - b.sale) * 10, total = h ? h[b.j] - h[b.i] : 0;
    const seg = i => total > 0 ? (h[i] - h[b.i]) / total * dura : (i - b.i) / (b.j - b.i) * dura;
    const puntos = [], paradas = []; let largo = 0, ult = null;
    const poner = (p, t) => { if (ult) largo += metros(ult, p); ult = p; puntos.push([red(p[0]), red(p[1]), Math.round(t)]); };
    // Sigue un poco más allá de la bajada, para notar si la persona se pasó.
    for (let i = b.i, extra = 0; i < ps.length && extra < 1200; i++) {
      const aca = [S[ps[i]][1], S[ps[i]][2]];
      if (i > b.i) {
        const medio = []; let x = ult;
        for (const q of via.slice(donde[i - 1] + 1, donde[i] + 1)) if (metros(x, q) >= 40 && metros(q, aca) >= 20) { medio.push(q); x = q; }
        const todo = [ult, ...medio, aca], m = [0]; for (let n = 1; n < todo.length; n++) m.push(m[n - 1] + metros(todo[n - 1], todo[n]));
        const fin = m[m.length - 1]; medio.forEach((q, n) => poner(q, seg(i - 1) + (seg(i) - seg(i - 1)) * m[n + 1] / fin)); if (i > b.j) extra += fin;
      }
      poner(aca, seg(i));
      if (i <= b.j) paradas.push(puntos.length - 1);
    }
    const s = lugar(b.sube), f = lugar(b.baja);
    return { p: b.p, de: b.sube, a: b.baja, bus: letrero(b), sube: s.lugar, donde: s.donde || '', baja: f.lugar, sale: hora(b.sale), dura, pie: o.aPie[k] * 10, puntos, paradas };
  });
  return { destino, tramos };
}
if (typeof module === 'object') module.exports = armarSeguimiento;
