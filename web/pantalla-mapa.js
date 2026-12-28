// Mapa completo del sistema, ficha de cada parada o estación, y horario de cada ruta.
const Mapa = (() => {
  const el = id => document.getElementById(id);
  let porAbrir = [], plan, vivo, espera, futuras, capa, puntual, nombres, abierta = null, foco = null, letras = null, marcados, tiendas, clase = '', errorTiendas = '';
  const lienzo = L.canvas({ padding: .3, tolerance: 8 });
  const ahoraT = () => { const f = Viaje.bogota(); return { fecha: f.slice(0, 10), t: (+f.slice(11, 13) * 3600 + +f.slice(14, 16) * 60 + +f.slice(17, 19)) / 10 }; };
  const limpia = s => s.replace(/\.$/, '');

  function dibujar() { // lo fijo: troncales, cable y estaciones
    // Cada tramo de troncal lleva el color de la estación más cercana. Muchas rutas comparten calle: cada pedazo se dibuja una vez.
    // La Av. 68 cruza dos troncales, así que se reconoce por su eje y no por cercanía.
    const eje = futuras.abierta68, por68 = (a, o) => eje.some((p, i) => { if (!i) return false; const q = eje[i - 1], x = p[1] - q[1], y = p[0] - q[0], t = Math.max(0, Math.min(1, ((o - q[1]) * x + (a - q[0]) * y) / (x * x + y * y || 1))); return Math.hypot(q[1] + t * x - o, q[0] + t * y - a) < 45 / 111000; });
    const zonas = base.estaciones.map((e, i) => [e[1], e[2], Colores.zona(i)]).filter(e => e[2] !== 'P').map(e => [e[0], e[1], Colores.deZona(e[2])]), hechos = new Set(), porColor = {};
    for (const r of base.rutas) {
      if (r[3] === 7) L.polyline(decodificar(r[4]), { renderer: lienzo, interactive: false, color: Colores.de(r), weight: 4 }).addTo(capa);
      if (r[3] !== 1) continue;
      const p = decodificar(r[4]); let tramo = null, antes = '';
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], k = [a, b].map(x => x.map(v => v.toFixed(4)).join()).sort().join('|');
        if (hechos.has(k)) { tramo = null; continue; }
        hechos.add(k);
        const la = (a[0] + b[0]) / 2, lo = (a[1] + b[1]) / 2; let d = 9, c = '';
        if (por68(la, lo) && Math.abs(b[0] - a[0]) > .5 * Math.abs(b[1] - a[1])) { c = Colores.deZona('P'); d = 0; }
        for (const z of zonas) { const x = (z[0] - la) ** 2 + (z[1] - lo) ** 2; if (x < d) { d = x; c = z[2]; } }
        if (!tramo || c !== antes) { tramo = [a]; (porColor[c] = porColor[c] || []).push(tramo); antes = c; }
        tramo.push(b);
      }
    }
    for (const c in porColor) L.polyline(porColor[c], { renderer: lienzo, interactive: false, color: c, weight: 4 }).addTo(capa);
    base.estaciones.forEach((e, i) => {
      if (!plan.estacion(i).length) return;
      const m = L.circleMarker([e[1], e[2]], { renderer: lienzo, radius: 6, color: Colores.deZona(Colores.zona(i)), weight: 3, fillColor: '#fff', fillOpacity: 1 }).addTo(capa);
      m.on('click', () => abrir({ estacion: i }));
    });
    // Lo que está por abrir va punteado y apagado. No está en base.estaciones, así que el planeador no lo usa.
    for (const l of futuras.lineas) L.polyline(l.puntos, { renderer: lienzo, interactive: false, color: Colores.deZona(l.zona), weight: 3, opacity: .65, dashArray: '3 9' }).addTo(capa);
    porAbrir = futuras.estaciones.map(e => L.circleMarker([e.lat, e.lon], { renderer: lienzo, radius: 6, color: Colores.deZona(e.zona), weight: 2, dashArray: '3 3', fillColor: '#c9ced6', fillOpacity: 1 }).addTo(capa).on('click', () => fichaFutura(e)));
  }
  const PARADEROS = 16;
  /** Deja en la capa solo lo que se pide: quita lo que sobra y crea lo que falta, sin rehacer lo que ya estaba. piezas: clave → función que la crea. */
  function poner(capa, piezas) {
    const hay = capa.piezas || (capa.piezas = new Map());
    for (const [c, m] of hay) if (!piezas.has(c)) { capa.removeLayer(m); hay.delete(c); }
    for (const [c, crear] of piezas) if (!hay.has(c)) { const m = crear(); hay.set(c, m); capa.addLayer(m); }
  }
  let pendiente = 0;
  function alMover() { // lo que depende de qué tan cerca se mire
    clearTimeout(pendiente); if (modo !== 'mapa' || !plan) return;
    const z = mapa.getZoom(), b = mapa.getBounds().pad(.2), n = b.getNorth(), s = b.getSouth(), e = b.getEast(), o = b.getWest(), dentro = (lat, lon) => lat < n && lat > s && lon < e && lon > o, textos = new Map(), puntos = new Map();
    document.body.classList.toggle('mapa-lejos', z < 14); // de lejos las taquillas se amontonan: van como puntos
    if (z >= 14) base.estaciones.forEach((x, i) => { if (dentro(x[1], x[2]) && plan.estacion(i).length) textos.set(i, () => rotulo([x[1], x[2]], x[0].split(' - ')[0], 'nombre-estacion')); });
    if (z >= 14) for (const x of futuras.estaciones) if (dentro(x.lat, x.lon)) textos.set(x.nombre, () => rotulo([x.lat, x.lon], `${x.nombre} · por abrir`, 'nombre-estacion futura'));
    if (z >= 11 && z < 14 && !clase) for (const t of [...troncales().filter(t => t.es.length > 1), ...cable()]) textos.set('t' + t.corto, () => { const c = t.color || Colores.deZona(t.z), m = rotulo(t.centro, t.corto, 'nombre-troncal'); m.on('add', () => { const y = m.getTooltip().getElement(); y.style.background = Colores.fondo(c); y.style.color = Colores.tinta(c); }); return m; });
    if (z >= PARADEROS) base.paradas.forEach((x, i) => {
      if (x[4] >= 0 || !dentro(x[1], x[2]) || !plan.conServicio(i)) return;
      puntos.set(clase ? -i - 1 : i, () => L.circleMarker([x[1], x[2]], { renderer: lienzo, radius: clase ? 4 : 6, color: '#00608b', weight: 2, opacity: clase ? .6 : 1, fillColor: '#fff', fillOpacity: 1 }).on('click', () => abrir({ parada: i })));
    });
    poner(nombres, textos); poner(puntual, puntos);
    for (const m of porAbrir) m.bringToFront();
    pintarTiendas();
    pintar();
  }

  function rotulo(donde, texto, clase) { return L.marker(donde, { interactive: false, opacity: 0, icon: L.divIcon({ className: '', iconSize: [0, 0] }) }).bindTooltip(nodo('span', '', texto), { permanent: true, direction: 'right', offset: [8, 0], className: clase }); }
  /** Troncales con servicio: sus estaciones y la del medio, donde va el rótulo. */
  const CORTO = { B: 'Autonorte', E: 'NQS', G: 'NQS Sur', J: 'Eje Amb.', L: 'Cra. 10', P: 'Av. 68', Z: 'Av. C. de Cali' };
  function troncales() {
    return [...Colores.orden].map(z => {
      const es = base.estaciones.filter((e, i) => Colores.zona(i) === z && plan.estacion(i).length); if (!es.length) return null;
      const m = [1, 2].map(k => es.reduce((s, e) => s + e[k], 0) / es.length), c = es.reduce((a, e) => (e[1] - m[0]) ** 2 + (e[2] - m[1]) ** 2 < (a[1] - m[0]) ** 2 + (a[2] - m[1]) ** 2 ? e : a);
      return { z, es, centro: [c[1], c[2]], corto: CORTO[z] || Colores.nombre(z) };
    }).filter(Boolean);
  }
  function cable() { const r = base.rutas.find(r => r[3] === 7); if (!r) return []; const ps = r[5].map(i => base.paradas[i]), c = ps[ps.length >> 1]; return [{ color: Colores.de(r), centro: [c[1], c[2]], corto: 'Cable', puntos: ps.map(p => [p[1], p[2]]) }]; }
  const fechaDe = f => new Date(f + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  const enlace = (texto, url) => { const a = nodo('a', '', texto); a.href = url; return a; };
  function hojaNueva(...n) { cerrar(); abierta = { ruta: true }; el('ficha').scrollTop = 0; hoja(...n); }

  function fichaFutura(e) {
    const t = futuras.troncales[e.troncal], dato = nodo('p', 'aviso', `Avance de la obra y estado: ${t.fuente}, dato del ${fechaDe(t.corte)}. `); dato.append(enlace('Ver la fuente', t.enlace));
    const n = [cabecera(e.nombre), nodo('span', 'por-abrir', 'Todavía no abre'), nodo('p', '', e.prevista ? `Apertura prevista: ${e.prevista}. Puede cambiar.` : 'TransMilenio no ha dado fecha de apertura.')];
    if (e.avance) n.push(nodo('p', '', `La obra de este tramo va en ${e.avance}.`));
    n.push(nodo('small', 'aviso', `Troncal ${e.troncal}. ${t.abierto}`), dato);
    if (e.prevista) { const f = nodo('p', 'aviso', `Fecha de apertura: ${t.fuenteFecha}. `); f.append(enlace('Ver la fuente', t.enlaceFecha)); n.push(f); }
    n.push(nodo('small', 'aviso', `Ubicación aproximada: el cruce de la estación${e.cruce ? ` (${e.cruce})` : ''}, no la puerta exacta.`));
    hojaNueva(...n);
    foco = L.circleMarker([e.lat, e.lon], { radius: 13, color: colorPrincipal(), weight: 4, fill: false, interactive: false }).addTo(mapa);
  }
  function fichaTroncales() {
    const raya = (z, punteada) => { const s = nodo('span', `muestra${punteada ? ' punteada' : ''}`); s.style.borderColor = z[0] === '#' ? z : Colores.deZona(z); return s; };
    const fila = (z, titulo, detalle, punteada, puntos) => {
      const b = nodo('button', 'paso'), tx = nodo('span', 'txt', titulo); tx.append(nodo('small', '', detalle));
      b.append(raya(z, punteada), tx); b.onclick = () => { cerrar(); mapa.fitBounds(puntos, { paddingTopLeft: [30, 150], paddingBottomRight: [30, 90], animate: false }); }; return b;
    };
    const n = [cabecera('Troncales de TransMilenio'), nodo('p', 'grupo', 'En servicio (línea continua)')];
    for (const t of troncales()) n.push(fila(t.z, `${t.z} · ${Colores.nombre(t.z)}`, `${t.es.length} ${t.es.length === 1 ? 'estación' : 'estaciones'}${t.z === 'P' ? '. Abrió el 19 de diciembre de 2026 entre Las Américas y la calle 26' : ''}`, false, t.es.map(e => [e[1], e[2]])));
    for (const c of cable()) n.push(fila(c.color, 'TransMiCable', 'Portal Tunal a Ciudad Bolívar. Es cable aéreo, no troncal', false, c.puntos));
    n.push(nodo('p', 'grupo', 'Por abrir (gris y punteado)'));
    for (const k in futuras.troncales) { const es = futuras.estaciones.filter(e => e.troncal === k); n.push(fila(futuras.troncales[k].zona, k, `Faltan ${es.length} estaciones${es.some(e => e.prevista) ? '. Previstas durante 2027' : ', sin fecha anunciada'}`, true, es.map(e => [e.lat, e.lon]))); }
    n.push(nodo('small', 'aviso', `Estaciones por abrir revisadas el ${fechaDe(futuras.revisado)}. Toca una en el mapa para ver su fecha y la fuente.`));
    hojaNueva(...n);
  }

  // Recarga, baños y cicloparqueaderos: se quedan marcados en el mapa hasta que se quiten.
  const SERVICIOS = { recarga: ['Recarga', '$', 'Dónde recargar'], banos: ['Baños', 'WC', 'Baños públicos'], bicis: ['Bicis', 'P', 'Cicloparqueaderos'] };
  function marcar(k) {
    const antes = clase; clase = k; marcados.clearLayers(); pintarTiendas(); if (!!antes !== !!k) { alMover(); if (!k && !alDia()) consultar(); } for (const b of document.querySelectorAll('[data-capa]')) b.setAttribute('aria-pressed', b.dataset.capa === k);
    if (!k) return;
    for (const { p } of Mas.puntos(k).lista) if (!p.tienda) L.marker([p.lat, p.lon], { title: p.nombre, icon: L.divIcon({ className: `servicio-mapa ${k}`, html: nodo('span', '', SERVICIOS[k][1]), iconSize: [28, 28] }) }).on('click', () => abrir(p.lugar)).addTo(marcados);
  }
  const SUELTOS = 16; // desde este acercamiento cada tienda sale por separado
  function pintarTiendas() {
    tiendas.clearLayers(); if (clase !== 'recarga') return;
    const z = mapa.getZoom(), b = mapa.getBounds().pad(.05), n = b.getNorth(), s = b.getSouth(), e = b.getEast(), o = b.getWest(), aqui = Tiendas.puntos().filter(p => p.lat < n && p.lat > s && p.lon < e && p.lon > o);
    if (z < SUELTOS) { // de lejos, un círculo con cuántas hay en cada cuadro del mapa
      const cuadros = new Map(), lado = 76;
      for (const p of aqui) { const q = mapa.project([p.lat, p.lon], z), k = `${Math.floor(q.x / lado)},${Math.floor(q.y / lado)}`, c = cuadros.get(k) || { n: 0, lat: 0, lon: 0, p }; c.n++; c.lat += p.lat; c.lon += p.lon; cuadros.set(k, c); }
      for (const c of cuadros.values()) {
        if (c.n === 1) { punto(c.p); continue; }
        const lugar = [c.lat / c.n, c.lon / c.n], tam = c.n < 10 ? 28 : c.n < 100 ? 34 : 40;
        L.marker(lugar, { title: `${c.n} tiendas y cajeros`, icon: L.divIcon({ className: 'grupo-tiendas', html: nodo('span', '', c.n), iconSize: [tam, tam] }) }).on('click', () => { cerrar(); mapa.setView(lugar, Math.min(SUELTOS, z + 2)); }).addTo(tiendas);
      }
      return;
    }
    for (const p of aqui) punto(p);
    function punto(p) { L.circleMarker([p.lat, p.lon], { renderer: lienzo, radius: 7, color: '#fff', weight: 2, fillColor: p.cajero ? '#7a3e9d' : '#0a7a5c', fillOpacity: 1 }).on('click', () => fichaTienda(p)).addTo(tiendas); }
  }
  function fichaTienda(p) {
    const hoy = Viaje.bogota().slice(0, 10), i = plan.tipoDia(hoy), f = nodo('button', 'principal', 'Ir hasta aquí'), t = nodo('table', 'horario');
    f.onclick = () => { Viaje.ir({ nombre: p.nombre === 'Punto de recarga' ? p.direccion : p.nombre, lat: p.lat, lon: p.lon, tipo: 'Punto de recarga' }, true); };
    ['Lunes a viernes', 'Sábado', 'Domingo y festivo'].forEach((d, k) => { const tr = nodo('tr'); tr.append(nodo('th', '', d + (k === i ? ' (hoy)' : '')), nodo('td', '', Mas.horas(p.horas[k]))); t.append(tr); });
    hojaNueva(cabecera(p.nombre), nodo('small', 'aviso', `${p.cajero ? 'Cajero que recarga' : 'Tienda que recarga'} · ${p.direccion}`), f, t,
      nodo('small', 'aviso', 'Horario aproximado: depende de cada negocio.'));
    foco = L.circleMarker([p.lat, p.lon], { radius: 13, color: colorPrincipal(), weight: 4, fill: false, interactive: false }).addTo(mapa);
  }
  function servicios(k, desde, otra, cuantos = 5) {
    if (modo !== 'mapa') cambiarModo('mapa');
    if (k === 'recarga' && !otra) {
      const sigue = () => clase === 'recarga' && modo === 'mapa' && abierta && abierta.servicio;
      errorTiendas = ''; const habia = Tiendas.resumen();
      Tiendas.cargar().then(d => { if (habia && habia.leida === d.leida) return; pintarTiendas(); if (sigue()) servicios(k, desde, true); }, e => { errorTiendas = Tiendas.porque(e); if (sigue()) servicios(k, desde, true); });
    }
    marcar(k); const { lista, nota, enlace: a } = Mas.puntos(k), c = desde || { lat: mapa.getCenter().lat, lon: mapa.getCenter().lng };
    const s = lista.map(({ p, detalle }) => ({ p, detalle, m: mapa.distance([c.lat, c.lon], [p.lat, p.lon]) })).sort((a, b) => a.m - b.m), hay = s.length; s.length = Math.min(hay, cuantos);
    const mas = nodo('button', 'fila', 'Ver más'); mas.onclick = () => servicios(k, c, true, cuantos + 15);
    if (!desde) c.nombre = '';
    const filas = s.map(({ p, detalle, m }) => { const b = nodo('button', 'paso servicio'), tx = nodo('span', 'txt', p.nombre); tx.append(nodo('small', '', detalle())); b.append(tx, nodo('span', 'cuando', Mas.distancia(m))); b.onclick = () => p.tienda ? fichaTienda(p) : abrir(p.lugar); return b; });
    const leyenda = nodo('p', 'claves'); if (k === 'recarga') for (const [c, t] of [['taquilla', 'Estación'], ['tienda', 'Tienda'], ['cajero', 'Cajero']]) leyenda.append(nodo('i', c), nodo('span', '', t));
    const y = cuantos > 5 ? el('ficha').scrollTop : 0; hojaNueva(cabecera(SERVICIOS[k][2]), nodo('small', 'aviso', `Los más cercanos ${c.nombre ? `a ${c.nombre}` : 'al centro del mapa'}`), ...(k === 'recarga' ? [leyenda] : []), ...(k === 'recarga' && !Tiendas.resumen() ? [nodo('p', errorTiendas ? 'aviso ojo' : 'aviso', errorTiendas || 'Buscando tiendas…')] : []), ...filas, ...(hay > cuantos ? [mas] : []), ...(nota ? [nodo('p', 'aviso', nota)] : []), a);
    el('ficha').scrollTop = y; if (cuantos === 5) mapa.fitBounds([[c.lat, c.lon], ...s.map(x => [x.p.lat, x.p.lon])], { paddingTopLeft: [40, document.querySelector('header').offsetHeight + 20], paddingBottomRight: [40, el('ficha').offsetHeight + 30], maxZoom: 16, animate: false }); abierta = { ruta: true, servicio: true };
  }

  function hoja(...n) { const h = el('ficha'), y = h.scrollTop; n.forEach((e, i) => { if (!e.dataset.k) e.dataset.k = `${e.className}|${i}`; }); Lector.refrescar(h, n); h.hidden = false; h.scrollTop = y; }
  function cerrar() {
    abierta = null; el('ficha').hidden = true; if (foco) { foco.remove(); foco = null; } if (letras) { letras.remove(); letras = null; }
  }
  function cabecera(titulo, estrella) { const c = nodo('div', 'cabviaje'), x = nodo('button', '', 'Cerrar'); x.onclick = cerrar; const t = nodo('span', '', titulo); t.setAttribute('role', 'heading'); t.setAttribute('aria-level', '2'); t.tabIndex = -1; c.append(t); if (estrella) c.append(estrella); c.append(x); return c; }
  function placa(r, letra) { const p = nodo('span', 'placa', letra); return Colores.pintar(p, r, letra); }
  function destino(r, letra) { const partes = partesDe(r), m = partes.find(s => s.startsWith(letra + ' ')); return m ? m.slice(letra.length + 1) : partes.join(' ↔ '); }

  /** lugar: {estacion} o {parada} */
  function abrir(lugar) {
    const enEstacion = lugar.parada >= 0 ? base.paradas[lugar.parada][4] : lugar.estacion;
    lugar = enEstacion >= 0 ? { estacion: enEstacion } : { parada: lugar.parada };
    if (modo !== 'mapa') cambiarModo('mapa');
    cerrar(); abierta = { ...lugar }; el('ficha').scrollTop = 0; if (clase && !alDia()) consultar(); ficha(); Lector.ir(el('ficha').querySelector('[role=heading]'));
    const p = lugar.estacion >= 0 ? base.estaciones[lugar.estacion] : base.paradas[lugar.parada];
    foco = L.circleMarker([p[1], p[2]], { radius: 13, color: colorPrincipal(), weight: 4, fill: false, interactive: false }).addTo(mapa);
    const vs = lugar.estacion >= 0 ? Viaje.vagonesDe(lugar.estacion).filter(v => v.nombre.length === 1) : [];
    if (vs.length > 1) letras = L.layerGroup(vs.map(v => L.marker([v.lat, v.lon], { icon: L.divIcon({ className: 'letra-vagon', html: v.nombre, iconSize: [30, 30] }), title: `Vagón ${v.nombre}`, zIndexOffset: 900 }).on('click', () => { abierta.vista = 'vagones'; el('ficha').scrollTop = 0; ficha(); }))).addTo(mapa);
    const z = Math.max(mapa.getZoom(), vs.length > 1 ? 17 : 16), alto = mapa.getSize().y, abajo = el('ficha').offsetHeight, arriba = document.querySelector('header').offsetHeight;
    mapa.setView(mapa.unproject(mapa.project([p[1], p[2]], z).add([0, (abajo - arriba) / 2]), z), z, { animate: false });
  }

  /** Los buses de una parada o de una estación entera, de primero el que llega antes. */
  function filasDe({ estacion, parada }) {
    const { fecha, t } = ahoraT(), filas = plan.servicios(estacion >= 0 ? plan.estacion(estacion) : [parada], fecha, t);
    const porRuta = {}; if (alDia()) for (const b of feed.buses) if (reciente(b)) (porRuta[b.ruta] = porRuta[b.ruta] || []).push(b);
    for (const f of filas) {
      f.r = base.rutas[f.ruta]; const vistos = new Set(); f.vivos = [];
      for (const [q, i] of f.en) for (const x of vivo.hacia(q, i, porRuta[base.rutas[plan.P[q][0]][0]] || [], fecha, t, ahora())) if (!vistos.has(x.bus.id) && x.u <= 270) { vistos.add(x.bus.id); f.vivos.push(x); }
      f.vivos.sort((a, b) => a.u - b.u);
      f.orden = f.vivos.length ? f.vivos[0].u : f.siguientes.length ? 1000 + f.siguientes[0] - t : 1e6;
    }
    return filas.sort((a, b) => a.orden - b.orden);
  }
  function ficha() {
    const { estacion, parada } = abierta, esEst = estacion >= 0, p = esEst ? base.estaciones[estacion] : base.paradas[parada], { t } = ahoraT(), filas = filasDe(abierta);
    const cod = esEst ? '' : Viaje.codigo(p), acc = nodo('div', 'acciones'), lugar = { nombre: limpia(p[0]), lat: p[1], lon: p[2], tipo: esEst ? 'Estación de TransMilenio' : cod ? `Parada ${cod}` : 'Parada', ...(esEst ? { estacion } : { parada }) };
    for (const [k, txt] of [['desde', 'Salir de aquí'], ['hasta', 'Ir hasta aquí']]) { const b = nodo('button', '', txt); b.onclick = () => { if (k === 'hasta') return Viaje.ir(lugar, true); cambiarModo('viaje'); Viaje.salir(lugar); }; acc.append(b); }
    const n = [cabecera(lugar.nombre, Favoritos.estrella('parada', lugar)), nodo('small', 'aviso', `${lugar.tipo} · ${new Set(filas.map(f => plan.juntas(f.ruta)[0] + f.letrero)).size} rutas`), acc, ...Mas.en(esEst ? [base.estaciones[estacion][3]] : [p[5]]), ...Avisos.deParada(esEst ? [base.estaciones[estacion][3], ...plan.estacion(estacion).map(i => base.paradas[i][5])] : [p[5]])];
    const vs = esEst ? Viaje.vagonesDe(estacion) : [], portal = vs.some(v => v.nombre.length > 1);
    if (vs.length) {
      const d = nodo('div', 'partes'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Qué ver');
      for (const [k, txt] of [['', 'Próximos buses'], ['vagones', portal ? 'Plataformas' : 'Vagones']]) { const b = nodo('button', '', txt); b.setAttribute('aria-pressed', k === (abierta.vista || '')); b.onclick = () => { abierta.vista = k; ficha(); }; d.append(b); }
      n.push(d);
      if (abierta.vista === 'vagones') { hoja(...n, ...vs.flatMap((v, i) => [...(i === 0 ? entrada(vs, 0) : []), cajaVagon(v, filas, t), ...entrada(vs, i + 1)])); return; }
    }
    for (const f of filas) {
      const b = nodo('button', 'paso'), tx = nodo('span', 'txt', destino(f.r, f.letrero)), c = nodo('span', 'cuando');
      const hoy = f.primero === undefined ? 'Hoy no pasa' : `${f.franjas.map(v => Viaje.entre(...v)).join(' y ')}${f.cada ? ` · cada ${f.cada} min` : ''}`;
      if (f.corte && f.corte.ultimo - t <= 180) tx.append(nodo('small', 'fin', `Último: ${Viaje.reloj(f.corte.ultimo)}`));
      if (Avisos.deRuta(f.r[0]).length) tx.append(nodo('small', 'ojo', 'Tiene un aviso'));
      tx.append(nodo('small', '', (esEst && Viaje.sitio(f.parada).donde ? `${Viaje.sitio(f.parada).donde.replace('vagón', 'Vagón')} · ` : '') + hoy));
      if (f.vivos.length) {
        const g = u => { const [x, y] = vivo.rango(u); return y <= 2 ? 'Llegando' : `${x} a ${y} min`; };
        const s = nodo('span', 'vivo'); s.append(Viaje.senal(true), g(f.vivos[0].u)); c.append(s); if (f.vivos[1]) c.append(nodo('small', '', `luego ${g(f.vivos[1].u)}`));
      } else if (f.siguientes.length) { const s = nodo('span'); s.append(Viaje.senal(false), Viaje.reloj(f.siguientes[0])); c.append(s); if (f.siguientes[0] >= 8640) c.append(nodo('small', '', 'mañana')); }
      b.append(placa(f.r, f.letrero), tx, c); b.dataset.k = `bus ${f.r[0]} ${f.letrero} ${f.parada}`; b.setAttribute('aria-label', enFrase(f, t, !esEst));
      b.onclick = e => { const i = e.target.closest('[data-senal]'); if (i) return Viaje.explicar(i); ruta = f.r; cambiarModo('rutas'); }; n.push(b);
    }
    hoja(...n);
  }

  /** Lo mismo que se ve en la fila, dicho como lo diría una persona. aqui: es una parada de la calle, la que ya está abierta, y no hace falta decir dónde. */
  function enFrase(f, t, aqui) {
    const va = destino(f.r, f.letrero), g = u => { const [x, y] = vivo.rango(u); return y <= 2 ? 'está llegando' : `llega en ${x} a ${y} minutos`; }, s = aqui ? '' : Viaje.sitio(f.parada).donde, l = [`${Viaje.oida(f.r, f.letrero).replace(/^./, c => c.toUpperCase())}, a ${SinMirar.activo() ? SinMirar.hablar(hablado(va.replace(/\b[A-Z]{1,2}\d{2,3} (?=\p{Lu})/gu, ''))) : va}`];
    if (f.vivos.length) l.push(`${g(f.vivos[0].u)}, en vivo`); else if (f.siguientes.length) l.push(`pasa a las ${Viaje.reloj(f.siguientes[0])}${f.siguientes[0] >= 8640 ? ' de mañana' : ''}, según el horario`); else l.push('hoy no pasa');
    if (s) l.push(s[0].toUpperCase() + s.slice(1)); if (f.vivos[1]) l.push(`el siguiente ${g(f.vivos[1].u)}`); if (f.corte && f.corte.ultimo - t <= 180) l.push(`el último es a las ${Viaje.reloj(f.corte.ultimo)}`); if (Avisos.deRuta(f.r[0]).length) l.push('tiene un aviso');
    return l.join('. ').replace(/\u00a0/g, ' ').replace(/m\.\./g, 'm.');
  }

  function entrada(vs, i) { return (vs.entradas || []).includes(i) ? [nodo('div', 'entrada', i === 0 ? `Entrada por el ${vs[0].extremo}` : i === vs.length ? `Entrada por el ${vs[i - 1].extremo}` : 'Entrada')] : []; }
  /** Un vagón con las rutas de cada lado. Las que no pasan en las próximas dos horas van aparte. */
  function cajaVagon(v, filas, t) {
    const d = nodo('section', 'vagon'), tt = nodo('h3', '', v.nombre.length === 1 ? `Vagón ${v.nombre}` : v.nombre), luego = [], vistas = new Set(), unicas = l => l.filter((f, i) => l.findIndex(o => o.letrero === f.letrero) === i);
    d.append(tt); if (v.guia) d.append(nodo('div', 'guia', v.guia[0].toUpperCase() + v.guia.slice(1)));
    const insignia = f => { const b = nodo('button', 'placa'); Colores.pintar(b, f.r, f.letrero); b.setAttribute('aria-label', `${f.letrero} hacia ${destino(f.r, f.letrero)}`); b.onclick = () => { ruta = f.r; cambiarModo('rutas'); }; return b; };
    const grupo = l => { const p = nodo('div', 'placas'); p.append(...l.map(insignia)); return p; }, orden = (a, b) => a.letrero.localeCompare(b.letrero, 'es', { numeric: true });
    for (const h of new Set(v.lados.map(l => l.hacia))) {
      const ps = v.lados.filter(l => l.hacia === h).map(l => l.parada), mias = filas.filter(f => ps.includes(f.parada)).sort(orden), ya = mias.filter(f => f.vivos.length || f.siguientes[0] - t <= 720); luego.push(...mias.filter(f => !ya.includes(f)));
      if (ya.length) { if (h) d.append(nodo('small', 'aviso', `Hacia el ${h}`)); d.append(grupo(unicas(ya))); ya.forEach(f => vistas.add(f.letrero)); }
    }
    const resto = unicas(luego).filter(f => !vistas.has(f.letrero)).sort(orden);
    if (resto.length) { const g = grupo(resto); g.classList.add('luego'); d.append(nodo('small', 'aviso', 'Ahora no pasan'), g); }
    return d;
  }

  const frase = s => s.replace(/m\.\./g, 'm.');
  const nombreDe = i => { const p = base.paradas[i]; return p[4] >= 0 ? base.estaciones[p[4]][0].split(/ [-–] /)[0] : limpia(p[0]); };
  /** La ruta ya no pasa por sus primeras paradas, pero sí por las que siguen. null si no es el caso. */
  function terminando(r) {
    const { fecha, t } = ahoraT(), v = plan.porParada(r, fecha, t), k = v.findIndex(x => x.ultimo !== undefined);
    if (k < 1 || !v.slice(0, k).every(x => x.paso !== undefined)) return null;
    return { aun: v.filter(x => x.ultimo !== undefined), ya: v.filter(x => x.paso !== undefined), sigue: v[0].sigue, hoy: v[0].sigue === undefined || v[0].sigue >= 8640 };
  }
  /** Si la ruta está por dejar de salir, o ahora no sale, lo dice. '' si no hay nada que avisar. */
  function corteRuta(id) {
    const r = base.rutas.indexOf(porId[id]); if (!plan || r < 0) return '';
    const fin = terminando(r); if (fin) { const n = fin.ya.length, que = porId[id][3] === 1 ? ['la primera estación', 'estaciones'] : ['la primera parada', 'paradas']; return frase(`La ${letrero(porId[id])} está terminando por ${fin.hoy ? 'hoy' : 'ahora'}. Ya no pasa por ${n === 1 ? que[0] : `las primeras ${n} ${que[1]}`}. En ${nombreDe(fin.aun[0].s)} el último pasa a las ${Viaje.reloj(fin.aun[0].ultimo)}.`); }
    const { fecha, t } = ahoraT(), salidas = [...new Set(plan.P.filter(p => plan.juntas(r).includes(p[0])).map(p => p[1][0]))].map(s => { const h = plan.pases(r, s, undefined, fecha); const sigue = h.find(x => x >= t), empezo = sigue - t <= 180 || h.some(x => x < t && x > t - 720); return { s, c: empezo ? plan.corte(h, t) : null, sigue }; }).filter(x => x.c || x.sigue !== undefined);
    const cuando = u => `${Viaje.reloj(u)}${u >= 8640 ? ' de mañana' : ''}`, activas = salidas.filter(x => x.c), pronto = activas.filter(x => x.c.ultimo - t <= 270);
    if (!activas.length) return salidas.length ? frase(`Ahora no está saliendo. El próximo sale a las ${cuando(Math.min(...salidas.map(x => x.sigue)))}.`) : 'Ahora no está saliendo.';
    return pronto.length ? frase(`Está por dejar de salir. ${pronto.map(x => `El último sale a las ${cuando(x.c.ultimo)} de ${Viaje.sitio(x.s).lugar}`).join('. ')}.`) : '';
  }
  /** De los códigos de una ruta con el mismo destino, el del próximo bus que sale. */
  function vigente(r) {
    if (!plan) return r; const g = plan.juntas(base.rutas.indexOf(r)), { fecha, t } = ahoraT(), cuantos = i => partesDe(base.rutas[i]).length; let mejor = g[0], sale = Infinity;
    for (const i of g) if (cuantos(i) === cuantos(g[0])) for (const s of new Set(plan.P.filter(p => p[0] === i).map(p => p[1][0]))) { const h = plan.pases(i, s, undefined, fecha, true).find(x => x >= t); if (h < sale) { sale = h; mejor = i; } }
    return base.rutas[mejor];
  }
  /** Códigos de la misma ruta que van por otro lado, como la ida y la vuelta. */
  const otras = r => hermanas(r[0]).filter(id => id !== r[0] && partesDe(porId[id]).length === partesDe(r).length).map(id => porId[id]).filter(o => { const s = new Set(r[5]); return o[5].filter(i => s.has(i)).length < Math.min(o[5].length, s.size) / 2; });
  /** Cuando la ruta sale de otra estación o usa otro vagón según la hora, a qué horas pasa eso, en el próximo día con servicio. */
  function segunHora(r) {
    if (![1, 6].includes(r[3])) return []; const { fecha, t } = ahoraT(), i = base.rutas.indexOf(r), v = plan.ahora(i, fecha, t).vuelve, hoy = plan.tipoDia(fecha), h = plan.horario(i), d = h[hoy] ? hoy : v ? plan.tipoDia(new Date(Date.parse(fecha + 'T00:00:00Z') + v.dias * 864e5).toISOString().slice(0, 10)) : hoy;
    const cods = plan.juntas(i).filter(k => partesDe(base.rutas[k]).length === partesDe(r).length && !otras(r).includes(base.rutas[k])).map(k => ({ ps: base.rutas[k][5], h: plan.horario(k, true)[d] })).filter(c => c.h); if (cods.length < 2) return [];
    const est = p => base.paradas[p][4], vagon = (c, e) => c.ps.filter(p => est(p) === e).map(p => Viaje.sitio(p).vagon).filter(Boolean).join(' y '), todas = [...new Set(cods.flatMap(c => c.ps.map(est)))].filter(e => e >= 0), distintas = todas.filter(e => new Set(cods.map(c => vagon(c, e)).filter(Boolean)).size > 1), salidas = new Set(cods.map(c => est(c.ps[0]))).size > 1;
    const filas = cods.sort((a, b) => a.h.primero - b.h.primero).map(c => {
      const que = [...(salidas ? [`sale de ${nombreDe(c.ps[0])}`] : []), ...distintas.slice(0, 3).map(e => vagon(c, e) && `${base.estaciones[e][0].split(/ [-–] /)[0]}, vagón ${vagon(c, e)}`).filter(Boolean)];
      if (!que.length) return null; const p = nodo('div', 'franja'); p.append(nodo('b', '', c.h.franjas.map(f => Viaje.entre(f.primero, f.ultimo)).join(' y ')), nodo('span', '', que.join(' · ').replace(/^s/, 'S'))); return p;
    }).filter(Boolean);
    return filas.length > 1 ? [nodo('b', '', `Según la hora, ${['de lunes a viernes', 'los sábados', 'domingos y festivos'][d]}`), ...filas] : [];
  }
  function fichaRuta() {
    cerrar(); abierta = { ruta: true }; el('ficha').scrollTop = 0;
    const r = ruta, h = plan.horario(base.rutas.indexOf(r)), tb = nodo('table', 'horario'), fin = corteRuta(r[0]), n = [cabecera(recorrido(r)), ...(fin ? [Colores.enTexto(Viaje.alerta(fin), [[letrero(r), r]])] : []), ...Avisos.nodosDeRuta(r[0])];
    ['Lunes a viernes', 'Sábado', 'Domingo y festivo'].forEach((d, i) => {
      (h[i] ? h[i].franjas : [null]).forEach((f, k, v) => { const tr = nodo('tr', k < v.length - 1 ? 'sigue' : ''); tr.append(nodo('th', '', k ? '' : d), nodo('td', '', f ? Viaje.entre(f.primero, f.ultimo) : 'No opera'), nodo('td', '', f && f.cada ? `cada ${f.cada} min` : '')); tb.append(tr); });
    });
    n[0].prepend(placa(r)); const cambia = segunHora(r);
    const acaba = terminando(base.rutas.indexOf(r));
    if (acaba) {
      const fila = (x, txt) => { const b = nodo('button', 'fila hora', nombreDe(x.s)); b.append(nodo('span', '', txt)); b.onclick = () => abrir({ parada: x.s }); return b; }, d = nodo('details', 'yano');
      d.append(nodo('summary', '', 'Donde ya no pasa'), ...acaba.ya.map(x => fila(x, `pasó ${Viaje.reloj(x.paso)}`)));
      n.push(nodo('b', '', 'Todavía pasa por aquí. Último bus:'), ...acaba.aun.map(x => fila(x, Viaje.reloj(x.ultimo))), d);
      if (acaba.sigue !== undefined) n.push(nodo('p', 'aviso', `${acaba.hoy ? 'Mañana vuelve' : 'Vuelve'} a salir a las ${Viaje.reloj(acaba.sigue)}`));
      n.push(tb, ...cambia); hoja(...n); return;
    }
    n.push(tb, ...cambia, nodo('b', '', `${r[5].length} paradas`));
    const paradas = r => { for (const i of r[5]) { const b = nodo('button', 'fila', Viaje.sitio(i).lugar), c = Viaje.codigo(base.paradas[i]); if (c) b.append(nodo('small', '', `Parada ${c}`)); b.onclick = () => abrir({ parada: i }); n.push(b); } };
    paradas(r); for (const o of otras(r)) { n.push(nodo('b', '', `Otro recorrido, ${o[5].length} paradas`)); paradas(o); }
    hoja(...n);
  }

  return {
    /** Lo que se estaba viendo, para volver igual con Atrás. */
    recordar: () => ({ centro: mapa.getCenter(), z: mapa.getZoom(), lugar: abierta && !abierta.ruta ? { ...abierta } : null }),
    volverA(r) { mapa.setView(r.centro, r.z, { animate: false }); if (r.lugar) abrir(r.lugar); },
    /** Para la lista: cuándo vuelve una ruta que ahora no pasa, o hasta qué hora sale si funciona por franjas. '' si no hace falta decirlo. */
    cuandoPasa(r) {
      if (!plan) return { pasa: true, texto: '' }; const { fecha, t } = ahoraT(), i = base.rutas.indexOf(r), a = plan.ahora(i, fecha, t), v = a.vuelve, h = plan.horario(i)[plan.tipoDia(fecha)], partida = h && h.franjas.length > 1;
      const dia = v && (v.dias > 1 ? `el ${new Date(Date.parse(fecha + 'T00:00:00Z') + v.dias * 864e5).toLocaleDateString('es-CO', { weekday: 'long', timeZone: 'UTC' })} ` : v.dias ? 'mañana ' : ''), a_ = u => `a la${/^1:/.test(Viaje.reloj(u)) ? '' : 's'} ${Viaje.reloj(u)}`;
      return { pasa: a.pasa, texto: !a.pasa ? v ? `Vuelve ${dia}${a_(v.u)}` : 'No está pasando' : partida ? a.hasta !== null ? `Pasa ahora. Sale hasta ${a_(a.hasta).slice(2)}` : v ? `Terminando. Vuelve ${dia}${a_(v.u)}` : '' : '' };
    },
    abrir, cerrar, vigente, otras, fichaRuta, ahoraT, servicios, corteRuta, tipoDia: f => plan.tipoDia(f),
    /** Los buses de una parada o estación para oírlos, sin abrir el mapa: [{ r, letrero, parada, destino, frase, u, horario, hoy, siguen }]. u: lo que falta para el primero, si es en vivo. horario: los minutos que faltan para el que sigue según el horario. siguen: las paradas que hace desde ahí, si se sabe. */
    deOido(lugar) {
      const { t } = ahoraT(); return filasDe(lugar).filter(f => f.vivos.length || f.siguientes.length).map(f => ({ r: f.r, letrero: f.letrero, parada: f.parada, destino: destino(f.r, f.letrero), frase: enFrase(f, t, lugar.parada >= 0), u: f.vivos.length ? f.vivos[0].u : null, horario: f.siguientes.length ? (f.siguientes[0] - t) / 6 : null,
        hoy: f.primero === undefined ? '' : `Hoy pasa de ${f.franjas.map(v => Viaje.entre(...v)).join(' y de ')}${f.cada ? `, cada ${f.cada} minutos` : ''}`, siguen: () => { const [p, i] = f.en[0]; return plan.P[p][1].slice(i + 1); } }));
    },
    /** El horario de una ruta en frases: [['Lunes a viernes', 'de 5:00 a. m. a 11:00 p. m., cada 8 minutos']]. */
    horarioDe: r => plan.horario(base.rutas.indexOf(r)).map((h, i) => [['Lunes a viernes', 'Sábado', 'Domingo y festivo'][i], h ? h.franjas.map(f => `de ${Viaje.entre(f.primero, f.ultimo)}${f.cada ? `, cada ${f.cada} minutos` : ''}`).join('; y ') : 'no pasa']),
    /** Se están viendo recargas, baños o bicis: los buses no se dibujan. Solo se descargan si hay una estación abierta. */
    sinBuses: () => !!clase, sinDescarga: () => !!clase && !(abierta && !abierta.ruta),
    tienda(p) { cambiarModo('mapa'); marcar('recarga'); mapa.setView([p.lat, p.lon], 16, { animate: false }); fichaTienda(p); },
    rutasALaVista() { const b = mapa.getBounds().pad(.2), r = new Set(); base.rutas.forEach(x => { if (x[5].some(i => b.contains([base.paradas[i][1], base.paradas[i][2]]))) r.add(x[0]); }); return r; },
    enLaCalle: (ids, fecha, t, margen) => { const s = new Set(ids); return plan.enLaCalle(new Set(base.rutas.flatMap((r, i) => s.has(r[0]) ? [i] : [])), fecha, t, margen); },
    metros(b) { const { fecha, t } = ahoraT(); return b.viaje ? { r: b.viaje.ruta, s: vivo.segunHorario(b.viaje, soloHorario(b) ? Math.floor(t / SALTO) * SALTO : t) } : { r: base.rutas.indexOf(porId[b.ruta]), s: vivo.estimar(b, fecha, t, ahora()) }; },
    punto: (r, s) => vivo.punto(r, s),
    globo(i) { const d = nodo('div'), b = nodo('button', 'ver-parada', 'Ver próximos buses'); d.append(nodo('b', '', Viaje.sitio(i).lugar), b); b.onclick = () => { mapa.closePopup(); abrir({ parada: i }); }; return d; },
    /** Opciones de viaje con las horas de ahora. null si no hay datos en vivo recientes. */
    conEspera(opciones, prefiere, desdeEstacion) { if (!vivo || !alDia()) return null; const { fecha, t } = ahoraT(); return espera.ordenar(opciones, { buses: feed.buses.filter(reciente), fecha, t, ahora: ahora(), prefiere, desdeEstacion }); },
    /** Lo que falta para el bus k de un viaje y qué otros sirven: lo de esperando(), en espera.js. Sin datos en vivo recientes, según el horario. */
    esperando(o, k) { if (!vivo) return null; const { fecha, t } = ahoraT(); return espera.esperando(o, k, { buses: alDia() ? feed.buses.filter(reciente) : [], fecha, t, ahora: ahora() }); },
    muestras: (...x) => vivo.muestras(...x),
    rango: u => vivo.rango(u),
    /** Los buses en vivo que van hacia una parada, de primero el que llega antes: [{ letrero, u, id }]. null si no hay datos recientes. */
    vienen(parada) {
      if (!vivo || !alDia()) return null; const { fecha, t } = ahoraT(), porRuta = {}, v = new Map(); for (const b of feed.buses) if (reciente(b)) (porRuta[b.ruta] = porRuta[b.ruta] || []).push(b);
      for (const f of plan.servicios([parada], fecha, t)) for (const [p, i] of f.en) for (const x of vivo.hacia(p, i, porRuta[base.rutas[plan.P[p][0]][0]] || [], fecha, t, ahora())) if (x.u <= 270 && !v.has(x.bus.id)) v.set(x.bus.id, { letrero: f.letrero, u: x.u, id: x.bus.id });
      return [...v.values()].sort((a, b) => a.u - b.u);
    },
    lectura(f) { if (vivo) vivo.anotar(f); Viaje.lectura(); PorVoz.lectura(); Inicio.llegadas(); if (abierta && !abierta.ruta) ficha(); },
    iniciar(p, f) {
      plan = p; futuras = f; el('verTroncales').onclick = fichaTroncales; vivo = crearLlegadas(base, plan, decodificar); espera = crearEspera(base, plan, vivo); capa = L.layerGroup(); puntual = L.layerGroup(); nombres = L.layerGroup(); marcados = L.layerGroup(); tiendas = L.layerGroup(); dibujar();
      for (const b of document.querySelectorAll('[data-capa]')) b.onclick = () => { if (clase === b.dataset.capa) { marcar(''); cerrar(); } else servicios(b.dataset.capa, MiLugar.punto()); }; marcar('');
      mapa.on('moveend', () => { clearTimeout(pendiente); pendiente = setTimeout(alMover, 60); });
      el('buscarParada').onclick = () => Viaje.buscar(abrir); el('verHorario').onclick = () => ruta && fichaRuta();
      setInterval(() => { if (abierta && !abierta.ruta && !document.hidden) ficha(); }, 15000);
    },
    mostrar() { capa.addTo(mapa); puntual.addTo(mapa); nombres.addTo(mapa); tiendas.addTo(mapa); marcados.addTo(mapa); alMover(); },
    ocultar() { capa.remove(); puntual.remove(); nombres.remove(); marcados.remove(); tiendas.remove(); },
    atras() { if (!abierta) return false; cerrar(); return true; }
  };
})();
