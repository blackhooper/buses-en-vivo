// Colores oficiales. En TransMilenio el color sale de la letra de la ruta, que es la zona de destino.
// Fuentes: buscador-rutas.transmilenio.gov.co (A, B, D, E, H, J, K, L, M y SITP) y la capa "Troncal Transmilenio"
// de Catastro Bogotá (C, F, G). El café de E va más oscuro que el oficial (#ae6b00) para no confundirlo con el naranja de H. El route_color del GTFS no distingue zonas.
const Colores = (() => {
  const ZONA = { A: '#26358c', B: '#80ba27', C: '#fdbb2e', D: '#8064a9', E: '#8a4f00', F: '#e51a23', G: '#00a5e3', H: '#f18500', J: '#e1a2ac', K: '#d5b079', L: '#009a9d', M: '#009a9d' };
  // P (Av. 68), del plano del sistema que muestra la app oficial. S (Soacha) y Z (Av. Ciudad de Cali) siguen a la troncal que prolongan.
  ZONA.P = '#aa0e7b'; ZONA.S = ZONA.G; ZONA.Z = ZONA.F;
  const NEUTRO = '#5b6675', TIPOS = { 2: '#1b7f46', 3: '#00608b', 4: '#a85b00', 5: '#a85b00', 7: '#e30613' };
  const NOMBRE = { A: 'Caracas', B: 'Autopista Norte', C: 'Suba', D: 'Calle 80', E: 'NQS Central', F: 'Américas', G: 'NQS Sur', H: 'Caracas Sur', J: 'Eje Ambiental', K: 'Calle 26', L: 'Carrera 10', M: 'Carrera 7', P: 'Avenida 68', S: 'Soacha', Z: 'Avenida Ciudad de Cali' };
  // Zona de cada estación según su código oficial: primero los casos sueltos, luego el comienzo del código.
  const SUELTAS = { 10009: 'M', 14001: 'F', 6111: 'J', 7112: 'G', 7113: 'G', 90004: 'H', 90007: 'C', 90008: 'H', 90009: 'Z', 90010: 'Z', 90011: 'Z', 90012: 'A', 90013: 'P', 90014: 'P', 90015: 'P', 90016: 'P', 9110: 'A', 9113: 'A', 9114: 'A', 9116: 'A', 9119: 'A', 9121: 'A', 9122: 'A' };
  const TRAMOS = [['100', 'L'], ['120', 'F'], ['140', 'J'], ['2', 'B'], ['3', 'C'], ['4', 'D'], ['5', 'F'], ['6', 'K'], ['70', 'G'], ['75', 'S'], ['7', 'E'], ['8', 'H'], ['9', 'H']];
  const zonaDe = id => SUELTAS[id] || (TRAMOS.find(([t]) => id.startsWith(t)) || [])[1];
  const zona = i => zonaDe(base.estaciones[i][3]);
  const deZona = z => ZONA[z] || NEUTRO;

  /** Zona de una ruta troncal o dual. Las fáciles (1 a 8) no llevan letra: usan la de su última estación. */
  function zonaRuta(r, letra) {
    const z = (letra || r[6][0])[0]; if (NOMBRE[z]) return z;
    const e = base.paradas[r[5][r[5].length - 1]][4]; return e >= 0 ? zona(e) : '';
  }
  const de = (r, letra) => r[3] === 1 || r[3] === 6 ? deZona(zonaRuta(r, letra)) : TIPOS[r[3]];
  const luz = c => { const [r, g, b] = [1, 3, 5].map(i => { const x = parseInt(c.slice(i, i + 2), 16) / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const OSCURA = '#1c2430', contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  /** Color de letra que mejor se lee sobre todos los fondos dados. */
  const tinta = (...fondos) => Math.min(...fondos.map(f => contraste('#ffffff', f))) >= Math.min(3.9, ...fondos.map(f => contraste(OSCURA, f))) ? '#ffffff' : OSCURA;
  // Marca de servicio que va antes del código. La forma cambia con el tipo, para no depender del color.
  const SERVICIO = { 1: ['TM', 'tm', 'TransMilenio'], 6: ['TM', 'tm', 'TransMilenio'], 7: ['CABLE', 'tm', 'TransMiCable'], 2: ['ALIM.', 'calle', 'Alimentador'] };
  const servicio = r => SERVICIO[r[3]] || ['SITP', 'calle', 'SITP'];
  /** Convierte un elemento con el código de la ruta en su insignia: tipo y código. Sin letra, las de ida y vuelta (M86/K86) muestran los dos colores. */
  function pintar(el, r, letra) {
    const cs = letra ? [de(r, letra)] : [...new Set(r[6].map(l => de(r, l)))], [marca, forma, largo] = servicio(r), codigo = letra || r[6].join('/');
    const a = document.createElement('i'), b = document.createElement('b'); a.textContent = marca; a.title = largo; b.textContent = codigo;
    b.style.background = cs.length > 1 ? `linear-gradient(90deg, ${cs[0]} 50%, ${cs[1]} 50%)` : cs[0]; b.style.color = tinta(...cs);
    el.classList.remove('tm', 'calle'); el.classList.add(forma); el.style.setProperty('--c', cs[0]); el.replaceChildren(a, b); return el;
  }
  /** Pone la insignia donde un texto nombra una ruta: "Último 139", "transbordo al B12". rutas: [[código, ruta]]. Pide una palabra antes, para no tomar por ruta un número de calle o unos minutos. */
  function enTexto(e, rutas) {
    const de_ = new Map(rutas); if (!de_.size) return e;
    const busca = new RegExp(`((?:^|\\s)(?:al|el|la|los|toma|último|bus|en) )?(?<![\\wÀ-ÿ])(${[...de_.keys()].sort((a, b) => b.length - a.length).map(c => c.replace(/[^\w]/g, '\\$&')).join('|')})(?![\\w-]|[:.]\\d| (?:min|h|paradas?|m)\\b)`, 'gi'), hojas = [], w = document.createTreeWalker(e, 4); while (w.nextNode()) if (!w.currentNode.parentElement || !w.currentNode.parentElement.closest('.placa')) hojas.push(w.currentNode);
    for (const h of hojas) {
      const t = h.data, n = []; let i = 0;
      for (const m of t.matchAll(busca)) { const c = m[2].toUpperCase(), r = de_.get(c); if (!r || !m[1] && !/^[A-Z]/i.test(c)) continue; const a = m.index + m[0].length - c.length; n.push(t.slice(i, a), insignia(r, c)); i = a + c.length; }
      if (n.length) h.replaceWith(...n, t.slice(i));
    }
    return e;
  }
  /** La insignia dentro de una frase: el lector de pantalla dice solo el código. */
  function insignia(r, letra) { const p = pintar(document.createElement('span'), r, letra); p.classList.add('placa', 'en-texto'); p.setAttribute('role', 'img'); p.setAttribute('aria-label', letra || r[6].join('/')); return p; }
  // Qué servicios pasan por cada paradero de la calle.
  let porParada = null;
  function deParada(i) {
    if (!porParada) { porParada = new Map(); for (const r of base.rutas) for (const p of r[5]) { if (!porParada.has(p)) porParada.set(p, new Set()); porParada.get(p).add(r[3]); } }
    const s = porParada.get(i) || new Set(); return s.size && [...s].every(t => t === 2) ? 2 : s.size && [...s].every(t => t === 7) ? 7 : 3;
  }
  const ALFILER = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"><path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/></svg>';
  /** Marca de un lugar: la estación lleva TM con la letra y el color de su zona; el paradero, el servicio que para ahí; una dirección o un punto, un alfiler. */
  function lugar(l) {
    const el = document.createElement('span'); el.className = 'marca';
    if (!(l.estacion >= 0 || l.parada >= 0)) { el.classList.add('sitio'); el.innerHTML = ALFILER; el.firstChild.setAttribute('aria-hidden', 'true'); return el; }
    const p = document.createElement('span'), a = document.createElement('i'), z = l.estacion >= 0 && zona(l.estacion), t = l.estacion >= 0 ? 1 : deParada(l.parada), [marca, forma, largo] = SERVICIO[t] || ['SITP', 'calle', 'SITP'], c = l.estacion >= 0 ? deZona(z) : TIPOS[t];
    p.className = `placa ${forma}`; p.style.setProperty('--c', c); a.textContent = marca; a.title = largo; p.append(a);
    if (z) { const b = document.createElement('b'); b.textContent = z; b.title = NOMBRE[z] || ''; b.style.background = c; b.style.color = tinta(c); p.append(b); } else if (forma === 'calle') { a.style.background = c; a.style.color = tinta(c); }
    el.append(p); return el;
  }
  return { lugar, de, deZona, zona, zonaRuta, tinta, pintar, insignia, enTexto, servicio, nombre: z => NOMBRE[z], orden: 'ABCDEFGHJKLMPSZ' };
})();
