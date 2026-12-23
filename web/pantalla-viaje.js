// Pantalla para planear un viaje: elegir origen, destino, hora y preferencia, y ver las opciones en el mapa.
const Viaje = (() => {
  const el = id => document.getElementById(id);
  let alElegir = null, plan, puntos = { desde: null, hasta: null }, cuando = null, eligiendo = 'desde', resultado = null, elegida = null, conGps = false, capa, turno = 0;
  const bogota = (ms = Date.now()) => new Date(ms - 5 * 3600e3).toISOString(); // Bogotá siempre es UTC-5
  const reloj = u => { const m = ((Math.round(u / 6) % 1440) + 1440) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}\u00a0${h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'}`; };
  const minutos = u => { const m = Math.max(1, Math.round(u / 6)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
  const codigo = s => /^\d+[A-Z]\d+$/i.test(s[3]) ? s[3] : ''; // el que está pintado en el paradero, como 126A05
  const nombreParada = i => base.paradas[i][0].replace(/\.$/, '');
  const rutaDe = b => base.rutas[plan.P[b.p][0]];
  function letreroDe(b) { const l = plan.P[b.p][4]; let r = l[0]; for (let k = 1; k < l.length; k += 2) if (l[k] <= b.i) r = l[k + 1]; return r; }
  function destinoDe(b) { // en rutas de ida y vuelta, solo la mitad que corresponde al letrero
    const c = letreroDe(b), partes = rutaDe(b)[2].split('||').map(s => s.trim()), mia = partes.find(s => s.startsWith(c + ' '));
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
  let lugares;
  function prepararLugares() {
    const usadas = new Set(base.paradas.map(s => s[4]));
    lugares = base.estaciones.map((e, i) => ({ nombre: e[0], lat: e[1], lon: e[2], estacion: i, tipo: 'Estación de TransMilenio' })).filter(e => usadas.has(e.estacion))
      .concat(base.paradas.map((s, i) => ({ nombre: s[0].replace(/\.$/, ''), lat: s[1], lon: s[2], parada: i, codigo: codigo(s), tipo: codigo(s) ? `Parada ${codigo(s)}` : 'Parada' })).filter(s => base.paradas[s.parada][4] < 0));
    for (const l of lugares) l.busca = plano(l.nombre + ' ' + (l.codigo || ''));
  }
  function listarLugares() {
    const q = plano(el('buscarPunto').value.trim()), palabras = q.split(/\s+/);
    let r;
    if (!q) r = [...Favoritos.lista('lugar'), ...Favoritos.recientes().filter(l => !Favoritos.tiene('lugar', l))].filter(l => eligiendo !== "ficha" || l.estacion >= 0 || l.parada >= 0);
    else {
      const punt = l => (l.codigo && l.codigo.toLowerCase() === q ? 0 : 4) + (l.estacion >= 0 ? 0 : 2) + (l.busca.startsWith(q) ? 0 : 1);
      r = lugares.filter(l => palabras.every(p => l.busca.includes(p))).sort((a, b) => punt(a) - punt(b) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true })).slice(0, 60);
    }
    el('lugares').replaceChildren(...r.map(l => {
      const li = nodo('li'), b = nodo('button', 'ir'), t = nodo('span', 'txt', l.nombre); t.append(nodo('small', '', l.tipo)); b.append(t);
      b.onclick = () => { const { busca, ...p } = l; poner(eligiendo, p); }; li.append(b); if (eligiendo !== 'ficha') li.append(Favoritos.estrella('lugar', (({ busca, ...x }) => x)(l), listarLugares)); return li;
    }));
    if (q && !r.length) el('lugares').append(nodo('li', 'vacio', 'No encontré esa estación o parada. También puedes elegir el punto en el mapa.'));
  }
  function abrirPunto(k) {
    eligiendo = k; el('buscarPunto').value = ''; el('buscarPunto').placeholder = { desde: 'Origen: estación o parada', hasta: 'Destino: estación o parada', ficha: 'Nombre o código de la parada' }[k];
    for (const id of ['miUbicacion', 'enMapa']) el(id).hidden = k === 'ficha';
    el('miUbicacion').disabled = !conGps; el('miUbicacion').querySelector('small').textContent = conGps ? '' : 'Necesita el instalador 0.5';
    listarLugares(); el('punto').hidden = false; el('punto').scrollTop = 0;
  }
  function ubicar() {
    const s = el('miUbicacion').querySelector('small'); s.textContent = 'Buscando tu ubicación…';
    const k = eligiendo;
    navigator.geolocation.getCurrentPosition(g => {
      const { latitude: lat, longitude: lon } = g.coords;
      if (lat < 4 || lat > 5.2 || lon < -74.6 || lon > -73.7) { s.textContent = 'Parece que no estás en Bogotá. Elige una parada o un punto en el mapa.'; return; }
      poner(k, { nombre: 'Mi ubicación', lat, lon, tipo: 'gps' });
    }, e => { s.textContent = e.code === 1 ? 'No diste permiso de ubicación. Puedes activarlo en los ajustes del celular.' : 'No pude ubicarte. Revisa que la ubicación esté encendida.'; }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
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
      resultado = plan.planear(puntos.desde, puntos.hasta, f.slice(0, 10), min, { llegar: !!cuando && cuando.llegar, prefiere: el('prefiere').value });
      resultado.pedido = min; opciones();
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
    if (rs.length) { n.push(nodo('p', 'grupo', 'Tus rutas')); const d = nodo('div', 'placas'); for (const r of rs) { const b = nodo('button', 'placa', letrero(r)); b.style.cssText = `background:${COLOR[r[3]]};border:0;min-height:40px`; b.setAttribute('aria-label', `Ruta ${letrero(r)} ${nombre(r)}`); b.onclick = () => { ruta = r; cambiarModo('rutas'); }; d.append(b); } n.push(d); }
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
  function placa(b) { const p = nodo('span', 'placa', letreroDe(b)); p.style.background = COLOR[rutaDe(b)[3]]; return p; }

  function opciones() {
    elegida = null; capa.clearLayers(); for (const k of ['desde', 'hasta']) marca(puntos[k], k);
    const r = resultado, h = el('viaje'), nodos = [];
    if (r.opciones.length) {
      const espera = Math.min(...r.opciones.map(o => o.sale)) / 6 - r.t0 / 6;
      if (espera > 45 && !(cuando && cuando.llegar)) nodos.push(nodo('p', 'aviso', `No hay buses a esa hora. Esto es lo primero que sale.`));
    }
    const cab = nodo('div', 'cabviaje'); cab.append(nodo('span', '', 'Opciones de viaje'), Favoritos.estrella('viaje', { nombre: `${corto(puntos.desde)} a ${corto(puntos.hasta)}`, desde: puntos.desde, hasta: puntos.hasta })); nodos.unshift(cab);
    if (r.pie) nodos.push(nodo('p', 'aviso', `A pie son unos ${minutos(r.pie)} (${(r.metrosPie / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km).`));
    if (!r.opciones.length && !r.pie) nodos.push(nodo('p', 'aviso', 'No encontré cómo llegar en bus entre esos puntos a esa hora. Prueba otra hora o un punto más cercano a una parada.'));
    for (const o of r.opciones) {
      const b = nodo('button', 'opcion'), a = nodo('div', 'arriba'), ps = nodo('div', 'placas');
      a.append(nodo('span', '', `Unos ${minutos(o.llega - o.sale)}`), nodo('span', '', `${reloj(o.sale)} a ${reloj(o.llega)}`));
      o.buses.forEach((x, k) => { if (k) ps.append(nodo('span', '', '›')); ps.append(placa(x)); });
      const t = o.buses.length - 1;
      b.append(a, ps, nodo('small', '', `${t ? t === 1 ? '1 transbordo' : `${t} transbordos` : 'Directo'} · ${o.pieTotal < 6 ? 'casi sin caminar' : `caminas ${minutos(o.pieTotal)}`}`));
      const con = o.buses.filter(x => Avisos.deRuta(rutaDe(x)[0]).length).map(letreroDe);
      if (con.length) b.append(nodo('small', 'ojo', `Hay avisos en ${con.join(' y ')}. Toca para verlos`));
      b.onclick = () => detalleViaje(o); nodos.push(b);
    }
    nodos.push(nodo('p', 'aviso', `Horarios programados del ${base.fecha}. Con trancón o desvíos puede tardar más.`));
    h.replaceChildren(...nodos); abrirHoja();
    mapa.fitBounds([[puntos.desde.lat, puntos.desde.lon], [puntos.hasta.lat, puntos.hasta.lon]], margen()); pintar();
  }
  const margen = () => ({ paddingTopLeft: [30, document.querySelector('header').offsetHeight + 30], paddingBottomRight: [30, el('viaje').offsetHeight + 80], maxZoom: 16 });

  function detalleViaje(o) {
    elegida = o; capa.clearLayers();
    const h = el('viaje'), cab = nodo('div', 'cabviaje'), volver = nodo('button', '', 'Ver opciones'), nodos = [cab];
    cab.append(nodo('span', '', `Unos ${minutos(o.llega - o.sale)}, llegas ${reloj(o.llega)}`), volver); volver.onclick = opciones;
    const todo = [], S = i => [base.paradas[i][1], base.paradas[i][2]];
    const tramo = (hora, ...x) => { const d = nodo('div', 'tramo'), t = nodo('div', 'txt'); t.append(...x); d.append(nodo('time', '', hora), t); nodos.push(d); };
    const caminar = (a, b, u, hora, texto) => { if (u >= 3) { tramo(hora, nodo('div', '', texto), nodo('small', '', `Camina unos ${minutos(u)}`)); L.polyline([a, b], { className: 'a-pie', weight: 4, dashArray: '2 8' }).addTo(capa); } todo.push(a, b); };
    caminar([puntos.desde.lat, puntos.desde.lon], S(o.buses[0].sube), o.aPie[0], reloj(o.sale), `Ve a ${nombreParada(o.buses[0].sube)}`);
    o.buses.forEach((b, k) => {
      const r = rutaDe(b), P = plan.P[b.p], d = P.donde || (P.donde = plan.crecientes(P[2])), linea = [S(b.sube), ...decodificar(r[4]).slice(d[b.i] + 1, d[b.j] + 1), S(b.baja)];
      L.polyline(linea, { color: COLOR[r[3]], weight: 6, opacity: .85 }).addTo(capa); todo.push(...linea);
      for (let i = b.i; i <= b.j; i++) { const s = P[1][i], fin = i === b.i || i === b.j; L.circleMarker(S(s), { radius: fin ? 7 : 3, color: COLOR[r[3]], weight: fin ? 3 : 1, fillColor: '#fff', fillOpacity: 1 }).bindPopup(() => Mapa.globo(s)).addTo(capa); }
      const titulo = nodo('div', 'placas'), cod = codigo(base.paradas[b.sube]), n = b.j - b.i; titulo.append(placa(b), nodo('b', '', destinoDe(b)));
      const vivos = deRuta(r[0]).length;
      tramo(reloj(b.sale), titulo, nodo('div', '', `Súbete en ${nombreParada(b.sube)}${cod ? ` (parada ${cod})` : ''}`), nodo('div', '', `Bájate en ${nombreParada(b.baja)}, ${reloj(b.llega)}`),
        nodo('small', '', `${n === 1 ? '1 parada' : `${n} paradas`} · ${minutos(b.llega - b.sale)}${b.cada ? ` · pasa cada ${b.cada} min aprox.` : ''}${feed ? ` · ${vivos} ${vivos === 1 ? 'bus' : 'buses'} en vivo en la ruta` : ''}`));
      const sig = o.buses[k + 1];
      if (sig) caminar(S(b.baja), S(sig.sube), o.aPie[k + 1], reloj(b.llega), `Transbordo: ve a ${nombreParada(sig.sube)}`);
    });
    const ult = o.buses[o.buses.length - 1];
    nodos.splice(1, 0, ...Avisos.nodos([...new Set(o.buses.flatMap(b => [...Avisos.deRuta(rutaDe(b)[0]), ...Avisos.deParadas([b.sube, b.baja].flatMap(idsDe))]))]));
    nodos.splice(1, 0, nodo('p', 'aviso', Mas.pasaje(o.buses.length, ult.sale - o.buses[0].sale)));
    caminar(S(ult.baja), [puntos.hasta.lat, puntos.hasta.lon], o.aPie[o.aPie.length - 1], reloj(ult.llega), `Ve a ${puntos.hasta.nombre}`);
    nodos.push(nodo('p', 'aviso', 'La hora de cada bus es la programada. Los buses del mapa sí son en vivo, en ambos sentidos de la ruta.'));
    for (const k of ['desde', 'hasta']) marca(puntos[k], k);
    h.replaceChildren(...nodos); abrirHoja(); mapa.fitBounds(todo, margen()); pintar();
  }

  function ponerHora(c) {
    cuando = c; el('hora').hidden = true;
    const dia = c && new Date(c.fecha + ':00Z').toLocaleDateString('es-CO', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
    el('cuando').textContent = c ? `${c.llegar ? 'Llegar' : 'Salir'} ${dia}, ${reloj((+c.fecha.slice(11, 13) * 60 + +c.fecha.slice(14, 16)) * 6)}` : 'Salir ahora';
    calcular();
  }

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
      el('prefiere').value = leer('prefiere', 'rapido'); el('prefiere').onchange = () => { guardar('prefiere', el('prefiere').value); calcular(); };
      el('cuando').onclick = () => { el('fechaHora').value = cuando ? cuando.fecha : bogota().slice(0, 16); el('hora').hidden = false; };
      el('cerrarHora').onclick = () => { el('hora').hidden = true; }; el('ahoraMismo').onclick = () => ponerHora(null);
      el('salirA').onclick = () => el('fechaHora').value && ponerHora({ fecha: el('fechaHora').value.slice(0, 16), llegar: false });
      el('llegarA').onclick = () => el('fechaHora').value && ponerHora({ fecha: el('fechaHora').value.slice(0, 16), llegar: true });
    },
    conUbicacion(si) { conGps = si; },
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
