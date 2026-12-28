// Alto contraste: blanco y negro puros, sin grises, texturas, sombras ni transparencias. Los colores del estilo escogido y los de las rutas se corren lo justo
// para que su letra se lea 7 a 1, la medida más exigente de las normas (WCAG 1.4.6). Las reglas que no son de color están en contraste.css.
// Se carga antes de pintar nada: aquí no se usa nada de los demás archivos.
const Contraste = (() => {
  const META = 7, BLANCO = '#ffffff', NEGRO = '#000000';
  let puesto = false; try { puesto = JSON.parse(localStorage.getItem('contraste')) === true; } catch (e) {}
  const partes = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const luz = c => { const [r, g, b] = partes(c).map(v => { const x = v / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  /** Cuánto contrastan dos colores: de 1 a 21. */
  const razon = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const mezcla = (a, b, k) => { const q = partes(b); return '#' + partes(a).map((v, i) => Math.round(v * (1 - k) + q[i] * k).toString(16).padStart(2, '0')).join(''); };
  /** El mismo color, corrido hacia el negro o el blanco solo hasta que se lea bien con el otro. */
  function contra(c, otro) { const punta = luz(otro) > .18 ? NEGRO : BLANCO; let x = c; for (let k = .02; razon(x, otro) < META && k < 1.02; k += .02) x = mezcla(c, punta, Math.min(1, k)); return x; }
  /** Las variables de app.css en alto contraste. suyo: las del estilo escogido, si hay uno; de él quedan los colores de botones, enlaces e iconos. */
  function variables(tema, suyo = {}) {
    const claro = tema !== 'oscuro', F = claro ? BLANCO : NEGRO, T = claro ? NEGRO : BLANCO, v = {};
    for (const k of ['lienzo', 'fondo', 'escogida', 'velo', 'mapa', 'ambar', 'ambar-suave', 'rojo', 'exito']) v[`--${k}`] = F;
    for (const k of ['tinta', 'gris', 'linea', 'borde', 'estrella', 'ambar-tinta']) v[`--${k}`] = T;
    v['--azul'] = v['--enlace'] = contra(suyo['--azul'] || (claro ? '#0b57b7' : '#8ab8ff'), F); v['--verde'] = contra(claro ? '#12692f' : '#7fdc9b', F); v['--ojo'] = contra(claro ? '#8a5200' : '#ffc36b', F); v['--grave'] = contra(claro ? '#8f1a10' : '#ff9f94', F);
    v['--principal'] = contra(suyo['--principal'] || '#0b57b7', BLANCO); ['#b0400a', '#12692f', '#7a3e9d', '#8a5200'].forEach((c, i) => { v[`--m${i + 1}`] = contra(suyo[`--m${i + 1}`] || c, BLANCO); });
    return v;
  }
  return {
    razon, contra, variables, si: () => puesto,
    /** Lo prende o lo apaga, y lo recuerda. */
    poner(si) { puesto = si; localStorage.setItem('contraste', JSON.stringify(si)); ponerVestido(); }
  };
})();
/** Pone los colores antes de pintar nada: los del estilo que ya quedó listo o, en alto contraste, los de aquí. */
function ponerVestido() {
  let v = null; try { v = JSON.parse(localStorage.getItem('vestido')); } catch (e) {}
  const h = document.documentElement, s = document.getElementById('vestido'), tema = h.dataset.tema === 'oscuro' ? 'oscuro' : 'claro', suyo = v ? v[tema] : {}, alto = Contraste.si(), x = alto ? Contraste.variables(tema, suyo) : suyo, css = v && !alto ? v.css : '';
  h.toggleAttribute('data-contraste', alto); for (const k of (h.dataset.vestido || '').split(' ')) if (k && !(k in x)) h.style.removeProperty(k);
  for (const k in x) h.style.setProperty(k, x[k]); if (v || alto) h.dataset.vestido = Object.keys(x).join(' '); else delete h.dataset.vestido;
  if (s.textContent !== css) s.textContent = css;
}
if (typeof module === 'object') module.exports = Contraste; else ponerVestido();
