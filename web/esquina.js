// En qué esquina queda un punto, sin internet: "Carrera 25 con Calle 8 Sur". Usa al revés las direcciones con que la app busca (direcciones.json).
// Sirve para "¿Dónde estoy?" en la calle y para distinguir paraderos: 6 de cada 10 tienen otro con el mismo nombre a menos de 300 metros.
function crearEsquinas(datos) {
  const KX = 110950, KY = 110574, LADO = 100, LEJOS = 80, LETRA = { C: 'Calle', K: 'Carrera', D: 'Diagonal', T: 'Transversal' }; // celdas de 100 m; a más de 80 m no dice nada
  let vias, cruces, X, Y, DX, DY, VIA, CRUCE, MARCA, x0, y0, ancho, alto, ini, en;
  /** Se arma la primera vez que hace falta: son unas 160.000 cuadras. */
  function armar() {
    vias = Object.keys(datos.calles); cruces = []; const ids = new Map(), v = [], q = [0, 0, 0, 0, 0, 0, 0];
    vias.forEach((via, k) => {
      const t = datos.calles[via]; let i = 0;
      while (i < t.length) {
        const j = t.indexOf(';', i), c = t.slice(i, j); if (!ids.has(c)) { ids.set(c, cruces.length); cruces.push(c); } i = j + 1; let n = 0;
        while (i < t.length && t.charCodeAt(i) !== 44) { let r = 0, d = 0, b; do { b = t.charCodeAt(i++) - 63; r |= (b & 31) << d; d += 5; } while (b >= 32); q[n++] = r & 1 ? ~(r >> 1) : r >> 1; if (n === 7) { n = 0; v.push(q[1], q[0], q[3], q[2], k, ids.get(c), q[6]); } }
        i++;
      }
    });
    const n = v.length / 7; X = new Float32Array(n); Y = new Float32Array(n); DX = new Float32Array(n); DY = new Float32Array(n); VIA = new Uint16Array(n); CRUCE = new Uint16Array(n); MARCA = new Uint8Array(n); x0 = y0 = Infinity; let x1 = -Infinity, y1 = -Infinity;
    for (let k = 0, i = 0; k < n; k++, i += 7) {
      X[k] = v[i] / 1e4 * KX; Y[k] = v[i + 1] / 1e4 * KY; DX[k] = v[i + 2] / 1e4 * KX; DY[k] = v[i + 3] / 1e4 * KY; VIA[k] = v[i + 4]; CRUCE[k] = v[i + 5]; MARCA[k] = v[i + 6];
      x0 = Math.min(x0, X[k], X[k] + DX[k]); x1 = Math.max(x1, X[k], X[k] + DX[k]); y0 = Math.min(y0, Y[k], Y[k] + DY[k]); y1 = Math.max(y1, Y[k], Y[k] + DY[k]);
    }
    ancho = Math.floor((x1 - x0) / LADO) + 1; alto = Math.floor((y1 - y0) / LADO) + 1; ini = new Int32Array(ancho * alto + 1);
    const pasa = al => { for (let k = 0; k < n; k++) { const p = Math.max(1, Math.ceil(Math.hypot(DX[k], DY[k]) / LADO)); let antes = -1; for (let s = 0; s <= p; s++) { const h = Math.floor((X[k] + DX[k] * s / p - x0) / LADO) + ancho * Math.floor((Y[k] + DY[k] * s / p - y0) / LADO); if (h !== antes) { al(h, k); antes = h; } } } };
    pasa(h => { ini[h + 1]++; }); for (let h = 0; h < ancho * alto; h++) ini[h + 1] += ini[h]; en = new Int32Array(ini[ancho * alto]); const va = ini.slice(); pasa((h, k) => { en[va[h]++] = k; });
  }
  const bonito = c => c.replace(/b([A-Z]?)$/, (_, l) => ' Bis' + (l ? ' ' + l : ''));
  /** { texto, metros, zona } de la dirección más cercana, o null si no hay ninguna cerca. */
  return function esquina(lat, lon) {
    if (!X) armar(); const x = (lon + 74.1) * KX, y = (lat - 4.6) * KY, cx = Math.floor((x - x0) / LADO), cy = Math.floor((y - y0) / LADO); let mejor = -1, m = LEJOS; // los datos van medidos desde 4,6 y -74,1
    for (let b = Math.max(0, cy - 1); b <= Math.min(alto - 1, cy + 1); b++) for (let a = Math.max(0, cx - 1); a <= Math.min(ancho - 1, cx + 1); a++) for (let e = ini[a + ancho * b]; e < ini[a + ancho * b + 1]; e++) {
      const k = en[e], l2 = DX[k] * DX[k] + DY[k] * DY[k], f = l2 ? Math.max(0, Math.min(1, ((x - X[k]) * DX[k] + (y - Y[k]) * DY[k]) / l2)) : 0, d = Math.hypot(x - X[k] - f * DX[k], y - Y[k] - f * DY[k]); if (d < m) { m = d; mejor = k; }
    }
    if (mejor < 0) return null; const via = vias[VIA[mejor]], calle = /[CD]/.test(via[0]), g = MARCA[mejor], sur = g >> 1 & 1 ? ' Sur' : '', este = g & 1 ? ' Este' : '';
    const propia = `${LETRA[via[0]]} ${bonito(via.slice(1))}`, otra = `${calle ? 'Carrera' : 'Calle'} ${bonito(cruces[CRUCE[mejor]])}`; // "Sur" es de las calles y "Este", de las carreras
    return { texto: calle ? `${propia}${sur} con ${otra}${este}` : `${propia}${este} con ${otra}${sur}`, metros: Math.round(m), zona: datos.zonas[g >> 2] };
  };
}
if (typeof module === 'object') module.exports = crearEsquinas;
