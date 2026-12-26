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
  const nombreParada = i => base.paradas[i][0].replace(/\.$/, '');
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
    if (direcciones || pidiendo) return; pidiendo = true;
    fetch('direcciones.json').then(r => { if (!r.ok) throw Error(); return r.json(); }).then(d => { direcciones = crearDirecciones(d); if (!el('punto').hidden && el('buscarPunto').value) listarLugares(); }).catch(() => {}).then(() => { pidiendo = false; });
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
  function listarLugares() {
    const q = plano(el('buscarPunto').value.trim()), mios = q ? Favoritos.lista('lugar').filter(l => plano(l.nombre).includes(q)) : [];
    let r, falta = '';
    if (!q) {
      const vistos = new Set(), unicos = (l, g) => l.filter(x => !vistos.has(Favoritos.idLugar(x)) && vistos.add(Favoritos.idLugar(x)) && (!pide.paradas || x.estacion >= 0 || x.parada >= 0)).map((x, i) => i ? x : { ...x, grupo: g });
      r = [...unicos(Favoritos.lista('lugar'), 'Tus lugares'), ...unicos(Favoritos.lista('parada'), 'Tus paradas'), ...unicos(Favoritos.recientes(), 'Recientes')];
    }
    else {
      r = paradas(q).slice(0, 60);
      if (!pide.paradas && direcciones) {
        const d = direcciones.direccion(q), grupo = (nombre, l) => l.map((x, i) => i ? x : { ...x, grupo: nombre }), otros = d.entendida ? [] : direcciones.lugares(q);
        const corte = r.findIndex(l => !(l.estacion >= 0)), est = corte < 0 ? r : r.slice(0, corte), par = corte < 0 ? [] : r.slice(corte);
        r = [...grupo('Direcciones', d.lista), ...grupo('Estaciones', est), ...grupo('Lugares y barrios', otros), ...grupo('Paradas', par)];
        if (d.entendida && !d.lista.length) falta = 'No encontré esa dirección. Escríbela así: Calle 72 # 10-34, o Carrera 7 con Calle 32. Si es en el sur, agrega Sur.';
      }
    }
    if (!pide.paradas && mios.length) r = [...mios.map((l, i) => i ? l : { ...l, grupo: 'Tus lugares' }), ...r];
    Lector.cambiar(el('lugares'), [...(falta ? [nodo('li', 'vacio', falta)] : []), ...r.flatMap(l => {
      const li = nodo('li'), b = nodo('button', 'ir'), t = nodo('span', 'txt', l.nombre); t.append(nodo('small', '', l.tipo)); b.append(l.tipo === 'gps' ? '' : Colores.lugar(l), t);
      b.onclick = () => { const { busca, grupo, ...p } = l; escogido(p); }; li.append(b); if (!pide.paradas) li.append(Favoritos.estrella('lugar', (({ busca, grupo, ...x }) => x)(l), listarLugares)); return l.grupo ? [nodo('li', 'grupo', l.grupo), li] : [li];
    })]);
    if (q && !r.length && !falta) el('lugares').append(nodo('li', 'vacio', 'No encontré ese lugar. También puedes elegir el punto en el mapa.'));
  }
  /** Abre el buscador. pide: {hint, al(punto)}; paradas: solo estaciones y paradas; sinUbicar: "Mi ubicación" se guarda sin buscarla; viaje: queda en la pantalla del viaje. */
  function pedirPunto(p) {
    pide = p; el('buscarPunto').value = ''; el('buscarPunto').placeholder = p.hint; el('avisoPunto').hidden = !p.aviso; el('avisoPunto').textContent = p.aviso || '';
    el('enMapa').hidden = !!p.paradas; el('miUbicacion').hidden = !!p.paradas || !!p.sinMi;
    el('miUbicacion').disabled = !conGps; el('miUbicacion').querySelector('small').textContent = conGps ? '' : 'Necesita el instalador 0.5';
    el('dictar').hidden = !(Nativo.estado && Nativo.estado.dictado); if (!p.paradas) cargarDirecciones();
    listarLugares(); el('punto').hidden = false; el('punto').scrollTop = 0;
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
    pedirPunto({ hint: { desde: 'Origen: dirección, lugar o estación', hasta: 'Destino: dirección, lugar o estación' }[k], aviso, viaje: true, al: p => poner(k, p) });
  }
  const aqui = p => ({ nombre: p.error > 300 ? 'Mi ubicación aproximada' : 'Mi ubicación', lat: p.lat, lon: p.lon, tipo: 'gps' }), AQUI = () => ({ nombre: 'Mi ubicación', tipo: 'gps' });
  /** Llena un extremo del viaje con la ubicación actual, sin tapar la pantalla. Si no se puede, deja elegirlo. */
  function ubicar(k) {
    if (!conGps) return abrirPunto(k);
    const mio = buscandome = Date.now(); campo('desde'); const sigue = () => buscandome === mio && modo === 'viaje';
    dondeEstoy(p => { if (buscandome === mio) { buscandome = 0; poner(k, aqui(p)); } }, t => { if (!sigue()) return; buscandome = 0; campo('desde'); abrirPunto(k, t); });
  }
  /** Ir a un sitio desde donde está la persona. conserva: si ya había elegido un origen, se queda. */
  function ir(p, conserva) {
    if (!conserva) puntos.desde = null; puntos.hasta = p; resultado = elegida = null; Favoritos.usar(p);
    if (modo !== 'viaje') cambiarModo('viaje'); if (!puntos.desde) buscandome = 1; campo('hasta'); calcular(); puntos.desde ? campo('desde') : ubicar('desde');
  }
  function nuevo() { pedirPunto({ hint: '¿A dónde vas? Dirección, lugar o estación', sinMi: true, viaje: true, al: p => ir(p) }); }
  function nuevoLugar(luego = Inicio.pintar) { pedirPunto({ hint: 'Busca el lugar que quieres guardar', sinMi: true, al: p => Favoritos.nuevo('lugar', p, luego) }); }
  function nuevaRuta(luego = Inicio.pintar) {
    pedirPunto({ hint: '¿Desde dónde sales?', sinUbicar: true, al: desde => pedirPunto({ hint: '¿A dónde llegas?', sinUbicar: true, al: hasta => {
      if (Favoritos.idLugar(desde) === Favoritos.idLugar(hasta)) return pedirPunto({ ...pide, aviso: 'Ese es el mismo punto de salida. Elige otro.' });
      Favoritos.nuevo('viaje', { nombre: `${corto(desde)} a ${corto(hasta)}`, desde, hasta }, luego);
    } }) });
  }
  let deInicio = false;
  /** Elegir un punto en el mapa. Si se pidió desde el inicio, al terminar vuelve allá. */
  function apuntar(si, eligio) { el('mira').hidden = !si; document.body.classList.toggle('apuntando', si); if (!si && deInicio) { deInicio = false; if (!eligio || !pide.viaje) cambiarModo('inicio'); } }

  function calcular() {
    resultado = elegida = marcada = null; enMapa = ''; calculado = Date.now(); capa.clearLayers(); el('viaje').hidden = true;
    for (const k of ['desde', 'hasta']) if (puntos[k]) marca(puntos[k], k);
    if (!puntos.desde || !puntos.hasta) { const p = puntos.desde || puntos.hasta; if (p) mapa.setView([p.lat, p.lon], 15); pintar(); return; }
    abrirHoja(); el('viaje').replaceChildren(nodo('p', 'aviso', 'Calculando…'));
    const mio = ++turno;
    setTimeout(() => {
      if (mio !== turno) return;
      const f = cuando ? cuando.fecha : bogota(), min = +f.slice(11, 13) * 60 + +f.slice(14, 16);
      const pedir = s => plan.planear(puntos.desde, puntos.hasta, f.slice(0, 10), min, { llegar: !!cuando && cuando.llegar, prefiere: prefiere.value, servicio: s, candidatas: cuando ? 0 : 10 });
      resultado = pedir(servicio);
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
  const planes = new Map(); let aca = null;
  /** Cuándo pasa el primer bus de una ruta guardada, saliendo ahora: al({letrero, ruta, cuando, vivo}), o null si no se sabe.
   *  Con "Mi ubicación", solo si ya se había dado el permiso: el inicio nunca lo pide. */
  function proximo(v, al) {
    const gps = [v.desde, v.hasta].some(p => p.tipo === 'gps');
    if (gps && !(aca && Date.now() - aca.hora < 3e5)) {
      if (!conGps || !leer('ubicado', false)) return al(null);
      return dondeEstoy(p => { aca = { ...p, hora: Date.now() }; proximo(v, al); }, () => al(null));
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
  function abrirHoja() { el('viaje').hidden = false; el('viaje').scrollTop = 0; }
  function marca(p, k) { L.circleMarker([p.lat, p.lon], { radius: 9, weight: 4, color: '#16803c', className: k === 'desde' ? '' : 'a-pie', fillColor: '#fff', fillOpacity: 1 }).bindPopup(nodo('b', '', (k === 'desde' ? 'Origen: ' : 'Destino: ') + p.nombre)).addTo(capa); }
  const DIBUJO = {
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', cambio: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', vivo: '<circle cx="6" cy="18" r="1.5"/><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/>',
    sigue: '<path d="m9 5 7 7-7 7"/>', pie: '<circle cx="13" cy="4" r="1.6"/><path d="M9 21l3-7-2-3 1-4 4 3 3 1M8 11l3-4M12 14l3 3 1 4"/>'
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
      const x = nodo('span', 'tramo'), va = k ? nodo('span', 'va') : x, parte = (b.llega - b.sale) / todo; x.append(placa(b), nodo('small', '', minutos(b.llega - b.sale))); va.style.flexGrow = Math.max(.1, parte); va.style.maxWidth = `${Math.round(parte * 100)}%`;
      if (k) { const c = nodo('span', 'cruce'); c.append(icono('cambio')); if (o.aPie[k] >= 30) pie(o.aPie[k]); va.append(c, x); } d.append(va); // el cambio no se separa del bus que sigue
    });
    pie(o.aPie[o.buses.length]); return d;
  }
  function cambios(o) {
    if (o.buses.length < 2) return []; const d = nodo('div', 'cambios');
    o.buses.slice(0, -1).forEach(b => { const x = nodo('span'); x.append(icono('cambio'), sitio(b.baja).lugar); d.append(x); }); return [d];
  }
  function placa(b) { const l = letreroDe(b); return Colores.pintar(nodo('span', 'placa', l), rutaDe(b), l); }

  /** Una parada en palabras. "PORTAL SUR T6" es portal y plataforma. */
  function sitio(i) {
    const p = base.paradas[i], n = nombreParada(i), v = vagones(i), enEst = p[4] >= 0, t = enEst && n.match(/^(.*?)\s+(T-?\d+\w?( [A-H])?)$/), plat = enEst && n.match(/\b(?:Plat|PLT|Plataforma)\s*(\d)/i), cod = codigo(p);
    const s = v ? { lugar: v.nombre, vagon: v.numero, donde: v.numero && `vagón\u00a0${v.numero}` } : t ? { lugar: t[1], donde: t[2] } : enEst ? { lugar: base.estaciones[p[4]][0].split(' - ')[0], donde: plat && `plataforma ${plat[1]}` } : { lugar: n, donde: cod && `paradero ${cod}` };
    if (p[4] >= 0 && s.lugar === s.lugar.toUpperCase()) s.lugar = limpiarDestino(s.lugar) === s.lugar ? base.estaciones[p[4]][0].split(' - ')[0] : limpiarDestino(s.lugar);
    s.completo = s.donde ? `${s.lugar} (${s.donde})` : s.lugar; return s;
  }
  const mismaEstacion = (a, b) => a === b && base.paradas[a][4] >= 0 || base.paradas[a][4] >= 0 && base.paradas[a][4] === base.paradas[b][4];
  const vagonDe = i => vagones.deEstacion(base.paradas[i][4], []).find(v => v.lados.some(l => l.parada === i));
  /** ", hacia el norte" para ir de un vagón a otro de la misma estación. */
  function haciaVagon(a, b) { const v = vagones.deEstacion(base.paradas[a][4], []), k = i => v.findIndex(u => u.lados.some(l => l.parada === i)), p = v[k(b) < k(a) ? 0 : v.length - 1]; return p && p.extremo ? `, hacia el ${p.extremo}` : ''; }
  /** Cómo se hace el cambio entre dos buses. u: tiempo a pie. */
  function comoCambiar(baja, sube, u) {
    const a = sitio(baja), b = sitio(sube), pie = u >= 3 ? `, ${minutos(u)} a pie` : '';
    if (baja === sube) return base.paradas[baja][4] >= 0 ? `Espera ahí mismo${b.donde ? `, en ${b.vagon ? 'el ' : ''}${b.donde}` : ''}. No salgas de la estación.` : 'Espera en el mismo paradero.';
    if (mismaEstacion(baja, sube)) {
      const como = a.vagon && a.vagon === b.vagon ? `Espera en el mismo vagón, el ${b.vagon}` : a.vagon && b.vagon ? `Pasa del ${a.donde} al ${b.donde}${haciaVagon(baja, sube)}${pie}` : b.donde ? `Ve a ${b.donde}${pie}` : `Cambia de bus en la misma estación${pie}`;
      return `${como}. No salgas de la estación.`;
    }
    return `${base.paradas[baja][4] >= 0 ? 'Sal de la estación y ve' : 'Ve'} a ${b.completo}${pie}.`;
  }

  const claveDe = o => o.clave || o.buses.map(b => `${plan.P[b.p][0]}:${b.sube}`).join();
  /** Los viajes que dependen de un bus de cierre sin confirmar van después de los demás. */
  const seguras = l => { const d = new Map(l.map(o => [o, plan.limites(o, diaDe()).some(dudoso)])); return [...l.filter(o => !d.get(o)), ...l.filter(o => d.get(o))]; };
  /** Las cinco mejores. Saliendo ahora, con lo que falta de verdad para cada bus. */
  function actualizar() {
    const r = resultado; if (cuando) return;
    const v = Mapa.conEspera(r.todas, prefiere.value, puntos.desde.estacion >= 0);
    if (!v || !v.length) { r.conVivo = false; r.opciones = seguras(r.todas).slice(0, 5); mostradas = null; return; }
    const orden = seguras(v); let cinco = orden.slice(0, 5);
    // Mientras miras la lista, el orden solo cambia si otra opción pasa a ganar por más de 2 minutos.
    if (mostradas) { const viejas = mostradas.map(k => v.find(o => claveDe(o) === k)); if (viejas.every(Boolean) && orden[0].costo > viejas[0].costo - 12) cinco = viejas; }
    r.conVivo = true; r.opciones = cinco; mostradas = cinco.map(claveDe);
  }
  /** Lo que falta para un bus en vivo, con su icono. null si solo se sabe la hora del horario. */
  function llegadaDe(b) {
    if (b.falta === undefined) return null;
    const [x, y] = Mapa.rango(b.falta), d = nodo('div', 'llega-bus vivo'); d.append(icono('vivo'), `${letreroDe(b)} ${y <= 2 ? 'está llegando' : `llega en ${x} a ${y} min`} · en vivo`); return d;
  }

  /** Lo mismo, o lo que falta según el horario, dicho como programado. */
  function primero(b) {
    const viene = llegadaDe(b); if (viene) return viene; const d = nodo('div', 'llega-bus'), u = b.sale - Mapa.ahoraT().t;
    d.append(icono('reloj'), `${letreroDe(b)} ${cuando || u > 360 || u < 0 ? `pasa a las ${reloj(b.sale)}` : `en ${minutos(u)}`} · programado`); return d;
  }

  /** Bus de la última hora de la ruta que ningún dato en vivo confirma, saliendo ahora. */
  const dudoso = x => !cuando && x && x.ultimo - x.b.sale <= 360 && x.b.falta === undefined && !(alDia() && familia(rutaDe(x.b)[0]).some(id => deRuta(id).length));
  const PRONTO = 180; // 30 minutos
  const diaDe = () => (cuando ? cuando.fecha : enCurso && elegida === enCurso.o ? enCurso.fecha : bogota()).slice(0, 10), sinDoble = s => s.replace(/m\.\./g, 'm.');
  /** Aviso de último bus del viaje, o null. */
  function alertaViaje(o, lim) {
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

  const SERVICIOS = [['todos', 'Combinado'], ['tm', 'TransMilenio'], ['sitp', 'SITP']], ORDEN = [['rapido', 'Más rápido'], ['transbordos', 'Menos transbordos'], ['pie', 'Menos caminata'], ['facil', 'Más fácil']];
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
    c.append(b, Favoritos.estrella('viaje', { nombre: `${corto(puntos.desde)} a ${corto(puntos.hasta)}`, desde: puntos.desde, hasta: puntos.hasta }, () => { opciones(true); Salidas.enviar(); }), p); return c;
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

  /** Una opción de viaje dicha en una frase: primero lo que sirve para elegir. */
  function enFrase(o, i, de, con) {
    const n = o.buses.length - 1, pasos = o.buses.map((b, k) => `${k ? 'luego' : 'toma'} ${letreroDe(b)}${k ? '' : ` en ${sitio(b.sube).completo}`}${k < n ? `, cambias en ${sitio(b.baja).lugar}` : ''}`).join(', '), r = primero(o.buses[0]);
    return `Opción ${i} de ${de}. ${Lector.largo(minutos(duraDe(o)))}, llegas a las ${reloj(o.llega)}. ${n ? n === 1 ? 'Un transbordo' : `${n} transbordos` : 'Sin transbordos'}: ${pasos}. ${Lector.largo(r.textContent)}. ${o.pieTotal < 6 ? 'Casi sin caminar' : `Caminas ${Lector.largo(minutos(o.pieTotal))}`}.${con.length ? ` Hay avisos en ${con.join(' y ')}.` : ''}`.replace(/\u00a0/g, ' ').replace(/m\.\./g, 'm.');
  }

  function opciones(refresco) {
    const venia = elegida && claveDe(elegida); // la que se estaba leyendo, al volver de sus pasos
    if (refresco !== true) { elegida = null; if (venia) marcada = venia; enMapa = ''; }
    actualizar();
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
      const b = nodo('button', 'opcion'), a = nodo('div', 'arriba'), k = claveDe(o), esta = o === vista;
      a.append(nodo('span', 'dura', minutos(duraDe(o))), nodo('span', '', r.conVivo && o.sale - Mapa.ahoraT().t < 9 ? `Llegas ${reloj(o.llega)}` : entre(o.sale, o.llega)));
      b.append(a, primero(o.buses[0]), trazo(o), ...cambios(o));
      const con = o.buses.filter(x => Avisos.deRuta(rutaDe(x)[0]).length).map(letreroDe);
      if (con.length) b.append(nodo('small', 'ojo', `Hay avisos en ${con.join(' y ')}`));
      const fin = alertaViaje(o, plan.limites(o, diaDe())); if (fin) b.append(fin);
      b.onclick = () => { if (leer('porVoz', '') === 'si') { detalleViaje(o); for (const x of porVoz(o)) x.onclick(); } else marcar(k); };
      b.dataset.k = k; b.setAttribute('aria-pressed', esta); b.setAttribute('aria-label', enFrase(o, r.opciones.indexOf(o) + 1, r.opciones.length, con)); nodos.push(b);
      if (esta) { const v = nodo('button', 'ver-pasos', 'Ver pasos'); v.append(icono('sigue')); v.onclick = () => detalleViaje(o); v.dataset.k = 'pasos|' + k; nodos.push(v); }
    }
    nodos.forEach((e, i) => { if (!e.dataset.k) e.dataset.k = `${e.className}|${i}`; });
    if (refresco === true) { Lector.refrescar(h, nodos); h.scrollTop = arriba; pintar(); return; } h.replaceChildren(...nodos); abrirHoja();
    const suyas = nodos.filter(e => e.matches('.opcion')), esa = suyas.find(e => e.dataset.k === venia);
    if (esa) Lector.ir(esa); else Lector.seguir(suyas[0], suyas.length > 1 ? `Hay ${suyas.length} opciones` : suyas.length ? 'Hay una opción' : 'No encontré viajes');
    if (esa) esa.scrollIntoView({ block: 'nearest' });
    encuadrar(); pintar();
  }
  let marcada = null, enMapa = '', extremos = []; // la opción que se ve en el mapa mientras se comparan, por su clave
  /** Dibuja en el mapa la opción escogida. Si ya es la que se ve, no toca nada. */
  function verEnMapa(o) {
    const k = o ? claveDe(o) : '-'; if (k === enMapa) return; enMapa = k; capa.clearLayers();
    extremos = o ? dibujar(o) : [[puntos.desde.lat, puntos.desde.lon], [puntos.hasta.lat, puntos.hasta.lon]]; for (const k of ['desde', 'hasta']) marca(puntos[k], k);
  }
  /** Acomoda el mapa a la opción escogida. Si todavía se está moviendo, espera: Leaflet no hace caso a mitad de camino. */
  const encuadrar = () => { if (mapa._animatingZoom) mapa.once('zoomend', () => setTimeout(() => { if (modo === 'viaje' && !elegida && resultado) encuadrar(); })); else mapa.fitBounds(extremos, margen()); };
  /** Al tocar una opción solo cambia cuál está escogida y qué se ve en el mapa: la tarjeta que se tocó no se mueve de su sitio. */
  function marcar(k) {
    if (escogiendo) verGustos(false); if (k === marcada) return; const h = el('viaje'), suya = () => [...h.querySelectorAll('.opcion')].find(e => e.dataset.k === k), y = suya().getBoundingClientRect().top;
    marcada = k; opciones(true); const e = suya(); if (!e) return; h.scrollTop += e.getBoundingClientRect().top - y;
    e.nextElementSibling.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); encuadrar();
  }
  const enVista = () => elegida || resultado && resultado.opciones.find(o => claveDe(o) === marcada) || null;
  /** En una ruta guardada, el botón para que avise antes de salir. */
  function avisoSalida() {
    const v = Favoritos.lista('viaje').find(x => Favoritos.idCorto('viaje', x) === Favoritos.idCorto('viaje', puntos)); if (!v || !Salidas.puede(v)) return [];
    const b = nodo('button', 'fila', Salidas.texto(v)); b.onclick = () => Salidas.abrir(v, () => modo === 'viaje' && !elegida && opciones(true)); return [b];
  }
  const margen = () => ({ paddingTopLeft: [30, document.querySelector('header').offsetHeight + 30], paddingBottomRight: [66, el('viaje').offsetHeight + 30], maxZoom: 16 });

  // El viaje que el celular está acompañando: se guarda para volver a sus mismos buses y horas, aunque la app se haya cerrado. Se borra al terminar.
  let enCurso = null; const nombreDe = (o, hasta) => claveDe(o) + '|' + corto(hasta);
  function recordar(clave, v) {
    v = v || elegida && { o: elegida, desde: puntos.desde, hasta: puntos.hasta, fecha: diaDe() }; if (!v || !v.desde || nombreDe(v.o, v.hasta) !== clave) return;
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
    if (elegida !== g.o) { buscandome = 0; cuando = null; puntos = { desde: g.desde, hasta: g.hasta }; resultado = mostradas = null; elegida = g.o; campo('desde'); campo('hasta'); textoCuando(); }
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
    if (r.mio) { const d = primero(r.mio.buses[k]); d.dataset.k = 'mio'; n.push(d); }
    if (!PorVoz.volver().length) for (const o of r.otros) {
      const b = o.buses[k], s = sitio(b.sube), aca = sitio(enCurso.o.buses[k].sube), d = nodo('div', 'otro-bus'), t = nodo('span'), va = nodo('button', '', 'Tomar este'), [x, y] = Mapa.rango(b.falta), dif = r.mio ? Math.round((o.llega - r.mio.llega) / 6) : 0;
      const donde = b.sube === enCurso.o.buses[k].sube ? 'ahí mismo' : !s.donde ? '' : s.vagon && s.vagon === aca.vagon ? 'en tu mismo vagón' : `en ${s.vagon ? 'el ' : 'la '}${s.donde}`;
      t.append(nodo('b', '', `${y <= 2 ? 'Está llegando' : `Llega antes, en ${x} a ${y} min`}${donde ? `, ${donde}` : ''}`), nodo('small', '', `También te sirve. Llegas a las ${reloj(o.llega)}${!r.mio ? '' : dif ? `, ${minutos(Math.abs(dif) * 6)} ${dif < 0 ? 'antes' : 'después'}` : ', igual que con el tuyo'}`));
      va.setAttribute('aria-label', `Tomar el ${letreroDe(b)}`); va.onclick = () => tomarOtro(o, k); d.dataset.k = `otro|${letreroDe(b)}`; d.append(placa(b), t, va); n.push(d);
    }
    return n;
  }
  /** Cambia el viaje en curso por uno con otro bus desde donde está. Conserva la clave, para que el tiquete siga siendo el mismo. */
  function tomarOtro(o, k) {
    const g = enCurso, abierto = elegida === g.o, nuevo = { ...o, total: undefined, clave: claveDe(g.o), corte: k };
    Acompanar.empezar(g.clave, seguimiento(nuevo, g.fecha, g.hasta), () => {}, { o: nuevo, desde: g.desde, hasta: g.hasta, fecha: g.fecha });
    if (abierto && modo === 'viaje') detalleViaje(nuevo); Lector.decir(`Listo. Ahora tomas el ${letreroDe(nuevo.buses[k])}`);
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
  /** Los avisos y, al lado, el tiquete. */
  function acciones(o) { const n = [...acompanar(o), ...tiquete(o)]; if (!n.length) return []; const d = nodo('div', 'del-viaje'); d.append(...n); return [d]; }
  /** Botón para hacer el viaje paso a paso y con voz. */
  function porVoz(o) {
    if (!PorVoz.ofrece()) return []; const b = nodo('button', 'fila', 'Viaje por voz'); b.append(nodo('small', '', 'Paso a paso, para seguirlo de oído'));
    b.onclick = () => PorVoz.abrir(o, { ...puntos.desde }, { ...puntos.hasta }, diaDe(), claveDe(o) + '|' + corto(puntos.hasta), corto(puntos.hasta)); return [b];
  }
  /** El viaje termina en la misma estación o el mismo paradero donde se baja del último bus. */
  let enDetalle = []; // renglones "llega en…" del viaje abierto
  /** Con cada lectura, los minutos del viaje abierto se ponen al día. Si ese bus ya pasó o no reporta, el renglón se va. */
  function refrescarDetalle() {
    if (!enDetalle.length || cuando) return; const v = Mapa.conEspera([elegida], prefiere.value, puntos.desde.estacion >= 0), o = v && v[0];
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
  function detalleViaje(o) {
    elegida = o; marcada = claveDe(o); enMapa = ''; capa.clearLayers(); enDetalle = []; const g = activo(), sigue = !!g && g.o === o; // en el viaje en curso, lo que falta para el bus se dice arriba y cambia solo
    const alDia_ = (b, k) => { const n = llegadaDe(b); if (n) enDetalle.push({ k, n }); return n; };
    const h = el('viaje'), cab = nodo('div', 'cabviaje'), volver = nodo('button', '', 'Ver opciones'), linea_ = nodo('div', 'linea-viaje'), lim = plan.limites(o, diaDe()), fin = alertaViaje(o, lim), uno = terminaAlBajar(o);
    cab.append(nodo('span', 'dura', minutos(duraDe(o))), volver); volver.onclick = () => { mostradas = null; resultado ? opciones() : calcular(); };
    const todo = dibujar(o);
    const renglon = (texto, hora) => { const d = nodo('div', 'renglon'), t = nodo('span'); t.append(...[].concat(texto)); d.append(t, nodo('time', '', hora)); return d; };
    const frase = (antes, fuerte, despues = '') => { const d = nodo('div'); d.append(antes, nodo('b', '', fuerte), despues); return d; };
    const punto = (c, ...x) => { const d = nodo('div', `punto ${c}`); d.append(...x); linea_.append(d); return d; };
    const enVoz = u => Lector.largo(minutos(u)), dicho = (d, ...t) => Lector.frase(d, t.filter(Boolean).join('. '));
    const camina = u => { const d = nodo('div', 'camina'); d.append(icono('pie'), `Camina ${minutos(u)}`); return d; };
    if (o.aPie[0] >= 3) { punto('pie', renglon(nodo('b', '', /^Mi ubicación/.test(puntos.desde.nombre) ? 'Sal ' + (o.sale - Mapa.ahoraT().t < 9 && !cuando ? 'ya' : 'de donde estás') : `Sal de ${corto(puntos.desde)}`), reloj(o.sale)), camina(o.aPie[0])); dicho(linea_.lastChild, `Sal a las ${reloj(o.sale)}`, `Camina ${enVoz(o.aPie[0])} hasta ${sitio(o.buses[0].sube).lugar}`); }
    o.buses.forEach((b, k) => {
      const r = rutaDe(b), P = plan.P[b.p], color = Colores.de(r, letreroDe(b));
      const N = o.buses.length, orden = N === 1 ? 'Toma' : k === 0 ? 'Primero toma' : k === N - 1 && N > 2 ? 'Por último toma' : k === 1 ? 'Luego toma' : 'Después toma';
      const n = b.j - b.i, medio = P[1].slice(b.i + 1, b.j).map(i => sitio(i).lugar), sube = sitio(b.sube), x = lim[k], mas = nodo('details'), lista = nodo('ul');
      const que = nodo('small', '', { 2: 'Alimentador', 7: 'TransMiCable' }[r[3]] || ''); // TM o SITP ya lo dice la insignia
      if (x && x.es) que.append(nodo('b', 'fin', `${que.textContent && ' · '}${x.vuelve === null || x.vuelve >= 8640 ? 'Último del día' : 'Último por ahora'}`));
      lista.append(...medio.map(t => nodo('li', '', t))); mas.append(nodo('summary', '', `${n === 1 ? '1 parada' : `${n} paradas`}, ${minutos(b.llega - b.sale)}${medio.length ? '. Ver cuáles' : ''}`), ...(b.cada ? [nodo('small', '', `Pasa cada ${b.cada} min aprox.`)] : []), lista);
      const vg = !k && sube.vagon && vagonDe(b.sube), guia = vg && vg.guia ? [nodo('div', 'guia', vg.guia[0].toUpperCase() + vg.guia.slice(1))] : [];
      const p = punto(`enbus ${esTM(b) ? 'tm' : 'calle'}`, renglon([`${orden} `, placa(b)], reloj(b.sale)), ...(que.textContent ? [que] : []), ...(sigue ? [] : [alDia_(b, k)]).filter(Boolean), frase('Hacia ', destinoDe(b)), ...(k ? [] : [frase('Súbete en ', sube.lugar, sube.donde ? `, ${sube.donde}` : '')]), ...guia, mas, ...(k === N - 1 && uno ? [] : [renglon(nodo('b', '', `Bájate en ${sitio(b.baja).lugar}`), reloj(b.llega))]));
      p.style.setProperty('--c', color);
      const viene = !sigue && llegadaDe(b); dicho(p, `${orden} ${letreroDe(b)}, hacia ${destinoDe(b)}, a las ${reloj(b.sale)}`, viene && viene.textContent, k ? '' : `Súbete en ${sube.lugar}${sube.donde ? `, ${sube.donde}` : ''}`, vg && vg.guia ? vg.guia[0].toUpperCase() + vg.guia.slice(1) : '', x && x.es ? 'Es el último' : '', `${n === 1 ? 'Es la primera parada' : `Son ${n} paradas`}, ${enVoz(b.llega - b.sale)}`, k === N - 1 && uno ? '' : `Bájate en ${sitio(b.baja).lugar} a las ${reloj(b.llega)}`);
      const sig = o.buses[k + 1];
      if (sig) {
        const u = o.aPie[k + 1], c = nodo('div', 'transbordo'), t = nodo('div'), y = lim[k + 1];
        // La franja es el único sitio donde se dice a dónde ir y en qué vagón esperar
        const w = !mismaEstacion(b.baja, sig.sube) && sitio(sig.sube).vagon && vagonDe(sig.sube), como = comoCambiar(b.baja, sig.sube, u) + (w && w.guia ? ` ${w.guia[0].toUpperCase()}${w.guia.slice(1)}.` : '');
        t.append(nodo('b', '', `Transbordo en ${sitio(b.baja).lugar}`), nodo('div', '', como), nodo('small', '', `Tienes ${minutos(sig.sale - b.llega)} entre un bus y otro${y && y.es ? '. Después no pasa otro' : ''}.`));
        c.append(icono('cambio'), t); linea_.append(c); dicho(c, `Transbordo en ${sitio(b.baja).lugar}`, como, `Tienes ${enVoz(sig.sale - b.llega)} entre un bus y otro`, y && y.es ? 'Después no pasa otro' : '');
      }
    });
    const ult = o.buses[o.buses.length - 1], u = o.aPie[o.buses.length], cierre = uno ? `Bájate en ${sitio(ult.baja).lugar}` : `Llegas a ${corto(puntos.hasta)}`;
    if (u >= 3 && !uno) { dicho(punto('pie', camina(u)), `Al bajar, camina ${enVoz(u)}`); }
    const validan = o.buses.filter((b, k) => !k || !mismaEstacion(o.buses[k - 1].baja, b.sube)), pagos = validan.length, cobrado = validan.filter(esTM).length > 1 ? 'vuelves a entrar a TransMilenio' : pagos > 3 ? 'solo hay dos transbordos gratis' : '';
    punto('meta', renglon(nodo('b', '', cierre), reloj(o.llega)), nodo('small', '', Mas.pasaje(o.buses.length, pagos, ult.sale - o.buses[0].sale, cobrado)));
    dicho(linea_.lastChild, `${cierre} a las ${reloj(o.llega)}`, linea_.lastChild.querySelector('small').textContent);
    const tit = cab.firstChild; tit.setAttribute('role', 'heading'); tit.setAttribute('aria-level', '2'); tit.setAttribute('aria-label', `Viaje de ${enVoz(duraDe(o))}. Llegas a las ${reloj(o.llega)}`);
    const nodos = [cab, ...(fin ? [fin] : []), ...acciones(o), ...porVoz(o), ...Avisos.nodos([...new Set(o.buses.flatMap(b => [...Avisos.deRuta(rutaDe(b)[0]), ...Avisos.deParadas([b.sube, b.baja].flatMap(idsDe))]))]), linea_];
    for (const k of ['desde', 'hasta']) marca(puntos[k], k);
    h.replaceChildren(...nodos); abrirHoja(); mapa.fitBounds(todo, margen()); pintar(); Lector.ir(tit);
  }

  // Fecha y hora del viaje
  const DIAS = ['Horario de lunes a viernes', 'Horario de sábado', 'Horario de domingo y festivo'];
  const sumar = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const nombreDia = (f, largo) => { const n = Math.round((Date.parse(f) - Date.parse(bogota().slice(0, 10))) / 864e5), x = new Date(f + 'T00:00:00Z').toLocaleDateString('es-CO', { timeZone: 'UTC', ...(largo ? { weekday: 'long', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric' }) }).replace(largo ? '' : ',', ''); return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : x[0].toUpperCase() + x.slice(1); };
  function servicioDe(f) { const t = plan.tipoDia(f); return DIAS[t] + (plan.esFestivo(f) ? ', porque es festivo' : ''); }
  function textoCuando() {
    const f = cuando ? cuando.fecha : bogota(), hoy = bogota().slice(0, 10), dia = f.slice(0, 10), llegar = !!cuando && cuando.llegar;
    el('cuandoTexto').textContent = cuando ? `${nombreDia(dia, true)}, ${llegar ? 'llegar antes de las' : 'salir a las'} ${reloj((+f.slice(11, 13) * 60 + +f.slice(14, 16)) * 6)}` : 'Salir ahora';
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
    letreroDe, rutaDe, poner, reloj, entre, minutos, bogota, codigo,
    /** Elegir una estación o parada. */
    buscar(fn) { pedirPunto({ paradas: true, hint: 'Nombre o código de la parada', al: fn }); },
    /** Salir de aquí: falta decir a dónde. */
    salir(p) { puntos.hasta = null; campo('hasta'); poner('desde', p); abrirPunto('hasta'); },
    paradas, nuevo, ir, cargar, proximo, nuevoLugar, nuevaRuta,
    iniciar(plan_, accesos) {
      plan = plan_; vagones = crearVagones(base, accesos); capa = L.layerGroup(); prepararLugares();
      for (const k of ['desde', 'hasta']) el(k).onclick = () => abrirPunto(k);
      el('invertir').onclick = () => { buscandome = 0; [puntos.desde, puntos.hasta] = [puntos.hasta, puntos.desde]; campo('desde'); campo('hasta'); calcular(); };
      el('dictar').onclick = () => Nativo.pedir('dictar').catch(() => {}); Nativo.al('dictado', dictado); el('buscarPunto').oninput = listarLugares; el('cerrarPunto').onclick = () => { el('punto').hidden = true; };
      el('miUbicacion').onclick = () => { if (pide.sinUbicar) return escogido(AQUI()); const s = el('miUbicacion').querySelector('small'), mio = pide; s.textContent = 'Buscando tu ubicación…'; dondeEstoy(p => { if (pide === mio && !el('punto').hidden) escogido(aqui(p)); }, t => { s.textContent = t; }); };
      el('enMapa').onclick = () => { el('punto').hidden = true; if (modo !== 'viaje') { deInicio = true; const p = pide; cambiarModo('viaje'); pide = p; } if (mapa.getZoom() < 15) mapa.setZoom(15); apuntar(true); };
      el('cancelarPunto').onclick = () => apuntar(false);
      el('usarPunto').onclick = () => { const c = mapa.getCenter(); apuntar(false, true); const m = lugares.reduce((a, l) => { const d = Math.hypot(l.lat - c.lat, l.lon - c.lng); return d < a.d ? { d, l } : a; }, { d: 9 }); escogido({ nombre: `Punto cerca de ${m.l.nombre}`, lat: c.lat, lon: c.lng, tipo: 'Punto en el mapa' }); };
      servicio = leer('servicio', 'todos'); prefiere.value = leer('prefiere', 'rapido');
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
    mientrasEspera, esperando: () => esperado() >= 0,
    /** Se prendió o se apagó algo que cambia lo que se ofrece en el viaje. */
    repintar() { if (modo === 'viaje' && elegida) detalleViaje(elegida); },
    alerta, sitio, vagonesDe: e => vagones.deEstacion(e, plan.P), cerrarPaneles() { for (const id of ['guardar', 'punto']) if (!el(id).hidden) { el(id).hidden = true; return true; } return false; },
    rutas: () => { const o = enVista(); return new Set(o ? o.buses.map(b => rutaDe(b)[0]) : []); },
    /** El relojito es uno solo: está en el inicio o en el viaje, según dónde se esté. */
    ponerReloj() { const r = el('reloj'), en = el(modo === 'viaje' ? 'relojViaje' : 'destino'); if (r.parentNode !== en) en.append(r); if (modo === 'inicio' && cuando && cuando.fecha < bogota()) cuando = null; textoCuando(); },
    hayViaje: () => !!elegida, recordar, activo, abrirActivo,
    mostrar() {
      capa.addTo(mapa); if (elegida && enCurso && elegida === enCurso.o && activo()) return detalleViaje(elegida);
      if (!resultado) { if (puntos.desde && puntos.hasta) calcular(); return; }
      if (!cuando && Date.now() - calculado > 6e5) return calcular(); // lo de hace rato ya no sirve para salir ahora
      elegida ? detalleViaje(elegida) : opciones();
    },
    ocultar() { capa.remove(); el('viaje').hidden = true; turno++; if (buscandome) { buscandome = 0; campo('desde'); } },
    atras() {
      if (!el('mira').hidden) { apuntar(false); return true; }
      if (elegida && resultado && el('datos').hidden) { opciones(); return true; }
      return false;
    }
  };
})();
