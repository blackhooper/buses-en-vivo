// Pantalla para planear un viaje: elegir origen, destino, hora y preferencia, y ver las opciones en el mapa.
const Viaje = (() => {
  const el = id => document.getElementById(id);
  let alElegir = null, plan, puntos = { desde: null, hasta: null }, cuando = null, eligiendo = 'desde', prefiere, servicio, resultado = null, elegida = null, conGps = false, capa, turno = 0, mostradas = null;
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
      resultado = plan.planear(puntos.desde, puntos.hasta, f.slice(0, 10), min, { llegar: !!cuando && cuando.llegar, prefiere: prefiere.value, servicio: servicio.value, candidatas: cuando ? 0 : 10 });
      resultado.pedido = min; resultado.todas = resultado.opciones; mostradas = null; opciones();
    }, 40);
  }
  const idsDe = i => { const s = base.paradas[i]; return s[4] >= 0 ? [s[5], base.estaciones[s[4]][3]] : [s[5]]; };
  const corto = p => p.nombre.split(' - ')[0].replace(/^Punto cerca de /, '');
  // Lo que se ve antes de planear: los favoritos.
  function inicio() {
    if (modo !== 'viaje' || resultado) return;
    const n = [], grupo = (t, v, abrir) => { if (v.length) n.push(nodo('p', 'grupo', t)); return v.map(abrir); };
    const fila = (tipo, x, txt, sub, al) => { const d = nodo('div', 'dosc'), b = nodo('button', 'fila', txt); if (sub) b.append(nodo('small', '', sub)); b.onclick = al; d.append(b, Favoritos.estrella(tipo, x, inicio)); n.push(d); };
    grupo('Tus viajes', Favoritos.lista('viaje'), v => fila('viaje', v, v.nombre, `${corto(v.desde)} a ${corto(v.hasta)}`, () => cargar(v)));
    grupo('Tus lugares y paradas', Favoritos.lista('lugar'), l => fila('lugar', l, l.nombre, l.tipo, () => l.estacion >= 0 || l.parada >= 0 ? Mapa.abrir(l) : poner('hasta', l)));
    const rs = [...favs].map(id => porId[id]).filter(Boolean);
    if (rs.length) { n.push(nodo('p', 'grupo', 'Tus rutas')); const d = nodo('div', 'placas'); for (const r of rs) { const b = nodo('button', 'placa', letrero(r)); b.style.cssText = 'border:0;min-height:40px'; Colores.pintar(b, r); b.setAttribute('aria-label', `Ruta ${letrero(r)} ${nombre(r)}`); b.onclick = () => { ruta = r; cambiarModo('rutas'); }; d.append(b); } n.push(d); }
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
  function placa(b) { const l = letreroDe(b); return Colores.pintar(nodo('span', 'placa', l), rutaDe(b), l); }

  // "Calle 100 C - 2 ó 5" es estación, vagón y puertas; "PORTAL SUR T6" es portal y plataforma.
  function sitio(i) {
    const p = base.paradas[i], n = nombreParada(i), v = p[4] >= 0 && n.match(/^(.*?)\s+([A-H])\s*-\s*(\d[\dó ]*)/), t = p[4] >= 0 && n.match(/^(.*?)\s+(T-?\d+\w?)$/), cod = codigo(p);
    const s = v ? { lugar: v[1], vagon: v[2], donde: `vagón ${v[2]}, puerta ${v[3].trim().replace('ó', 'o')}` } : t ? { lugar: t[1], vagon: t[2], donde: t[2] } : { lugar: n, donde: cod && `parada ${cod}` };
    if (p[4] >= 0 && s.lugar === s.lugar.toUpperCase()) s.lugar = limpiarDestino(s.lugar) === s.lugar ? base.estaciones[p[4]][0].split(' - ')[0] : limpiarDestino(s.lugar);
    s.completo = s.donde ? `${s.lugar} (${s.donde})` : s.lugar; return s;
  }
  const mismaEstacion = (a, b) => a === b && base.paradas[a][4] >= 0 || base.paradas[a][4] >= 0 && base.paradas[a][4] === base.paradas[b][4];
  const etiqueta = o => { const t = o.buses.length - 1; return nodo('span', t ? 'etiqueta' : 'etiqueta directo', t ? t === 1 ? '1 transbordo' : `${t} transbordos` : 'Directo'); };
  function resumen(o) { // [B46] cambias en Calle 100 [B10]
    const d = nodo('div', 'placas');
    o.buses.forEach((x, k) => { if (k) d.append(nodo('span', 'cambias', `cambias en ${sitio(o.buses[k - 1].baja).lugar}`)); d.append(placa(x)); });
    return d;
  }
  /** Cómo se hace el cambio entre dos buses. u: tiempo a pie. */
  function comoCambiar(baja, sube, u) {
    const a = sitio(baja), b = sitio(sube), pie = u >= 3 ? `, ${minutos(u)} a pie` : '';
    if (baja === sube) return base.paradas[baja][4] >= 0 ? 'Espera ahí mismo, en la misma puerta.' : 'Espera en la misma parada.';
    if (mismaEstacion(baja, sube)) return a.vagon && a.vagon === b.vagon ? `Espera en el mismo vagón. ${b.donde[0].toUpperCase() + b.donde.slice(1)}.` : a.vagon && b.vagon ? /^T/.test(a.vagon + b.vagon) ? `Ve de ${a.vagon} a ${b.vagon}${pie}.` : `Pasa del vagón ${a.vagon} al vagón ${b.vagon}${pie}.` : `Ve a ${b.completo}${pie}.`;
    return `${base.paradas[baja][4] >= 0 ? 'Sal y camina' : 'Camina'} a ${b.completo}${pie}.`;
  }

  const claveDe = o => o.buses.map(b => `${plan.P[b.p][0]}:${b.sube}`).join();
  /** Las cinco mejores. Saliendo ahora, con lo que falta de verdad para cada bus. */
  function actualizar() {
    const r = resultado; if (cuando) return;
    const v = Mapa.conEspera(r.todas, prefiere.value, puntos.desde.estacion >= 0);
    if (!v || !v.length) { r.conVivo = false; r.opciones = r.todas.slice(0, 5); mostradas = null; return; }
    let cinco = v.slice(0, 5);
    // Mientras miras la lista, el orden solo cambia si otra opción pasa a ganar por más de 2 minutos.
    if (mostradas) { const viejas = mostradas.map(k => v.find(o => claveDe(o) === k)); if (viejas.every(Boolean) && v[0].costo > viejas[0].costo - 12) cinco = viejas; }
    r.conVivo = true; r.opciones = cinco; mostradas = cinco.map(claveDe);
  }
  /** "llega en 3 a 5 min · en vivo" o "pasa a las 8:20 · programado" */
  function llegadaDe(b) {
    const d = nodo('small', 'llega-bus'); if (b.falta === undefined) { d.textContent = `${letreroDe(b)} pasa a las ${reloj(b.sale)} · programado`; return d; }
    const [x, y] = Mapa.rango(b.falta); d.classList.add('vivo'); d.textContent = `${letreroDe(b)} ${y <= 2 ? 'está llegando' : `llega en ${x} a ${y} min`} · en vivo`; return d;
  }

  const PRONTO = 270; // 45 minutos
  const horaVuelve = c => c.vuelve === null ? '' : ` Vuelve a pasar a las ${reloj(c.vuelve)}${c.vuelve >= 8640 ? ' del día siguiente' : ''}.`;
  /** Qué buses del viaje están por dejar de pasar: [{b, c, riesgo, sobra}] */
  function cortes(o) {
    const fecha = (cuando ? cuando.fecha : bogota()).slice(0, 10);
    return o.buses.map((b, k) => {
      const c = plan.corte(plan.pases(plan.P[b.p][0], b.sube, b.baja, fecha), b.sale), sobra = k ? b.sale - o.buses[k - 1].llega - o.aPie[k] : Infinity;
      return c && (c.es || c.ultimo - b.sale <= PRONTO) ? { b, c, sobra, riesgo: c.es && sobra < 60 } : null;
    }).filter(Boolean);
  }
  const textoCorte = ({ b, c }) => (c.es ? `Este es el último ${letreroDe(b)}.${horaVuelve(c)}` : `El último ${letreroDe(b)} pasa por ahí a las ${reloj(c.ultimo)}.`).replace(/m\.\./g, 'm.');

  function opciones(refresco) {
    if (refresco !== true) { elegida = null; capa.clearLayers(); for (const k of ['desde', 'hasta']) marca(puntos[k], k); }
    actualizar();
    const r = resultado, h = el('viaje'), nodos = [], arriba = h.scrollTop;
    if (r.opciones.length) {
      const espera = Math.min(...r.opciones.map(o => o.sale)) / 6 - r.t0 / 6;
      if (espera > 45 && !(cuando && cuando.llegar)) nodos.push(nodo('p', 'aviso', `No hay buses a esa hora. Esto es lo primero que sale.`));
    }
    const cab = nodo('div', 'cabviaje'); cab.append(prefiere, servicio, Favoritos.estrella('viaje', { nombre: `${corto(puntos.desde)} a ${corto(puntos.hasta)}`, desde: puntos.desde, hasta: puntos.hasta })); nodos.unshift(cab);
    if (r.pie) nodos.push(nodo('p', 'aviso', `A pie son unos ${minutos(r.pie)} (${(r.metrosPie / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km).`));
    if (servicio.value !== 'todos') nodos.push(nodo('p', 'aviso', servicio.value === 'tm' ? 'Incluye alimentadores y TransMiCable' : 'Buses de la calle, sin alimentadores'));
    if (!r.opciones.length && servicio.value !== 'todos') { const b = nodo('button', 'fila', 'Buscar con todos los servicios'); b.onclick = () => { servicio.value = 'todos'; calcular(); }; nodos.push(nodo('p', 'aviso ojo', `No encontré un viaje solo en ${servicio.value === 'tm' ? 'TransMilenio' : 'SITP'} a esa hora.`), b); }
    else if (!r.opciones.length && !r.pie) nodos.push(nodo('p', 'aviso', 'No encontré cómo llegar en bus entre esos puntos a esa hora. Prueba otra hora o un punto más cercano a una parada.'));
    for (const o of r.opciones) {
      const b = nodo('button', 'opcion'), a = nodo('div', 'arriba'), dura = nodo('span', '', minutos(r.conVivo ? o.total : o.llega - o.sale));
      dura.append(etiqueta(o)); a.append(dura, nodo('span', '', `Llegas ${reloj(o.llega)}`));
      b.append(a, resumen(o), ...(r.conVivo ? [llegadaDe(o.buses[0])] : []), nodo('small', '', `${r.conVivo ? o.sale - Mapa.ahoraT().t < 9 ? 'Sal ya' : `Sal en ${minutos(o.sale - Mapa.ahoraT().t)}` : `Sales ${reloj(o.sale)}`} · ${o.pieTotal < 6 ? 'casi sin caminar' : `caminas ${minutos(o.pieTotal)}`}`));
      const con = o.buses.filter(x => Avisos.deRuta(rutaDe(x)[0]).length).map(letreroDe);
      if (con.length) b.append(nodo('small', 'ojo', `Hay avisos en ${con.join(' y ')}. Toca para verlos`));
      const fin = cortes(o), malo = fin.find(x => x.riesgo) || fin.find(x => x.c.es) || fin[0];
      if (malo) b.append(nodo('small', 'ojo', malo.riesgo ? `Transbordo en riesgo: es el último ${letreroDe(malo.b)} y tienes ${minutos(malo.sobra)} para alcanzarlo` : textoCorte(malo)));
      b.onclick = () => detalleViaje(o); nodos.push(b);
    }
    const dia = (cuando ? cuando.fecha : bogota()).slice(0, 10);
    nodos.push(nodo('p', 'aviso', `${nombreDia(dia, true)}: ${servicioDe(dia).toLowerCase()}`));
    h.replaceChildren(...nodos); if (refresco === true) { h.scrollTop = arriba; return; } abrirHoja();
    mapa.fitBounds([[puntos.desde.lat, puntos.desde.lon], [puntos.hasta.lat, puntos.hasta.lon]], margen()); pintar();
  }
  const margen = () => ({ paddingTopLeft: [30, document.querySelector('header').offsetHeight + 30], paddingBottomRight: [30, el('viaje').offsetHeight + 80], maxZoom: 16 });

  function detalleViaje(o) {
    elegida = o; capa.clearLayers();
    const h = el('viaje'), cab = nodo('div', 'cabviaje'), volver = nodo('button', '', 'Ver opciones'), nodos = [cab];
    cab.append(nodo('span', '', `${minutos(o.llega - o.sale)}, llegas ${reloj(o.llega)}`), volver); volver.onclick = () => { mostradas = null; opciones(); };
    const arriba = resumen(o); arriba.prepend(etiqueta(o)); nodos.push(arriba);
    const todo = [], S = i => [base.paradas[i][1], base.paradas[i][2]];
    const tramo = (hora, ...x) => { const d = nodo('div', 'tramo'), t = nodo('div', 'txt'); t.append(...x); d.append(nodo('time', '', hora), t); nodos.push(d); };
    const caminar = (a, b, u, hora, texto) => { if (u >= 3) { tramo(hora, nodo('div', '', texto), nodo('small', '', `Camina unos ${minutos(u)}`)); L.polyline([a, b], { className: 'a-pie', weight: 4, dashArray: '2 8' }).addTo(capa); } todo.push(a, b); };
    caminar([puntos.desde.lat, puntos.desde.lon], S(o.buses[0].sube), o.aPie[0], reloj(o.sale), `Ve a ${sitio(o.buses[0].sube).lugar}`);
    const fin = cortes(o);
    o.buses.forEach((b, k) => {
      const r = rutaDe(b), P = plan.P[b.p], d = P.donde || (P.donde = plan.crecientes(P[2])), color = Colores.de(r, letreroDe(b)), linea = [S(b.sube), ...decodificar(r[4]).slice(d[b.i] + 1, d[b.j] + 1), S(b.baja)];
      L.polyline(linea, { color, weight: 6, opacity: .85 }).addTo(capa); todo.push(...linea);
      for (let i = b.i; i <= b.j; i++) { const s = P[1][i], fin = i === b.i || i === b.j; L.circleMarker(S(s), { radius: fin ? 7 : 3, color, weight: fin ? 3 : 1, fillColor: '#fff', fillOpacity: 1 }).bindPopup(() => Mapa.globo(s)).addTo(capa); }
      const N = o.buses.length, orden = N === 1 ? 'Toma' : k === 0 ? 'Primero toma' : k === N - 1 && N > 2 ? 'Por último toma' : k === 1 ? 'Luego toma' : 'Después toma';
      const titulo = nodo('div', 'placas paso-bus'), n = b.j - b.i; titulo.append(nodo('span', '', `${orden} ${/^\d/.test(letreroDe(b)) ? 'la ruta' : 'el'}`), placa(b), nodo('b', '', `hacia ${destinoDe(b)}`));
      const vivos = deRuta(r[0]).length, mas = nodo('details'), medio = P[1].slice(b.i + 1, b.j).map(i => sitio(i).lugar);
      mas.append(nodo('summary', '', `${n === 1 ? '1 parada' : `${n} paradas`} · ${minutos(b.llega - b.sale)}`), nodo('small', '', [b.cada ? `Pasa cada ${b.cada} min aprox.` : '', feed ? `${vivos} ${vivos === 1 ? 'bus' : 'buses'} en vivo en la ruta.` : '', medio.length ? `Pasa por: ${medio.join(', ')}.` : 'No para antes.'].filter(Boolean).join(' ')));
      tramo(reloj(b.sale), titulo, ...(resultado.conVivo ? [llegadaDe(b)] : []), nodo('div', '', `Súbete en ${sitio(b.sube).completo}`), ...fin.filter(x => x.b === b).flatMap(x => [nodo('small', 'ojo', textoCorte(x)), ...(x.riesgo ? [nodo('small', 'ojo', `Transbordo en riesgo: tienes ${minutos(x.sobra)} para alcanzarlo y después no pasa otro.`)] : [])]), nodo('div', '', `Bájate en ${sitio(b.baja).lugar}, ${reloj(b.llega)}`), mas);
      const sig = o.buses[k + 1];
      if (sig) {
        const c = nodo('div', 'cambio'), u = o.aPie[k + 1];
        c.append(nodo('b', '', `Transbordo: cambia de bus en ${sitio(b.baja).lugar}`), nodo('div', '', comoCambiar(b.baja, sig.sube, u))); nodos.push(c);
        if (u >= 3) L.polyline([S(b.baja), S(sig.sube)], { className: 'a-pie', weight: 4, dashArray: '2 8' }).addTo(capa);
        todo.push(S(sig.sube));
      }
    });
    const ult = o.buses[o.buses.length - 1];
    nodos.splice(2, 0, ...Avisos.nodos([...new Set(o.buses.flatMap(b => [...Avisos.deRuta(rutaDe(b)[0]), ...Avisos.deParadas([b.sube, b.baja].flatMap(idsDe))]))]));
    caminar(S(ult.baja), [puntos.hasta.lat, puntos.hasta.lon], o.aPie[o.aPie.length - 1], reloj(ult.llega), `Ve a ${puntos.hasta.nombre}`);
    const pagos = 1 + o.buses.filter((b, k) => k && !mismaEstacion(o.buses[k - 1].baja, b.sube)).length;
    nodos.push(nodo('p', 'aviso', Mas.pasaje(o.buses.length, pagos, ult.sale - o.buses[0].sale)));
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
    iniciar(plan_) {
      plan = plan_; capa = L.layerGroup(); prepararLugares();
      for (const k of ['desde', 'hasta']) el(k).onclick = () => abrirPunto(k);
      el('invertir').onclick = () => { [puntos.desde, puntos.hasta] = [puntos.hasta, puntos.desde]; campo('desde'); campo('hasta'); calcular(); };
      el('buscarPunto').oninput = listarLugares; el('cerrarPunto').onclick = () => { el('punto').hidden = true; };
      el('miUbicacion').onclick = ubicar;
      el('enMapa').onclick = () => { el('punto').hidden = true; if (mapa.getZoom() < 15) mapa.setZoom(15); apuntar(true); };
      el('cancelarPunto').onclick = () => apuntar(false);
      el('usarPunto').onclick = () => { const c = mapa.getCenter(); apuntar(false); const m = lugares.reduce((a, l) => { const d = Math.hypot(l.lat - c.lat, l.lon - c.lng); return d < a.d ? { d, l } : a; }, { d: 9 }); poner(eligiendo, { nombre: `Punto cerca de ${m.l.nombre}`, lat: c.lat, lon: c.lng, tipo: 'Punto en el mapa' }); };
      prefiere = el('prefiere'); prefiere.value = leer('prefiere', 'rapido'); servicio = el('servicio'); servicio.onchange = calcular; prefiere.onchange = () => { guardar('prefiere', prefiere.value); calcular(); };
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
    cerrarPaneles() { for (const id of ['guardar', 'punto', 'hora']) if (!el(id).hidden) { el(id).hidden = true; return true; } return false; },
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
