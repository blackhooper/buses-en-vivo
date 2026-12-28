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
    el('nombresComunes').replaceChildren(...(COMUNES[t] || []).map(c => { const b = nodo('button', '', c); b.onclick = () => { i.value = c; Lector.decir(`Nombre: ${c}`); }; return b; }));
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

  // Cuántas veces se ha usado cada uno, para poner primero los que más se usan. Queda en el celular.
  const claveUso = (t, x) => { const de = l => l.oficial || idLugar(l); return `${t}|${t === 'bus' ? principal(x[0])[0] : t === 'viaje' ? de(x.desde) + '>' + de(x.hasta) : de(x)}`; };
  /** Nombre corto y fijo de un favorito, para los enlaces del widget. */
  const idCorto = (t, x) => { let h = 5381; for (const c of claveUso(t, x)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
  function contar(t, x) { const u = leer('usosFavoritos', {}), k = claveUso(t, x); u[k] = (u[k] || 0) + 1; guardar('usosFavoritos', u); }
  /** Los favoritos de todo tipo, del más usado al menos usado: [{t, x}]. Sin usos, van intercalados en el orden de sus listas. */
  function masUsados(cuantos) {
    const u = leer('usosFavoritos', {}), v = [['viaje', lista('viaje')], ['lugar', lista('lugar')], ['bus', favoritas()], ['parada', lista('parada')]].flatMap(([t, l], k) => l.map((x, i) => ({ t, x, n: u[claveUso(t, x)] || 0, i: i * 4 + k })));
    return v.sort((a, b) => b.n - a.n || a.i - b.i).slice(0, cuantos);
  }
  /** Lo que pasa al tocar un favorito. */
  function abrir(t, x) {
    if (t !== 'lugar') contar(t, x); // ir a un lugar ya lo cuenta usar()
    t === 'lugar' ? Viaje.ir(x) : t === 'viaje' ? Viaje.cargar(x) : t === 'bus' ? abrirRuta(x) : esParada(x) ? Mapa.abrir(x) : Viaje.ir(x);
  }

  // Pantalla "Mis favoritos": se tocan para usarlos; con Editar se ordenan, se renombran y se borran.
  const corto = p => p.nombre.split(' - ')[0], volver = () => organizar();
  const PARTES = [
    { t: 'lugar', titulo: 'Lugares', sub: l => l.tipo, mas: ['+ Agregar lugar', () => Viaje.nuevoLugar(volver)] }, { t: 'viaje', titulo: 'Rutas', sub: v => `${corto(v.desde)} a ${corto(v.hasta)}`, mas: ['+ Agregar ruta', () => Viaje.nuevaRuta(volver)] },
    { t: 'bus', titulo: 'Buses' }, { t: 'parada', titulo: 'Estaciones y paradas', sub: l => l.tipo }, { mas: ['+ Agregar bus o parada', () => cambiarModo('buscar')] }
  ];
  const deBus = { lista: () => favoritas(), escribir(v) { const viejas = [...favs]; guardarFavs(v.flatMap(r => { const s = viejas.filter(id => principal(id) === r); return s.length ? s : [r[0]]; })); } };
  let borrado = null, editando = false;
  function pintar() {
    const n = [], y = el('organizar').scrollTop; let hay = 0;
    if (borrado) { const d = nodo('div', 'orden'), b = nodo('button', 'enlace', 'Deshacer'), t = nodo('span', 'fila', `Borraste ${borrado.nombre}`); if (borrado.ruta) Colores.enTexto(t, [[letrero(borrado.ruta), borrado.ruta]]); b.onclick = () => { borrado.vuelve(); borrado = null; pintar(); }; d.append(t, b); n.push(d); }
    for (const { t, titulo, sub, mas } of PARTES) {
      const bus = t === 'bus', v = !t ? [] : bus ? deBus.lista() : lista(t), pon = x => bus ? deBus.escribir(x) : escribir(t, x); hay += v.length;
      if (titulo && (v.length || mas)) n.push(nodo('p', 'grupo', titulo));
      v.forEach((x, i) => {
        const d = nodo('div', 'orden'), nom = bus ? `Bus ${letrero(x)}` : x.nombre, b = nodo('button', 'fila con-marca'), tx = nodo('span', 'txt', bus ? nombre(x) : x.nombre), boton = (s, que, al, c = '') => { const q = nodo('button', 'mueve-uno ' + c, s); q.setAttribute('aria-label', `${que} ${nom}`); q.onclick = al; d.append(q); return q; };
        if (!bus) tx.append(nodo('small', '', sub(x))); b.append(bus ? Colores.pintar(nodo('span', 'placa', letrero(x)), x) : t === 'viaje' ? Inicio.icono(t) : Colores.lugar(x), tx);
        d.append(b); n.push(d); if (!editando) { b.onclick = () => { cerrarOrganizar(); abrir(t, x); }; if (t === 'viaje' && Salidas.puede(x)) { const c = boton('', Salidas.activa(x) ? 'Te aviso antes de salir en' : 'Avisarme antes de salir en', () => Salidas.abrir(x, pintar), 'campana' + (Salidas.activa(x) ? ' si' : '')); c.append(Inicio.icono('campana')); c.setAttribute('aria-pressed', Salidas.activa(x)); } return; }
        if (bus) b.disabled = true; else { b.setAttribute('aria-label', `Cambiar el nombre de ${nom}`); b.onclick = () => pedirNombre('Cambiar nombre', t, x.nombre, s => { pon(v.map((z, k) => k === i ? { ...z, nombre: s } : z)); pintar(); }); boton('✎', 'Cambiar el nombre de', b.onclick); }
        const mueve = a => () => { const w = [...v]; [w[i], w[i + a]] = [w[i + a], w[i]]; pon(w); borrado = null; pintar(); Lector.decir(`${nom}, ${i + a + 1} de ${v.length}`); };
        boton('↑', 'Subir', mueve(-1)).disabled = !i; boton('↓', 'Bajar', mueve(1)).disabled = i === v.length - 1;
        boton('✕', 'Borrar', () => { borrado = { nombre: nom, ruta: bus && x, vuelve: () => pon(v) }; pon(v.filter((_, k) => k !== i)); pintar(); Lector.ir(el('listaOrganizar').querySelector('.enlace')); Lector.decir(`Borraste ${nom}`); }, 'quita');
      });
      if (mas && !editando) { const b = nodo('button', 'fila agrega', mas[0]); b.onclick = () => { cerrarOrganizar(); mas[1](); }; n.push(b); }
    }
    if (editando && !hay) { editando = false; return pintar(); }
    el('editarFavoritos').hidden = !hay; el('editarFavoritos').textContent = editando ? 'Listo' : 'Editar'; el('editarFavoritos').onclick = () => { editando = !editando; borrado = null; pintar(); };
    Lector.cambiar(el('listaOrganizar'), n); el('organizar').hidden = false; el('organizar').scrollTop = y;
  }
  function organizar() { borrado = null; editando = false; el('tituloOrganizar').textContent = 'Mis favoritos'; el('cerrarOrganizar').onclick = cerrarOrganizar; pintar(); el('organizar').scrollTop = 0; }
  function cerrarOrganizar() { borrado = null; el('organizar').hidden = true; Inicio.pintar(); Salidas.enviar(); }

  const recientes = () => leer('recientes', []).filter(l => l.oficial || !esParada(l)).map(alDia);
  function usar(p) { if (tiene('lugar', p)) contar('lugar', p); guardar('recientes', [p, ...recientes().filter(x => x.nombre !== p.nombre)].slice(0, 6).map(guardarLugar)); }
  /** Abre el favorito de un enlace del widget o de una notificación. */
  function abrirId(id) { const f = masUsados(99).find(f => idCorto(f.t, f.x) === id); if (f) abrir(f.t, f.x); else organizar(); }
  /** Guarda o quita uno sin abrir la pantalla del nombre. */
  const cambiar = (t, x, si) => si ? agregar(t, x) : escribir(t, lista(t).filter(y => id(t, y) !== id(t, x)));
  return { idCorto, abrirId, lista, tiene, cambiar, contar, COMUNES, estrella, nuevo, abrir, masUsados, organizar, cerrarOrganizar, recientes, usar, idLugar };
})();
