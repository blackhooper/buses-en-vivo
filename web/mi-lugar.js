// Dónde está la persona, en todos los mapas: el copetón, parado en el sitio exacto sobre un halo de luz, y el botón redondo para volver a él. La ubicación no sale del celular.
const MiLugar = (() => {
  const el = id => document.getElementById(id), capa = L.layerGroup(), RECIENTE = 30000;
  let sigue = null, pos = null, punto = null, cerco = null, quita = 0;
  const enBogota = p => p.lat > 4 && p.lat < 5.2 && p.lon > -74.6 && p.lon < -73.7;
  function pintar() {
    const sitio = [pos.lat, pos.lon];
    if (!punto) {
      cerco = L.circle(sitio, { radius: pos.error, color: '#f5a300', weight: 1, opacity: .5, fillOpacity: .1, interactive: false }).addTo(capa);
      punto = L.marker(sitio, { icon: L.divIcon({ className: 'mi-punto', iconSize: [20, 20], html: '<i></i><b></b>' }), interactive: false, keyboard: false, zIndexOffset: 2000 }).addTo(capa);
    } else { punto.setLatLng(sitio); cerco.setLatLng(sitio).setRadius(pos.error); }
  }
  function anotar(p) { if (!enBogota(p)) return; pos = { ...p, hora: Date.now() }; pintar(); }
  /** Solo gasta GPS con un mapa a la vista, y solo si la persona ya dio permiso alguna vez: aquí no se pide. */
  function revisar() {
    const va = !el('miLugar').hidden && conMapa() && !document.hidden && leer('ubicado', false);
    if (va && sigue === null) sigue = navigator.geolocation.watchPosition(g => anotar({ lat: g.coords.latitude, lon: g.coords.longitude, error: Math.round(g.coords.accuracy) }), e => { if (e.code === 1) { guardar('ubicado', false); quitar(); revisar(); } }, { enableHighAccuracy: true, maximumAge: 10000 });
    else if (!va && sigue !== null) { navigator.geolocation.clearWatch(sigue); sigue = null; }
  }
  function quitar() { capa.clearLayers(); punto = cerco = pos = null; }
  function avisar(t) {
    const a = el('avisoLugar'); clearTimeout(quita); a.replaceChildren(nodo('span', '', t)); a.hidden = !t;
    if (/permiso/.test(t) && Nativo.estado) { const b = nodo('button', '', 'Dar permiso'); b.onclick = () => { avisar(''); Nativo.pedir('abrir', { q: 'ajustes' }).catch(() => {}); }; a.append(b); }
    if (t) quita = setTimeout(() => avisar(''), 8000);
  }
  /** Deja el punto en la mitad de lo que se ve, sin contar lo que tapan los paneles. Al elegir un punto en el mapa, en el centro, donde está el marcador. */
  function ir() {
    const z = Math.max(mapa.getZoom(), 16), abajo = Math.max(el('viaje').offsetHeight, el('ficha').offsetHeight), arriba = document.querySelector('header').offsetHeight, corre = document.body.classList.contains('apuntando') ? 0 : (abajo - arriba) / 2;
    mapa.setView(mapa.unproject(mapa.project([pos.lat, pos.lon], z).add([0, corre]), z), z);
  }
  function centrar() {
    const b = el('miLugar'); avisar(''); if (pos && Date.now() - pos.hora < RECIENTE) return ir();
    b.classList.add('buscando');
    dondeEstoy(p => { b.classList.remove('buscando'); anotar(p); revisar(); if (conMapa()) ir(); }, t => { b.classList.remove('buscando'); avisar(t); });
  }
  // El botón queda justo encima del panel que esté abierto
  const mide = new ResizeObserver(() => document.body.style.setProperty('--hoja', `${Math.max(...['viaje', 'ficha', 'mira'].map(i => el(i).getBoundingClientRect().height))}px`));
  for (const i of ['viaje', 'ficha', 'mira']) mide.observe(el(i));
  capa.addTo(mapa); el('miLugar').onclick = centrar; document.addEventListener('visibilitychange', revisar);
  return { centrar, revisar, /** Desde dónde buscar lo más cercano, si ya se sabe. */ punto: () => pos && { nombre: 'tu ubicación', lat: pos.lat, lon: pos.lon }, mostrar(si) { el('miLugar').hidden = !si; revisar(); } };
})();
