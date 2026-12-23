// Lugares y rutas preferidos, paradas y buses favoritos. Todo queda guardado en este celular.
const Favoritos = (() => {
  // lugar: un destino al que se va desde cualquier parte. viaje: origen y destino. parada: donde se mira cuándo pasa el bus.
  const el = id => document.getElementById(id), CLAVE = { lugar: 'lugaresFavoritos', viaje: 'viajesFavoritos', parada: 'paradasFavoritas' };
  const esParada = l => l.estacion >= 0 || l.parada >= 0;
  const idLugar = l => l.estacion >= 0 ? 'e' + l.estacion : l.parada >= 0 ? 'p' + l.parada : l.tipo === 'gps' ? 'gps' : `${l.lat.toFixed(4)},${l.lon.toFixed(4)}`;
  const id = (t, x) => t === 'viaje' ? idLugar(x.desde) + '>' + idLugar(x.hasta) : idLugar(x);
  // Las posiciones en la lista cambian cuando se actualizan los datos: se guarda el código oficial y se busca de nuevo.
  const guardarLugar = l => l.estacion >= 0 ? { ...l, oficial: base.estaciones[l.estacion][3] } : l.parada >= 0 ? { ...l, oficial: base.paradas[l.parada][5] } : l;
  function alDia(l) {
    if (!l.oficial) return l;
    const { estacion, parada, ...x } = l, k = estacion >= 0 ? base.estaciones.findIndex(e => e[3] === l.oficial) : base.paradas.findIndex(s => s[5] === l.oficial);
    return k < 0 ? x : estacion >= 0 ? { ...x, estacion: k } : { ...x, parada: k };
  }
  /** Hasta la 1.15 las paradas favoritas estaban con los lugares. Al tocarlas mostraban sus buses, así que siguen haciendo eso en su propia lista. */
  function separar() {
    if (leer(CLAVE.parada, null)) return; const antes = leer(CLAVE.lugar, []);
    guardar(CLAVE.parada, antes.filter(esParada)); guardar(CLAVE.lugar, antes.filter(l => !esParada(l)));
  }
  const copia = {};
  function lista(t) { separar(); return copia[t] || (copia[t] = leer(CLAVE[t], []).map(x => t === 'viaje' ? { ...x, desde: alDia(x.desde), hasta: alDia(x.hasta) } : alDia(x))); }
  const tiene = (t, x) => lista(t).some(y => id(t, y) === id(t, x));
  function escribir(t, v) { copia[t] = null; guardar(CLAVE[t], v.map(x => t === 'viaje' ? { ...x, desde: guardarLugar(x.desde), hasta: guardarLugar(x.hasta) } : guardarLugar(x))); }
  const agregar = (t, x) => escribir(t, [...lista(t).filter(y => id(t, y) !== id(t, x)), x]);

  const COMUNES = { lugar: ['Casa', 'Trabajo', 'Universidad', 'Colegio'], viaje: ['Al trabajo', 'A la universidad', 'A la casa'] };
  /** Pide un nombre y lo entrega. */
  function pedirNombre(titulo, t, nombre, al) {
    const i = el('nombreFavorito'); el('tituloGuardar').textContent = titulo; i.value = nombre.slice(0, 40); el('guardar').hidden = false;
    el('nombresComunes').replaceChildren(...(COMUNES[t] || []).map(c => { const b = nodo('button', '', c); b.onclick = () => { i.value = c; }; return b; }));
    el('cerrarGuardar').onclick = () => { el('guardar').hidden = true; };
    el('hacerFavorito').onclick = () => { el('guardar').hidden = true; al(i.value.trim() || nombre); };
  }
  const TITULO = { lugar: 'Guardar lugar', viaje: 'Guardar ruta', parada: 'Guardar parada' };
  const nuevo = (t, x, luego = () => {}) => pedirNombre(TITULO[t], t, x.nombre, n => { agregar(t, { ...x, nombre: n }); luego(); });
  /** textos: [sin guardar, guardado], para un botón con palabras en vez de solo la estrella. */
  function estrella(t, x, luego = () => {}, textos = ['', '']) {
    const b = nodo('button', textos[0] ? 'estrella larga' : 'estrella'), pinta = () => { const si = tiene(t, x); b.textContent = (si ? '★ ' : '☆ ') + textos[+si]; b.setAttribute('aria-pressed', si); b.setAttribute('aria-label', si ? `Quitar ${x.nombre} de favoritos` : `Guardar ${x.nombre} en favoritos`); };
    b.onclick = () => { if (!tiene(t, x)) return nuevo(t, x, () => { pinta(); luego(); }); escribir(t, lista(t).filter(y => id(t, y) !== id(t, x))); pinta(); luego(); };
    pinta(); return b;
  }

  // Pantalla para ordenar, cambiar nombres y borrar.
  const corto = p => p.nombre.split(' - ')[0];
  const GRUPOS_ = {
    lugar: ['Tus lugares', [{ t: 'lugar', sub: l => l.tipo }]], viaje: ['Tus rutas', [{ t: 'viaje', sub: v => `${corto(v.desde)} a ${corto(v.hasta)}` }]],
    bus: ['Buses y paradas', [{ t: 'bus', titulo: 'Buses' }, { t: 'parada', titulo: 'Paradas', sub: l => l.tipo }]]
  };
  const deBus = { lista: () => [...favs].map(id => porId[id]).filter(Boolean), escribir(v) { favs = new Set(v.map(r => r[0])); guardar('favoritas', [...favs]); Avisos.seguir(); } };
  let borrado = null;
  function organizar(cual) {
    const [titulo, partes] = GRUPOS_[cual], n = [], otra = () => organizar(cual), y = el('organizar').scrollTop;
    el('tituloOrganizar').textContent = titulo;
    if (borrado) { const d = nodo('div', 'orden'), b = nodo('button', 'enlace', 'Deshacer'), t = nodo('span', 'fila', `Borraste ${borrado.nombre}`); b.onclick = () => { borrado.vuelve(); borrado = null; otra(); }; d.append(t, b); n.push(d); }
    for (const { t, titulo: st, sub } of partes) {
      const bus = t === 'bus', v = bus ? deBus.lista() : lista(t), pon = x => bus ? deBus.escribir(x) : escribir(t, x); if (!v.length) continue;
      if (st) n.push(nodo('p', 'grupo', st));
      v.forEach((x, i) => {
        const d = nodo('div', 'orden'), nom = bus ? `Bus ${letrero(x)}` : x.nombre, b = nodo(bus ? 'div' : 'button', 'fila', bus ? '' : x.nombre), boton = (s, que, al, c = '') => { const q = nodo('button', 'mueve-uno ' + c, s); q.setAttribute('aria-label', `${que} ${nom}`); q.onclick = al; d.append(q); return q; };
        if (bus) b.append(Colores.pintar(nodo('span', 'placa', letrero(x)), x), nodo('small', '', nombre(x))); else { b.append(nodo('small', '', sub(x))); b.setAttribute('aria-label', `Cambiar el nombre de ${nom}`); b.onclick = () => pedirNombre('Cambiar nombre', t, x.nombre, s => { pon(v.map((z, k) => k === i ? { ...z, nombre: s } : z)); otra(); }); }
        d.append(b); if (!bus) boton('✎', 'Cambiar el nombre de', b.onclick);
        const mueve = a => () => { const w = [...v]; [w[i], w[i + a]] = [w[i + a], w[i]]; pon(w); borrado = null; otra(); };
        boton('↑', 'Subir', mueve(-1)).disabled = !i; boton('↓', 'Bajar', mueve(1)).disabled = i === v.length - 1;
        boton('✕', 'Borrar', () => { borrado = { nombre: nom, vuelve: () => pon(v) }; pon(v.filter((_, k) => k !== i)); otra(); }, 'quita'); n.push(d);
      });
    }
    if (!n.length) n.push(nodo('p', 'aviso', 'No tienes nada guardado aquí.'));
    el('listaOrganizar').replaceChildren(...n); el('organizar').hidden = false; el('organizar').scrollTop = y;
  }
  function cerrarOrganizar() { borrado = null; el('organizar').hidden = true; Inicio.pintar(); }

  const recientes = () => leer('recientes', []).filter(l => l.oficial || !esParada(l)).map(alDia);
  const usar = p => guardar('recientes', [p, ...recientes().filter(x => x.nombre !== p.nombre)].slice(0, 6).map(guardarLugar));
  return { lista, tiene, estrella, nuevo, organizar(cual) { borrado = null; el('organizar').scrollTop = 0; el('cerrarOrganizar').onclick = cerrarOrganizar; organizar(cual); }, cerrarOrganizar, recientes, usar, idLugar };
})();
