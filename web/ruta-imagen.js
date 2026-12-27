// Una ruta planeada como imagen con forma de tiquete, para explicarle el viaje a alguien que no tiene la app.
// El punto de salida no se dibuja en el mapa, y su dirección solo se escribe si la persona lo pide.
const RutaImagen = (() => {
  const { ANCHO, TINTA, GRIS, trazar, caja } = ImagenTiquete, FONDO = '#dfe5ec', BORDE = 36, X0 = 92, X1 = ANCHO - 92, EJE = X0 + 22, TX = X0 + 74, MAPA = 470;
  const DIBUJO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.600 13.500 6.800 4M15.400 6.500l-6.800 4"/></svg>';
  const puede = () => !!Nativo.estado && Nativo.estado.nativo >= 7;
  /** Parte un texto en renglones que quepan. */
  function renglones(c, t, w) { const r = []; let a = ''; for (const p of t.split(' ')) { const b = a ? `${a} ${p}` : p; if (a && c.measureText(b).width > w) { r.push(a); a = p; } else a = b; } r.push(a); return r; }

  /** copito: la hoja del Copito que se luce, o null. */
  function dibujar(d, propio, copito) {
    const L = getComputedStyle(document.body).fontFamily, lienzo = document.createElement('canvas'); lienzo.width = ANCHO; lienzo.height = 10; let c = lienzo.getContext('2d', { alpha: false });
    const letra = (n, w = 400) => { c.font = `${w} ${n}px ${L}`; }, escribe = (t, x, y, color = TINTA, lado = 'left') => { c.fillStyle = color; c.textAlign = lado; c.fillText(t, x, y); };
    /** Los pasos, de arriba abajo. pinta: si no, solo mide. Devuelve dónde acaba. */
    function pasos(y, pinta) {
      const pon = (t, n, w, x, ancho, color, alto = n * 1.32) => { letra(n, w); for (const r of renglones(c, t, ancho)) { y += alto; if (pinta) escribe(r, x, y - alto * .26, color); } }, hitos = [];
      d.pasos.forEach((p, k) => {
        const y0 = y, libre = X1 - TX - (p.hora ? 190 : 0);
        if (p.que === 'bus') {
          const alto = 62; letra(30, 700); const wm = c.measureText(p.marca).width + 28; letra(40, 700); const wc = c.measureText(p.codigo).width + 36;
          const tm = p.marca === 'TM', borde = tm ? TINTA : p.color, radio = tm ? 14 : 4; // como en la app: TM oscuro y redondo, SITP blanco y recto
          if (pinta) { c.save(); caja(c, TX, y, wm + wc, alto, radio); c.clip(); c.fillStyle = tm ? TINTA : '#ffffff'; c.fillRect(TX, y, wm, alto); c.fillStyle = p.color; c.fillRect(TX + wm, y, wc, alto); c.restore(); caja(c, TX, y, wm + wc, alto, radio); c.strokeStyle = borde; c.lineWidth = 4; c.stroke(); letra(30, 700); escribe(p.marca, TX + 14, y + 42, tm ? '#ffffff' : p.color); letra(40, 700); escribe(p.codigo, TX + wm + 18, y + 45, p.tinta); letra(34, 700); escribe(p.hora, X1, y + 43, TINTA, 'right'); }
          const x = TX + wm + wc + 20; letra(32, 600); const rs = renglones(c, `hacia ${p.titulo}`, X1 - 190 - x); rs.forEach((r, i) => { if (pinta) escribe(r, x, y + 42 + i * 40); }); y += Math.max(alto, 22 + rs.length * 40) + 8;
          const par = ([a, b], cabe = X1 - TX) => { letra(34, 400); const w = c.measureText(a).width; letra(34, 700); const uno = w + c.measureText(b).width <= cabe; if (uno) { y += 46; if (pinta) { letra(34, 400); escribe(a, TX, y - 10); letra(34, 700); escribe(b, TX + w, y - 10); } } else { pon(a.trim(), 34, 400, TX, cabe, TINTA, 46); pon(b, 34, 700, TX, cabe, TINTA, 46); } };
          par(p.sube); for (const l of p.lineas) pon(l, 28, 400, TX, X1 - TX, GRIS, 42); if (p.baja) { const antes = y; par(p.baja, X1 - TX - 190); if (pinta) { letra(34, 700); escribe(p.horaBaja, X1, antes + 36, TINTA, 'right'); } }
        } else {
          if (p.hora && pinta) { letra(34, 700); escribe(p.hora, X1, y + 36, TINTA, 'right'); }
          pon(p.titulo, p.que === 'fin' ? 38 : 34, p.que === 'cambio' || p.que === 'fin' ? 700 : 600, TX, libre, TINTA, p.que === 'fin' ? 50 : 46); for (const l of p.lineas) pon(l, 30, 400, TX, X1 - TX, p.que === 'cambio' ? TINTA : GRIS, 42);
        }
        hitos.push([p, y0, y]); if (k < d.pasos.length - 1) y += 30;
      });
      if (pinta) hitos.forEach(([p, a, b], k) => { // la línea de tiempo: color de la ruta en el bus, puntos a pie
        const sig = hitos[k + 1], cy = a + (p.que === 'bus' ? 31 : 26); c.lineCap = 'round';
        if (sig) { const ny = sig[1] + (sig[0].que === 'bus' ? 31 : 26); c.lineWidth = p.que === 'bus' ? 14 : 8; c.strokeStyle = p.que === 'bus' ? p.color : '#8a94a3'; if (p.que !== 'bus') c.setLineDash([1, 18]); c.beginPath(); c.moveTo(EJE, cy + (p.que === 'bus' ? 0 : 34)); c.lineTo(EJE, ny - (p.que === 'bus' ? 0 : 30)); c.stroke(); c.setLineDash([]); }
      });
      if (pinta) for (const [p, a] of hitos) {
        const cy = a + (p.que === 'bus' ? 31 : 26); c.beginPath(); c.arc(EJE, cy, p.que === 'cambio' ? 25 : 15, 0, 7); c.fillStyle = p.que === 'cambio' ? '#ffdf85' : p.que === 'fin' ? TINTA : '#ffffff'; c.fill(); if (p.que !== 'cambio') { c.lineWidth = 8; c.strokeStyle = p.que === 'bus' ? p.color : p.que === 'fin' ? TINTA : '#8a94a3'; c.stroke(); }
        else { c.strokeStyle = '#4d3500'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); for (const [x, s] of [[-7, 1], [7, -1]]) { c.moveTo(EJE + x, cy + 11 * s); c.lineTo(EJE + x, cy - 11 * s); c.moveTo(EJE + x - 6, cy - 5 * s); c.lineTo(EJE + x, cy - 11 * s); c.lineTo(EJE + x + 6, cy - 5 * s); } c.stroke(); }
      }
      return y;
    }
    // Primero se mide, para que el papel sea del largo de lo que cuenta
    letra(54, 700); const wt = X1 - X0 - (copito ? 170 : 0), T = renglones(c, d.titulo, wt), cabeza = BORDE + MAPA, yT = cabeza + 62, yC = yT + T.length * 62 + 104, corte = yC + 34, fin = pasos(corte + 50, false), ALTO = Math.ceil(fin + 50 + 74 + BORDE + 14);
    lienzo.height = ALTO; c = lienzo.getContext('2d', { alpha: false }); c.textBaseline = 'alphabetic'; c.fillStyle = FONDO; c.fillRect(0, 0, ANCHO, ALTO);
    // El papel: muescas donde se corta y borde de dientes abajo
    const A = BORDE, B = ANCHO - BORDE, pie = ALTO - BORDE - 14; c.beginPath(); c.moveTo(A + 34, BORDE); c.arcTo(B, BORDE, B, BORDE + 34, 34); c.lineTo(B, corte - 24); c.arc(B, corte, 24, -Math.PI / 2, Math.PI / 2, true); c.lineTo(B, pie); const n = 28, w = (B - A) / n; for (let i = 0; i < n; i++) { c.lineTo(B - (i + .5) * w, pie + 16); c.lineTo(B - (i + 1) * w, pie); } c.lineTo(A, corte + 24); c.arc(A, corte, 24, Math.PI / 2, -Math.PI / 2, true); c.lineTo(A, BORDE + 34); c.arcTo(A, BORDE, A + 34, BORDE, 34); c.closePath();
    c.save(); c.shadowColor = '#1c243033'; c.shadowBlur = 24; c.shadowOffsetY = 6; c.fillStyle = '#ffffff'; c.fill(); c.restore();
    // Mapa, dentro del papel
    const m = document.createElement('canvas'); m.width = ANCHO; m.height = MAPA; { const g = m.getContext('2d', { alpha: false }), l = (x, y = 600) => { g.font = `${y} ${x}px ${L}`; }; trazar(g, d.tramos, propio, MAPA, L, l); }
    c.save(); c.beginPath(); c.moveTo(A + 34, BORDE); c.arcTo(B, BORDE, B, BORDE + 34, 34); c.lineTo(B, cabeza); c.lineTo(A, cabeza); c.lineTo(A, BORDE + 34); c.arcTo(A, BORDE, A + 34, BORDE, 34); c.clip(); c.drawImage(m, 0, 0, ANCHO, MAPA, A, BORDE, B - A, MAPA * (B - A) / ANCHO); c.fillStyle = '#ffffff'; c.fillRect(A, BORDE + MAPA * (B - A) / ANCHO, B - A, 60); c.restore();
    // Para dónde, cuándo y cuánto
    letra(54, 700); T.forEach((t, i) => escribe(t, X0, yT + i * 62 + 10)); const y = yT + T.length * 62; letra(32, 600); escribe(d.dia, X0, y + 14); letra(32, 400); escribe(`${d.horas} · ${d.dura}`, X0, y + 60, GRIS);
    if (copito) { const l = copito.height / 2; c.drawImage(copito, 0, 0, l, l, X1 - 172, corte - 198, 196, 196); }
    c.setLineDash([2, 16]); c.lineCap = 'round'; c.lineWidth = 6; c.strokeStyle = '#8a94a3'; c.beginPath(); c.moveTo(A + 48, corte); c.lineTo(B - 40, corte); c.stroke(); c.setLineDash([]);
    pasos(corte + 50, true); letra(25, 400); escribe('Horas previstas, pueden cambiar.', X0, pie - 26, GRIS); letra(25, 700); escribe('Buses en vivo', X1, pie - 26, GRIS, 'right'); return lienzo;
  }
  /** Lo mismo que muestra la imagen, para oírlo. */
  const enPalabras = d => [`${d.titulo}. ${d.dia}, de ${d.horas}`, ...d.pasos.map(p => p.que === 'bus' ? `${p.hora}: toma ${p.codigo} hacia ${p.titulo}. ${p.sube.join('')}. ${p.lineas.join('. ')}${p.baja ? `. ${p.baja.join('')} a las ${p.horaBaja}` : ''}` : [p.hora ? `${p.hora}: ${p.titulo}` : p.titulo, ...p.lineas].join('. '))].join('. ').replace(/\.\./g, '.').replace(/ · /g, ', ').replace(/\u00a0/g, ' ') + '.';

  let turno = 0;
  /** La vista previa. arma(conSalida): lo que se va a contar. */
  async function abrir(arma) {
    const img = nodo('img', 'tiquete ruta'), aviso = nodo('p', 'aviso ojo'), b = nodo('button', 'principal', 'Compartir'), caja_ = nodo('div'); let listo = null, con = false; aviso.hidden = true; aviso.textContent = MiTiquete.NO_SALIO; img.hidden = true;
    const pinta = async () => {
      const mio = ++turno, d = arma(con); img.alt = enPalabras(d); listo = null; b.disabled = true;
      caja_.replaceChildren(...(d.escondida ? [Avisos.interruptor('Mostrar la dirección de salida', con, si => { con = si; pinta(); })] : []));
      const [propio, copito] = await Promise.all([MiTiquete.mapaDeImagen(), Copito.imagen()]); if (mio !== turno) return; await document.fonts.ready;
      dibujar(d, propio, copito).toBlob(x => { if (mio !== turno || !x) return; listo = x; if (img.src) URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(x); img.hidden = false; b.disabled = false; }, 'image/png');
    };
    b.onclick = async () => { if (!listo) return; aviso.hidden = true; if (!await MiTiquete.enviar(listo)) aviso.hidden = false; };
    MiTiquete.panel('Compartir ruta', [img, b, aviso, caja_]); pinta();
  }
  return { puede, DIBUJO, abrir, dibujar, enPalabras };
})();
