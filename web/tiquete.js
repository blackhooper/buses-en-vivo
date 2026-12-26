// Tiquete de viaje: de las posiciones que guardó el celular saca cuánto se caminó, se esperó y duró cada bus. No toca la pantalla ni el GPS.
// Lo que no se pudo medir queda en null: nunca se rellena con el horario.
const Tiquete = (() => {
  const KX = Math.cos(4.65 * Math.PI / 180) * 111320, KY = 110574, MIN = 60000;
  const ANDEN = 100, CERCA = 70, LEJOS = 160, HUECO = 3 * MIN; // metros a la parada; con un hueco más largo sin señal, la hora no se sabe
  const xy = p => [p[1] * KX, p[0] * KY], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function alCamino(q, via) { // metros de un punto al recorrido
    let m = Infinity;
    for (let i = 1; i < via.length; i++) { const [ax, ay] = via[i - 1], dx = via[i][0] - ax, dy = via[i][1] - ay, l = dx * dx + dy * dy, f = l ? Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / l)) : 0; m = Math.min(m, Math.hypot(q[0] - ax - f * dx, q[1] - ay - f * dy)); }
    return m;
  }
  /** Cuándo pasó por el borde de un círculo, entre dos lecturas seguidas. */
  const cruce = (a, da, b, db, r) => a.t + (b.t - a.t) * (db === da ? 1 : Math.max(0, Math.min(1, (r - da) / (db - da))));

  /** Rutas que dan una vuelta y pasan dos veces cerca de la misma parada: a los cuántos segundos de recorrido, en orden. */
  function vueltas(T, via, P, radio) {
    const v = []; let fuera = false; const n = via.length, m = [0]; for (let i = 1; i < n; i++) m.push(m[i - 1] + dist(via[i - 1], via[i]));
    for (let i = 1, dentro = dist(via[0], P) < radio; i < n; i++) for (let k = 1, L = Math.ceil((m[i] - m[i - 1]) / 25) || 1; k <= L; k++) {
      const f = k / L, q = [via[i - 1][0] + (via[i][0] - via[i - 1][0]) * f, via[i - 1][1] + (via[i][1] - via[i - 1][1]) * f], cerca = dist(q, P) < radio, t = T.puntos[i - 1][2] + (T.puntos[i][2] - T.puntos[i - 1][2]) * f;
      if (cerca && !dentro) v.push([t, t]); if (cerca && v.length) v[v.length - 1][1] = t; if (dentro && !cerca) fuera = fuera === false ? t : fuera; dentro = cerca;
    }
    return { v, fuera: fuera || 0 };
  }
  const parecido = (real, previsto) => real > previsto * 400 - 60000 && real < previsto * 2500 + 60000; // milisegundos contra segundos del horario

  /** tramos: los de acompanar.js, con sitios: [[lat, lon]] de la estación o el paradero donde se sube. muestras: [[ms, lat, lon, error]]. destino: [lat, lon].
   *  Devuelve {ini, buses: [{llega, sale, baja, antes}], fin}, en milisegundos. antes: ya estaba en la estación cuando empezó a medir. */
  function tiempos(tramos, muestras, destino) {
    const v = muestras.filter(m => m[3] <= 120).sort((a, b) => a[0] - b[0]).map(m => ({ t: m[0], p: xy([m[1], m[2]]) })), buses = []; let desde = 0, ini = null;
    if (v.length) { let i = 0; const ahi = k => k < v.length && dist(v[k].p, v[0].p) < 80; while (ahi(i + 1) || ahi(i + 2)) i++; ini = i ? Math.max(v[0].t, v[i].t - 50000) : v[0].t; } // sale cuando deja el sitio donde lo activó; al borde del círculo llegó un poco después
    for (const T of tramos) {
      const via = T.puntos.slice(0, T.paradas[T.paradas.length - 1] + 1).map(xy), S = via[0], B = via[via.length - 1], sitios = (T.sitios && T.sitios.length ? T.sitios : [T.puntos[0]]).map(xy), r = { llega: null, sale: null, baja: null, antes: false }; buses.push(r);
      const radio = Math.min(ANDEN, dist(S, B) / 3), aS = v.map(m => dist(m.p, S)), aB = v.map(m => dist(m.p, B));
      // La subida es la última vez que estuvo en la parada antes de aparecer en la de bajarse.
      let n = -1, f = -1; for (let i = desde; i < v.length; i++) { if (aS[i] < radio) n = i; if (n >= 0 && aB[i] < radio) { f = i; break; } }
      if (f < 0) { // sin las dos puntas: sirve la que se haya visto, si no pasó a pie por ahí
        const z = v.findIndex((m, i) => i >= desde && aB[i] < radio); if (z > desde && v[z].t - v[z - 1].t <= HUECO) { r.baja = v[z].t; desde = z; } continue;
      }
      // Si la ruta da la vuelta y vuelve a pasar por la parada, esa pasada no es la subida; y si pasa por la bajada antes de tiempo, tampoco es la bajada.
      const sub = vueltas(T, via, S, radio), baj = vueltas(T, via, B, radio);
      for (let q = sub.v.length - 1; q >= 0; q--) {
        let i = n; while (i > desde && aS[i] < radio) i--; let j = i; while (j >= desde && aS[j] >= radio) j--;
        const sale = q ? sub.v[q - 1][1] : sub.fuera; if (j >= desde && parecido(v[i + 1].t - v[j].t, sub.v[q][0] - sale)) n = j;
      }
      for (let q = 0; q < baj.v.length - 1; q++) {
        let i = f; while (i < v.length && aB[i] < radio) i++; let j = i; while (j < v.length && aB[j] >= radio) j++;
        if (j < v.length && parecido(v[j].t - v[i - 1].t, baj.v[q + 1][0] - baj.v[q][1])) f = j;
      }
      const medio = v.slice(n + 1, f); if (medio.length > 3 && medio.filter(m => alCamino(m.p, via) < 150).length < medio.length * .6) { desde = f; r.baja = v[f].t; continue; } // se fue por otra parte
      if (v[n + 1].t - v[n].t <= HUECO) r.sale = cruce(v[n], aS[n], v[n + 1], aS[n + 1], radio) - 15000;
      if (v[f].t - v[f - 1].t <= HUECO) r.baja = cruce(v[f - 1], aB[f - 1], v[f], aB[f], radio) + 15000;
      const raro = r.sale && r.baja && r.baja - r.sale < T.dura * 350; if (raro) r.sale = null; // más rápido de lo posible: esa no fue la subida
      const a = v.map(m => Math.min(...sitios.map(s => dist(m.p, s)))); let i = n; while (i > desde && a[i - 1] < LEJOS) i--; while (i < n && a[i] > CERCA) i++;
      if (i === 0) { r.antes = true; r.llega = v[0].t; } else if (i <= desde && desde) r.llega = null; else if (v[i].t - v[i - 1].t <= HUECO) r.llega = v[i].t + 40000; // del bus anterior, en la misma estación, no hay llegada: es un solo transbordo
      if (r.llega && r.sale) r.llega = Math.min(r.llega, r.sale); r.ahi = i <= desde && desde > 0; if (raro) r.llega = null; desde = f;
    }
    const D = destino && xy(destino), z = D ? v.findIndex((m, i) => i >= desde && dist(m.p, D) < 80) : -1;
    return { ini: buses[0] && buses[0].antes ? v[0].t : ini, buses, fin: z >= 0 && buses.length && buses[buses.length - 1].baja ? Math.max(v[z].t + 50000, buses[buses.length - 1].baja) : null };
  }

  /** Pone la hora exacta del pago donde corresponde. pagos: milisegundos de cada pasaje que dice la tarjeta. En TransMilenio se paga al entrar; en el SITP, al subir. */
  function conPagos(T, tramos, pagos) {
    const r = { ...T, buses: T.buses.map(b => ({ ...b })) }, libres = [...pagos];
    const saca = (a, b) => { const i = libres.findIndex(p => p >= a && p <= b); return i < 0 ? null : libres.splice(i, 1)[0]; };
    r.buses.forEach((b, k) => {
      if (b.ahi || k && tramos[k].dentro) return; const e = b.llega;
      if (tramos[k].tm) { const p = e && !b.antes ? saca(e - 5 * MIN, Math.min(e + 5 * MIN, b.sale || Infinity)) : b.antes && b.sale ? saca(b.sale - 60 * MIN, b.sale) : null; if (p) { b.llega = p; b.antes = false; b.pago = true; if (r.ini > p) r.ini = p; } }
      else if (b.sale) { const p = saca(b.sale - 3 * MIN, b.sale + 4 * MIN); if (p) { b.sale = Math.max(p, b.llega || 0); b.pago = true; } }
    });
    return r;
  }

  /** El viaje en pedazos, en orden: {que: 'pie', 'espera', 'cambio' o 'bus', k, ms, demas}. ms null: no se pudo medir. masDe: esperó por lo menos eso. demas: milisegundos de más que el horario. */
  function pedazos(T, tramos) {
    const v = [], entre = (a, b) => a && b && b >= a ? b - a : null; let antes = T.ini;
    T.buses.forEach((b, k) => {
      if (k && (b.ahi || tramos[k].dentro)) v.push({ que: 'cambio', k, ms: entre(antes, b.sale) });
      else { const p = b.antes ? 0 : entre(antes, b.llega); if (p === null || p >= MIN / 2) v.push({ que: 'pie', k, ms: p }); v.push({ que: 'espera', k, ms: entre(b.llega, b.sale), masDe: b.antes }); }
      const ms = entre(b.sale, b.baja); v.push({ que: 'bus', k, ms, demas: ms === null ? null : ms - tramos[k].dura * 1000 }); antes = b.baja;
    });
    if (T.fin) { const p = entre(antes, T.fin); if (p >= MIN / 2) v.push({ que: 'pie', k: tramos.length, ms: p }); }
    return v;
  }
  /** Cifras para el resumen. total es null si falta la salida o la última bajada. */
  function resumen(T, v) {
    const u = T.buses[T.buses.length - 1], fin = T.fin || u && u.baja, suma = q => { const l = v.filter(x => q.includes(x.que)); return l.length && l.every(x => x.ms !== null) ? l.reduce((s, x) => s + x.ms, 0) : null; };
    return { total: T.ini && fin ? fin - T.ini : null, bus: suma(['bus']), espera: suma(['espera', 'cambio']), pie: suma(['pie']), medido: v.some(x => x.que === 'bus' && x.ms !== null) };
  }
  return { tiempos, conPagos, pedazos, resumen };
})();
if (typeof module === 'object') module.exports = Tiquete;
