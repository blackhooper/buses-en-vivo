// Estima cuándo llega cada bus en vivo a una parada.
// TransMilenio solo da la posición: el sentido se deduce de cómo se ha movido el bus sobre su recorrido.
function crearLlegadas(base, plan, decodificar) {
  const KX = Math.cos(4.65 * Math.PI / 180) * 111320, KY = 110574, LEJOS = 90;
  const historia = new Map(), lineas = new Map(), sitios = new Map(), indice = new Map(base.rutas.map((r, i) => [r[0], i]));

  function linea(r) {
    if (!lineas.has(r)) {
      const p = decodificar(base.rutas[r][4]).map(([a, o]) => [o * KX, a * KY]), m = [0];
      for (let i = 1; i < p.length; i++) m.push(m[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      lineas.set(r, { p, m });
    }
    return lineas.get(r);
  }
  function proyectar(l, i, x, y) { // punto del tramo i más cercano: [distancia, metros desde el comienzo]
    const [ax, ay] = l.p[i], dx = l.p[i + 1][0] - ax, dy = l.p[i + 1][1] - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
    return [Math.hypot(ax + t * dx - x, ay + t * dy - y), l.m[i] + t * Math.sqrt(L)];
  }
  // Lugares del recorrido donde puede estar un punto. Si la ruta va y vuelve por la misma calle, son varios.
  function candidatos(l, lat, lon) {
    const x = lon * KX, y = lat * KY, r = []; let mejor = null;
    for (let i = 0; i < l.p.length - 1; i++) {
      const [d, s] = proyectar(l, i, x, y);
      if (d > LEJOS) { if (mejor) r.push(mejor); mejor = null; }
      else if (!mejor || d < mejor[0]) mejor = [d, s];
      else if (s - mejor[1] > 400 && d < LEJOS / 2) { r.push(mejor); mejor = [d, s]; } // avanzó mucho sin alejarse: otra pasada
    }
    if (mejor) r.push(mejor);
    const min = Math.min(...r.map(c => c[0]));
    return r.filter(c => c[0] <= min + 45).map(c => c[1]);
  }
  /** Guarda la lectura nueva de cada bus. */
  function anotar(feed) {
    for (const b of feed.buses) {
      if (!b.hora || !(b.lat > 3.7 && b.lat < 5.3)) continue;
      let h = historia.get(b.id);
      if (!h || h.ruta !== b.ruta) historia.set(b.id, h = { ruta: b.ruta, v: [] });
      const u = h.v[h.v.length - 1];
      if (!u || b.hora > u.hora) { h.v.push({ lat: b.lat, lon: b.lon, hora: b.hora }); while (h.v.length > 8 || b.hora - h.v[0].hora > 480) h.v.shift(); }
    }
  }
  /** Metros recorridos por el bus en su ruta, o null si todavía no se sabe en qué sentido va. */
  function ubicar(b) {
    const r = indice.get(b.ruta), h = historia.get(b.id); if (r === undefined || !h) return null;
    const l = linea(r), aqui = candidatos(l, b.lat, b.lon);
    if (aqui.length <= 1) return aqui.length ? aqui[0] : null;
    for (let k = h.v.length - 2; k >= 0; k--) { // la lectura más reciente en la que se haya movido lo suficiente
      const a = h.v[k]; if (Math.hypot((a.lon - b.lon) * KX, (a.lat - b.lat) * KY) < 60) continue;
      const antes = candidatos(l, a.lat, a.lon), tope = (b.hora - a.hora) * 25 + 150;
      const ok = aqui.filter(s => antes.some(z => s - z > 40 && s - z < tope));
      return ok.length === 1 ? ok[0] : null;
    }
    return null;
  }
  function paradasEn(p) { // metros desde el comienzo de cada parada de la variante
    if (!sitios.has(p)) {
      const [r, ps, d] = plan.P[p], l = linea(r); let ant = 0;
      sitios.set(p, plan.crecientes(d).map((i, k) => { const s = base.paradas[ps[k]]; return ant = Math.max(ant, i < l.p.length - 1 ? proyectar(l, i, s[2] * KX, s[1] * KY)[1] : l.m[l.m.length - 1]); }));
    }
    return sitios.get(p);
  }
  /** Buses en vivo que van hacia la posición i de la variante p. Devuelve [{bus, u}], u en unidades de 10 s desde ahora. */
  function hacia(p, i, buses, fecha, t, ahora) {
    const m = paradasEn(p), q = plan.tiempos(p, fecha, t), r = []; if (!q) return r;
    for (const b of buses) {
      const s = ubicar(b); if (s === null || s > m[i] + 30 || s < m[0] + 100) continue; // ya pasó, o sigue en el punto de salida
      let k = 0; while (k + 1 < i && m[k + 1] <= s) k++;
      const f = m[k + 1] > m[k] ? Math.max(0, Math.min(1, (s - m[k]) / (m[k + 1] - m[k]))) : 0;
      r.push({ bus: b, u: Math.max(0, q[i] - (q[k] + f * (q[k + 1] - q[k])) - Math.max(0, ahora - b.hora) / 10) });
    }
    return r.sort((a, b) => a.u - b.u);
  }
  /** El recorrido cada 200 m con los segundos que le faltan a un bus para llegar a la posición i, para el widget: [[lat, lon, segundos o -1 si ya pasó]].
   *  Lo que queda después de esa parada solo va si pasa cerca de lo anterior: ahí no se sabría en qué sentido va el bus. */
  function muestras(p, i, fecha, t = 4320) {
    const r = plan.P[p][0], l = linea(r), m = paradasEn(p), q = plan.tiempos(p, fecha, t), v = []; if (!q) return v;
    for (let s = Math.max(0, m[i] - 20000); s < l.m[l.m.length - 1]; s += 200) { const [a, o] = punto(r, s); v.push([+a.toFixed(5), +o.toFixed(5), s <= m[i] ? Math.max(0, Math.round((q[i] - entre(m, q, s)) * 10)) : -1]); }
    const antes = v.filter(x => x[2] >= 0);
    return v.filter(x => x[2] >= 0 || antes.some(y => Math.hypot((x[0] - y[0]) * KY, (x[1] - y[1]) * KX) < 400));
  }
  /** Rango en minutos: el tránsito real varía frente a lo típico. */
  const rango = u => { const m = u / 6; return [Math.max(0, Math.floor(m * .8)), Math.max(1, Math.ceil(m * 1.3 + .5))]; };
  /** Coordenadas del punto que está a s metros del comienzo de la ruta. */
  function punto(r, s) {
    const l = linea(r); let a = 0, b = l.m.length - 1; s = Math.max(0, Math.min(l.m[b], s));
    while (b - a > 1) { const c = a + b >> 1; l.m[c] <= s ? a = c : b = c; }
    const f = l.m[b] > l.m[a] ? (s - l.m[a]) / (l.m[b] - l.m[a]) : 0;
    return [(l.p[a][1] + f * (l.p[b][1] - l.p[a][1])) / KY, (l.p[a][0] + f * (l.p[b][0] - l.p[a][0])) / KX];
  }
  function entre(xs, ys, x) { // interpola: ys en el lugar donde xs vale x
    let k = 0; while (k + 2 < xs.length && xs[k + 1] <= x) k++;
    const f = xs[k + 1] > xs[k] ? Math.max(0, Math.min(1, (x - xs[k]) / (xs[k + 1] - xs[k]))) : 0;
    return ys[k] + f * (ys[k + 1] - ys[k]);
  }
  /** Metros recorridos por un bus del horario en el momento t, o null si no está en la calle. */
  function segunHorario(v, t) {
    const u = (t - v.sale) / v.escala; return u < 0 || u > v.perfil[v.perfil.length - 1] ? null : entre(v.perfil, paradasEn(v.p), u);
  }
  const bases = new Map(), SIN_REPORTE = 120; // segundos que se adelanta un bus como máximo sin un reporte nuevo
  /** Metros recorridos estimados ahora: desde el último reporte avanza a la velocidad típica del horario. null si no se sabe el sentido. */
  function estimar(b, fecha, t, ahora) {
    let c = bases.get(b.id);
    if (!c || c.hora !== b.hora || c.ruta !== b.ruta) {
      const r = indice.get(b.ruta), s = ubicar(b); c = { hora: b.hora, ruta: b.ruta, s, u: 0 }; bases.set(b.id, c);
      if (s !== null) for (let p = 0; p < plan.P.length; p++) {
        if (plan.P[p][0] !== r) continue;
        const m = paradasEn(p), q = plan.tiempos(p, fecha, t); if (!q || s < m[0] + 100 || s >= m[m.length - 1]) continue; // en la salida o al final se queda quieto
        Object.assign(c, { m, q, u: entre(m, q, s) }); break;
      }
    }
    if (c.s === null || !c.q) return c.s;
    return Math.max(c.s, entre(c.q, c.m, c.u + Math.max(0, Math.min(SIN_REPORTE, ahora - b.hora)) / 10));
  }
  return { muestras, anotar, ubicar, hacia, rango, punto, segunHorario, estimar };
}
if (typeof module === 'object') module.exports = crearLlegadas;
