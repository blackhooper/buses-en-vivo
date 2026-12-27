// La imagen del tiquete: el recorrido sobre el mapa propio y los tiempos. No dibuja el punto de salida ni el de llegada, solo de la primera parada a la última.
const ImagenTiquete = (() => {
  const ANCHO = 1080, ALTO = 1350, MAPA = 600, M = 56, TINTA = '#1c2430', GRIS = '#5b6675', PIE = '#8a94a3', ESPERA = '#ffffff'; // la espera va en rayas: ninguna ruta se ve así
  const min = ms => Math.max(1, Math.round(ms / 60000)), tiempo = ms => { const m = min(ms); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
  const X = lon => (lon + 180) / 360 * 256, Y = lat => { const s = Math.sin(lat * Math.PI / 180); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256; };
  const sinM = t => t === null ? 'sin medir' : tiempo(t);

  /** Cada pedazo en palabras: {color, tinta, placa, texto, ms, nota}. */
  function filas(g, v) {
    const T = g.tramos;
    return v.map(x => {
      const t = T[x.k];
      if (x.que === 'pie') return { que: 'pie', color: PIE, texto: x.k === 0 ? 'Caminata de salida' : t ? `Caminata a ${t.sube}` : 'Caminata final', valor: sinM(x.ms), ms: x.ms };
      if (x.que === 'cambio') return { que: 'cambio', color: ESPERA, texto: `Transbordo en ${t.sube}`, valor: sinM(x.ms), ms: x.ms };
      if (x.que === 'espera') return { que: 'espera', color: ESPERA, texto: `Espera en ${t.sube}`, valor: (x.masDe && x.ms !== null ? 'más de ' : '') + sinM(x.ms), ms: x.ms };
      const d = x.demas === null ? 0 : Math.round(x.demas / 60000);
      return { que: 'bus', color: t.color, tinta: t.tinta, placa: t.bus, texto: `Hasta ${t.baja}`, valor: sinM(x.ms), ms: x.ms, nota: d >= 3 ? `${d} min más que el horario` : '' };
    });
  }
  /** Lo mismo que muestra la imagen, para oírlo. */
  function enPalabras(g, v, r) {
    return [`Tiquete de viaje, de ${g.tramos[0].sube} a ${g.tramos[g.tramos.length - 1].baja}, ${g.dia}`, r.total !== null && `En total, ${tiempo(r.total)}`, ...filas(g, v).map(f => `${f.placa ? `${f.placa} ` : ''}${f.placa ? f.texto.toLowerCase().replace(/^hasta .*/, () => 'hasta ' + f.texto.slice(6)) : f.texto}: ${f.valor}${f.nota ? `, ${f.nota}` : ''}`)].filter(Boolean).join('. ') + '.';
  }
  function cortar(c, t, w) { if (c.measureText(t).width <= w) return t; while (t.length > 1 && c.measureText(t + '…').width > w) t = t.slice(0, -1); return t.trim() + '…'; }
  /** Rayas inclinadas dentro de un rectángulo. */
  function rayas(c, x, y, w, h) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#ffffff'; c.fillRect(x, y, w, h); c.strokeStyle = TINTA; c.lineWidth = 4; c.beginPath(); for (let i = Math.floor((x - h) / 12) * 12; i < x + w; i += 12) { c.moveTo(i, y + h); c.lineTo(i + h, y); } c.stroke(); c.restore(); }
  function caja(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  /** El recorrido sobre el mapa propio, en la franja de arriba. tramos: [{color, puntos, paradas}]. */
  function trazar(c, tramos, propio, MAPA, L, letra) {
    const lineas = tramos.map(t => t.puntos.slice(0, t.paradas[t.paradas.length - 1] + 1).map(p => [X(p[1]), Y(p[0])])), todo = lineas.flat(), xs = todo.map(p => p[0]), ys = todo.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const cabe = Math.min((ANCHO - 170) / Math.max(1e-6, x1 - x0), (MAPA - 150) / Math.max(1e-6, y1 - y0)), e = Math.min(cabe, 2 ** 16.5), z = Math.max(11, Math.min(16, Math.floor(Math.log2(e)))), s = e / 2 ** z, ox = (x0 + x1) / 2 * e - ANCHO / 2, oy = (y0 + y1) / 2 * e - MAPA / 2, P = p => [p[0] * e - ox, p[1] * e - oy];
    c.save(); c.beginPath(); c.rect(0, 0, ANCHO, MAPA); c.clip(); c.save(); c.scale(s, s); propio.dibujar(c, z, ox / s, oy / s, ANCHO / s, ESTILOS_MAPA.claro, L, 1.7 / s); c.restore();
    // Donde se acaban los datos del mapa, se desvanece en vez de cortarse
    const [[la0, lo0], [la1, lo1]] = propio.zona, [ax, ay] = P([X(lo0), Y(la1)]), [bx, by] = P([X(lo1), Y(la0)]), fondo = ESTILOS_MAPA.claro.fondo, borra = (x, y, w, h, gx, gy, hx, hy) => { const d = c.createLinearGradient(gx, gy, hx, hy); d.addColorStop(0, fondo); d.addColorStop(1, fondo + '00'); c.fillStyle = d; c.fillRect(x, y, w, h); };
    if (ax > 0) borra(0, 0, ax + 130, MAPA, ax + 4, 0, ax + 130, 0); if (bx < ANCHO) borra(bx - 130, 0, ANCHO - bx + 130, MAPA, bx - 4, 0, bx - 130, 0); if (ay > 0) borra(0, 0, ANCHO, ay + 90, 0, ay + 4, 0, ay + 90); if (by < MAPA) borra(0, by - 90, ANCHO, MAPA - by + 90, 0, by - 4, 0, by - 90);
    c.lineJoin = c.lineCap = 'round'; const traza = l => { c.beginPath(); l.forEach((p, i) => { const q = P(p); i ? c.lineTo(...q) : c.moveTo(...q); }); c.stroke(); };
    lineas.forEach((l, k) => { if (k) { const a = lineas[k - 1][lineas[k - 1].length - 1]; c.strokeStyle = TINTA; c.lineWidth = 8; c.setLineDash([1, 15]); traza([a, l[0]]); c.setLineDash([]); } });
    lineas.forEach(l => { c.strokeStyle = '#ffffff'; c.lineWidth = 21; traza(l); }); lineas.forEach((l, k) => { c.strokeStyle = tramos[k].color; c.lineWidth = 13; traza(l); });
    lineas.forEach((l, k) => { for (const p of [l[0], l[l.length - 1]]) { const q = P(p); c.beginPath(); c.arc(q[0], q[1], 12, 0, 7); c.fillStyle = '#ffffff'; c.fill(); c.lineWidth = 7; c.strokeStyle = tramos[k].color; c.stroke(); } });
    letra(19, 400); c.textBaseline = 'alphabetic'; c.textAlign = 'right'; c.fillStyle = '#ffffffd0'; c.fillRect(ANCHO - 392, MAPA - 32, 392, 32); c.fillStyle = GRIS; c.fillText('© OpenStreetMap, Overture Maps', ANCHO - 14, MAPA - 10); c.restore();
  }
  /** copito: la hoja de dibujos del Copito que la persona luce, o null. Va parado sobre la barra del recorrido, al final. */
  function dibujar(g, v, r, propio, copito) {
    const lienzo = document.createElement('canvas'); lienzo.width = ANCHO; lienzo.height = ALTO; const c = lienzo.getContext('2d', { alpha: false }), L = getComputedStyle(document.body).fontFamily, letra = (n, w = 600) => { c.font = `${w} ${n}px ${L}`; };
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, ANCHO, ALTO);
    trazar(c, g.tramos, propio, MAPA, L, letra);
    // Título y cifras
    const hayCifras = [r.total, r.espera, r.pie].some(Boolean); c.textAlign = 'left'; c.fillStyle = TINTA; letra(44, 700); c.fillText(cortar(c, `${g.tramos[0].sube} a ${g.tramos[g.tramos.length - 1].baja}`, ANCHO - 2 * M - (copito && !hayCifras ? 150 : 0)), M, MAPA + 72);
    letra(27, 400); c.fillStyle = GRIS; c.fillText(g.dia, M, MAPA + 112);
    const F = filas(g, v), cifras = [[r.total, 'en total'], [r.espera, r.espera !== null && v.some(x => x.masDe) ? 'o más esperando' : 'esperando'], [r.pie, 'a pie']].filter(x => x[0]); let x = M;
    // Si con Copito al lado no caben, las cifras se encogen un poco
    const ancho = cifras.reduce((a, [ms, t], i) => { letra(i ? 46 : 74, 700); const w = c.measureText(tiempo(ms)).width; letra(25, 400); return a + Math.max(w, c.measureText(t).width) + (i ? 52 : 0); }, 0), k = copito ? Math.min(1, (ANCHO - 2 * M - 150) / ancho) : 1;
    cifras.forEach(([ms, t], i) => { letra((i ? 46 : 74) * k, 700); c.fillStyle = TINTA; const n = tiempo(ms), w = c.measureText(n).width; c.fillText(n, x, MAPA + 198); letra(25 * k, 400); c.fillStyle = GRIS; c.fillText(t, x, MAPA + 234); x += Math.max(w, c.measureText(t).width) + 52 * k; });
    let y = MAPA + (cifras.length ? 262 : 140);
    // Barra: cada pedazo según lo que duró
    const med = F.filter(f => f.ms), suma = med.reduce((a, f) => a + f.ms, 0), W = ANCHO - 2 * M; c.save(); caja(c, M, y, W, 34, 17); c.clip(); let barx = M; for (const f of med) { const w = f.ms / suma * W; if (f.color === ESPERA) rayas(c, barx, y, w, 34); else { c.fillStyle = f.color; c.fillRect(barx, y, w, 34); } barx += w; c.fillStyle = '#ffffff'; c.fillRect(barx - 2, y, 4, 34); } c.restore(); caja(c, M, y, W, 34, 17); c.strokeStyle = PIE; c.lineWidth = 1.5; c.stroke(); y += 62;
    if (copito) { const l = copito.height / 2; c.drawImage(copito, 0, 0, l, l, ANCHO - M - 154, y - 62 - 188, 192, 192); }
    // Una fila por pedazo
    const abajo = ALTO - 58, alto = Math.min(64, (abajo - y) / F.length), n = Math.min(31, alto * .56); c.textBaseline = 'middle';
    for (const f of F) {
      const my = y + alto / 2; let tx = M + 44; letra(n, 700); c.textAlign = 'right'; c.fillStyle = f.ms === null ? GRIS : TINTA; c.fillText(f.valor, ANCHO - M, my); const libre = ANCHO - M - c.measureText(f.valor).width - 24;
      c.textAlign = 'left';
      if (f.placa) { const w = c.measureText(f.placa).width + 24, h = Math.min(alto - 6, n * 1.5); c.fillStyle = f.color; caja(c, M, my - h / 2, w, h, 9); c.fill(); c.fillStyle = f.tinta; c.fillText(f.placa, M + 12, my + 1); tx = M + w + 14; }
      else if (f.que === 'pie') { c.fillStyle = f.color; for (const d of [4, 16, 28]) { c.beginPath(); c.arc(M + d, my, 4.5, 0, 7); c.fill(); } }
      else { rayas(c, M, my - 11, 32, 22); c.strokeStyle = TINTA; c.lineWidth = 2; c.strokeRect(M, my - 11, 32, 22); }
      letra(n, 400); c.fillStyle = TINTA; const t = cortar(c, f.texto, libre - tx); c.fillText(t, tx, my);
      if (f.nota) { const nx = tx + c.measureText(t).width + 16; letra(n * .78, 400); c.fillStyle = '#8a5200'; if (c.measureText(f.nota).width < libre - nx) c.fillText(f.nota, nx, my); }
      y += alto;
    }
    c.textBaseline = 'alphabetic'; letra(23, 600); c.fillStyle = GRIS; c.fillText('Tiquete de viaje · Buses en vivo', M, ALTO - 24);
    return lienzo;
  }
  return { dibujar, enPalabras, tiempo, filas, trazar, caja, cortar, ANCHO, M, TINTA, GRIS };
})();
