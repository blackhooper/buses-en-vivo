// Pantalla para planear un viaje: elegir origen, destino, hora y preferencia, y ver las opciones en el mapa.
const Viaje = (() => {
  const el = id => document.getElementById(id);
  let alElegir = null, plan, vagones, puntos = { desde: null, hasta: null }, cuando = null, eligiendo = 'desde', prefiere, servicio = 'todos', resultado = null, elegida = null, conGps = false, capa, turno = 0, mostradas = null;
  const bogota = (ms = Date.now()) => new Date(ms - 5 * 3600e3).toISOString(); // Bogotá siempre es UTC-5
  const reloj = u => { const m = ((Math.round(u / 6) % 1440) + 1440) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}\u00a0${h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'}`; };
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
    b.querySelector('span').textContent = p ? p.nombre : k === 'desde' ? 'Elige el origen' : '¿A dónde vas?';
  }
  function poner(k, p) {
    if (k === 'ficha') { el('punto').hidden = true; alElegir(p); return; }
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
  function listarLugares() {
    const q = plano(el('buscarPunto').value.trim()), palabras = q.split(/\s+/);
    let r, falta = '';
    if (!q) r = [...Favoritos.lista('lugar'), ...Favoritos.recientes().filter(l => !Favoritos.tiene('lugar', l))].filter(l => eligiendo !== "ficha" || l.estacion >= 0 || l.parada >= 0);
    else {
      const punt = l => (l.codigo && l.codigo.toLowerCase() === q ? 0 : 4) + (l.estacion >= 0 ? 0 : 2) + (l.busca.startsWith(q) ? 0 : 1);
      r = lugares.filter(l => palabras.every(p => l.busca.includes(p))).sort((a, b) => punt(a) - punt(b) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true })).slice(0, 60);
      if (eligiendo !== 'ficha' && direcciones) {
        const d = direcciones.direccion(q), grupo = (nombre, l) => l.map((x, i) => i ? x : { ...x, grupo: nombre }), otros = d.entendida ? [] : direcciones.lugares(q);
        const corte = r.findIndex(l => !(l.estacion >= 0)), est = corte < 0 ? r : r.slice(0, corte), par = corte < 0 ? [] : r.slice(corte);
        r = [...grupo('Direcciones', d.lista), ...grupo('Estaciones', est), ...grupo('Lugares y barrios', otros), ...grupo('Paradas', par)];
        if (d.entendida && !d.lista.length) falta = 'No encontré esa dirección. Escríbela así: Calle 72 # 10-34, o Carrera 7 con Calle 32. Si es en el sur, agrega Sur.';
      }
    }
    el('lugares').replaceChildren(...(falta ? [nodo('li', 'vacio', falta)] : []), ...r.flatMap(l => {
      const li = nodo('li'), b = nodo('button', 'ir'), t = nodo('span', 'txt', l.nombre); t.append(nodo('small', '', l.tipo)); b.append(t);
      b.onclick = () => { const { busca, grupo, ...p } = l; poner(eligiendo, p); }; li.append(b); if (eligiendo !== 'ficha') li.append(Favoritos.estrella('lugar', (({ busca, grupo, ...x }) => x)(l), listarLugares)); return l.grupo ? [nodo('li', 'grupo', l.grupo), li] : [li];
    }));
    if (q && !r.length && !falta) el('lugares').append(nodo('li', 'vacio', 'No encontré ese lugar. También puedes elegir el punto en el mapa.'));
  }
  function abrirPunto(k) {
    eligiendo = k; el('buscarPunto').value = ''; el('buscarPunto').placeholder = { desde: 'Origen: dirección, lugar o estación', hasta: 'Destino: dirección, lugar o estación', ficha: 'Nombre o código de la parada' }[k];
    for (const id of ['miUbicacion', 'enMapa']) el(id).hidden = k === 'ficha';
    el('miUbicacion').disabled = !conGps; el('miUbicacion').querySelector('small').textContent = conGps ? '' : 'Necesita el instalador 0.5';
    if (k !== 'ficha') cargarDirecciones();
    listarLugares(); el('punto').hidden = false; el('punto').scrollTop = 0;
  }
  function ubicar() {
    const s = el('miUbicacion').querySelector('small'); s.textContent = 'Buscando tu ubicación…';
    const k = eligiendo;
    dondeEstoy(p => poner(k, { nombre: p.error > 300 ? 'Mi ubicación aproximada' : 'Mi ubicación', lat: p.lat, lon: p.lon, tipo: 'gps' }), t => { s.textContent = t; });
  }
  function apuntar(si) { el('mira').hidden = !si; document.body.classList.toggle('apuntando', si); }

  function calcular() {
    resultado = elegida = null; capa.clearLayers(); el('viaje').hidden = true; document.body.classList.remove('con-viaje');
    for (const k of ['desde', 'hasta']) if (puntos[k]) marca(puntos[k], k);
    if (!puntos.desde || !puntos.hasta) { const p = puntos.desde || puntos.hasta; if (p) mapa.setView([p.lat, p.lon], 15); inicio(); pintar(); return; }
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
  // Lo que se ve antes de planear: los favoritos.
  function inicio() {
    if (modo !== 'viaje' || resultado) return;
    const n = Acompanar.actual() ? [Acompanar.nodo('', null)] : [], grupo = (t, v, abrir) => { if (v.length) n.push(nodo('p', 'grupo', t)); return v.map(abrir); };
    const fila = (tipo, x, txt, sub, al) => { const d = nodo('div', 'dosc'), b = nodo('button', 'fila', txt); if (sub) b.append(nodo('small', '', sub)); b.onclick = al; d.append(b, Favoritos.estrella(tipo, x, inicio)); n.push(d); };
    grupo('Tus viajes', Favoritos.lista('viaje'), v => fila('viaje', v, v.nombre, `${corto(v.desde)} a ${corto(v.hasta)}`, () => cargar(v)));
    grupo('Tus lugares y paradas', Favoritos.lista('lugar'), l => fila('lugar', l, l.nombre, l.tipo, () => l.estacion >= 0 || l.parada >= 0 ? Mapa.abrir(l) : poner('hasta', l)));
    const rs = [...favs].map(id => porId[id]).filter(Boolean);
    if (rs.length) { n.push(nodo('p', 'grupo', 'Tus rutas')); const d = nodo('div', 'placas'); for (const r of rs) { const b = nodo('button', 'placa', letrero(r)); b.style.minHeight = '40px'; Colores.pintar(b, r); b.setAttribute('aria-label', `Ruta ${letrero(r)} ${nombre(r)}`); b.onclick = () => { ruta = r; cambiarModo('rutas'); }; d.append(b); } n.push(d); }
    if (!n.length) { el('viaje').hidden = true; document.body.classList.remove('con-viaje'); return; }
    el('viaje').replaceChildren(...n); abrirHoja();
  }
  function cargar(v) {
    puntos.desde = v.desde.tipo === 'gps' ? null : v.desde; puntos.hasta = v.hasta.tipo === 'gps' ? null : v.hasta; campo('desde'); campo('hasta');
    const gps = ['desde', 'hasta'].find(k => v[k].tipo === 'gps');
    calcular(); if (gps) { abrirPunto(gps); if (conGps) ubicar(); }
  }
  function abrirHoja() { el('viaje').hidden = false; el('viaje').scrollTop = 0; document.body.classList.add('con-viaje'); }
  function marca(p, k) { L.circleMarker([p.lat, p.lon], { radius: 9, weight: 4, color: '#16803c', className: k === 'desde' ? '' : 'a-pie', fillColor: '#fff', fillOpacity: 1 }).bindPopup(nodo('b', '', (k === 'desde' ? 'Origen: ' : 'Destino: ') + p.nombre)).addTo(capa); }
  const DIBUJO = {
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', cambio: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', vivo: '<circle cx="6" cy="18" r="1.5"/><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/>',
    pie: '<circle cx="13" cy="4" r="1.6"/><path d="M9 21l3-7-2-3 1-4 4 3 3 1M8 11l3-4M12 14l3 3 1 4"/>'
  };
  function icono(k) { const i = nodo('i', 'icono'); i.setAttribute('aria-hidden', 'true'); i.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${DIBUJO[k]}</svg>`; return i; }
  /** Aviso rojo con reloj. fuerte: lo principal; resto: qué hacer. */
  function alerta(fuerte, resto = '') { const d = nodo('div', 'alerta-bus'), t = nodo('span'); t.append(nodo('b', '', fuerte), resto && ' ' + resto); d.append(icono('reloj'), t); return d; }
  const esTM = b => Colores.servicio(rutaDe(b))[1] === 'tm', deCalle = b => [3, 4, 5].includes(rutaDe(b)[3]);
  /** "Solo TransMilenio · 1 transbordo" */
  function clase(o) {
    const c = o.buses.filter(deCalle).length, t = o.buses.length - 1, p = nodo('div', 'clase');
    p.append(nodo('b', '', !c ? 'Solo TransMilenio' : c === o.buses.length ? 'Solo SITP' : 'TransMilenio y SITP'), ` · ${t ? t === 1 ? '1 transbordo' : `${t} transbordos` : 'Directo'}`); return p;
  }
  /** Barra con un pedazo por tramo, según sus minutos. */
  function barra(o) {
    const d = nodo('div', 'barra'); d.setAttribute('aria-hidden', 'true');
    const pie = u => { if (u >= 6) { const p = nodo('span', 'pie'); p.style.flexGrow = u; d.append(p); } };
    pie(o.aPie[0]);
    o.buses.forEach((b, k) => {
      if (k) { const c = nodo('span', 'cruce'); c.append(icono('cambio')); d.append(c); }
      const r = rutaDe(b), c = Colores.de(r, letreroDe(b)), x = nodo('span', esTM(b) ? 'tm' : 'calle'); x.append(nodo('b', '', String(Math.max(1, Math.round((b.llega - b.sale) / 6)))));
      x.style.setProperty('--c', c); x.style.color = Colores.tinta(c); x.style.flexGrow = b.llega - b.sale; d.append(x);
    });
    pie(o.aPie[o.buses.length]); return d;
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
  function resumen(o) { // [B46] cambias en Calle 100 [B10]
    const d = nodo('div', 'placas');
    o.buses.forEach((x, k) => { if (k) { const c = nodo('span', 'cambias', 'cambias en '); c.append(nodo('b', '', sitio(o.buses[k - 1].baja).lugar)); d.append(c); } d.append(placa(x)); });
    return d;
  }
  const vagonDe = i => vagones.deEstacion(base.paradas[i][4], []).find(v => v.lados.some(l => l.parada === i));
  /** ", hacia el norte" para ir de un vagón a otro de la misma estación. */
  function haciaVagon(a, b) { const v = vagones.deEstacion(base.paradas[a][4], []), k = i => v.findIndex(u => u.lados.some(l => l.parada === i)), p = v[k(b) < k(a) ? 0 : v.length - 1]; return p && p.extremo ? `, hacia el ${p.extremo}` : ''; }
  /** Cómo se hace el cambio entre dos buses. u: tiempo a pie. */
  function comoCambiar(baja, sube, u) {
    const a = sitio(baja), b = sitio(sube), pie = u >= 3 ? `, ${minutos(u)} a pie` : '';
    if (baja === sube) return base.paradas[baja][4] >= 0 ? 'Espera ahí mismo. No salgas de la estación.' : 'Espera en el mismo paradero.';
    if (mismaEstacion(baja, sube)) {
      const como = a.vagon && a.vagon === b.vagon ? 'Espera en el mismo vagón' : a.vagon && b.vagon ? `Pasa del ${a.donde} al ${b.donde}${haciaVagon(baja, sube)}${pie}` : b.donde ? `Ve a ${b.donde}${pie}` : `Cambia de bus en la misma estación${pie}`;
      return `${como}. No salgas de la estación.`;
    }
    return `${base.paradas[baja][4] >= 0 ? 'Sal de la estación y ve' : 'Ve'} a ${b.completo}${pie}.`;
  }

  const claveDe = o => o.buses.map(b => `${plan.P[b.p][0]}:${b.sube}`).join();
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

  /** Bus de la última hora de la ruta que ningún dato en vivo confirma, saliendo ahora. */
  const dudoso = x => !cuando && x && x.ultimo - x.b.sale <= 360 && x.b.falta === undefined && !(alDia() && familia(rutaDe(x.b)[0]).some(id => deRuta(id).length));
  const PRONTO = 180; // 30 minutos
  const diaDe = () => (cuando ? cuando.fecha : bogota()).slice(0, 10), sinDoble = s => s.replace(/m\.\./g, 'm.');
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

  const FILTROS = [['todos', 'Combinado'], ['tm', 'Solo TransMilenio'], ['sitp', 'Solo SITP']];
  function ponerServicio(k) { servicio = k; guardar('servicio', k); calcular(); }
  function filtros() {
    const d = nodo('div', 'filtros'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Servicios');
    for (const [k, t] of FILTROS) { const b = nodo('button', '', t); b.setAttribute('aria-pressed', k === servicio); b.onclick = () => k !== servicio && ponerServicio(k); d.append(b); }
    return d;
  }
  const duraDe = o => resultado.conVivo && o.total !== undefined ? o.total : o.llega - o.sale;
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

  function opciones(refresco) {
    if (refresco !== true) { elegida = null; capa.clearLayers(); for (const k of ['desde', 'hasta']) marca(puntos[k], k); }
    actualizar();
    const r = resultado, h = el('viaje'), nodos = [], arriba = h.scrollTop;
    if (r.opciones.length) {
      const espera = Math.min(...r.opciones.map(o => o.sale)) / 6 - r.t0 / 6;
      if (espera > 45 && !(cuando && cuando.llegar)) nodos.push(nodo('p', 'aviso', `No hay buses a esa hora. Esto es lo primero que sale.`));
    }
    const cab = nodo('div', 'cabviaje'); cab.append(prefiere, Favoritos.estrella('viaje', { nombre: `${corto(puntos.desde)} a ${corto(puntos.hasta)}`, desde: puntos.desde, hasta: puntos.hasta })); nodos.unshift(filtros(), cab);
    const m = r.mejora; if (m) { const b = nodo('button', 'mejora', `Más rápido ${m.con}: `); b.append(nodo('b', '', minutos(m.dura))); b.onclick = () => ponerServicio('todos'); nodos.push(b); }
    if (r.pie) nodos.push(nodo('p', 'aviso', `A pie son unos ${minutos(r.pie)} (${(r.metrosPie / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km).`));
    if (!r.opciones.length && servicio !== 'todos') { const b = nodo('button', 'fila', 'Buscar con todos los servicios'); b.onclick = () => { ponerServicio('todos'); }; nodos.push(nodo('p', 'aviso ojo', `No encontré un viaje solo en ${servicio === 'tm' ? 'TransMilenio' : 'SITP'} a esa hora.`), b); }
    else if (!r.opciones.length && !r.pie) nodos.push(nodo('p', 'aviso', 'No encontré cómo llegar en bus entre esos puntos a esa hora. Prueba otra hora o un punto más cercano a una parada.'));
    for (const o of r.opciones) {
      const b = nodo('button', 'opcion'), a = nodo('div', 'arriba'), dura = nodo('span', 'dura', minutos(duraDe(o)));
      a.append(dura, nodo('span', '', `Llegas ${reloj(o.llega)}`));
      b.append(a, clase(o), barra(o), resumen(o), ...[llegadaDe(o.buses[0])].filter(Boolean), nodo('small', '', `${r.conVivo ? o.sale - Mapa.ahoraT().t < 9 ? 'Sal ya' : `Sal en ${minutos(o.sale - Mapa.ahoraT().t)}` : `Sales ${reloj(o.sale)}`} · ${o.pieTotal < 6 ? 'casi sin caminar' : `caminas ${minutos(o.pieTotal)}`}`));
      const con = o.buses.filter(x => Avisos.deRuta(rutaDe(x)[0]).length).map(letreroDe);
      if (con.length) b.append(nodo('small', 'ojo', `Hay avisos en ${con.join(' y ')}. Toca para verlos`));
      const fin = alertaViaje(o, plan.limites(o, diaDe())); if (fin) b.append(fin);
      b.onclick = () => detalleViaje(o); nodos.push(b);
    }
    h.replaceChildren(...nodos); if (refresco === true) { h.scrollTop = arriba; return; } abrirHoja();
    mapa.fitBounds([[puntos.desde.lat, puntos.desde.lon], [puntos.hasta.lat, puntos.hasta.lon]], margen()); pintar();
  }
  const margen = () => ({ paddingTopLeft: [30, document.querySelector('header').offsetHeight + 30], paddingBottomRight: [30, el('viaje').offsetHeight + 80], maxZoom: 16 });

  /** Botón "Avísame al llegar", solo para un viaje que ya casi empieza. */
  function acompanar(o) {
    const dia = diaDe(), cero = Date.parse(dia + 'T00:00:00-05:00'), ahora = Date.now();
    if (!Acompanar.puede() || cero + o.sale * 1e4 - ahora > 90 * 60000 || cero + o.llega * 1e4 < ahora) return [];
    return [Acompanar.nodo(claveDe(o) + '|' + corto(puntos.hasta), () => armarSeguimiento(o, { plan, base, decodificar, cero, fecha: dia, lugar: sitio, letrero: letreroDe, destino: corto(puntos.hasta) }))];
  }
  function detalleViaje(o) {
    elegida = o; capa.clearLayers();
    const h = el('viaje'), cab = nodo('div', 'cabviaje'), volver = nodo('button', '', 'Ver opciones'), linea_ = nodo('div', 'linea-viaje'), lim = plan.limites(o, diaDe()), fin = alertaViaje(o, lim);
    cab.append(nodo('span', 'dura', minutos(duraDe(o))), volver); volver.onclick = () => { mostradas = null; opciones(); };
    const todo = [], S = i => [base.paradas[i][1], base.paradas[i][2]];
    const renglon = (texto, hora) => { const d = nodo('div', 'renglon'), t = nodo('span'); t.append(...[].concat(texto)); d.append(t, nodo('time', '', hora)); return d; };
    const frase = (antes, fuerte, despues = '') => { const d = nodo('div'); d.append(antes, nodo('b', '', fuerte), despues); return d; };
    const punto = (c, ...x) => { const d = nodo('div', `punto ${c}`); d.append(...x); linea_.append(d); return d; };
    const camina = u => { const d = nodo('div', 'camina'); d.append(icono('pie'), `Camina ${minutos(u)}`); return d; };
    const aPie = (a, b) => L.polyline([a, b], { className: 'a-pie', weight: 4, dashArray: '2 8' }).addTo(capa);
    const origen = [puntos.desde.lat, puntos.desde.lon], destino = [puntos.hasta.lat, puntos.hasta.lon]; todo.push(origen, destino);
    if (o.aPie[0] >= 3) { punto('pie', renglon(nodo('b', '', /^Mi ubicación/.test(puntos.desde.nombre) ? 'Sal ' + (o.sale - Mapa.ahoraT().t < 9 && !cuando ? 'ya' : 'de donde estás') : `Sal de ${corto(puntos.desde)}`), reloj(o.sale)), camina(o.aPie[0])); aPie(origen, S(o.buses[0].sube)); }
    o.buses.forEach((b, k) => {
      const r = rutaDe(b), P = plan.P[b.p], d = P.donde || (P.donde = plan.crecientes(P[2])), color = Colores.de(r, letreroDe(b)), linea = [S(b.sube), ...decodificar(r[4]).slice(d[b.i] + 1, d[b.j] + 1), S(b.baja)];
      L.polyline(linea, { color, weight: 6, opacity: .85 }).addTo(capa); todo.push(...linea);
      for (let i = b.i; i <= b.j; i++) { const s = P[1][i], fin = i === b.i || i === b.j; L.circleMarker(S(s), { radius: fin ? 7 : 3, color, weight: fin ? 3 : 1, fillColor: '#fff', fillOpacity: 1 }).bindPopup(() => Mapa.globo(s)).addTo(capa); }
      const N = o.buses.length, orden = N === 1 ? 'Toma' : k === 0 ? 'Primero toma' : k === N - 1 && N > 2 ? 'Por último toma' : k === 1 ? 'Luego toma' : 'Después toma';
      const n = b.j - b.i, medio = P[1].slice(b.i + 1, b.j).map(i => sitio(i).lugar), sube = sitio(b.sube), x = lim[k], mas = nodo('details'), lista = nodo('ul');
      const que = nodo('small', '', { 2: 'Alimentador', 7: 'TransMiCable' }[r[3]] || (deCalle(b) ? 'SITP, en paradero de la calle' : 'TransMilenio, por la troncal'));
      if (x && x.es) que.append(nodo('b', 'fin', x.vuelve === null || x.vuelve >= 8640 ? ' · último del día' : ' · último por ahora'));
      lista.append(...medio.map(t => nodo('li', '', t))); mas.append(nodo('summary', '', `${n === 1 ? '1 parada' : `${n} paradas`}, ${minutos(b.llega - b.sale)}${medio.length ? '. Ver cuáles' : ''}`), ...(b.cada ? [nodo('small', '', `Pasa cada ${b.cada} min aprox.`)] : []), lista);
      const vg = sube.vagon && !(k && mismaEstacion(o.buses[k - 1].baja, b.sube)) && vagonDe(b.sube), guia = vg && vg.guia ? [nodo('div', 'guia', vg.guia[0].toUpperCase() + vg.guia.slice(1))] : [];
      const p = punto(`enbus ${esTM(b) ? 'tm' : 'calle'}`, renglon([`${orden} `, placa(b)], reloj(b.sale)), que, ...[llegadaDe(b)].filter(Boolean), frase('Hacia ', destinoDe(b)), frase('Súbete en ', sube.lugar, sube.donde ? `, ${sube.donde}` : ''), ...guia, mas, renglon(nodo('b', '', `Bájate en ${sitio(b.baja).lugar}`), reloj(b.llega)));
      p.style.setProperty('--c', color);
      const sig = o.buses[k + 1];
      if (sig) {
        const u = o.aPie[k + 1], c = nodo('div', 'transbordo'), t = nodo('div'), y = lim[k + 1];
        t.append(nodo('b', '', `Transbordo en ${sitio(b.baja).lugar}`), nodo('div', '', comoCambiar(b.baja, sig.sube, u)), nodo('small', '', `Tienes ${minutos(sig.sale - b.llega)} entre un bus y otro${y && y.es ? '. Después no pasa otro' : ''}.`));
        c.append(icono('cambio'), t); linea_.append(c); if (u >= 3) aPie(S(b.baja), S(sig.sube)); todo.push(S(sig.sube));
      }
    });
    const ult = o.buses[o.buses.length - 1], u = o.aPie[o.buses.length];
    if (u >= 3) { punto('pie', camina(u)); aPie(S(ult.baja), destino); }
    const pagos = 1 + o.buses.filter((b, k) => k && !mismaEstacion(o.buses[k - 1].baja, b.sube)).length;
    punto('meta', renglon(nodo('b', '', `Llegas a ${corto(puntos.hasta)}`), reloj(o.llega)), nodo('small', '', Mas.pasaje(o.buses.length, pagos, ult.sale - o.buses[0].sale)));
    const nodos = [cab, clase(o), barra(o), ...(fin ? [fin] : []), ...acompanar(o), ...Avisos.nodos([...new Set(o.buses.flatMap(b => [...Avisos.deRuta(rutaDe(b)[0]), ...Avisos.deParadas([b.sube, b.baja].flatMap(idsDe))]))]), linea_];
    for (const k of ['desde', 'hasta']) marca(puntos[k], k);
    h.replaceChildren(...nodos); abrirHoja(); mapa.fitBounds(todo, margen()); pintar();
  }

  // Fecha y hora del viaje
  let eleccion = null;
  const DIAS = ['Horario de lunes a viernes', 'Horario de sábado', 'Horario de domingo y festivo'];
  const sumar = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const nombreDia = (f, largo) => { const n = Math.round((Date.parse(f) - Date.parse(bogota().slice(0, 10))) / 864e5), x = new Date(f + 'T00:00:00Z').toLocaleDateString('es-CO', { timeZone: 'UTC', weekday: largo ? 'long' : 'short', day: 'numeric', month: 'short' }); return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : x[0].toUpperCase() + x.slice(1); };
  function servicioDe(f) { const t = plan.tipoDia(f); return DIAS[t] + (plan.esFestivo(f) ? ', porque es festivo' : ''); }
  function textoCuando() {
    const f = cuando ? cuando.fecha : bogota();
    el('cuandoTexto').textContent = cuando ? `${nombreDia(f.slice(0, 10), true)}, ${cuando.llegar ? 'llegar antes de las' : 'salir a las'} ${reloj((+f.slice(11, 13) * 60 + +f.slice(14, 16)) * 6)}` : 'Hoy, salir ahora';
    el('cuandoDia').textContent = servicioDe(f.slice(0, 10));
  }
  function pintarHora() {
    const hoy = bogota().slice(0, 10), { dia, llegar } = eleccion;
    const x = el('dias').scrollLeft;
    el('dias').replaceChildren(...[0, 1, 2, 3, 4, 5, 6, 7].map(n => { const f = sumar(hoy, n), b = nodo('button', '', nombreDia(f) + (plan.esFestivo(f) ? ' (festivo)' : '')); b.setAttribute('aria-pressed', f === dia); b.onclick = () => { eleccion.dia = f; el('fechaViaje').value = f; pintarHora(); }; return b; }));
    el('dias').scrollLeft = x;
    el('tipoDia').textContent = dia ? `${nombreDia(dia, true)}: ${servicioDe(dia).toLowerCase()}.${dia > sumar(hoy, 30) ? ' Falta más de un mes y las rutas pueden cambiar.' : ''}` : 'Elige una fecha de hoy en adelante.';
    for (const b of document.querySelectorAll('#sentidoHora button')) b.setAttribute('aria-pressed', !!b.dataset.llegar === llegar);
    el('usarHora').disabled = !dia;
  }
  function abrirHora() {
    const f = cuando ? cuando.fecha : bogota(); eleccion = { dia: f.slice(0, 10), llegar: !!cuando && cuando.llegar };
    el('fechaViaje').min = bogota().slice(0, 10); el('fechaViaje').value = eleccion.dia; el('horaViaje').value = f.slice(11, 16);
    pintarHora(); el('hora').hidden = false; el('hora').scrollTop = 0;
    const puesto = el('dias').querySelector('[aria-pressed=true]'); el('dias').scrollLeft = puesto ? puesto.offsetLeft - 60 : 0;
  }
  function ponerHora(c) { cuando = c; el('hora').hidden = true; textoCuando(); calcular(); }

  return {
    poner, reloj, minutos, bogota, codigo,
    buscar(fn) { alElegir = fn; abrirPunto('ficha'); },
    iniciar(plan_, accesos) {
      plan = plan_; vagones = crearVagones(base, accesos); capa = L.layerGroup(); prepararLugares();
      for (const k of ['desde', 'hasta']) el(k).onclick = () => abrirPunto(k);
      el('invertir').onclick = () => { [puntos.desde, puntos.hasta] = [puntos.hasta, puntos.desde]; campo('desde'); campo('hasta'); calcular(); };
      el('buscarPunto').oninput = listarLugares; el('cerrarPunto').onclick = () => { el('punto').hidden = true; };
      el('miUbicacion').onclick = ubicar;
      el('enMapa').onclick = () => { el('punto').hidden = true; if (mapa.getZoom() < 15) mapa.setZoom(15); apuntar(true); };
      el('cancelarPunto').onclick = () => apuntar(false);
      el('usarPunto').onclick = () => { const c = mapa.getCenter(); apuntar(false); const m = lugares.reduce((a, l) => { const d = Math.hypot(l.lat - c.lat, l.lon - c.lng); return d < a.d ? { d, l } : a; }, { d: 9 }); poner(eligiendo, { nombre: `Punto cerca de ${m.l.nombre}`, lat: c.lat, lon: c.lng, tipo: 'Punto en el mapa' }); };
      prefiere = el('prefiere'); prefiere.value = leer('prefiere', 'rapido'); servicio = leer('servicio', 'todos'); prefiere.onchange = () => { guardar('prefiere', prefiere.value); calcular(); };
      textoCuando(); setInterval(() => { if (!cuando) textoCuando(); }, 60000);
      el('cuando').onclick = abrirHora;
      el('fechaViaje').onchange = () => { const f = el('fechaViaje').value; eleccion.dia = f >= bogota().slice(0, 10) ? f : ''; pintarHora(); };
      for (const b of document.querySelectorAll('#sentidoHora button')) b.onclick = () => { eleccion.llegar = !!b.dataset.llegar; pintarHora(); };
      el('cerrarHora').onclick = () => { el('hora').hidden = true; }; el('ahoraMismo').onclick = () => ponerHora(null);
      el('usarHora').onclick = () => el('horaViaje').value && ponerHora({ fecha: `${eleccion.dia}T${el('horaViaje').value.slice(0, 5)}`, llegar: eleccion.llegar });
    },
    conUbicacion(si) { conGps = si; },
    /** Llegó una lectura nueva de los buses. */
    lectura() { if (modo === 'viaje' && resultado && !elegida && !cuando && !el('viaje').hidden) opciones(true); },
    alerta, sitio, vagonesDe: e => vagones.deEstacion(e, plan.P), cerrarPaneles() { for (const id of ['guardar', 'punto', 'hora']) if (!el(id).hidden) { el(id).hidden = true; return true; } return false; },
    rutas: () => new Set(elegida ? elegida.buses.map(b => rutaDe(b)[0]) : []),
    inicio,
    mostrar() { capa.addTo(mapa); if (resultado) { document.body.classList.add('con-viaje'); el('viaje').hidden = false; } else inicio(); },
    ocultar() { capa.remove(); document.body.classList.remove('con-viaje'); },
    atras() {
      if (!el('mira').hidden) { apuntar(false); return true; }
      for (const id of ['punto', 'hora']) if (!el(id).hidden) { el(id).hidden = true; return true; }
      if (elegida && el('datos').hidden) { opciones(); return true; }
      return false;
    }
  };
})();
