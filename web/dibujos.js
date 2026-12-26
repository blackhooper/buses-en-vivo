// Dibujos propios para escoger en qué viajar y cómo ordenar los viajes. Se distinguen por la forma, no solo por el color: TransMilenio va en dos cuerpos con fuelle y el SITP es un bus corto y recto.
const Dibujos = (() => {
  const ROJO = '#d3202f', AZUL = '#00729f', VIDRIO = '#d9ecf7', OSCURO = '#2a323d', AMBAR = '#ffd25e';
  const caja = (x, y, w, h, r, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`, rueda = x => `<circle cx="${x}" cy="20.5" r="3" fill="${OSCURO}"/><circle cx="${x}" cy="20.5" r="1.1" fill="#fff"/>`;
  const linea = (d, c, g = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${g}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const menos = `<circle cx="25.5" cy="19" r="5.5" fill="${AZUL}" stroke="var(--fondo)" stroke-width="1.5"/>${linea('M23 19h5', '#fff')}`; // "menos de esto"
  const D = {
    tm: [58, caja(1, 5, 26, 15, 4, ROJO) + caja(31, 5, 26, 15, 4, ROJO) + caja(26, 6.5, 6, 12, 0, OSCURO) + linea('M28 7v11M30 7v11', '#76818f', .9) + caja(4, 8, 6, 5, 1, VIDRIO) + caja(11.5, 8, 6, 5, 1, VIDRIO) + caja(19, 8, 5, 5, 1, VIDRIO) + caja(34, 8, 6, 5, 1, VIDRIO) + caja(41.5, 8, 6, 5, 1, VIDRIO) + caja(50, 8, 7, 6, 1.5, VIDRIO) + caja(54.5, 16, 2.5, 2, 1, AMBAR) + rueda(8) + rueda(22) + rueda(47)],
    sitp: [40, caja(2, 2, 36, 18, 1.5, AZUL) + caja(5, 5.5, 6, 6, .5, VIDRIO) + caja(12.5, 5.5, 6, 6, .5, VIDRIO) + caja(20, 5.5, 6, 6, .5, VIDRIO) + caja(29, 5.5, 9, 7.5, .5, VIDRIO) + caja(2, 14.5, 26, 1.6, 0, '#fff') + caja(35.5, 16, 2.5, 2, .5, AMBAR) + rueda(10) + rueda(30)],
    todos: [50, `<path d="M5 4h21l-5 16H5a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z" fill="${ROJO}"/><path d="M28.5 4H48a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H23.5z" fill="${AZUL}"/>` + caja(4, 7.5, 5.5, 5.5, 1, VIDRIO) + caja(11, 7.5, 5.5, 5.5, 1, VIDRIO) + caja(31, 7.5, 6, 5.5, .5, VIDRIO) + caja(41, 7.5, 8, 6.5, .5, VIDRIO) + caja(28, 15.5, 11, 1.4, 0, '#fff') + rueda(9) + rueda(40)],
    rapido: [34, linea('M2 9h5M1 14h4M3 19h4', '#76818f') + `<circle cx="19" cy="13.5" r="9" fill="${AMBAR}" stroke="${OSCURO}" stroke-width="1.6"/>` + caja(17, 1, 4, 2.6, .8, OSCURO) + linea('M19 13.5V8M19 13.5l3.6 2', OSCURO, 1.9)],
    transbordos: [34, `<circle cx="14" cy="12" r="10.5" fill="${AMBAR}"/>` + linea('M9 9.5h10l-2.6-2.6M19 14.5H9l2.6 2.6', OSCURO, 1.8) + menos],
    pie: [34, `<g color="var(--tinta)"><circle cx="15" cy="3.6" r="2.4" fill="currentColor"/>${linea('M14.5 8.5l-1.5 6 3.6 3 .8 5.5M13 14.5l-1.6 4L8 22.5M14.5 8.5L10 10.5l-1 3.5M14.5 8.5l3 3.5 3.4 1', 'currentColor', 2.3)}</g>` + menos],
    facil: [34, `<circle cx="17" cy="12.5" r="10.5" fill="#8fd19e"/><circle cx="13" cy="10" r="1.5" fill="${OSCURO}"/><circle cx="21" cy="10" r="1.5" fill="${OSCURO}"/>` + linea('M11.5 14.5c2.5 4 8.5 4 11 0', OSCURO, 1.9)]
  };
  /** El dibujo k; quien lo usa pone el nombre al lado. */
  return k => { const i = document.createElement('i'), [w, d] = D[k]; i.className = 'dibujo'; i.setAttribute('aria-hidden', 'true'); i.innerHTML = `<svg width="${w}" height="24" viewBox="0 0 ${w} 24">${d}</svg>`; return i; };
})();
