// Modelos 3D propios de los buses. No hay imágenes: cada bus es una malla de caras que se proyecta y se pinta en un lienzo pequeño.
// La proyección deja el suelo sin deformar (coincide con el mapa en cualquier dirección) y sube la altura, así que siempre se ve el techo
// y los costados que miran hacia abajo de la pantalla. Unidades del modelo: u hacia adelante, v a la derecha, z hacia arriba.
const Modelos = (() => {
  const ALTURA = .74, PASO = 5, GIRO = PASO * Math.PI / 180, ANCHO = 1.7; // proyección de la altura, grados entre vistas guardadas y medio ancho del bus
  const ROJO = '#d2222d', AMARILLO = '#f7c325', GRIS = '#b4bac3', VERDE = '#35a14a', AZUL = '#1b69b6', NARANJA = '#ee7d1c', VINO = '#7f2340';
  const VIDRIO = '#25364a', VIDRIO_CLARO = '#5f7d99', LLANTA = '#1d2026';
  // Cuerpos del primero al último. puertas: 'i' izquierda (plataformas), 'd' derecha (andén). puntas: color del frente y de la parte de atrás.
  const TIPOS = {
    articulado: { nombre: 'Articulado', color: ROJO, puertas: 'i', cuerpos: [7, 6.4] },
    biarticulado: { nombre: 'Biarticulado', color: ROJO, puntas: AMARILLO, puertas: 'i', cuerpos: [6.6, 5.4, 5.8] },
    dual: { nombre: 'Dual', color: ROJO, puntas: GRIS, puertas: 'id', cuerpos: [9.4] },
    dualArticulado: { nombre: 'Dual articulado', color: ROJO, puntas: GRIS, puertas: 'id', cuerpos: [7, 6.4] },
    alimentador: { nombre: 'Alimentador', color: VERDE, puertas: 'd', cuerpos: [8.8] },
    urbano: { nombre: 'SITP urbano', color: AZUL, puertas: 'd', cuerpos: [8.8] },
    complementario: { nombre: 'SITP complementario', color: NARANJA, puertas: 'd', cuerpos: [7.8] },
    especial: { nombre: 'SITP especial', color: VINO, puertas: 'd', cuerpos: [7.2] }
  };
  const FUELLE = .9;
  for (const k in TIPOS) { const t = TIPOS[k]; t.largo = t.cuerpos.reduce((a, b) => a + b, 0) + FUELLE * (t.cuerpos.length - 1); }

  /** Modelo de una ruta de rutas.json, o null si no lleva bus (el cable). Los datos en vivo no dicen el tipo: sale del servicio.
   *  En las troncales se usa el biarticulado, que es la mayoría de esa flota. */
  function tipoDe(r) {
    if (r[3] === 6) return r[6].some(l => /^[FZ]+63$/.test(l)) ? 'dualArticulado' : 'dual';
    return { 1: 'biarticulado', 2: 'alimentador', 3: 'urbano', 4: 'complementario', 5: 'especial' }[r[3]] || null;
  }

  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mezcla = (c, d, f) => { const a = rgb(c), b = rgb(d); return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * f))})`; };
  /** Color de una cara según su luz (-1 a 1). El bus del horario va casi blanco. */
  function tono(c, luz, sim) {
    if (sim) { const a = rgb(c).map(x => Math.round(x + (255 - x) * .66)); c = '#' + a.map(x => x.toString(16).padStart(2, '0')).join(''); }
    return luz < 0 ? mezcla(c, '#0b1220', -luz) : mezcla(c, '#ffffff', luz);
  }

  /** Pinta un cuerpo del bus con el origen en su centro. ang en radianes, en pantalla (0 = hacia la derecha, crece hacia abajo). */
  function pintarCuerpo(g, tipo, n, ang, e, sim) {
    const T = TIPOS[tipo], L = T.cuerpos[n] / 2, primero = n === 0, ultimo = n === T.cuerpos.length - 1;
    const fx = Math.cos(ang), fy = Math.sin(ang), P = (u, v, z) => [(u * fx - v * fy) * e, (u * fy + v * fx - z * ALTURA) * e];
    const cara = (pts, color) => { g.beginPath(); pts.forEach(([u, v, z], i) => { const [x, y] = P(u, v, z); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fillStyle = color; g.fill(); };
    const luzDe = (nu, nv) => { const x = nu * fx - nv * fy, y = nu * fy + nv * fx; return -.1 - .24 * x - .06 * y; }; // luz desde arriba a la izquierda
    const cf = primero ? .75 : .12, ca = ultimo ? .5 : .12; // esquinas cortadas adelante y atrás
    const W = ANCHO, planta = (m, a) => [[L - a, -W + m], [L - a, W - m], [L - m, W - a], [-L + m, W - a], [-L + a, W - m], [-L + a, -W + m], [-L + m, -W + a], [L - m, -W + a]];
    const contorno = (d, z) => { const q = planta(0, d), w = W - d, l = L - d; return [[l, -w + cf], [l, w - cf], [l - cf * .8, w], [-l + ca * .8, w], [-l, w - ca], [-l, -w + ca], [-l + ca * .8, -w], [l - cf * .8, -w]].map(([u, v]) => [u, v, z]); };
    const base = contorno(0, .45), color = u => T.puntas && (primero && u > L - 1.9 || ultimo && u < -L + 1.7) ? T.puntas : T.color;
    const VID0 = 1.62, VID1 = 2.78, TECHO = 3.2, vid = tono(VIDRIO, .02, sim), vidClaro = tono(VIDRIO_CLARO, 0, sim);

    if (!sim) { // sombra en el suelo
      g.save(); g.translate(.45 * e, .35 * e); cara(contorno(-.12, 0), 'rgba(12,18,30,.28)'); g.restore();
    }
    const caras = base.map((a, i) => { const b = base[(i + 1) % 8], du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv); return { i, a, b, l, nu: dv / l, nv: -du / l }; });
    // La normal que apunta hacia afuera: el contorno gira de la izquierda del frente hacia la derecha.
    for (const c of caras) { const mu = (c.a[0] + c.b[0]) / 2, mv = (c.a[1] + c.b[1]) / 2; if (c.nu * mu + c.nv * mv < 0) { c.nu = -c.nu; c.nv = -c.nv; } c.y = c.nu * fy + c.nv * fx; }
    for (const c of caras.filter(c => c.y > .001).sort((a, b) => a.y - b.y)) {
      const luz = luzDe(c.nu, c.nv), en = (f, z) => [c.a[0] + (c.b[0] - c.a[0]) * f, c.a[1] + (c.b[1] - c.a[1]) * f, z];
      const panel = (f0, f1, z0, z1, col) => cara([en(f0, z0), en(f1, z0), en(f1, z1), en(f0, z1)], col);
      const costado = c.i === 2 || c.i === 6, frente = c.i === 0, atras = c.i === 4, esquinaF = c.i === 1 || c.i === 7;
      if (costado) {
        const f = u => (u - c.a[0]) / (c.b[0] - c.a[0]), cortes = [c.a[0], c.b[0]]; // la carrocería cambia de color en las puntas
        if (T.puntas && primero) cortes.push(L - 1.9); if (T.puntas && ultimo) cortes.push(-L + 1.7); cortes.sort((a, b) => a - b);
        for (let k = 1; k < cortes.length; k++) { const col = color((cortes[k] + cortes[k - 1]) / 2); panel(f(cortes[k - 1]), f(cortes[k]), .45, TECHO, tono(col, luz, sim)); }
        const ini = -L + (ultimo ? .9 : .4), fin = L - (primero ? 1.15 : .4); panel(f(ini), f(fin), VID0, VID1, vid);
        const conPuertas = T.puertas.includes(c.i === 2 ? 'd' : 'i'), np = 2, paso = (fin - ini) / np;
        for (let u = ini + 1.35; u < fin - .3; u += 1.35) panel(f(u - .06), f(u + .06), VID0, VID1, tono(color(u), luz - .1, sim)); // parales
        if (conPuertas) for (let k = 0; k < np; k++) {
          const u = ini + paso * (k + .5) + (c.i === 2 && T.cuerpos.length === 1 && k ? .75 : 0);
          panel(f(u - .72), f(u + .72), .5, 2.92, tono('#e9edf2', luz - .06, sim)); panel(f(u - .6), f(u - .05), .68, 2.76, vidClaro); panel(f(u + .05), f(u + .6), .68, 2.76, vidClaro);
        }
        const rueda = u => { g.beginPath(); for (let k = 0; k <= 14; k++) { const t = k / 14 * 2 * Math.PI, [x, y] = P(u + Math.cos(t) * .62, c.a[1], .56 + Math.sin(t) * .62); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.fillStyle = tono(LLANTA, 0, sim); g.fill(); g.beginPath(); for (let k = 0; k <= 10; k++) { const t = k / 10 * 2 * Math.PI, [x, y] = P(u + Math.cos(t) * .27, c.a[1], .56 + Math.sin(t) * .27); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.fillStyle = tono('#aab2bd', 0, sim); g.fill(); };
        if (primero) rueda(L - 1.75); if (ultimo || !primero) rueda(-L + 1.6);
      } else {
        panel(0, 1, .45, TECHO, tono(color(c.nu > 0 ? L : -L), luz, sim));
        if (frente && primero) {
          panel(0, 1, 1.4, 2.72, vid); panel(.08, .5, 1.95, 2.62, vidClaro); panel(.14, .86, 2.78, 3.1, tono('#11161d', 0, sim)); panel(.24, .76, 2.86, 3.02, tono('#ffb937', 0, sim));
          panel(0, .24, .82, 1.12, tono('#fff7dc', .2, sim)); panel(.76, 1, .82, 1.12, tono('#fff7dc', .2, sim)); panel(.2, .8, .45, .66, tono('#1b2029', 0, sim));
        } else if (esquinaF && primero) panel(0, 1, 1.4, 2.72, vid);
        else if (atras && ultimo) { panel(.1, .9, 1.85, 2.75, vid); panel(0, .14, .85, 1.5, tono('#ff3b30', 0, sim)); panel(.86, 1, .85, 1.5, tono('#ff3b30', 0, sim)); panel(.3, .7, .8, 1.15, tono('#1b2029', 0, sim)); }
      }
    }
    // techo con su borde inclinado
    const alero = contorno(0, TECHO), arriba = contorno(.34, 3.42);
    alero.forEach((a, i) => { const b = alero[(i + 1) % 8]; cara([a, b, arriba[(i + 1) % 8], arriba[i]], tono(color((a[0] + b[0]) / 2), .1 + luzDe(caras[i].nu, caras[i].nv) * .5, sim)); });
    cara(arriba, tono(T.color, .16, sim));
    if (T.puntas) { // las puntas de color también se ven en el techo
      const w = W - .34; if (primero) { const l = L - .34; cara([[L - 1.9, -w, 3.42], [l - cf * .8, -w, 3.42], [l, -w + cf, 3.42], [l, w - cf, 3.42], [l - cf * .8, w, 3.42], [L - 1.9, w, 3.42]], tono(T.puntas, .16, sim)); }
      if (ultimo) { const l = -L + .34; cara([[-L + 1.7, -w, 3.42], [l + ca * .8, -w, 3.42], [l, -w + ca, 3.42], [l, w - ca, 3.42], [l + ca * .8, w, 3.42], [-L + 1.7, w, 3.42]], tono(T.puntas, .16, sim)); }
    }
    if (sim) { // borde punteado: así se reconoce el bus del horario aunque no se lea nada
      g.setLineDash([2.4, 1.8]); g.lineWidth = 1.1; g.strokeStyle = tono(T.color, 0, false); g.beginPath(); silueta(contorno(0, .3), contorno(0, 3.3)).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke(); g.setLineDash([]);
    }
    function silueta(a, b) { // contorno exterior de los dos pisos ya proyectados
      const p = [...a, ...b].map(q => P(...q)).sort((s, t) => s[0] - t[0] || s[1] - t[1]), giro = (o, s, t) => (s[0] - o[0]) * (t[1] - o[1]) - (s[1] - o[1]) * (t[0] - o[0]);
      const media = q => { const r = []; for (const s of q) { while (r.length > 1 && giro(r[r.length - 2], r[r.length - 1], s) <= 0) r.pop(); r.push(s); } r.pop(); return r; };
      return [...media(p), ...media(p.reverse())];
    }
  }
  /** Fuelle entre dos cuerpos. */
  function pintarFuelle(g, ang, e, sim) {
    const fx = Math.cos(ang), fy = Math.sin(ang), P = (u, v, z) => [(u * fx - v * fy) * e, (u * fy + v * fx - z * ALTURA) * e], w = ANCHO - .16;
    for (let k = 0; k < 4; k++) {
      const u = -.8 + k * .4, c = tono(k % 2 ? '#3a414c' : '#565e6b', 0, sim), t = tono(k % 2 ? '#4a525e' : '#6b7482', 0, sim);
      const q = (pts, col) => { g.beginPath(); pts.forEach((p, i) => { const [x, y] = P(...p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fillStyle = col; g.fill(); };
      const v = fx > 0 ? w : -w; q([[u, v, .6], [u + .4, v, .6], [u + .4, v, 3.1], [u, v, 3.1]], c); q([[u, -w, 3.1], [u + .4, -w, 3.1], [u + .4, w, 3.1], [u, w, 3.1]], t);
    }
  }

  // Cada cuerpo se pinta una vez por dirección y tamaño; después solo se copia.
  const guardadas = new Map(), TOPE = 700;
  function vista(tipo, n, paso, e, sim) {
    const k = `${tipo}|${n}|${paso}|${e}|${sim ? 1 : 0}`; let c = guardadas.get(k); if (c) return c;
    const lado = Math.ceil((n < 0 ? 5.5 : TIPOS[tipo].cuerpos[n] + 5.5) * e); c = document.createElement('canvas'); c.width = c.height = lado;
    const g = c.getContext('2d'); g.translate(lado / 2, lado / 2 + ALTURA * 1.6 * e); n < 0 ? pintarFuelle(g, paso * GIRO, e, sim) : pintarCuerpo(g, tipo, n, paso * GIRO, e, sim);
    if (guardadas.size >= TOPE) guardadas.delete(guardadas.keys().next().value); guardadas.set(k, c); return c;
  }

  /** Dónde va cada cuerpo. en(d) da el punto del recorrido, en píxeles desde el centro del bus, a d píxeles hacia adelante. e: píxeles por unidad.
   *  Los cuerpos son rígidos y van enganchados, así que el bus se dobla en las curvas. */
  function postura(tipo, en, e) {
    const T = TIPOS[tipo], r = []; let d = T.largo / 2 * e, punta = en(d), dir = null;
    T.cuerpos.forEach((l, n) => {
      const largo = (l + (n < T.cuerpos.length - 1 ? FUELLE : 0)) * e, q = en(d -= largo), x = punta[0] - q[0], y = punta[1] - q[1], h = Math.hypot(x, y);
      if (h > largo * .15 || !dir) { const a = Math.round(Math.atan2(y, x) / GIRO) * GIRO; dir = [Math.cos(a), Math.sin(a), a]; } // solo direcciones que tienen vista
      const m = l * e / 2; r.push({ n, x: punta[0] - dir[0] * m, y: punta[1] - dir[1] * m, a: dir[2] });
      punta = [punta[0] - dir[0] * largo, punta[1] - dir[1] * largo];
    });
    for (let i = T.cuerpos.length - 1; i > 0; i--) { // el fuelle va a mitad de camino entre los dos cuerpos
      const a = r[i - 1], b = r[i], da = (T.cuerpos[i - 1] / 2 + FUELLE / 2) * e, x = Math.cos(a.a) + Math.cos(b.a), y = Math.sin(a.a) + Math.sin(b.a);
      r.push({ n: -1, x: a.x - Math.cos(a.a) * da, y: a.y - Math.sin(a.a) * da, a: Math.atan2(y, x) });
    }
    const lado = ANCHO * 1.15 * e; // cada sentido por su derecha, para que no se monten los que se cruzan
    const cx = r.slice(0, T.cuerpos.length).reduce((s, p) => s + p.x, 0) / T.cuerpos.length, cy = r.slice(0, T.cuerpos.length).reduce((s, p) => s + p.y, 0) / T.cuerpos.length;
    for (const p of r) { p.x -= cx * .5 + Math.sin(p.a) * lado; p.y -= cy * .5 - Math.cos(p.a) * lado; p.p = (Math.round(p.a * 180 / Math.PI / PASO) + 360 / PASO) % (360 / PASO); }
    return r;
  }
  const clave = pose => pose.map(p => `${p.p},${Math.round(p.x)},${Math.round(p.y)}`).join(';');

  /** Pinta el bus con el origen de g en su centro. color: el de la ruta, que va en una banda sobre el techo. dpr: píxeles reales por píxel. */
  function dibujar(g, tipo, pose, color, { e = 3, dpr = 1, sim = false } = {}) {
    const E = Math.round(e * dpr * 4) / 4;
    for (const p of pose.slice().sort((a, b) => a.y - b.y || a.n - b.n)) {
      const c = vista(tipo, p.n, p.p, E, sim), x = p.x * dpr, y = p.y * dpr; g.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2 - ALTURA * 1.6 * E));
      if (p.n < 0) continue;
      if (!color) { equipo(g, tipo, p, x, y, E, sim); continue; }
      const T = TIPOS[tipo], L = T.cuerpos[p.n] / 2, a = p.p * GIRO, fx = Math.cos(a), fy = Math.sin(a), l0 = -L + (p.n === T.cuerpos.length - 1 ? 1.9 : .8), l1 = L - (p.n ? .8 : 2.1);
      const caja = m => { g.beginPath(); for (const [u, v] of [[l0 - m, -.8 - m], [l1 + m, -.8 - m], [l1 + m, .8 + m], [l0 - m, .8 + m]]) g.lineTo(x + (u * fx - v * fy) * E, y + (u * fy + v * fx - 3.45 * ALTURA) * E); g.closePath(); };
      if (sim) { caja(0); g.fillStyle = '#ffffffcc'; g.fill(); g.lineWidth = dpr; g.strokeStyle = color; g.stroke(); } else { caja(.2); g.fillStyle = '#fff'; g.fill(); caja(0); g.fillStyle = color; g.fill(); }
    }
  }
  /** Sin color de ruta, el techo lleva sus equipos de aire y escotillas. */
  function equipo(g, tipo, p, x, y, E, sim) {
    const T = TIPOS[tipo], L = T.cuerpos[p.n] / 2, fx = Math.cos(p.a), fy = Math.sin(p.a), claro = tono(T.color, .5, sim), oscuro = tono(T.color, -.3, sim);
    const caja = (u0, u1, w, z, col) => { g.beginPath(); for (const [u, v] of [[u0, -w], [u1, -w], [u1, w], [u0, w]]) g.lineTo(x + (u * fx - v * fy) * E, y + (u * fy + v * fx - z * ALTURA) * E); g.closePath(); g.fillStyle = col; g.fill(); };
    const u = p.n ? .1 : -.5; caja(u - 1.15, u + 1.15, .95, 3.42, oscuro); caja(u - 1.15, u + 1.15, .95, 3.85, claro); caja(u - .8, u - .1, .6, 3.86, oscuro); caja(u + .1, u + .8, .6, 3.86, oscuro);
    if (L > 3.4) { caja(-L + 2 - .35, -L + 2 + .35, .5, 3.45, oscuro); }
  }
  /** Alto del dibujo por encima del centro, para poner el letrero sin tapar el bus. */
  const cima = (tipo, pose, e) => Math.max(...pose.filter(p => p.n >= 0).map(p => -p.y + (Math.abs(Math.sin(p.a)) * TIPOS[tipo].cuerpos[p.n] / 2 + Math.abs(Math.cos(p.a)) * ANCHO + 3.42 * ALTURA) * e));
  const ESCALA = { 15: 2.2, 16: 2.4, 17: 3.2, 18: 4.2 };
  /** Píxeles por unidad según el acercamiento; 0 si de tan lejos va el ícono simple. */
  const escala = z => ESCALA[Math.min(18, Math.floor(z))] || 0;
  return { TIPOS, tipoDe, postura, clave, dibujar, cima, escala, guardadas };
})();
if (typeof module === 'object') module.exports = Modelos;
