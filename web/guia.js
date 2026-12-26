// Cómo moverse por dentro de una estación sin GPS: hacia dónde caminar, de qué lado queda la puerta y hacia dónde girar al bajar.
// En las estaciones del centro de la calle el bus deja la estación a su izquierda (497 de 504 puntos de parada, pruebas/guia.js). De ahí salen dos reglas:
// quien camina hacia donde va su bus tiene la puerta a la derecha, y quien se baja y gira a la derecha camina hacia donde iba el bus.
function crearGuia(base, plan, vagones, decodificar) {
  const KY = 110574, KX = 110950, PASO = 200, P = base.paradas, lineas = new Map(), filas = new Map(); // entre dos vagones vecinos hay menos de 170 m; en Ricaurte y la Avenida Jiménez, un pasillo de más de 300
  const ORDEN = ['', 'primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto'], mano = d => d ? 'derecha' : 'izquierda';
  const hasta = (a, b) => [(b.lon - a.lon) * KX, (b.lat - a.lat) * KY], punto = (a, b) => a[0] * b[0] + a[1] * b[1];
  /** Los vagones numerados de una estación, en orden. [] en portales, paraderos y estaciones sin vagón seguro. seguida: van uno detrás del otro, sin pasillos largos. */
  function fila(e) {
    if (e < 0) return [];
    if (!filas.has(e)) { const v = vagones.deEstacion(e, []), bien = v.length && v.every(u => /^\d$/.test(u.nombre)) ? v : []; bien.seguida = bien.every((u, k) => !k || Math.hypot(...hasta(bien[k - 1], u)) <= PASO); filas.set(e, bien); }
    return filas.get(e);
  }
  const en = i => { const v = fila(P[i][4]); return { v, k: v.findIndex(u => u.lados.some(l => l.parada === i)) }; };

  function linea(r) {
    if (!lineas.has(r)) { const p = decodificar(base.rutas[r][4]).map(([a, o]) => [o * KX, a * KY]), m = [0]; for (let i = 1; i < p.length; i++) m.push(m[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); lineas.set(r, { p, m }); }
    return lineas.get(r);
  }
  const sobre = ({ p, m }, s) => { let i = m.findIndex(x => x >= s); if (i < 1) i = i < 0 ? m.length - 1 : 1; const f = (s - m[i - 1]) / (m[i] - m[i - 1] || 1); return [0, 1].map(c => p[i - 1][c] + (p[i][c] - p[i - 1][c]) * f); };
  /** Hacia dónde va el patrón p en su parada número k, mirando 30 m antes y 30 m después. */
  function rumbo(p, k) {
    const l = linea(plan.P[p][0]), fin = l.m[l.m.length - 1], s = l.m[Math.min(plan.crecientes(plan.P[p][2])[k], l.m.length - 1)], a = sobre(l, Math.max(0, s - 30)), b = sobre(l, Math.min(fin, s + 30)), n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
  }

  /** Por dónde va quien está en (lat, lon) y viaja en el patrón p, entre sus paradas número desde y hasta: { i: la última por la que pasó, metros: los que lleva desde la primera, lejos: a cuántos metros está de la ruta }. */
  function avance(p, desde, hasta, lat, lon) {
    const l = linea(plan.P[p][0]), s = plan.crecientes(plan.P[p][2]).map(k => l.m[Math.min(k, l.m.length - 1)]), x = lon * KX, y = lat * KY; let lejos = Infinity, va = s[desde], i = desde;
    for (let k = 1; k < l.p.length; k++) {
      if (l.m[k] < s[desde] || l.m[k - 1] > s[hasta]) continue;
      const [ax, ay] = l.p[k - 1], dx = l.p[k][0] - ax, dy = l.p[k][1] - ay, l2 = dx * dx + dy * dy, f = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0, d = Math.hypot(x - ax - f * dx, y - ay - f * dy); if (d < lejos) { lejos = d; va = l.m[k - 1] + f * (l.m[k] - l.m[k - 1]); }
    }
    while (i < hasta && s[i + 1] <= va) i++; return { i, metros: Math.max(0, va - s[desde]), lejos };
  }

  /** Para tomar el bus b ({ p, i, sube }): una respuesta por cada entrada conocida de la estación, o una sola con entrada '' si no se conoce ninguna. [] si no se sabe el vagón. lado: de qué mano queda la puerta. general (en la lista): lo que vale por cualquier entrada. */
  function subir(b) {
    const { v, k } = en(b.sube), n = v.length; if (k < 0) return []; if (n === 1) return [{ entrada: '', vagon: v[0].nombre, pasos: 1, lado: '', texto: `Para en el vagón ${v[0].nombre}, el único de la estación.` }];
    const r = rumbo(b.p, b.i), donde = `Para en el vagón ${v[k].nombre}`;
    if (!v.seguida) return [{ entrada: '', vagon: v[k].nombre, pasos: 0, lado: '', texto: `${donde}.` }];
    const general = `${donde} de ${n}. Caminando hacia el ${(punto(hasta(v[0], v[n - 1]), r) > 0 ? v[n - 1] : v[0]).extremo}, la puerta queda a tu derecha.`;
    if (!(v.entradas || []).length) return Object.assign([{ entrada: '', vagon: v[k].nombre, pasos: 0, lado: 'derecha', texto: general }], { general });
    return Object.assign(v.entradas.map(x => {
      const alFin = x === 0 || x < n && k >= x, pasos = alFin ? k - x + 1 : x - k, total = alFin ? n - x : x, punta = x === 0 ? v[0].extremo : x === n ? v[n - 1].extremo : '';
      const lado = mano(punto(hasta(v[0], v[n - 1]), r) * (alFin ? 1 : -1) > 0), cual = total === 1 ? 'es el único de ese lado' : `es el ${ORDEN[pasos]} que encuentras${pasos === total ? ', el del fondo' : ''}`;
      return { entrada: punta || 'medio', vagon: v[k].nombre, pasos, lado, texto: `${donde}. ${punta ? `Entrando por el ${punta}, camina derecho` : `Desde la entrada, camina hacia el ${(alFin ? v[n - 1] : v[0]).extremo}`}: ${cual}. La puerta queda a tu ${lado}.` };
    }), { general });
  }

  /** Del bus a ({ p, j, baja }) al bus b ({ p, i, sube }) sin salir de la estación. null si hay que salir, si es un portal o si hay un pasillo largo: ahí va un texto escrito a mano. */
  function cambiar(a, b, letrero = 'otro bus') {
    if (P[a.baja][4] < 0 || P[a.baja][4] !== P[b.sube][4]) return null;
    const el = letrero === 'otro bus' ? 'El otro bus' : `El ${letrero}`;
    if (a.baja === b.sube) return { tipo: 'ahi', texto: `Quédate ahí mismo. ${el} para en ese mismo punto.` };
    const { v, k: i } = en(a.baja), { k: j } = en(b.sube); if (i < 0 || j < 0) return null;
    const ra = rumbo(a.p, a.j), rb = rumbo(b.p, b.i);
    if (i === j) { const igual = punto(ra, rb) > 0; return { tipo: 'vagon', texto: `Quédate en este vagón. ${el} para ${igual ? 'del mismo lado por donde te bajaste' : 'del otro lado, de frente al bajar'}.` }; }
    for (let k = Math.min(i, j); k < Math.max(i, j); k++) if (Math.hypot(...hasta(v[k], v[k + 1])) > PASO) return null;
    const h = hasta(v[i], v[j]), giro = mano(punto(h, ra) > 0), lado = mano(punto(h, rb) > 0), metros = Math.round(Math.hypot(...h) / 10) * 10, n = Math.abs(i - j);
    return { tipo: 'otro', vagon: v[j].nombre, pasos: n, giro, lado, metros, texto: `Al bajar, gira a la ${giro}. ${el} para en el ${n === 1 ? `siguiente vagón, el ${v[j].nombre}` : `vagón ${v[j].nombre}, el ${ORDEN[n]} que encuentras`}, a unos ${metros} metros. La puerta queda a tu ${lado}.` };
  }

  /** Para salir después de bajarse del bus a: una respuesta por cada salida conocida. */
  function salir(a) {
    const { v, k } = en(a.baja), n = v.length; if (k < 0 || n < 2 || !v.seguida) return [];
    const r = rumbo(a.p, a.j), eje = hasta(v[0], v[n - 1]);
    return (v.entradas || []).map(x => {
      const alFin = x > k, pasa = alFin ? x - k - 1 : k - x, punta = x === 0 ? v[0].extremo : x === n ? v[n - 1].extremo : '', giro = mano(punto(eje, r) * (alFin ? 1 : -1) > 0);
      return { salida: punta || 'medio', giro, pasa, texto: `${punta ? `La salida del ${punta}` : 'La salida'} queda a tu ${giro} al bajar, ${pasa ? `después de pasar ${pasa === 1 ? 'un vagón' : `${pasa} vagones`}` : 'al final de este vagón'}.` };
    });
  }

  /** La estación en una frase, para hacerse una idea antes de salir de la casa. */
  function describir(e) {
    const v = fila(e), n = v.length; if (!n || !v.seguida) return ''; if (n === 1) return 'Tiene un solo vagón.';
    const de = x => x === 0 ? `por el ${v[0].extremo}, junto al vagón 1` : x === n ? `por el ${v[n - 1].extremo}, junto al vagón ${v[n - 1].nombre}` : `entre el vagón ${v[x - 1].nombre} y el ${v[x].nombre}`, z = (v.entradas || []).map(de);
    return `Tiene ${n} vagones en fila: el ${v[0].nombre} queda al ${v[0].extremo} y el ${v[n - 1].nombre} al ${v[n - 1].extremo}.${z.length ? ` Se entra ${z.join(' y ')}.` : ''}`;
  }

  /** En qué vagón está la persona, según el GPS. precision: el radio que reporta el celular, en metros. Solo contesta si está 90 % seguro; nunca dice el lado ni la puerta. */
  function porGps(e, lat, lon, precision) {
    const v = fila(e), n = v.length; if (n < 2 || !v.seguida) return null;
    const eje = hasta(v[0], v[n - 1]), m = Math.hypot(...eje), s = Math.max(precision, 4) / 1.51, yo = hasta(v[0], { lat, lon }), x = punto(yo, eje) / m, aparte = Math.abs(yo[0] * eje[1] - yo[1] * eje[0]) / m;
    const c = v.map(u => punto(hasta(v[0], u), eje) / m), borde = [2 * c[0] - (c[0] + c[1]) / 2, ...c.slice(1).map((q, i) => (c[i] + q) / 2), 2 * c[n - 1] - (c[n - 2] + c[n - 1]) / 2];
    if (aparte > 25 + 2 * s || x < borde[0] - 2 * s || x > borde[n] + 2 * s) return null; // no está en la fila de vagones
    const normal = z => .5 * (1 + Math.sign(z) * Math.sqrt(1 - Math.exp(-2 * z * z / Math.PI))), pr = v.map((u, i) => normal((borde[i + 1] - x) / s) - normal((borde[i] - x) / s)), total = pr.reduce((t, q) => t + q, 0) || 1, i = pr.indexOf(Math.max(...pr));
    return pr[i] / total >= .9 ? { vagon: v[i].nombre, seguro: pr[i] / total } : null;
  }

  return { fila, rumbo, avance, subir, cambiar, salir, describir, porGps };
}
if (typeof module === 'object') module.exports = crearGuia;
