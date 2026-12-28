// Tamaño de letra y de botones. 1) Mide cuánto agranda la letra el celular. 2) Suma el tamaño elegido en la app. 3) Si no cabe la versión normal, activa la de una columna.
const Tamano = (() => {
  const OPCIONES = [['Normal', 1], ['Grande', 1.25], ['Muy grande', 1.5], ['Enorme', 1.9]], raiz = document.documentElement;
  const elegido = () => { try { return Math.max(1, Math.min(2.5, +JSON.parse(localStorage.getItem('tamano')) || 1)); } catch (e) { return 1; } };
  function delCelular() { const m = document.createElement('div'); m.style.cssText = 'position:absolute;visibility:hidden;font:16px/1 sans-serif;white-space:nowrap'; m.textContent = 'M'; document.body.append(m); const r = m.getBoundingClientRect().height / 16; m.remove(); return r || 1; }
  /** Lo elegido, hasta donde cabe: con menos de 144 px "de letra normal" a lo ancho, las palabras largas ya no entran en un renglón. */
  function ajustar() { const c = delCelular(), z = Math.max(1, Math.min(elegido(), innerWidth / c / 144)); raiz.style.setProperty('--z', z); raiz.toggleAttribute('data-grande', innerWidth / c / z < 300); }
  addEventListener('resize', ajustar); document.addEventListener('visibilitychange', ajustar); ajustar();
  return { OPCIONES, elegido, delCelular, ajustar, poner(z) { localStorage.setItem('tamano', JSON.stringify(z)); ajustar(); } };
})();
