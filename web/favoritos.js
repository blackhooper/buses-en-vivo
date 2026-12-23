// Lugares (estaciones, paradas o puntos) y viajes guardados en este celular.
const Favoritos = (() => {
  const el = id => document.getElementById(id), CLAVE = { lugar: 'lugaresFavoritos', viaje: 'viajesFavoritos' };
  const idLugar = l => l.estacion >= 0 ? 'e' + l.estacion : l.parada >= 0 ? 'p' + l.parada : l.tipo === 'gps' ? 'gps' : `${l.lat.toFixed(4)},${l.lon.toFixed(4)}`;
  const id = (t, x) => t === 'lugar' ? idLugar(x) : idLugar(x.desde) + '>' + idLugar(x.hasta);
  // Las posiciones en la lista cambian cuando se actualizan los datos: se guarda el código oficial y se busca de nuevo.
  const guardarLugar = l => l.estacion >= 0 ? { ...l, oficial: base.estaciones[l.estacion][3] } : l.parada >= 0 ? { ...l, oficial: base.paradas[l.parada][5] } : l;
  function alDia(l) {
    if (!l.oficial) return l;
    const { estacion, parada, ...x } = l, k = estacion >= 0 ? base.estaciones.findIndex(e => e[3] === l.oficial) : base.paradas.findIndex(s => s[5] === l.oficial);
    return k < 0 ? x : estacion >= 0 ? { ...x, estacion: k } : { ...x, parada: k };
  }
  let copia = {};
  const lista = t => copia[t] || (copia[t] = leer(CLAVE[t], []).map(x => t === 'lugar' ? alDia(x) : { ...x, desde: alDia(x.desde), hasta: alDia(x.hasta) }));
  const tiene = (t, x) => lista(t).some(y => id(t, y) === id(t, x));
  function escribir(t, v) { copia[t] = null; guardar(CLAVE[t], v.map(x => t === 'lugar' ? guardarLugar(x) : { ...x, desde: guardarLugar(x.desde), hasta: guardarLugar(x.hasta) })); }
  function estrella(t, x, luego = () => {}) {
    const b = nodo('button', 'estrella'), pinta = () => { const si = tiene(t, x); b.textContent = si ? '★' : '☆'; b.setAttribute('aria-pressed', si); b.setAttribute('aria-label', si ? `Quitar ${x.nombre} de favoritos` : `Guardar ${x.nombre} en favoritos`); };
    b.onclick = () => {
      if (tiene(t, x)) { escribir(t, lista(t).filter(y => id(t, y) !== id(t, x))); pinta(); luego(); return; }
      el('nombreFavorito').value = x.nombre.slice(0, 40); el('guardar').hidden = false;
      el('cerrarGuardar').onclick = () => { el('guardar').hidden = true; };
      el('hacerFavorito').onclick = () => { escribir(t, [...lista(t), { ...x, nombre: el('nombreFavorito').value.trim() || x.nombre }]); el('guardar').hidden = true; pinta(); luego(); };
    };
    pinta(); return b;
  }
  const recientes = () => leer('recientes', []).filter(l => l.oficial || !(l.estacion >= 0 || l.parada >= 0)).map(alDia);
  const usar = p => guardar('recientes', [p, ...recientes().filter(x => x.nombre !== p.nombre)].slice(0, 6).map(guardarLugar));
  return { lista, tiene, estrella, recientes, usar };
})();
