// Desvíos, cierres y otros avisos que publica TransMilenio.
const Avisos = (() => {
  const el = id => document.getElementById(id);
  const EFECTO = { 1: 'Sin servicio', 2: 'Servicio reducido', 3: 'Demoras', 4: 'Desvío', 5: 'Servicio adicional', 6: 'Servicio modificado', 9: 'Parada trasladada', 11: 'Accesibilidad' };
  const CAUSA = { 3: 'falla técnica', 4: 'paro', 5: 'manifestación', 6: 'accidente', 7: 'festivo', 8: 'clima', 9: 'mantenimiento', 10: 'obras', 11: 'operativo de policía', 12: 'emergencia médica' };
  const CADA_AVISOS = 300;
  let lista = [], horaDatos = 0, horaArchivo = 0, falla = '', ultimo = 0, pidiendo = false, sitio = null, ids = [0, 0];
  const limpio = s => (new DOMParser().parseFromString(s.replace(/<(br|\/p|\/li)[^>]*>/gi, '\n'), 'text/html').body.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  const vigente = v => !v.periodos.length || v.periodos.some(p => (!p.desde || p.desde <= ahora()) && (!p.hasta || p.hasta > ahora()));
  const futuro = v => !vigente(v) && v.periodos.some(p => p.desde > ahora());

  function juntar(avisos) { // TransMilenio repite un mismo aviso por cada ruta
    const m = new Map();
    for (const a of avisos) {
      const v = { ...a, titulo: limpio(a.titulo), detalle: limpio(a.detalle) };
      if (!v.titulo) { v.titulo = v.detalle.split('\n')[0].slice(0, 120) || 'Aviso sin texto'; if (v.titulo === v.detalle) v.detalle = ''; }
      if (v.detalle === v.titulo) v.detalle = '';
      const k = [v.titulo, v.detalle, v.efecto, JSON.stringify(v.periodos)].join('|'), y = m.get(k);
      if (y) { y.rutas.push(...v.rutas); y.paradas.push(...v.paradas); } else m.set(k, v);
    }
    const todas = [...m.values()].filter(v => vigente(v) || futuro(v));
    for (const v of todas) { v.rutas = [...new Set(v.rutas)]; v.paradas = [...new Set(v.paradas)]; }
    return todas;
  }
  async function consultar() {
    if (pidiendo || document.hidden) return;
    pidiendo = true; ultimo = ahora();
    try {
      const r = await fetch('vivo/alerts.pb', { cache: 'no-store' });
      if (!r.ok) throw Error(r.status === 599 ? 'no hay internet o TransMilenio no responde' : `TransMilenio respondió error ${r.status}`);
      const f = leerAvisos(await r.arrayBuffer()); horaArchivo = f.hora; falla = '';
      if (f.avisos.length) { lista = juntar(f.avisos); horaDatos = f.hora; } // un archivo vacío no borra los avisos que ya se tenían
      const rs = new Set(lista.flatMap(v => v.rutas)); ids = [[...rs].filter(x => porId[x]).length, rs.size];
    } catch (e) { falla = e.message; }
    pidiendo = false;
    el('cuentaAvisos').textContent = lista.filter(vigente).length || '';
    if (modo === 'avisos') pantalla(); Inicio.avisos(); if (modo === 'inicio' && Nativo.estado) CopitoHabla.enInicio(); if (modo === 'rutas' && ruta) enRuta(ruta[0]);
  }
  const dia = s => new Date(s * 1000).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  function fecha(v) {
    const p = v.periodos.find(p => !p.hasta || p.hasta > ahora()); if (!p) return '';
    const h = p.hasta && p.hasta < ahora() + 3e8 ? ` hasta el ${dia(p.hasta)}` : '';
    return p.desde > ahora() ? `Empieza el ${dia(p.desde)}${h && ' y va' + h}` : p.desde ? `Desde el ${dia(p.desde)}${h}` : h ? `Hasta el ${dia(p.hasta)}` : '';
  }
  function paradaDe(x) {
    if (!sitio) { sitio = new Map(); base.estaciones.forEach((e, i) => sitio.set(e[3], [e[0], { estacion: i }])); base.paradas.forEach((s, i) => sitio.set(s[5], [s[0].replace(/\.$/, ''), { parada: i }])); }
    return sitio.get(x);
  }
  function tarjeta(v, completa) {
    const d = nodo('div', 'alerta'), causa = CAUSA[v.causa], f = fecha(v);
    d.append(nodo('span', 'tipo', (EFECTO[v.efecto] || 'Aviso') + (causa ? ` por ${causa}` : '')), nodo('h3', '', v.titulo));
    if (v.detalle) d.append(nodo('p', '', v.detalle));
    if (f) d.append(nodo('small', '', f));
    if (completa) {
      const ps = nodo('div', 'placas'), rs = v.rutas.map(x => porId[x]).filter((r, i, t) => r && t.findIndex(o => o && o[3] === r[3] && letrero(o) === letrero(r)) === i), ss = v.paradas.map(paradaDe).filter(Boolean), resto = Math.max(0, rs.length - 24) + Math.max(0, ss.length - 12);
      for (const r of rs.slice(0, 24)) { const b = nodo('button', 'placa', letrero(r)); Colores.pintar(b, r); b.setAttribute('aria-label', `Ver ruta ${letrero(r)}`); b.onclick = () => abrirRuta(r); ps.append(b); }
      for (const [n, l] of ss.slice(0, 12)) { const b = nodo('button', 'parada', n); b.onclick = () => Mapa.abrir(l); ps.append(b); }
      if (resto) ps.append(nodo('small', '', `y ${resto} más`));
      if (ps.childNodes.length) d.append(ps);
    }
    return d;
  }
  const mia = v => v.rutas.some(esFavorita) || [...Favoritos.lista('parada'), ...Favoritos.lista('lugar')].some(l => l.oficial && v.paradas.includes(l.oficial));
  /** Un aviso que habla de una protesta. TransMilenio casi nunca llena la causa: también se mira lo que dice. */
  const esProtesta = v => v.causa === 5 || /manifestaci|protesta/i.test(`${v.titulo} ${v.detalle}`);
  function pantalla() {
    const n = [], grupo = (t, v) => { if (v.length) n.push(nodo('p', 'grupo', t), ...v.map(x => tarjeta(x, true))); };
    if (horaDatos) n.push(semaforo(nodo('button'), 'avisos', horaDatos, 3600, 21600));
    else n.push(nodo('p', 'aviso', falla ? 'No se pudieron cargar los avisos.' : horaArchivo ? 'No hay avisos por ahora.' : 'Buscando avisos…'));
    const hoy = lista.filter(vigente), otras = hoy.filter(v => !mia(v));
    grupo('En tus favoritos', hoy.filter(mia)); grupo(hoy.length > otras.length ? 'Los demás' : 'Ahora', otras); grupo('Próximos', lista.filter(futuro));
    if (horaDatos && !lista.length) n.push(nodo('p', 'aviso', 'No hay avisos por ahora.'));
    Lector.refrescar(el('listaAvisos'), n);
  }
  // Avisos en el celular y widget: la parte Android revisa sola, con las rutas marcadas con estrella.
  let nota = '';
  function seguir() {
    if (!Nativo.estado) return;
    const rs = (Nativo.estado.nativo >= 7 ? favoritas() : [...favs].map(id => porId[id]).filter(Boolean)).sort((a, b) => a[3] - b[3] || a[1].localeCompare(b[1], 'es', { numeric: true })).slice(0, 20).map(r => { const c = Colores.de(r); return { id: r[0], ids: hermanas(r[0]), l: letrero(r), c, t: Colores.tinta(c), n: nombre(r).slice(0, 60) }; });
    Nativo.pedir('seguir', { d: JSON.stringify({ avisos: leer('avisarme', false), cada: 30, wifi: leer('soloWifi', false), rutas: rs }) }).catch(() => {});
  }
  /** Pide permiso para notificar por otra cosa que no son los avisos de los buses favoritos: al(si). */
  let otro = null;
  function permiso(al) { otro = al; Nativo.pedir('permiso/avisos').catch(() => { otro = null; al(false); }); }
  function encender(si) {
    if (!si) { guardar('avisarme', false); nota = ''; seguir(); return Inicio.avisos(); }
    Nativo.pedir('permiso/avisos').catch(() => {});
  }
  Nativo.al('permisoAvisos', o => { if (otro) { const al = otro; otro = null; return al(o.si); } guardar('avisarme', o.si); nota = o.si ? '' : 'Android no dio permiso para avisarte. Puedes darlo en los ajustes de la app.'; Nativo.revisar().then(() => { seguir(); Inicio.avisos(); }); });
  function interruptor(texto, si, al) { const b = nodo('button', 'interruptor'); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', si); b.append(nodo('span', '', texto), nodo('i')); b.onclick = () => al(!si); return b; }
  /** Avisos en el celular y con qué conexión revisar. */
  function interruptores() {
    const e = Nativo.estado, si = leer('avisarme', false), n = [], aviso = (t, c = 'aviso') => nodo('p', c, t); if (!e) return n;
    n.push(interruptor('Avisarme de mis buses en el celular', si, encender));
    if (nota || si && !e.puedeAvisar) { const b = nodo('button', 'fila', 'Abrir los ajustes de la app'); b.onclick = () => Nativo.pedir('abrir', { q: 'ajustes' }); n.push(aviso(nota || 'Android tiene bloqueados los avisos de esta app.', 'aviso ojo'), b); }
    if (si || e.widget) n.push(interruptor('Revisar solo con wifi', leer('soloWifi', false), k => { guardar('soloWifi', k); seguir(); Inicio.avisos(); }));
    if (si) n.push(favs.size ? aviso('Te avisa de tus buses favoritos aunque la app esté cerrada. Puede tardar unos 30 minutos.') : aviso('Marca tus buses con la estrella en Rutas y paradas para que te avise de ellos.', 'aviso ojo'));
    return n;
  }
  /** Un aviso en una línea: sus rutas y el título. */
  function corto(v) {
    const b = nodo('button', 'aviso-corto'), rs = v.rutas.map(x => porId[x]).filter((r, i, t) => r && t.findIndex(o => o && letrero(o) === letrero(r)) === i);
    b.append(...rs.slice(0, 2).map(r => Colores.pintar(nodo('span', 'placa', letrero(r)), r)), ...(rs.length > 2 ? [nodo('small', '', `y ${rs.length - 2} más`)] : []), nodo('span', 'txt', v.titulo)); b.onclick = () => cambiarModo('avisos'); return b;
  }
  /** Los primeros avisos en una línea, los de tus favoritos primero. Al tocarlos se ven completos. */
  function cortos(cuantos) {
    const hoy = lista.filter(vigente), orden = [...hoy.filter(mia), ...hoy.filter(v => !mia(v))], ver = () => cambiarModo('avisos');
    const n = orden.slice(0, cuantos).map(corto);
    if (!n.length) n.push(nodo('p', 'aviso', horaDatos || horaArchivo ? 'No hay avisos por ahora.' : falla ? 'No se pudieron cargar los avisos.' : 'Buscando avisos…'));
    if (orden.length > cuantos || lista.some(futuro)) { const b = nodo('button', 'fila', lista.length > cuantos ? `Ver los ${lista.length} avisos` : 'Ver todos'); b.onclick = ver; n.push(b); }
    return n;
  }

  const activos = () => lista.filter(vigente);
  const deRuta = r => { const ids = hermanas(r); return activos().filter(v => v.rutas.some(x => ids.includes(x))); };
  const deParadas = p => activos().filter(v => v.paradas.some(x => p.includes(x)));
  const nodos = v => v.slice(0, 3).map(x => tarjeta(x, false));
  function enRuta(r) { const n = deRuta(r).length, b = el('avisoRuta'), fin = Mapa.corteRuta(r); b.hidden = !n && !fin; b.textContent = [fin, n ? n === 1 ? '1 aviso en esta ruta' : `${n} avisos en esta ruta` : ''].filter(Boolean).join(' '); b.onclick = () => Mapa.fichaRuta(); }
  return {
    permiso, interruptor, corto, esProtesta,
    /** Un aviso en palabras: { que, titulo, detalle, fecha, rutas, mia }. */
    enPalabras(v) { const causa = CAUSA[v.causa], rs = [...new Set(v.rutas.map(x => porId[x]).filter(Boolean).map(letrero))]; return { que: (EFECTO[v.efecto] || 'Aviso') + (causa ? ` por ${causa}` : ''), titulo: v.titulo, detalle: v.detalle, fecha: fecha(v), mia: mia(v), rutas: rs.length > 6 ? `${rs.slice(0, 5).join(', ')} y ${rs.length - 5} rutas más` : rs.join(', ').replace(/, ([^,]*)$/, ' y $1') }; },
    /** Todos: los de los favoritos primero y los que no han empezado al final. null si todavía no llegan. */
    todos: () => horaArchivo ? [...lista.filter(vigente).sort((a, b) => mia(b) - mia(a)), ...lista.filter(futuro)] : null, falla: () => falla, encender, enCelular: () => leer('avisarme', false),
    /** La protesta que toca los favoritos, si hay una. */
    protesta: () => activos().find(v => esProtesta(v) && mia(v)),
    pantalla, seguir, cortos, interruptores, deRuta, deParadas, nodos,
    nodosDeRuta: r => nodos(deRuta(r)), deParada: p => nodos(deParadas(p)),
    enRuta,
    cadaTanto() { if (!ultimo || ahora() - ultimo > (falla ? 60 : CADA_AVISOS)) consultar(); },
    resumen: () => [['Avisos de TransMilenio', falla || (horaDatos ? `${lista.length} (${hora(horaDatos)})` : horaArchivo ? `0 (${hora(horaArchivo)})` : '…')], ...(ids[1] ? [['Rutas de los avisos reconocidas', `${ids[0]} de ${ids[1]}`]] : [])],
    iniciar() { el('refrescarAvisos').onclick = consultar; consultar(); }
  };
})();
