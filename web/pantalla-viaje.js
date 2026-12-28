// Pantalla para planear un viaje: elegir origen, destino, hora y preferencia, y ver las opciones en el mapa.
const Viaje = (() => {
  const el = id => document.getElementById(id);
  let plan, vagones, puntos = { desde: null, hasta: null }, cuando = null, pide = {}, buscandome = 0, prefiere = { value: 'rapido' }, servicio = 'todos', resultado = null, elegida = null, conGps = false, capa, turno = 0, calculado = 0, mostradas = null;
  const bogota = (ms = Date.now()) => new Date(ms - 5 * 3600e3).toISOString(); // Bogotá siempre es UTC-5
  const reloj = u => { const m = ((Math.round(u / 6) % 1440) + 1440) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}\u00a0${h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'}`; };
  /** "5:00 a 9:00 a. m.", sin repetir a. m. o p. m. */
  const entre = (a, b) => { const x = reloj(a), y = reloj(b); return x === y ? x : `${x.slice(-5) === y.slice(-5) && b - a < 4320 ? x.slice(0, x.indexOf('\u00a0')) : x} a ${y}`; };
  const minutos = u => { const m = Math.max(1, Math.round(u / 6)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
  const codigo = s => /^\d+[A-Z]\d+$/i.test(s[3]) ? s[3] : ''; // el que está pintado en el paradero, como 126A05
  const nombreParada = i => base.paradas[i][0].replace(/[.|\s]+$/, '');
  const rutaDe = b => base.rutas[plan.P[b.p][0]];
  function letreroDe(b) { const l = plan.P[b.p][4]; let r = l[0]; for (let k = 1; k < l.length; k += 2) if (l[k] <= b.i) r = l[k + 1]; return r; }
  function destinoDe(b) { // en rutas de ida y vuelta, solo la mitad que corresponde al letrero
    const c = letreroDe(b), partes = partesDe(rutaDe(b)), mia = partes.find(s => s.startsWith(c + ' '));
    return mia ? mia.slice(c.length + 1) : partes.join(' ↔ ');
  }

  function campo(k) {
    const p = puntos[k], b = el(k); b.className = p ? 'puesto' : '';
    b.querySelector('span').textContent = p ? p.nombre : k === 'desde' ? buscandome ? 'Buscando tu ubicación…' : 'Elige el origen' : '¿A dónde vas?';
    el(k === 'desde' ? 'guardaDesde' : 'guardaHasta').replaceChildren(...(p && p.tipo !== 'gps' ? [Favoritos.estrella('lugar', p)] : []));
  }
  function poner(k, p) {
    if (k === 'desde') buscandome = 0;
    puntos[k] = p; campo(k); el('punto').hidden = true;
    if (p && p.tipo !== 'gps') Favoritos.usar(p);
    calcular();
  }

  // Buscador de estaciones y paradas
  let lugares, direcciones = null, pidiendo = false;
  function cargarDirecciones() { // 3 MB: solo cuando se va a escribir un origen o un destino
    if (direcciones || pidiendo) return pidiendo || Promise.resolve();
    return pidiendo = fetch('direcciones.json').then(r => { if (!r.ok) throw Error(); return r.json(); }).then(d => { direcciones = crearDirecciones(d); if (!el('punto').hidden && el('buscarPunto').value) listarLugares(); }).catch(() => {}).then(() => { pidiendo = false; });
  }
  function prepararLugares() {
    const usadas = new Set(base.paradas.map(s => s[4]));
    lugares = base.estaciones.map((e, i) => ({ nombre: e[0], lat: e[1], lon: e[2], estacion: i, tipo: 'Estación de TransMilenio' })).filter(e => usadas.has(e.estacion))
      .concat(base.paradas.map((s, i) => ({ nombre: s[0].replace(/\.$/, ''), lat: s[1], lon: s[2], parada: i, codigo: codigo(s), tipo: codigo(s) ? `Parada ${codigo(s)}` : 'Parada' })).filter(s => base.paradas[s.parada][4] < 0));
    for (const l of lugares) l.busca = plano(l.nombre + ' ' + (l.codigo || ''));
  }
  /** Estaciones y paradas que cumplen con lo escrito, las mejores primero. */
  function paradas(q) {
    const palabras = q.split(/\s+/), punt = l => (l.codigo && l.codigo.toLowerCase() === q ? 0 : 4) + (l.estacion >= 0 ? 0 : 2) + (l.busca.startsWith(q) ? 0 : 1);
    return lugares.filter(l => palabras.every(p => l.busca.includes(p))).sort((a, b) => punt(a) - punt(b) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  }
  /** Lo que cumple con lo escrito o lo dicho: { r: los sitios por grupos, falta: qué hacer si es una dirección que no aparece }. soloParadas: sin direcciones ni lugares guardados. */
  function encontrar(texto, soloParadas) {
    const q = plano(texto.trim()), mios = soloParadas ? [] : Favoritos.lista('lugar').filter(l => plano(l.nombre).includes(q)); let r = paradas(q).slice(0, 60), falta = '';
    if (!soloParadas && direcciones) {
      const d = direcciones.direccion(q), grupo = (nombre, l) => l.map((x, i) => i ? x : { ...x, grupo: nombre }), otros = d.entendida ? [] : direcciones.lugares(q);
      const corte = r.findIndex(l => !(l.estacion >= 0)), est = corte < 0 ? r : r.slice(0, corte), par = corte < 0 ? [] : r.slice(corte);
      r = [...grupo('Direcciones', d.lista), ...grupo('Estaciones', est), ...grupo('Lugares y barrios', otros), ...grupo('Paradas', par)];
      if (d.entendida && !d.lista.length) falta = 'No encontré esa dirección. Escríbela así: Calle 72 # 10-34, o Carrera 7 con Calle 32. Si es en el sur, agrega Sur.';
    }
    return { r: [...mios.map((l, i) => i ? l : { ...l, grupo: 'Favoritos' }), ...r], falta };
  }
  function listarLugares() {
    const q = plano(el('buscarPunto').value.trim());
    let r, falta = '';
    if (!q) {
      const vistos = new Set(), unicos = (l, g) => l.filter(x => !vistos.has(Favoritos.idLugar(x)) && vistos.add(Favoritos.idLugar(x)) && (!pide.paradas || x.estacion >= 0 || x.parada >= 0)).map((x, i) => i ? x : { ...x, grupo: g });
      if (pide.menos) vistos.add(Favoritos.idLugar(pide.menos)); r = [...unicos([...Favoritos.lista('lugar'), ...Favoritos.lista('parada')], 'Favoritos'), ...unicos(Favoritos.recientes(), 'Recientes')];
    }
    else ({ r, falta } = encontrar(q, pide.paradas));
    Lector.cambiar(el('lugares'), [...(falta ? [nodo('li', 'vacio', falta)] : []), ...r.flatMap(l => {
      const li = nodo('li'), b = nodo('button', 'ir'), t = nodo('span', 'txt', l.nombre); t.append(nodo('small', '', l.tipo)); b.append(l.tipo === 'gps' ? '' : Colores.lugar(l), t);
      b.onclick = () => { const { busca, grupo, ...p } = l; escogido(p); }; li.append(b); if (!pide.paradas) li.append(Favoritos.estrella('lugar', (({ busca, grupo, ...x }) => x)(l), listarLugares)); return l.grupo ? [nodo('li', 'grupo', l.grupo), li] : [li];
    })]);
    if (q && !r.length && !falta) el('lugares').append(nodo('li', 'vacio', 'No encontré ese lugar. También puedes elegir el punto en el mapa.'));
  }
  /** Abre el buscador. pide: {titulo, hint, al(punto)}; menos: un sitio que no va en la lista; paradas: solo estaciones y paradas; sinUbicar: "Mi ubicación" se guarda sin buscarla; viaje: queda en la pantalla del viaje. */
  function pedirPunto(p) {
    pide = p; el('tituloPunto').textContent = p.titulo; el('buscarPunto').value = ''; el('buscarPunto').placeholder = p.hint || 'Dirección, lugar, estación o paradero'; el('avisoPunto').hidden = !p.aviso; el('avisoPunto').textContent = p.aviso || '';
    el('enMapa').hidden = !!p.paradas; el('miUbicacion').hidden = !!p.paradas || !!p.sinMi;
    el('miUbicacion').disabled = !conGps; el('miUbicacion').querySelector('small').textContent = conGps ? '' : 'Necesita el instalador 0.5';
    el('dictar').hidden = !(Nativo.estado && Nativo.estado.dictado); if (!p.paradas) cargarDirecciones();
    if (p.viaje && conGps && leer('ubicado', false)) donde(() => {}, () => {}); // mientras escoge, para que "Mi ubicación" salga de una vez
    listarLugares(); el('punto').hidden = false; el('punto').scrollTop = 0; Lector.ir(el('tituloPunto'));
  }
  function escogido(p) { el('punto').hidden = true; pide.al(p); }
  /** Lo que la persona dijo, escrito por el celular en hasta tres versiones. Se queda la primera que encuentra algo, y quien oye sigue en ese resultado. */
  function dictado({ textos }) {
    if (el('punto').hidden) return; const a = el('avisoPunto'), primero = () => el('lugares').querySelector('.ir'); a.hidden = !!textos;
    if (!textos) { a.textContent = 'No te entendí. Toca Dictar otra vez o escríbelo.'; return Lector.decir(a.textContent, true); }
    for (const t of [...textos, textos[0]]) { el('buscarPunto').value = t; listarLugares(); if (primero()) return Lector.ir(primero()); }
    Lector.decir(el('lugares').textContent, true);
  }
  function abrirPunto(k, aviso) {
    if (k === 'desde' && buscandome) { buscandome = 0; campo('desde'); }
    pedirPunto({ titulo: { desde: '¿Desde dónde sales?', hasta: '¿A dónde vas?' }[k], menos: puntos[k === 'desde' ? 'hasta' : 'desde'], aviso, viaje: true, al: p => poner(k, p) });
  }
  /** Los sitios más cercanos a un punto donde pasan buses: [{ ...lugar, metros }]. Entre la estación y sus propias paradas, solo la estación. */
  const cercanas = (p, n) => lugares.filter(l => l.estacion >= 0 ? plan.estacion(l.estacion).length : plan.conServicio(l.parada)).map(l => ({ ...l, metros: Math.hypot((l.lat - p.lat) * 110574, (l.lon - p.lon) * 110950) })).sort((a, b) => a.metros - b.metros).slice(0, n);
  const aqui = p => ({ nombre: p.error > 300 ? 'Mi ubicación aproximada' : 'Mi ubicación', lat: p.lat, lon: p.lon, tipo: 'gps' }), AQUI = () => ({ nombre: 'Mi ubicación', tipo: 'gps' });
  let aca = null, enCamino = null; // la última ubicación que se supo, y la que se está pidiendo
  /** Como dondeEstoy, sin volver a esperar si se supo hace menos de un minuto o si ya se está buscando. */
  function donde(bien, mal) {
    if (aca && Date.now() - aca.hora < 60000) return bien(aca);
    if (!enCamino) { const fin = f => x => { enCamino = null; f(x); }; enCamino = new Promise((si, no) => dondeEstoy(fin(p => { aca = { ...p, hora: Date.now() }; si(aca); }), fin(no))); }
    enCamino.then(bien, mal);
  }
  /** Llena un extremo del viaje con la ubicación actual, sin tapar la pantalla. Si no se puede, deja elegirlo. */
  function ubicar(k) {
    if (!conGps) return abrirPunto(k);
    const mio = buscandome = Date.now(); campo('desde'); const sigue = () => buscandome === mio && modo === 'viaje';
    donde(p => { if (buscandome === mio) { buscandome = 0; poner(k, aqui(p)); } }, t => { if (!sigue()) return; buscandome = 0; campo('desde'); abrirPunto(k, t); });
  }
  /** Ir a un sitio. Desde dónde se sale siempre lo dice la persona. conserva: si acaba de escoger el origen, se queda. */
  function ir(p, conserva) {
    if (!conserva || puntos.hasta) puntos.desde = null; puntos.hasta = p; buscandome = 0; resultado = elegida = null; Favoritos.usar(p);
    if (modo !== 'viaje') cambiarModo('viaje'); campo('desde'); campo('hasta'); calcular(); if (!puntos.desde) abrirPunto('desde');
  }
  function nuevo() { pedirPunto({ titulo: '¿A dónde vas?', sinMi: true, viaje: true, al: p => ir(p) }); }
  function nuevoLugar(luego = Inicio.pintar) { pedirPunto({ titulo: 'Guardar lugar', sinMi: true, al: p => Favoritos.nuevo('lugar', p, luego) }); }
  function nuevaRuta(luego = Inicio.pintar) {
    pedirPunto({ titulo: '¿Desde dónde sales?', sinUbicar: true, al: desde => pedirPunto({ titulo: '¿A dónde llegas?', sinUbicar: true, menos: desde, al: hasta => {
      if (Favoritos.idLugar(desde) === Favoritos.idLugar(hasta)) return pedirPunto({ ...pide, aviso: 'Ese es el mismo punto de salida. Elige otro.' });
      Favoritos.nuevo('viaje', { nombre: `${corto(desde)} a ${corto(hasta)}`, desde, hasta }, luego);
    } }) });
  }
  let deInicio = false;
  /** Elegir un punto en el mapa. Si se pidió desde el inicio, al terminar vuelve allá. */
  function apuntar(si, eligio) { el('mira').hidden = !si; document.body.classList.toggle('apuntando', si); if (!si && deInicio) { deInicio = false; if (!eligio || !pide.viaje) cambiarModo('inicio'); } }

  function calcular() {
    resultado = elegida = marcada = abierta = null; enMapa = ''; calculado = Date.now(); capa.clearLayers(); el('viaje').hidden = true;
    for (const k of ['desde', 'hasta']) if (puntos[k]) marca(puntos[k], k);
    if (!puntos.desde || !puntos.hasta) { const p = puntos.desde || puntos.hasta; Hoja.parar(); if (p) mapa.setView([p.lat, p.lon], 15, { animate: false }); pintar(); return; }
    abrirHoja(); el('viaje').replaceChildren(nodo('p', 'aviso', 'Calculando…'));
    const mio = ++turno;
    setTimeout(() => {
      if (mio !== turno) return;
      const f = cuando ? cuando.fecha : bogota(), min = +f.slice(11, 13) * 60 + +f.slice(14, 16);
      const pedir = s => plan.planear(puntos.desde, puntos.hasta, f.slice(0, 10), min, { llegar: !!cuando && cuando.llegar, prefiere: prefiere.value, servicio: s, candidatas: cuando ? 0 : 10, caben: 10 });
      cuantas = 5; resultado = pedir(servicio);
      resultado.pedido = min; resultado.todas = resultado.opciones; mostradas = null; opciones(); comparar(pedir, mio);
    }, 40);
  }
  const idsDe = i => { const s = base.paradas[i]; return s[4] >= 0 ? [s[5], base.estaciones[s[4]][3]] : [s[5]]; };
  const corto = p => p.nombre.split(' - ')[0].replace(/^Punto cerca de /, '');
  /** Calcula una ruta guardada con la hora del relojito. */
  function cargar(v) {
    const gps = ['desde', 'hasta'].find(k => v[k].tipo === 'gps'); buscandome = 0; resultado = elegida = null;
    puntos.desde = gps === 'desde' ? null : v.desde; puntos.hasta = gps === 'hasta' ? null : v.hasta;
    if (modo !== 'viaje') cambiarModo('viaje'); campo('desde'); campo('hasta'); calcular(); if (gps) ubicar(gps);
  }
  const planes = new Map();
  /** Cuándo pasa el primer bus de una ruta guardada, saliendo ahora: al({letrero, ruta, cuando, vivo}), o null si no se sabe.
   *  Con "Mi ubicación", solo si ya se había dado el permiso: el inicio nunca lo pide. */
  function proximo(v, al) {
    const gps = [v.desde, v.hasta].some(p => p.tipo === 'gps');
    if (gps && !(aca && Date.now() - aca.hora < 3e5)) {
      if (!conGps || !leer('ubicado', false)) return al(null);
      return donde(() => proximo(v, al), () => al(null));
    }
    const de = p => p.tipo === 'gps' ? { ...p, ...aca } : p, desde = de(v.desde), hasta = de(v.hasta), f = bogota(), { t } = Mapa.ahoraT(), k = [desde.lat, desde.lon, hasta.lat, hasta.lon, prefiere.value, servicio].join();
    let g = planes.get(k);
    if (!g || Date.now() - g.hora > 3e5 || g.dia !== f.slice(0, 10) || g.todas.length && Math.min(...g.todas.map(o => o.sale)) < t - 6) {
      const pide = s => plan.planear(desde, hasta, f.slice(0, 10), +f.slice(11, 13) * 60 + +f.slice(14, 16), { prefiere: prefiere.value, servicio: s, ligera: true }).opciones;
      if (planes.size > 12) planes.clear(); planes.set(k, g = { hora: Date.now(), dia: f.slice(0, 10), todas: pide(servicio) });
    }
    const vivas = Mapa.conEspera(g.todas, prefiere.value, desde.estacion >= 0), o = (vivas && vivas.length ? vivas : g.todas)[0]; if (!o) return al(null);
    const b = o.buses[0], r = b.falta !== undefined && Mapa.rango(b.falta);
    al({ letrero: letreroDe(b), ruta: rutaDe(b), vivo: !!r, cuando: r ? r[1] <= 2 ? 'llegando' : `${r[0]} a ${r[1]} min` : reloj(b.sale), dia: b.sale >= 8640 ? 'mañana ' : '' });
  }
  function abrirHoja() { Hoja.nueva(); el('viaje').hidden = false; el('viaje').scrollTop = 0; }
  function marca(p, k) { L.circleMarker([p.lat, p.lon], { radius: 9, weight: 4, color: '#16803c', className: k === 'desde' ? '' : 'a-pie', fillColor: '#fff', fillOpacity: 1 }).bindPopup(nodo('b', '', (k === 'desde' ? 'Origen: ' : 'Destino: ') + p.nombre)).addTo(capa); }
  const DIBUJO = {
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', cambio: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', vivo: '<circle cx="6" cy="18" r="1.5"/><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/>',
    abre: '<path d="m6 9 6 6 6-6"/>', estacion: '<path d="M5 4h14v13H5zM5 11h14M8 17v3.500M16 17v3.500"/>', paradero: '<path d="M7 3v18M7 4h11v8H7"/>', pie: '<circle cx="13" cy="4" r="1.6"/><path d="M9 21l3-7-2-3 1-4 4 3 3 1M8 11l3-4M12 14l3 3 1 4"/>'
  };
  function icono(k) { const i = nodo('i', 'icono'); i.setAttribute('aria-hidden', 'true'); i.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${DIBUJO[k]}</svg>`; return i; }
  /** Aviso rojo con reloj. fuerte: lo principal; resto: qué hacer. */
  function alerta(fuerte, resto = '') { const d = nodo('div', 'alerta-bus'), t = nodo('span'); t.append(nodo('b', '', fuerte), resto && ' ' + resto); d.append(icono('reloj'), t); return d; }
  const esTM = b => Colores.servicio(rutaDe(b))[1] === 'tm', deCalle = b => [3, 4, 5].includes(rutaDe(b)[3]);
  /** El viaje dibujado en orden: a pie, cada bus con su insignia, más ancha entre más dura, y un círculo en cada cambio. En la franja solo va el número de la ruta; los minutos van debajo, pequeños. */
  function trazo(o) {
    const d = nodo('div', 'placas trazo'), todo = o.buses.reduce((t, b) => t + b.llega - b.sale, 0);
    const pie = u => { if (u >= 6) { const p = nodo('span', 'pie'); p.append(icono('pie'), minutos(u)); d.append(p); } };
    pie(o.aPie[0]);
    o.buses.forEach((b, k) => {
      const x = nodo('span', 'tramo'), va = k ? nodo('span', 'va') : x, parte = (b.llega - b.sale) / todo; x.append(texturas(placa(b), o, k), nodo('small', 'dura-tramo', minutos(b.llega - b.sale))); x.style.setProperty('--c', Colores.de(rutaDe(b), letreroDe(b))); va.style.flexGrow = Math.max(.1, parte); va.style.maxWidth = `${Math.round(parte * 100)}%`;
      if (k) { const c = nodo('span', 'cruce'); c.append(icono('cambio')); if (o.aPie[k] >= 30) pie(o.aPie[k]); va.append(c, x); } d.append(va); // el cambio no se separa del bus que sigue
    });
    pie(o.aPie[o.buses.length]); return d;
  }
  /** Con varios buses del mismo color de calle, cada uno lleva su textura encima: así se nota que son rutas distintas. */
  function texturas(e, o, k) { const n = o.buses.slice(0, k).filter(b => !esTM(b)).length; if (n && !esTM(o.buses[k])) e.classList.add(`textura${(n - 1) % 3 + 1}`); return e; }
  /** En qué estaciones se cambia de bus, con el mismo círculo del transbordo. */
  function cambios(o) {
    if (o.buses.length < 2) return []; const d = nodo('div', 'cambios');
    o.buses.slice(0, -1).forEach(b => { const x = nodo('span'); const c = nodo('i', 'cruce'); c.append(icono('cambio')); x.append(c, sitio(b.baja).lugar); d.append(x); }); return [d];
  }
  function placa(b) { const l = letreroDe(b); return Colores.pintar(nodo('span', 'placa', l), rutaDe(b), l); }

  const suenan = new Map(), comoSuena = t => { if (!suenan.has(t)) suenan.set(t, hablado(t)); return suenan.get(t); };
  /** Una parada en palabras. "PORTAL SUR T6" es portal y plataforma. En "Usar sin mirar", con el nombre como se dice: "barrio Mandalay" y no "Br. Mandalay". */
  function sitio(i) {
    const p = base.paradas[i], n = nombreParada(i), v = vagones(i), enEst = p[4] >= 0, t = enEst && n.match(/^(.*?)\s+(T-?\d+\w?( [A-H])?)$/), plat = enEst && n.match(/\b(?:Plat|PLT|Plataforma)\s*(\d)/i), cod = codigo(p);
    const s = v ? { lugar: v.nombre, vagon: v.numero, donde: v.numero && `vagón\u00a0${v.numero}` } : t ? { lugar: t[1], donde: SinMirar.activo() ? `plataforma ${t[2].replace('-', '')}` : t[2] } : enEst ? { lugar: base.estaciones[p[4]][0].split(' - ')[0], donde: plat && `plataforma ${plat[1]}` } : { lugar: n, donde: cod && `paradero ${cod}` };
    if (p[4] >= 0 && s.lugar === s.lugar.toUpperCase()) s.lugar = limpiarDestino(s.lugar) === s.lugar ? base.estaciones[p[4]][0].split(' - ')[0] : limpiarDestino(s.lugar);
    if (SinMirar.activo()) s.lugar = comoSuena(s.lugar); s.completo = !s.donde ? s.lugar : SinMirar.activo() ? `${s.lugar}, ${s.donde}` : `${s.lugar} (${s.donde})`; return s;
  }
  const mismaEstacion = (a, b) => a === b && base.paradas[a][4] >= 0 || base.paradas[a][4] >= 0 && base.paradas[a][4] === base.paradas[b][4];
  const vagonDe = i => vagones.deEstacion(base.paradas[i][4], []).find(v => v.lados.some(l => l.parada === i));
  /** ", hacia el norte" para ir de un vagón a otro de la misma estación. */
  function haciaVagon(a, b) { const v = vagones.deEstacion(base.paradas[a][4], []), k = i => v.findIndex(u => u.lados.some(l => l.parada === i)), p = v[k(b) < k(a) ? 0 : v.length - 1]; return p && p.extremo ? `, hacia el ${p.extremo}` : ''; }
  /** Cómo se hace el cambio entre dos buses. u: tiempo a pie. */
  function comoCambiar(baja, sube, u) {
    const a = sitio(baja), b = sitio(sube), pie = u >= 3 ? `, ${minutos(u)} a pie` : '';
    if (baja === sube) return base.paradas[baja][4] >= 0 ? `Espera ahí mismo${b.donde ? `, en ${b.vagon ? 'el ' : ''}${b.donde}` : ''}.` : 'Espera en el mismo paradero.';
    if (mismaEstacion(baja, sube)) {
      if (a.vagon && a.vagon === b.vagon) return `Espera en el mismo vagón, el ${b.vagon}.`;
      const como = a.vagon && b.vagon ? `Pasa del ${a.donde} al ${b.donde}${haciaVagon(baja, sube)}${pie}` : b.donde ? `Ve a ${b.donde}${pie}` : `Cambia de bus en la misma estación${pie}`;
      return `${como}. No salgas de la estación.`;
    }
    return `${base.paradas[baja][4] >= 0 ? 'Sal de la estación y ve' : 'Ve'} a ${b.completo}${pie}.`;
  }

  /** Lo mismo en pocas palabras. Es lo que se ve; comoCambiar es lo que se oye. */
  function cambioCorto(baja, sube, u) {
    const a = sitio(baja), b = sitio(sube), dura = u >= 3 ? ` · ${minutos(u)} a pie` : '', aqui = t => parada(sube, t);
    if (baja === sube) return ['Espera ', aqui('ahí mismo')];
    if (mismaEstacion(baja, sube)) return b.vagon && a.vagon === b.vagon ? ['Espera en el ', aqui('mismo vagón')] : b.vagon ? ['Pasa al ', aqui(b.donde), dura] : b.donde ? [/^plat/.test(b.donde) ? 'Ve a la ' : 'Ve a la parada ', aqui(b.donde), dura] : ['Cambia ', aqui('ahí mismo'), dura];
    const va = u >= 3 ? `Camina ${minutos(u)} ` : 'Ve '; // si el otro paradero se llama igual, lo que lo distingue es su código
    return a.lugar === b.lugar && b.donde && !b.vagon ? [`${va}${/^paradero/.test(b.donde) ? 'al' : /^plat/.test(b.donde) ? 'a la' : 'a la parada'} `, aqui(b.donde)] : [`${va}a `, aqui(b.lugar), b.donde && !/^paradero/.test(b.donde) ? ` · ${b.vagon || /^plat/.test(b.donde) ? b.donde : `parada ${b.donde}`}` : ''];
  }
  /** Qué se paga en cada bus con tarjeta personalizada: 'paga', 'gratis', '' si no se valida o 'duda'. Reglas en transbordo.js. */
  function cobros(o) {
    const { ventana, maximo } = Mas.transbordos(), tipo = b => { const t = rutaDe(b)[3]; return t === 1 || t === 6 ? 'tm' : t === 2 || t === 7 ? '' : 'sitp'; }; let paga = null, usos = [], ant = null, duda = false;
    return o.buses.map((b, k) => {
      const t = tipo(b); if (k && mismaEstacion(o.buses[k - 1].baja, b.sube)) return ''; if (!t) { duda = true; return 'duda'; } // en alimentadores y cable no es claro dónde se valida
      const libre = paga !== null && Transbordo.gratis(usos)[t] && usos.length <= maximo && b.sale - paga <= (ventana - 5) * 6 && !plan.juntas(plan.P[ant.p][0]).includes(plan.P[b.p][0]) && ant.sube !== b.sube;
      if (libre) usos.push(t); else { paga = b.sale; usos = [t]; } ant = b; return duda ? 'duda' : libre ? 'gratis' : 'paga';
    });
  }

  const claveDe = o => o.clave || o.buses.map(b => `${plan.P[b.p][0]}:${b.sube}`).join();
  /** Los viajes que dependen de un bus de cierre sin confirmar van después de los demás. */
  const seguras = todas => { const l = sinRodeos(todas), d = new Map(l.map(o => [o, plan.limites(o, diaDe()).some(dudoso)])); return [...l.filter(o => !d.get(o)), ...l.filter(o => d.get(o))]; };
  /** Quita la que hace cambiar de bus más veces para llegar igual, si empiezan en el mismo bus y no ahorra caminar. */
  const sinRodeos = l => l.filter(o => !l.some(p => p.buses.length < o.buses.length && claveDe(p).split(',')[0] === claveDe(o).split(',')[0] && p.sale >= o.sale - 6 && p.llega <= o.llega + 12 && p.pieTotal <= o.pieTotal + 30));
  let cuantas = 5; // las que se ven; al pie se piden las demás
  /** Las mejores. Saliendo ahora, con lo que falta de verdad para cada bus. */
  function actualizar() {
    const r = resultado; r.hay = r.todas.length; if (cuando) { r.opciones = r.todas.slice(0, cuantas); return; }
    const v = Mapa.conEspera(r.todas, prefiere.value, puntos.desde.estacion >= 0);
    if (!v || !v.length) { r.conVivo = false; const l = seguras(r.todas); r.hay = l.length; r.opciones = l.slice(0, cuantas); mostradas = null; return; }
    const orden = seguras(v); let cinco = orden.slice(0, cuantas); r.hay = orden.length;
    // Mientras miras la lista, el orden solo cambia si otra opción pasa a ganar por más de 2 minutos.
    if (mostradas) { const viejas = mostradas.map(k => v.find(o => claveDe(o) === k)); if (viejas.every(Boolean) && (abierta || orden[0].costo > viejas[0].costo - 12)) cinco = viejas; }
    r.conVivo = true; r.opciones = cinco; mostradas = cinco.map(claveDe);
  }
  /** Lo que falta para un bus: en vivo o, si no reporta, según el horario. [frase, si es en vivo] */
  function falta(b) {
    if (b.falta !== undefined) { const [x, y] = Mapa.rango(b.falta); return [y <= 2 ? 'está llegando' : `llega en ${x} a ${y} min`, true]; }
    const u = b.sale - Mapa.ahoraT().t; return [`${cuando || u > 360 || u < 0 ? `pasa a las ${reloj(b.sale)}` : `en ${minutos(u)}`}`, false];
  }
  /** Lo mismo con su icono y la insignia de la ruta, para que se note que ese número es un bus. */
  function primero(b) { const [t, vivo] = falta(b), d = nodo('div', vivo ? 'llega-bus vivo' : 'llega-bus'); d.append(senal(vivo), Colores.insignia(rutaDe(b), letreroDe(b)), nodo('span', '', t), nodo('span', 'solo-voz', vivo ? ', en vivo' : ', programado')); return d; }
  /** El símbolo de en vivo o programado. Al tocarlo dice qué es. */
  function senal(vivo) { const i = icono(vivo ? 'vivo' : 'reloj'); if (!(Nativo.estado && Nativo.estado.lector)) i.dataset.senal = vivo ? 'vivo' : 'programado'; return i; }
  function explicar(i) { i.dataset.senal === 'vivo' ? Globito.abrir(i, 'En vivo', 'Los minutos salen de la ubicación real del bus.') : Globito.abrir(i, 'Programado', 'Es la hora prevista en el horario oficial de la ruta.'); }
  /** Solo si es en vivo, y sin la insignia: en la línea de tiempo va justo debajo de ella. */
  function llegadaDe(b) { const [t, vivo] = falta(b); if (!vivo) return null; const d = nodo('div', 'llega-bus vivo'); d.append(senal(true), t[0].toUpperCase() + t.slice(1)); return d; }

  /** Bus de la última hora de la ruta que ningún dato en vivo confirma, saliendo ahora. */
  const dudoso = x => !cuando && x && x.ultimo - x.b.sale <= 360 && x.b.falta === undefined && !(alDia() && familia(rutaDe(x.b)[0]).some(id => deRuta(id).length));
  const PRONTO = 180; // 30 minutos
  const diaDe = () => (cuando ? cuando.fecha : enCurso && (elegida || abierta && abierta.o) === enCurso.o ? enCurso.fecha : bogota()).slice(0, 10), sinDoble = s => s.replace(/m\.\./g, 'm.');
  const rutasDe = o => o.buses.map(b => [letreroDe(b), rutaDe(b)]);
  /** Aviso de último bus del viaje, o null. */
  function alertaViaje(o, lim) { const a = textoAlerta(lim); return a && Colores.enTexto(a, rutasDe(o)); }
  function textoAlerta(lim) {
    const duda = lim.find(dudoso); if (duda) return alerta(`Puede que el ${letreroDe(duda.b)} ya no pase.`, sinDoble(`El último está programado a las ${reloj(duda.ultimo)}.`));
    const es = lim.find(x => x && x.es), une = lim.find(x => x && x.conecta), pronto = lim.find(x => x && x.ultimo - x.b.sale <= PRONTO);
    if (!es && !une && !pronto) return null;
    const conecta = une && `Es el último ${letreroDe(une.b)} que alcanza a conectar.`;
    if (es) {
      const hoy = es.vuelve === null || es.vuelve >= 8640;
      return alerta(sinDoble(`Último ${letreroDe(es.b)} ${hoy ? 'del día' : 'por ahora'}: ${reloj(es.b.sale)}.`), une ? `${conecta} Si lo pierdes, te toca otra opción.` : hoy ? '' : sinDoble(`Vuelve a pasar a las ${reloj(es.vuelve)}.`));
    }
    return une ? alerta(conecta, sinDoble(`Sale ${reloj(une.b.sale)}.`)) : alerta(sinDoble(`El último ${letreroDe(pronto.b)} pasa a las ${reloj(pronto.ultimo)}.`));
  }

  const SERVICIOS = [['todos', 'Combinado'], ['tm', 'TransMilenio'], ['sitp', 'SITP']], ORDEN = [['rapido', 'Más rápido'], ['transbordos', 'Menos transbordos'], ['pie', 'Menos caminata']];
  function ponerServicio(k) { servicio = k; guardar('servicio', k); calcular(); }
  let escogiendo = false; // el menú de dibujos está abierto
  /** Abierto, los dibujos ocupan el sitio de lo escogido, para no repetirlo. Tocar el que ya estaba lo cierra. */
  function verGustos(si) {
    escogiendo = si; const c = el('viaje').querySelector('.gustos'); if (!c) return; c.classList.toggle('abierto', si); c.querySelector('.escogido').setAttribute('aria-expanded', si); Lector.ir(c.querySelector(si ? '.dibujos [aria-pressed=true]' : '.escogido'));
  }
  /** Arriba de las opciones: lo escogido en dos dibujos, que al tocarlos despliegan los demás, y la estrella para guardar la ruta. */
  function gustos() {
    const c = nodo('div', 'cabviaje gustos'), b = nodo('button', 'escogido'), p = nodo('div', 'pliegue'), x = nodo('div'), dentro = nodo('div', 'dentro'), mio = (l, k) => l.find(y => y[0] === k) || l[0], conDibujo = (e, [k, t]) => { e.append(Dibujos(k), nodo('small', '', t)); return e; };
    const s = mio(SERVICIOS, servicio), q = mio(ORDEN, prefiere.value), f = nodo('span', 'flecha'); f.innerHTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
    b.append(conDibujo(nodo('span'), s), conDibujo(nodo('span'), q), f); b.setAttribute('aria-label', `${s[1]}, ${q[1].toLowerCase()}. Cambiar`); b.setAttribute('aria-expanded', escogiendo); c.classList.toggle('abierto', escogiendo);
    b.onclick = () => verGustos(true);
    for (const [nombre, lista, k, al] of [['En qué viajar', SERVICIOS, s[0], ponerServicio], ['Qué va primero', ORDEN, q[0], v => { prefiere.value = v; guardar('prefiere', v); calcular(); }]]) {
      const d = nodo('div', 'partes dibujos'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', nombre);
      for (const y of lista) { const h = conDibujo(nodo('button'), y); h.setAttribute('aria-pressed', y[0] === k); h.onclick = () => { if (y[0] === k) return verGustos(false); escogiendo = false; al(y[0]); }; d.append(h); }
      dentro.append(d);
    }
    x.append(dentro); p.append(x);
    c.append(Hoja.asa(), b, Favoritos.estrella('viaje', { nombre: `${corto(puntos.desde)} a ${corto(puntos.hasta)}`, desde: puntos.desde, hasta: puntos.hasta }, () => { opciones(true); Salidas.enviar(); }), p); return c;
  }
  const duraDe = o => (!resultado || resultado.conVivo) && o.total !== undefined ? o.total : o.llega - o.sale;
  /** Con un filtro puesto, mira si combinando se llega bastante antes. */
  function comparar(pedir, mio) {
    if (servicio === 'todos' || !resultado.opciones.length) return;
    setTimeout(() => {
      if (mio !== turno || elegida) return;
      const r = pedir('todos'), a = resultado.todas.reduce((x, y) => y.llega < x.llega ? y : x), b = r.opciones[0] && r.opciones.reduce((x, y) => y.llega < x.llega ? y : x);
      if (!b || (cuando && cuando.llegar ? b.sale - a.sale : a.llega - b.llega) < 90) return; // 15 minutos
      const con = servicio === 'sitp' ? b.buses.some(deCalle) ? 'combinando con TransMilenio' : 'con TransMilenio' : 'combinando con SITP';
      resultado.mejora = { con, dura: b.llega - b.sale }; opciones(true);
    }, 60);
  }

  /** Cómo se nombra una ruta al oírla: "E42", "ruta 192", "alimentador 8-1", "TransMiCable". Un número solo no se entiende como una ruta. */
  const oida = (r, l) => r[3] === 7 ? 'TransMiCable' : r[3] === 2 ? `alimentador ${l}` : /^\d/.test(l) ? `ruta ${l}` : l.replace(/[-/](?=[A-Z])/g, ' o ');
  /** Con su artículo: "el E42", "la ruta 192". */
  const laRuta = (r, l) => `${/^ruta/.test(oida(r, l)) ? 'la' : 'el'} ${oida(r, l)}`, busOido = b => laRuta(rutaDe(b), letreroDe(b)), mayuscula = t => t[0].toUpperCase() + t.slice(1);
  /** Una opción de viaje dicha en una frase: primero lo que sirve para elegir. */
  function enFrase(o, i, de, con) {
    const n = o.buses.length - 1, sube = sitio(o.buses[0].sube), pasos = o.buses.map((b, k) => `${k ? 'luego' : 'toma'} ${busOido(b)}${k ? '' : ` en ${SinMirar.activo() && /^paradero/.test(sube.donde) ? sube.lugar : sube.completo}`}${k < n ? `, cambias en ${sitio(b.baja).lugar}` : ''}`).join(', '), [cuanto, vivo] = falta(o.buses[0]), r = `${mayuscula(busOido(o.buses[0]))} ${cuanto.replace(/^en /, 'pasa en ')}, ${vivo ? 'en vivo' : 'programado'}`;
    return `${de > 1 ? `Opción ${i} de ${de}. ` : ''}${Lector.largo(minutos(duraDe(o)))}, llegas a las ${reloj(o.llega)}. ${n ? n === 1 ? 'Un transbordo' : `${n} transbordos` : 'Sin transbordos'}: ${pasos}. ${Lector.largo(r)}. ${o.pieTotal < 6 ? 'Casi sin caminar' : `Caminas ${Lector.largo(minutos(o.pieTotal))}`}.${con.length ? ` Hay avisos en ${con.join(' y ')}.` : ''}`.replace(/\u00a0/g, ' ').replace(/m\.\./g, 'm.');
  }

  function opciones(refresco) {
    const venia = elegida && claveDe(elegida); // la que se estaba leyendo, al volver de sus pasos
    if (refresco !== true) { elegida = null; if (venia) marcada = venia; enMapa = ''; if (abierta) abierta.nodo = desplegada(abierta.o); }
    actualizar(); if (abierta) { const l = resultado.opciones = [...resultado.opciones], i = l.findIndex(o => claveDe(o) === abierta.k); i < 0 ? l.splice(abierta.i, 0, abierta.o) : l[i] = abierta.o; refrescarDetalle(); } // la que se está leyendo no se va ni cambia de horas
    const vista = resultado.opciones.find(o => claveDe(o) === marcada) || resultado.opciones[0] || null; marcada = vista && claveDe(vista); verEnMapa(vista);
    const r = resultado, h = el('viaje'), nodos = [], arriba = h.scrollTop;
    if (r.opciones.length) {
      const espera = Math.min(...r.opciones.map(o => o.sale)) / 6 - r.t0 / 6;
      if (espera > 45 && !(cuando && cuando.llegar)) nodos.push(nodo('p', 'aviso', `No hay buses a esa hora. Esto es lo primero que sale.`));
    }
    nodos.unshift(gustos(), ...avisoSalida());
    const m = r.mejora; if (m) { const b = nodo('button', 'mejora', `Más rápido ${m.con}: `); b.append(nodo('b', '', minutos(m.dura))); b.onclick = () => ponerServicio('todos'); nodos.push(b); }
    if (r.pie) nodos.push(nodo('p', 'aviso', `A pie son unos ${minutos(r.pie)} (${(r.metrosPie / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km).`));
    if (!r.opciones.length && servicio !== 'todos') { const b = nodo('button', 'fila', 'Buscar con todos los servicios'); b.onclick = () => { ponerServicio('todos'); }; nodos.push(nodo('p', 'aviso ojo', `No encontré un viaje solo en ${servicio === 'tm' ? 'TransMilenio' : 'SITP'} a esa hora.`), b); }
    else if (!r.opciones.length && !r.pie) nodos.push(nodo('p', 'aviso', 'No encontré cómo llegar en bus entre esos puntos a esa hora. Prueba otra hora o un punto más cercano a una parada.'));
    for (const o of r.opciones) {
      const b = nodo('button', o === vista ? 'opcion en-mapa' : 'opcion'), a = nodo('div', 'arriba'), k = claveDe(o), abre = !!abierta && abierta.k === k, f = nodo('span', 'flecha');
      f.append(icono('abre')); a.append(nodo('span', 'dura', minutos(duraDe(o))), nodo('span', 'horas', r.conVivo && o.sale - Mapa.ahoraT().t < 9 ? `Llegas ${reloj(o.llega)}` : entre(o.sale, o.llega)), f); b.append(a);
      const avisan = o.buses.filter(x => Avisos.deRuta(rutaDe(x)[0]).length), con = avisan.map(letreroDe);
      if (!abre) { // abierta, todo esto ya lo cuenta la línea de tiempo
        b.append(trazo(o), ...cambios(o)); if (con.length) { const s = nodo('small', 'ojo', 'Hay avisos en '); avisan.forEach((x, i) => s.append(i ? ' y ' : '', Colores.insignia(rutaDe(x), letreroDe(x)))); b.append(s); }
        const fin = alertaViaje(o, plan.limites(o, diaDe())); if (fin) b.append(fin); b.append(primero(o.buses[0]));
      }
      b.onclick = e => { const i = e.target.closest('[data-senal]'); if (i) return explicar(i); if (leer('porVoz', '') !== 'si') return tocar(k); if (!abre) tocar(k); for (const x of porVoz(o)) x.onclick(); };
      b.dataset.k = k; b.setAttribute('aria-expanded', abre); b.setAttribute('aria-label', enFrase(o, r.opciones.indexOf(o) + 1, r.opciones.length, con)); nodos.push(b); if (abre) nodos.push(abierta.nodo);
    }
    if (r.hay > cuantas) { const b = nodo('button', 'fila', 'Más opciones'); b.onclick = () => { cuantas = 10; mostradas = null; opciones(true); }; nodos.push(b); }
    h.classList.toggle('con-pasos', !!abierta);
    nodos.forEach((e, i) => { if (!e.dataset.k) e.dataset.k = `${e.className}|${i}`; });
    if (refresco === true) { Lector.refrescar(h, nodos); h.scrollTop = arriba; pintar(); return; } h.replaceChildren(...nodos); abrirHoja();
    const suyas = nodos.filter(e => e.matches('.opcion')), esa = suyas.find(e => e.dataset.k === venia);
    if (esa) Lector.ir(esa); else Lector.seguir(suyas[0], suyas.length > 1 ? `Hay ${suyas.length} opciones` : suyas.length ? 'Hay una opción' : 'No encontré viajes');
    if (esa) esa.scrollIntoView({ block: 'nearest' });
    encuadrar(); pintar();
  }
  let abierta = null; // la tarjeta desplegada: { k, o, i, nodo }. Conserva el viaje como estaba al abrirla
  let marcada = null, enMapa = '', extremos = []; // la opción que se ve en el mapa mientras se comparan, por su clave
  /** Dibuja en el mapa la opción escogida. Si ya es la que se ve, no toca nada. */
  function verEnMapa(o) {
    const k = o ? claveDe(o) : '-'; if (k === enMapa) return; enMapa = k; capa.clearLayers();
    extremos = o ? dibujar(o) : [[puntos.desde.lat, puntos.desde.lon], [puntos.hasta.lat, puntos.hasta.lon]]; for (const k of ['desde', 'hasta']) marca(puntos[k], k);
  }
  /** Acomoda el mapa a la opción escogida: el inicio, el fin y un poco de espacio. */
  const encuadrar = () => Hoja.encuadrar(extremos, ['desde', 'hasta'].map(k => [puntos[k].lat, puntos[k].lon]));
  /** Al tocar una opción, su tarjeta se despliega ahí mismo y la que estaba abierta se cierra; el mapa muestra la que se tocó. Si ya estaba abierta, se cierra. */
  function tocar(k) {
    if (escogiendo) verGustos(false); const h = el('viaje'), suya = () => [...h.querySelectorAll('.opcion')].find(e => e.dataset.k === k), y = suya().getBoundingClientRect().top, i = resultado.opciones.findIndex(o => claveDe(o) === k), g = activo();
    let o = resultado.opciones[i]; if (g && !cuando && g.clave === nombreDe(o, puntos.hasta) && g.fecha === diaDe()) o = g.o; // el que está en curso, con lo que haya cambiado en el camino
    marcada = k; abierta = abierta && abierta.k === k ? null : { k, o, i, nodo: desplegada(o) }; mapa.closePopup(); Hoja.cambio(() => { opciones(true);
    const e = suya(), suave = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
    h.scrollTop += e.getBoundingClientRect().top - y; if (abierta) { abierta.nodo.classList.add('entra'); e.scrollIntoView({ block: 'start', behavior: suave }); } else e.scrollIntoView({ block: 'nearest', behavior: suave }); }); encuadrar();
  }
  /** Lo que hay dentro de una tarjeta abierta. */
  function desplegada(o) { const d = nodo('div', 'desplegada'); d.dataset.k = 'pasos|' + claveDe(o); d.append(...pasos(o)); return d; }
  el('viaje').addEventListener('click', e => { const i = e.target.closest('.linea-viaje [data-senal]'); if (i) explicar(i); });
  const enVista = () => elegida || resultado && resultado.opciones.find(o => claveDe(o) === marcada) || null;
  /** En una ruta guardada, el botón para que avise antes de salir. */
  function avisoSalida() {
    const v = Favoritos.lista('viaje').find(x => Favoritos.idCorto('viaje', x) === Favoritos.idCorto('viaje', puntos)); if (!v || !Salidas.puede(v)) return [];
    const b = nodo('button', 'fila', Salidas.texto(v)); b.onclick = () => Salidas.abrir(v, () => modo === 'viaje' && !elegida && opciones(true)); return [b];
  }

  // El viaje que el celular está acompañando: se guarda para volver a sus mismos buses y horas, aunque la app se haya cerrado. Se borra al terminar.
  let enCurso = null; const nombreDe = (o, hasta) => claveDe(o) + '|' + corto(hasta);
  function recordar(clave, v) {
    const visto = elegida || abierta && abierta.o; v = v || visto && { o: visto, desde: puntos.desde, hasta: puntos.hasta, fecha: diaDe() }; if (!v || !v.desde || nombreDe(v.o, v.hasta) !== clave) return;
    enCurso = { clave, o: v.o, desde: v.desde, hasta: v.hasta, fecha: v.fecha, datos: base.fecha, hora: Date.now() }; guardar('viajeEnCurso', enCurso);
  }
  function activo() {
    const g = enCurso || leer('viajeEnCurso', null), a = Acompanar.actual(); if (!g) return null;
    if (a && a.clave === g.clave && g.datos === base.fecha) return enCurso = g;
    if (Nativo.estado && Date.now() - g.hora > 60000) { enCurso = null; guardar('viajeEnCurso', null); } return null; // recién activado, el celular todavía no lo cuenta
  }
  /** Vuelve al viaje en curso. false si no hay. */
  function abrirActivo() {
    const g = activo(); if (!g) return false; guardar('ubicado', true); // para avisar ya dio el permiso: se ve en el mapa
    if (elegida !== g.o) { buscandome = 0; abierta = null; cuando = null; puntos = { desde: g.desde, hasta: g.hasta }; resultado = mostradas = null; elegida = g.o; campo('desde'); campo('hasta'); textoCuando(); }
    modo === 'viaje' ? detalleViaje(elegida) : cambiarModo('viaje'); return true;
  }
  /** Ya casi empieza, o es el que está en curso, aunque vaya atrasado. */
  function esAhora(o, cero) { const g = activo(), ahora = Date.now(); return !!g && g.clave === nombreDe(o, puntos.hasta) || cero + o.sale * 1e4 - ahora <= 90 * 60000 && cero + o.llega * 1e4 >= ahora; }

  /** Lo que el celular necesita para seguir el viaje. Si a mitad de camino se cambió de bus, solo lo que falta: lo ya recorrido va en antes. */
  function seguimiento(o, fecha, hasta) {
    const d = armarSeguimiento(o, { plan, base, decodificar, cero: Date.parse(fecha + 'T00:00:00-05:00'), fecha, lugar: sitio, letrero: letreroDe, destino: corto(hasta) }), c = o.corte || 0;
    if (Nativo.estado && Nativo.estado.nativo >= 9) { // lo que muestra la notificación: dónde viene cada bus mientras lo espera, y curiosidades
      d.tramos.forEach((t, k) => { const b = o.buses[k]; t.vivo = { ids: plan.juntas(plan.P[b.p][0]).map(r => base.rutas[r][0]), v: Mapa.muestras(b.p, b.i, fecha, b.sale) }; });
      d.datos = Curiosidades.para(o.buses.flatMap(b => plan.P[b.p][1].slice(b.i, b.j + 1).map(i => sitio(i).lugar))).slice(0, 14);
    }
    return c ? { ...d, tramos: d.tramos.slice(c), antes: d.tramos.slice(0, c) } : d;
  }
  /** Cuál bus espera la persona en el viaje en curso, según el celular; -1 si va a bordo o no hay viaje. */
  function esperado() {
    const g = activo(), a = g && Acompanar.actual(); if (!a || !/^Toma /.test(a.titulo)) return -1;
    return g.o.buses.findIndex((b, k) => { const s = sitio(b.sube); return k >= (g.o.corte || 0) && a.titulo === `Toma ${letreroDe(b)} en ${s.lugar}${s.donde ? `, ${s.donde}` : ''}`; });
  }
  /** Mientras espera: en cuánto llega su bus y qué otro que también sirve llega antes. */
  function mientrasEspera() {
    const k = esperado(), r = k >= 0 && Mapa.esperando(enCurso.o, k); if (!r) return []; const n = [];
    if (r.mio) { const b = r.mio.buses[k], d = primero(b); d.dataset.k = 'mio'; if (d.matches('.vivo') && Mapa.rango(b.falta)[1] <= 3) d.dataset.cerca = ''; n.push(d); }
    if (!PorVoz.volver().length) for (const o of r.otros) {
      const b = o.buses[k], s = sitio(b.sube), aca = sitio(enCurso.o.buses[k].sube), d = nodo('div', 'otro-bus'), t = nodo('span'), va = nodo('button', '', 'Tomar este'), [x, y] = Mapa.rango(b.falta), dif = r.mio ? Math.round((o.llega - r.mio.llega) / 6) : 0;
      const donde = b.sube === enCurso.o.buses[k].sube ? 'ahí mismo' : !s.donde ? '' : s.vagon && s.vagon === aca.vagon ? 'en tu mismo vagón' : `en ${s.vagon ? 'el ' : 'la '}${s.donde}`;
      t.append(nodo('b', '', `${y <= 2 ? 'Está llegando' : `Llega antes, en ${x} a ${y} min`}${donde ? `, ${donde}` : ''}`), nodo('small', '', `Llegas a las ${reloj(o.llega)}${!r.mio ? '' : dif ? `, ${minutos(Math.abs(dif) * 6)} ${dif < 0 ? 'antes' : 'después'}` : ', igual que con el tuyo'}`));
      va.setAttribute('aria-label', `Tomar el ${letreroDe(b)}`); va.onclick = () => tomarOtro(o, k); d.dataset.k = `otro|${letreroDe(b)}`; d.append(placa(b), t, va); n.push(d);
    }
    return n;
  }
  /** Cambia el viaje en curso por uno con otro bus desde donde está. Conserva la clave, para que el tiquete siga siendo el mismo. */
  function tomarOtro(o, k) {
    const g = enCurso, abierto = elegida === g.o, enLista = !!abierta && abierta.o === g.o, nuevo = { ...o, total: undefined, clave: claveDe(g.o), corte: k };
    Acompanar.empezar(g.clave, seguimiento(nuevo, g.fecha, g.hasta), () => {}, { o: nuevo, desde: g.desde, hasta: g.hasta, fecha: g.fecha });
    if (abierto && modo === 'viaje') detalleViaje(nuevo); else if (enLista) { abierta.o = nuevo; if (modo === 'viaje') repintar(); } Lector.decir(`Listo. Ahora tomas el ${letreroDe(nuevo.buses[k])}`);
  }

  /** Botón "Avísame al llegar", solo para un viaje que ya casi empieza. */
  function acompanar(o) {
    const dia = diaDe(), cero = Date.parse(dia + 'T00:00:00-05:00');
    if (!Acompanar.puede() || !esAhora(o, cero)) return [];
    return [Acompanar.nodo(claveDe(o) + '|' + corto(puntos.hasta), () => seguimiento(o, dia, puntos.hasta), o.buses.length - 1)];
  }
  /** "Tiquete de viaje", en los mismos viajes que "Avísame al llegar". */
  function tiquete(o) {
    const dia = diaDe(), cero = Date.parse(dia + 'T00:00:00-05:00'); if (!esAhora(o, cero)) return [];
    return MiTiquete.boton(o, claveDe(o) + '|' + corto(puntos.hasta), () => seguimiento(o, dia, puntos.hasta), { ...puntos.hasta });
  }
  /** La ruta escogida, contada para quien no tiene la app. conSalida: con la dirección de salida, si es una dirección. */
  function paraCompartir(o, conSalida) {
    const quieto = p => p.estacion >= 0 || p.parada >= 0, dia = diaDe(), N = o.buses.length, uno = terminaAlBajar(o), deAqui = /^Mi ubicación/.test(puntos.desde.nombre), hasta = /^Mi ubicación/.test(puntos.hasta.nombre) ? 'el destino' : corto(puntos.hasta), mayus = t => t[0].toUpperCase() + t.slice(1);
    const salida = quieto(puntos.desde) ? corto(puntos.desde) : conSalida && !deAqui ? puntos.desde.nombre.replace(/^Punto cerca de /, '') : '', pasos = [];
    if (o.aPie[0] >= 3) pasos.push({ que: 'pie', hora: reloj(o.sale), titulo: salida ? `Sal de ${salida}` : `Camina ${minutos(o.aPie[0])}`, lineas: salida ? [`Camina ${minutos(o.aPie[0])}`] : [] });
    o.buses.forEach((b, k) => {
      const r = rutaDe(b), l = letreroDe(b), c = Colores.de(r, l), s = sitio(b.sube), n = b.j - b.i, sig = o.buses[k + 1];
      pasos.push({ que: 'bus', hora: reloj(b.sale), marca: Colores.servicio(r)[0], codigo: l, color: c, tinta: Colores.tinta(c), titulo: destinoDe(b), sube: k ? null : ['Súbete en ', `${s.lugar}${s.donde ? ` · ${s.donde}` : ''}`], lineas: [`${n === 1 ? '1 parada' : `${n} paradas`} · ${minutos(b.llega - b.sale)}${b.cada ? ` · pasa cada ${b.cada} min` : ''}`], baja: k === N - 1 && uno ? null : ['Bájate en ', sitio(b.baja).lugar], horaBaja: reloj(b.llega) });
      if (sig) { const z = sitio(sig.sube), t = cambioCorto(b.baja, sig.sube, o.aPie[k + 1]).map(x => x.textContent || x).join(''); pasos.push({ que: 'cambio', titulo: t + (/^paradero/.test(z.donde || '') && b.baja !== sig.sube && !t.includes(z.donde.slice(9)) ? ` · ${z.donde}` : ''), lineas: [] }); }
    });
    const u = o.aPie[N]; if (u >= 3 && !uno) pasos.push({ que: 'pie', titulo: `Camina ${minutos(u)}`, lineas: [] });
    pasos.push({ que: 'fin', hora: reloj(o.llega), titulo: `${uno ? 'Bájate en' : 'Llegas a'} ${uno ? sitio(o.buses[N - 1].baja).lugar : hasta}`, lineas: [] });
    return { titulo: `Cómo llegar a ${hasta}`, dia: mayus(new Date(dia + 'T00:00:00Z').toLocaleDateString('es-CO', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })), dura: minutos(o.llega - (o.aPie[0] >= 3 ? o.sale : o.buses[0].sale)), pasos,
      tramos: o.buses.map(b => { const r = rutaDe(b), P = plan.P[b.p], d = P.donde || (P.donde = plan.crecientes(P[2])), S = i => [base.paradas[i][1], base.paradas[i][2]], q = [S(b.sube), ...decodificar(r[4]).slice(d[b.i] + 1, d[b.j] + 1), S(b.baja)]; return { color: Colores.de(r, letreroDe(b)), puntos: q, paradas: [0, q.length - 1] }; }),
      escondida: !quieto(puntos.desde) && !deAqui && o.aPie[0] >= 3 };
  }
  /** "Compartir": la ruta como una imagen. */
  function compartirRuta(o) {
    if (!RutaImagen.puede()) return []; const b = nodo('button', 'pastilla'), i = nodo('i', 'icono'), t = nodo('span'); i.setAttribute('aria-hidden', 'true'); i.innerHTML = RutaImagen.DIBUJO; t.append(i, 'Compartir'); b.append(t); b.setAttribute('aria-label', 'Compartir la ruta como imagen'); b.onclick = () => RutaImagen.abrir(si => paraCompartir(o, si)); return [b];
  }
  /** Los avisos y, al lado, el tiquete y compartir. */
  function acciones(o) { const n = [...acompanar(o), ...tiquete(o), ...compartirRuta(o)]; if (!n.length) return []; const d = nodo('div', 'del-viaje'); d.append(...n); return [d]; }
  /** Botón para hacer el viaje paso a paso y con voz. */
  function porVoz(o) {
    if (!PorVoz.ofrece()) return []; const b = nodo('button', 'fila', 'Viaje por voz'); b.append(nodo('small', '', 'Paso a paso, para seguirlo de oído'));
    b.onclick = () => empezarPorVoz(o); return [b];
  }
  const empezarPorVoz = (o, desde = puntos.desde, hasta = puntos.hasta) => PorVoz.abrir(o, { ...desde }, { ...hasta }, diaDe(), claveDe(o) + '|' + corto(hasta), corto(hasta));
  /** El viaje termina en la misma estación o el mismo paradero donde se baja del último bus. */
  let enDetalle = []; // renglones "llega en…" del viaje abierto
  /** Con cada lectura, los minutos del viaje abierto se ponen al día. Si ese bus ya pasó o no reporta, el renglón se va. */
  function refrescarDetalle() {
    if (!enDetalle.length || cuando) return; const v = Mapa.conEspera([elegida || abierta.o], prefiere.value, puntos.desde.estacion >= 0), o = v && v[0];
    for (const x of enDetalle) { const n = o && llegadaDe(o.buses[x.k]); x.n.hidden = !n; if (n) x.n.replaceChildren(...n.childNodes); }
  }
  const terminaAlBajar = o => { const s = o.buses[o.buses.length - 1].baja, h = puntos.hasta; return h.estacion >= 0 ? base.paradas[s][4] === h.estacion : h.parada === s; };
  /** Pone el recorrido en el mapa, con sus paradas y lo que se camina. Devuelve los puntos por donde pasa. */
  function dibujar(o) {
    const S = i => [base.paradas[i][1], base.paradas[i][2]], aPie = (a, b) => L.polyline([a, b], { className: 'a-pie', weight: 4, dashArray: '2 8' }).addTo(capa), origen = [puntos.desde.lat, puntos.desde.lon], destino = [puntos.hasta.lat, puntos.hasta.lon], todo = [origen, destino], ult = o.buses[o.buses.length - 1];
    if (o.aPie[0] >= 3) aPie(origen, S(o.buses[0].sube));
    o.buses.forEach((b, k) => {
      const r = rutaDe(b), P = plan.P[b.p], d = P.donde || (P.donde = plan.crecientes(P[2])), color = Colores.de(r, letreroDe(b)), linea = [S(b.sube), ...decodificar(r[4]).slice(d[b.i] + 1, d[b.j] + 1), S(b.baja)], sig = o.buses[k + 1];
      L.polyline(linea, { color, weight: 6, opacity: .85 }).addTo(capa); todo.push(...linea);
      for (let i = b.i; i <= b.j; i++) { const s = P[1][i], fin = i === b.i || i === b.j; L.circleMarker(S(s), { radius: fin ? 7 : 3, color, weight: fin ? 3 : 1, fillColor: '#fff', fillOpacity: 1 }).bindPopup(() => Mapa.globo(s)).addTo(capa); }
      if (sig && o.aPie[k + 1] >= 3) aPie(S(b.baja), S(sig.sube));
    });
    if (o.aPie[o.buses.length] >= 3 && !terminaAlBajar(o)) aPie(S(ult.baja), destino); return todo;
  }
  /** Un nombre que se toca. Con el lector de pantalla es solo texto: el paso ya se oye completo en una frase. */
  function enlace(texto, al) {
    if (Nativo.estado && Nativo.estado.lector) return nodo('b', '', texto);
    const b = nodo('span', 'enlazado', texto); b.onclick = e => { e.stopPropagation(); al(b); }; return b;
  }
  /** Lleva el mapa a un sitio del viaje. i: la parada, con sus próximos buses. */
  function verSitio(p, i) {
    Hoja.mostrar(p.lat, p.lon); L.popup({ autoPan: false, offset: [0, -4] }).setLatLng([p.lat, p.lon]).setContent(i === undefined ? nodo('b', '', p.nombre) : Mapa.globo(i)).openOn(mapa);
  }
  const parada = (i, texto = sitio(i).lugar) => enlace(texto, () => verSitio({ lat: base.paradas[i][1], lon: base.paradas[i][2] }, i));
  function ventajas(b) {
    const { ventana, maximo } = Mas.transbordos();
    Globito.abrir(b, 'Con la tarjeta a tu nombre', `${maximo === 2 ? 'Dos' : maximo} transbordos gratis en los ${ventana} minutos después de pagar.`, 'Dos viajes fiados al día si te quedas sin saldo. Los pagas en la siguiente recarga.', 'Si la pierdes o te la roban, la bloqueas y recuperas el saldo en una nueva.');
  }
  /** El viaje contado de arriba abajo: su línea de tiempo, el aviso de último bus y los avisos de sus rutas. */
  function contado(o) {
    enDetalle = []; const g = activo(), sigue = !!g && g.o === o; // en el viaje en curso, lo que falta para el bus se dice arriba y cambia solo
    const alDia_ = (b, k) => { const n = llegadaDe(b); if (n) enDetalle.push({ k, n }); return n; };
    const linea_ = nodo('div', 'linea-viaje'), lim = plan.limites(o, diaDe()), fin = alertaViaje(o, lim), uno = terminaAlBajar(o);
    const renglon = (texto, hora) => { const d = nodo('div', 'renglon'), t = nodo('span'); t.append(...[].concat(texto)); d.append(t, nodo('time', '', hora)); return d; };
    const frase = (antes, fuerte, despues = '') => { const d = nodo('div'); d.append(antes, fuerte, despues); return d; };
    const punto = (c, ...x) => { const d = nodo('div', `punto ${c}`); d.append(...x); linea_.append(d); return d; };
    const enVoz = u => Lector.largo(minutos(u)), dicho = (d, ...t) => Lector.frase(d, t.filter(Boolean).join('. '));
    const camina = u => { const d = nodo('div', 'camina'); d.append(icono('pie'), `Camina ${minutos(u)}`); return d; };
    /** Lo corto a la vista y una flecha que abre lo demás ahí mismo. */
    const desplegable = (texto, voz, ...extra) => {
      const d = nodo('details'), q = nodo('summary'), t = nodo('span', 'txt'), f = nodo('span', 'flecha'), c = nodo('div', 'despliega'); t.append(texto); f.append(icono('abre')); q.append(t, f); q.setAttribute('aria-label', voz); c.append(...extra.filter(Boolean)); d.append(q, c);
      let va = null; q.onclick = e => {
        if (matchMedia('(prefers-reduced-motion:reduce)').matches || !c.animate) return; e.preventDefault(); const abrir = !d.open || d.classList.contains('cierra'), de = va ? c.getBoundingClientRect().height : abrir ? 0 : c.offsetHeight; if (va) va.cancel();
        d.open = true; d.classList.toggle('cierra', !abrir); va = c.animate([{ height: `${de}px`, opacity: abrir ? .3 : 1 }, { height: `${abrir ? c.offsetHeight : 0}px`, opacity: abrir ? 1 : .3 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' }); va.onfinish = () => { va = null; if (!abrir) { d.open = false; d.classList.remove('cierra'); } };
      }; return d;
    };
    const dato = (i, t) => { const d = nodo('div', 'dato'); d.append(icono(i), nodo('span', '', t)); return d; };
    /** Las paradas del medio, en orden: cada una con su símbolo sobre la línea y su nombre, que la muestra en el mapa. */
    const enOrden = is => { const l = nodo('ol', 'lista-paradas'); l.setAttribute('role', 'list'); l.append(...is.map(i => { const x = nodo('li'), s = nodo('span', 'simbolo'); s.append(icono(base.paradas[i][4] >= 0 ? 'estacion' : 'paradero')); x.append(s, parada(i)); return x; })); return l; };
    const cobro = cobros(o), mayus = t => t[0].toUpperCase() + t.slice(1);
    if (o.aPie[0] >= 3) { punto('pie', renglon(/^Mi ubicación/.test(puntos.desde.nombre) ? nodo('b', '', 'Sal ' + (o.sale - Mapa.ahoraT().t < 9 && !cuando ? 'ya' : 'de donde estás')) : ['Sal de ', enlace(corto(puntos.desde), () => verSitio(puntos.desde))], reloj(o.sale)), camina(o.aPie[0])); dicho(linea_.lastChild, `Sal a las ${reloj(o.sale)}`, `Camina ${enVoz(o.aPie[0])} hasta ${sitio(o.buses[0].sube).lugar}`); }
    o.buses.forEach((b, k) => {
      const r = rutaDe(b), P = plan.P[b.p], color = Colores.de(r, letreroDe(b));
      const N = o.buses.length, orden = N === 1 ? 'Toma' : k === 0 ? 'Primero toma' : k === N - 1 && N > 2 ? 'Por último toma' : k === 1 ? 'Luego toma' : 'Después toma'; // solo para quien lo oye: a la vista, el orden ya lo da la línea
      const n = b.j - b.i, medio = P[1].slice(b.i + 1, b.j), sube = sitio(b.sube), x = lim[k];
      const vg = !k && sube.vagon && vagonDe(b.sube), guia = vg && vg.guia && mayus(vg.guia), cuantas = n === 1 ? '1 parada' : `${n} paradas`, extra = [guia && dato('pie', guia), b.cada && dato('reloj', `Pasa cada ${b.cada} min`), medio.length && enOrden(medio)].filter(Boolean);
      const senalado = texturas(placa(b), o, k); senalado.classList.add('letrero-ruta'); senalado.lastChild.append(nodo('span', '', destinoDe(b)));
      const p = punto('enbus', renglon(senalado, reloj(b.sale)), ...(x && x.es && x !== lim.find(y => y && y.es) ? [nodo('small', 'fin', x.vuelve === null || x.vuelve >= 8640 ? 'Último del día' : 'Último por ahora')] : []),
        ...(k ? [] : [frase('Súbete en ', parada(b.sube), sube.donde ? ` · ${sube.donde}` : '')]), ...(sigue ? [] : [alDia_(b, k)]).filter(Boolean), extra.length ? desplegable(`${cuantas} · ${minutos(b.llega - b.sale)}`, medio.length ? `Paradas del ${letreroDe(b)}` : `Más del ${letreroDe(b)}`, ...extra) : nodo('div', 'paradas', `${cuantas} · ${minutos(b.llega - b.sale)}`), ...(k === N - 1 && uno ? [] : [renglon(['Bájate en ', parada(b.baja)], reloj(b.llega))]));
      texturas(p, o, k);
      p.style.setProperty('--c', color);
      const viene = !sigue && llegadaDe(b); dicho(p, `${orden} ${busOido(b)}, hacia ${destinoDe(b)}, a las ${reloj(b.sale)}`, viene && `${viene.textContent}, en vivo`, k ? '' : `Súbete en ${sube.lugar}${sube.donde ? `, ${sube.donde}` : ''}`, guia, x && x.es ? 'Es el último' : '', `${n === 1 ? 'Es la primera parada' : `Son ${n} paradas`}, ${enVoz(b.llega - b.sale)}`, k === N - 1 && uno ? '' : `Bájate en ${sitio(b.baja).lugar} a las ${reloj(b.llega)}`);
      const sig = o.buses[k + 1];
      if (sig) {
        const u = o.aPie[k + 1], y = lim[k + 1], hay = sig.sale - b.llega, gratis = cobro[k + 1] === 'gratis', justo = hay - u < 18 && !(sig.cada < 15), cruce = nodo('span', 'cruce');
        // Este renglón es el único sitio donde se dice a dónde ir y en qué vagón esperar
        const w = !mismaEstacion(b.baja, sig.sube) && sitio(sig.sube).vagon && vagonDe(sig.sube), como = comoCambiar(b.baja, sig.sube, u) + (w && w.guia ? ` ${mayus(w.guia)}.` : '');
        const tiempo = `Tienes ${minutos(hay)} entre un bus y otro${y && y.es ? '. Después no pasa otro' : ''}.`, regla = gratis && `Este transbordo no se cobra si tu TuLlave está personalizada, a tu nombre, y lo haces en los ${Mas.transbordos().ventana} minutos después de pagar. Si no, pagas otro pasaje.`;
        const caja = nodo('div', 'txt'); cruce.append(icono('cambio')); caja.append(...cambioCorto(b.baja, sig.sube, u)); if (justo) caja.append(nodo('small', 'justo', `Vas justo: ${minutos(hay)}`));
        if (gratis) { const g = nodo('small', 'gratis', 'Gratis con '); g.append(enlace('tarjeta personalizada', ventajas)); caja.append(g); }
        dicho(punto('transbordo', cruce, caja), `Transbordo en ${sitio(b.baja).lugar}`, como, tiempo, regla);
      }
    });
    const ult = o.buses[o.buses.length - 1], u = o.aPie[o.buses.length], cierre = uno ? `Bájate en ${sitio(ult.baja).lugar}` : `Llegas a ${corto(puntos.hasta)}`;
    if (u >= 3 && !uno) { dicho(punto('pie', camina(u)), `Al bajar, camina ${enVoz(u)}`); }
    const validan = o.buses.filter((b, k) => !k || !mismaEstacion(o.buses[k - 1].baja, b.sube)), pagos = validan.length, cobrado = validan.filter(esTM).length > 1 ? 'vuelves a entrar a TransMilenio' : pagos > 3 ? 'solo hay dos transbordos gratis' : '';
    const pasaje = Mas.pasaje(o.buses.length, pagos, ult.sale - o.buses[0].sale, cobrado), veces = cobro.filter(c => c === 'paga').length, claro = !cobro.includes('duda');
    punto('meta', renglon(uno ? ['Bájate en ', parada(ult.baja)] : ['Llegas a ', enlace(corto(puntos.hasta), () => verSitio(puntos.hasta))], reloj(o.llega)), pagos < 2 ? nodo('div', 'paradas', Mas.pesosPasaje(1)) : desplegable(claro ? Mas.pesosPasaje(veces) : `Pasaje: desde ${Mas.pesosPasaje(1).split(' ').pop()}`, 'Más del pasaje', nodo('p', '', pasaje)));
    dicho(linea_.lastChild, `${cierre} a las ${reloj(o.llega)}`, pasaje);
    return { linea: linea_, fin, avisos: [...new Set(o.buses.flatMap(b => [...Avisos.deRuta(rutaDe(b)[0]), ...Avisos.deParadas([b.sube, b.baja].flatMap(idsDe))]))].sort((a, b) => Avisos.esProtesta(b) - Avisos.esProtesta(a)) };
  }
  /** Lo mismo con lo que se puede hacer con él. */
  function pasos(o) {
    const { linea, fin, avisos } = contado(o), dice = avisos.length && Avisos.esProtesta(avisos[0]) && CopitoHabla.frase('protesta');
    return [...(fin ? [fin] : []), ...acciones(o), ...porVoz(o), ...(dice ? [dice] : []), ...Avisos.nodos(avisos), linea];
  }
  /** El viaje en curso, solo: al volver a él no hay una lista con qué compararlo. */
  function detalleViaje(o) {
    elegida = o; abierta = null; marcada = claveDe(o); enMapa = ''; capa.clearLayers(); const h = el('viaje'), cab = nodo('div', 'cabviaje'), volver = nodo('button', '', 'Ver opciones'), tit = nodo('span', 'dura', minutos(duraDe(o))), todo = dibujar(o);
    cab.append(Hoja.asa(), tit, volver); volver.onclick = () => { mostradas = null; resultado ? opciones() : calcular(); };
    tit.setAttribute('role', 'heading'); tit.setAttribute('aria-level', '2'); tit.setAttribute('aria-label', `Viaje de ${Lector.largo(minutos(duraDe(o)))}. Llegas a las ${reloj(o.llega)}`);
    for (const k of ['desde', 'hasta']) marca(puntos[k], k);
    h.classList.add('con-pasos'); h.replaceChildren(cab, ...pasos(o)); abrirHoja(); extremos = todo; encuadrar(); pintar(); Lector.ir(tit);
  }
  /** Vuelve a armar lo que está abierto, porque se prendió o se apagó algo que cambia lo que se ofrece. */
  function repintar() { if (elegida) return detalleViaje(elegida); if (abierta) { abierta.nodo = desplegada(abierta.o); opciones(true); } }

  // Fecha y hora del viaje
  const DIAS = ['Horario de lunes a viernes', 'Horario de sábado', 'Horario de domingo y festivo'];
  const sumar = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const nombreDia = (f, largo) => { const n = Math.round((Date.parse(f) - Date.parse(bogota().slice(0, 10))) / 864e5), x = new Date(f + 'T00:00:00Z').toLocaleDateString('es-CO', { timeZone: 'UTC', ...(largo ? { weekday: 'long', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric' }) }).replace(largo ? '' : ',', ''); return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : x[0].toUpperCase() + x.slice(1); };
  function servicioDe(f) { const t = plan.tipoDia(f); return DIAS[t] + (plan.esFestivo(f) ? ', porque es festivo' : ''); }
  function textoCuando() {
    const f = cuando ? cuando.fecha : bogota(), hoy = bogota().slice(0, 10), dia = f.slice(0, 10), llegar = !!cuando && cuando.llegar;
    el('cuandoTexto').textContent = cuando ? `${nombreDia(dia, true)}, ${llegar ? 'llegar antes de las' : 'salir a las'} ${reloj((+f.slice(11, 13) * 60 + +f.slice(14, 16)) * 6)}` : 'Salir ahora';
    el('cuandoCorto').textContent = cuando ? `${dia === hoy ? '' : `${nombreDia(dia)} `}${reloj((+f.slice(11, 13) * 60 + +f.slice(14, 16)) * 6)}` : 'Ahora';
    el('cuandoDia').textContent = cuando ? servicioDe(dia) : '';
    Lector.cambiar(el('dias'), [0, 1, 2, 3].map(n => { const x = sumar(hoy, n), b = nodo('button', '', nombreDia(x)); if (plan.esFestivo(x)) b.append(nodo('small', '', 'festivo')); b.setAttribute('aria-pressed', x === dia); b.onclick = () => ponerHora({ dia: x }); return b; }));
    el('fechaViaje').min = hoy; el('fechaViaje').value = dia; el('horaViaje').value = f.slice(11, 16);
    el('tipoDia').textContent = `${servicioDe(dia)}.${dia > sumar(hoy, 30) ? ' Falta más de un mes y las rutas pueden cambiar.' : ''}`;
    for (const b of document.querySelectorAll('#sentidoHora button')) b.setAttribute('aria-pressed', !!b.dataset.llegar === llegar);
    el('ahoraMismo').hidden = !cuando;
  }
  let espera = 0;
  /** Cambia algo del relojito y recalcula si hay un viaje en pantalla. null: salir ahora. */
  function ponerHora(c) {
    if (c) { const f = cuando ? cuando.fecha : bogota(), dia = c.dia || f.slice(0, 10); if (dia < bogota().slice(0, 10)) return textoCuando(); cuando = { fecha: `${dia}T${c.hora || f.slice(11, 16)}`, llegar: c.llegar !== undefined ? c.llegar : !!cuando && cuando.llegar }; }
    else cuando = null;
    textoCuando(); clearTimeout(espera); if (modo === 'viaje' && puntos.desde && puntos.hasta) espera = setTimeout(calcular, 500);
  }

  return {
    letreroDe, rutaDe, senal, explicar, poner, reloj, entre, minutos, bogota, codigo,
    /** Elegir una estación o parada. */
    buscar(fn) { pedirPunto({ paradas: true, titulo: 'Buscar parada', hint: 'Nombre o código', al: fn }); },
    /** Salir de aquí: falta decir a dónde. */
    salir(p) { puntos.hasta = null; campo('hasta'); poner('desde', p); abrirPunto('hasta'); },
    oida, laRuta, paradas, nuevo, ir, cargar, proximo, nuevoLugar, nuevaRuta, encontrar, cercanas, donde, aqui, corto, cargarDirecciones, ponerHora,
    /** "Salir ahora" o lo que diga el relojito. */
    hora: () => el('cuandoTexto').textContent, cuando: () => cuando && { ...cuando },
    /** Qué va primero y en qué se viaja: los mismos gustos de la pantalla del viaje, para escogerlos desde otra parte. */
    gustos: () => ({ prefiere: [ORDEN, prefiere.value, v => { prefiere.value = v; guardar('prefiere', v); }], servicio: [SERVICIOS, servicio, v => { servicio = v; guardar('servicio', v); }] }),
    /** Cómo ir de un punto a otro, sin abrir esta pantalla: { opciones(), pie, tarde }. pie: si se puede ir caminando, en cuánto. tarde: a esa hora ya no hay buses y lo que sigue es lo primero que sale.
     *  opciones(): siempre las mismas y en el mismo orden, con los minutos de ahora: [{ o, frase, ya, contar(): { pasos, fin, avisos }, empezar() }]. ya: el viaje es para ahora. */
    deOido(desde, hasta) {
      const f = cuando ? cuando.fecha : bogota(), min = +f.slice(11, 13) * 60 + +f.slice(14, 16), pongo = () => { puntos = { desde, hasta }; }; pongo(); buscandome = 0; elegida = abierta = marcada = mostradas = null; cuantas = 5; calculado = Date.now(); campo('desde'); campo('hasta');
      resultado = plan.planear(desde, hasta, f.slice(0, 10), min, { llegar: !!cuando && cuando.llegar, prefiere: prefiere.value, servicio, candidatas: cuando ? 0 : 10, caben: 10 }); resultado.pedido = min; resultado.todas = resultado.opciones; actualizar();
      let l = resultado.opciones; const espera = l.length ? Math.min(...l.map(o => o.sale)) / 6 - resultado.t0 / 6 : 0, r = resultado, fijo = cuando;
      const deAhora = () => { const v = !fijo && Mapa.conEspera(l, prefiere.value, desde.estacion >= 0); if (v) l = l.map(o => v.find(x => claveDe(x) === claveDe(o)) || o); return l; };
      return { pie: r.pie ? minutos(r.pie) : '', tarde: espera > 45 && !(fijo && fijo.llegar), opciones: () => { pongo(); return deAhora().map((o, i) => ({ o, ya: esAhora(o, Date.parse(diaDe() + 'T00:00:00-05:00')), frase: enFrase(o, i + 1, l.length, o.buses.filter(x => Avisos.deRuta(rutaDe(x)[0]).length).map(letreroDe)),
        contar() { pongo(); const { linea, fin, avisos } = contado(o); return { pasos: [...linea.querySelectorAll('.voz')].map(p => p.textContent), fin: fin ? fin.textContent : '', avisos }; }, empezar() { pongo(); empezarPorVoz(o, desde, hasta); } })); } };
    },
    iniciar(plan_, accesos) {
      plan = plan_; vagones = crearVagones(base, accesos); capa = L.layerGroup(); prepararLugares();
      for (const k of ['desde', 'hasta']) el(k).onclick = () => abrirPunto(k);
      el('invertir').onclick = () => { buscandome = 0; [puntos.desde, puntos.hasta] = [puntos.hasta, puntos.desde]; campo('desde'); campo('hasta'); calcular(); };
      el('dictar').onclick = () => Nativo.pedir('dictar').catch(() => {}); Nativo.al('dictado', dictado); el('buscarPunto').oninput = listarLugares; el('cerrarPunto').onclick = () => { el('punto').hidden = true; };
      el('miUbicacion').onclick = () => { if (pide.sinUbicar) return escogido(AQUI()); const s = el('miUbicacion').querySelector('small'), mio = pide; s.textContent = 'Buscando tu ubicación…'; donde(p => { if (pide === mio && !el('punto').hidden) escogido(aqui(p)); }, t => { s.textContent = t; }); };
      el('enMapa').onclick = () => { el('punto').hidden = true; if (modo !== 'viaje') { deInicio = true; const p = pide; cambiarModo('viaje'); pide = p; } if (aca && !(pide.menos && pide.menos.tipo === 'gps')) mapa.setView([aca.lat, aca.lon], 16); else if (mapa.getZoom() < 15) mapa.setZoom(15); apuntar(true); };
      el('cancelarPunto').onclick = () => apuntar(false);
      el('usarPunto').onclick = () => { const c = mapa.getCenter(); apuntar(false, true); const m = lugares.reduce((a, l) => { const d = Math.hypot(l.lat - c.lat, l.lon - c.lng); return d < a.d ? { d, l } : a; }, { d: 9 }); escogido({ nombre: `Punto cerca de ${m.l.nombre}`, lat: c.lat, lon: c.lng, tipo: 'Punto en el mapa' }); };
      servicio = leer('servicio', 'todos'); prefiere.value = leer('prefiere', 'rapido'); if (!ORDEN.some(x => x[0] === prefiere.value)) prefiere.value = 'rapido'; // hasta la 1.33 había otra
      Hoja.iniciar(() => { if (escogiendo) verGustos(false); });
      textoCuando(); setInterval(() => { if (!cuando && !el('cuando').parentNode.classList.contains('abierto')) textoCuando(); }, 60000);
      el('cuando').onclick = () => Inicio.desplegar(el('reloj'), el('cuando'));
      el('fechaViaje').onchange = () => { const f = el('fechaViaje').value; f ? ponerHora({ dia: f }) : textoCuando(); };
      el('horaViaje').onchange = () => { const h = el('horaViaje').value.slice(0, 5); h ? ponerHora({ hora: h }) : textoCuando(); };
      for (const b of document.querySelectorAll('#sentidoHora button')) b.onclick = () => ponerHora({ llegar: !!b.dataset.llegar });
      el('ahoraMismo').onclick = () => ponerHora(null);
    },
    conUbicacion(si) { conGps = si; },
    /** Llegó una lectura nueva de los buses. */
    lectura() { if (modo !== 'viaje' || el('viaje').hidden) return; if (elegida) refrescarDetalle(); else if (resultado && !cuando) opciones(true); },
    mientrasEspera, rutasEnCurso: () => { const g = activo(); return g ? rutasDe(g.o) : []; }, esperando: () => esperado() >= 0,
    repintar() { if (modo === 'viaje') repintar(); },
    alerta, sitio, vagonesDe: e => vagones.deEstacion(e, plan.P), cerrarPaneles() { for (const id of ['guardar', 'punto']) if (!el(id).hidden) { el(id).hidden = true; return true; } return false; },
    rutas: () => { const o = enVista(); return new Set(o ? o.buses.map(b => rutaDe(b)[0]) : []); },
    /** El relojito es uno solo: está en el inicio o en el viaje, según dónde se esté. */
    ponerReloj() { const r = el('reloj'), en = el(modo === 'viaje' ? 'relojViaje' : 'destino'); if (r.parentNode !== en) en.append(r); if (modo === 'inicio' && cuando && cuando.fecha < bogota()) cuando = null; textoCuando(); },
    hayViaje: () => !!(elegida || abierta), recordar, activo, abrirActivo,
    mostrar() {
      capa.addTo(mapa); const g = activo(); if (g && (elegida || abierta && abierta.o) === g.o) return detalleViaje(g.o);
      if (!resultado) { if (puntos.desde && puntos.hasta) calcular(); return; }
      if (!cuando && Date.now() - calculado > 6e5) return calcular(); // lo de hace rato ya no sirve para salir ahora
      elegida ? detalleViaje(elegida) : opciones();
    },
    ocultar() { Hoja.parar(); Globito.cerrar(); capa.remove(); el('viaje').hidden = true; turno++; if (buscandome) { buscandome = 0; campo('desde'); } },
    atras() {
      if (!el('mira').hidden) { apuntar(false); return true; }
      if (!el('viaje').hidden && Hoja.subir()) return true;
      if (elegida && resultado && el('datos').hidden) { opciones(); return true; }
      if (abierta && el('datos').hidden) { tocar(abierta.k); return true; }
      return false;
    }
  };
})();
