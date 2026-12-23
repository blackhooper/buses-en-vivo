const CADA = 30, BUS_VIEJO = 300, FEED_VIEJO = 180; // segundos
const TIPO = { 1: 'TransMilenio troncal', 6: 'Dual', 3: 'SITP urbano', 2: 'Alimentador', 4: 'SITP complementario', 5: 'SITP especial', 7: 'TransMiCable' };
const $ = id => document.getElementById(id), ahora = () => Date.now() / 1000;
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
let base, porId = {}, ruta = null, feed = null, error = '', pidiendo = false, ultimoIntento = 0;
let favs = new Set(leer('favoritas', [])), filtro = leer('filtro', 'todas'), encontradas = [], mostradas = 0;
let version = '…', nativo = 0, avisoVersion = '', ultimaBusqueda = 0, tocada = false;
const GRUPOS = { todas: null, tm: [1, 6], sitp: [3, 4, 5], alim: [2, 7] };

const mapa = L.map('mapa', { zoomControl: false }).setView([4.65, -74.1], 12);
L.tileLayer('tiles/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap', updateWhenZooming: false, updateWhenIdle: true, keepBuffer: 1 }).addTo(mapa);
mapa.attributionControl.setPrefix('');
const capaRuta = L.layerGroup().addTo(mapa), capaBuses = L.layerGroup().addTo(mapa), marcas = new Map();

const hora = s => new Date(s * 1000).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', second: '2-digit' });
const hace = s => s < 5 ? 'ahora mismo' : s < 90 ? `hace ${Math.round(s)} s` : s < 5400 ? `hace ${Math.round(s / 60)} min` : `hace ${Math.round(s / 3600)} h`;
function nodo(tag, clase, texto) { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; }
function decodificar(s) {
  const out = []; let i = 0, a = 0, o = 0;
  const n = () => { let r = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { a += n(); o += n(); out.push([a / 1e5, o / 1e5]); }
  return out;
}
const ubicado = b => b.lat > 3.7 && b.lat < 5.3 && b.lon > -74.9 && b.lon < -73.5;
const reciente = b => ubicado(b) && b.hora && feed.hora - b.hora <= BUS_VIEJO;
let modo = leer('modo', 'viaje'); if (modo === 'avisos' || modo === 'mas') modo = 'viaje';
const rutasVisibles = () => modo === 'mapa' || quietos() ? new Set() : modo === 'rutas' ? new Set(ruta ? [ruta[0]] : []) : Viaje.rutas();
const CERCA = 15; // acercamiento desde el que el mapa muestra todos los buses
const quietos = () => modo === 'avisos' || modo === 'mas' || modo === 'mapa' && Mapa.sinBuses();
const TODOS = 16; // y desde el que salen también los del SITP y los simulados
const enPantalla = b => (mapa.getZoom() >= TODOS || mapa.getZoom() >= CERCA && [1, 6].includes(porId[b.ruta][3])) && mapa.getBounds().contains([b.lat, b.lon]);
const deRuta = id => feed ? feed.buses.filter(b => b.ruta === id && reciente(b)) : [];
// TransMilenio escribe los destinos de muchas formas ("P.SUBA", "PElDorado"): aquí quedan iguales.
const PORTALES = { norte: 'Norte', suba: 'Suba', sur: 'Sur', usme: 'Usme', tunal: 'Tunal', américas: 'Américas', eldorado: 'El Dorado', 80: '80', '20 de julio': '20 de Julio' };
function limpiarDestino(s) {
  const m = s.trim().match(/^P(?:ortal|\.|(?= |ElD))\s*(.+?)( Ciclovía)?$/i), p = m && PORTALES[m[1].toLowerCase()];
  return p ? `Portal ${p}${m[2] || ''}` : { UNIVERSIDADES: 'Universidades', Aguas: 'Las Aguas', 'G. Santander': 'General Santander', Quintaparedes: 'Quinta Paredes' }[s] || s;
}
const partesDe = r => r[2].split('||').map(s => { const t = s.trim(), l = r[6].find(x => t.startsWith(x + ' ')); return l ? `${l} ${limpiarDestino(t.slice(l.length + 1))}` : limpiarDestino(t); });
const nombre = r => partesDe(r).join(' ↔ ');
const letrero = r => r[6].join('/'); // lo que dice el bus, por ejemplo H116/C116

function elegir(id) {
  ruta = porId[id]; guardar('ruta', id);
  const color = Colores.de(ruta);
  $('placaRuta').textContent = letrero(ruta); Colores.pintar($('placaRuta'), ruta); $('nombreRuta').textContent = nombre(ruta);
  capaRuta.clearLayers();
  const linea = L.polyline(decodificar(ruta[4]), { color, weight: 5, opacity: .75 }).addTo(capaRuta);
  for (const i of ruta[5]) {
    const p = base.paradas[i];
    L.circleMarker([p[1], p[2]], { radius: 5, color, weight: 2, fillColor: '#fff', fillOpacity: 1 }).bindPopup(() => Mapa.globo(i)).addTo(capaRuta);
  }
  mapa.fitBounds(linea.getBounds(), { paddingTopLeft: [20, 130], paddingBottomRight: [20, 110] });
  Avisos.enRuta(id); pintar();
}

// Un bus en vivo es un círculo lleno; uno simulado con el horario es hueco, punteado y dice "horario".
const BUS = 'M6 3h12a2 2 0 0 1 2 2v12a2 2 0 0 1-1 1.7V21h-3v-2H8v2H5v-2.3A2 2 0 0 1 4 17V5a2 2 0 0 1 2-2zm0 3v6h12V6zm1.5 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z';
function dibujoBus(color, tam, simulado) {
  const d = nodo('div', simulado ? 'bus simulado' : 'bus'); d.style.cssText = `width:${tam}px;height:${tam}px;${simulado ? 'border-color' : 'background'}:${color}`;
  d.innerHTML = `<svg style="fill:${simulado ? color : Colores.tinta(color)}" viewBox="0 0 24 24"><path d="${BUS}"/></svg>`; if (simulado) d.append(nodo('small', '', 'horario')); return d;
}
const alDia = () => feed && ahora() - feed.hora <= FEED_VIEJO;
let deHorario = [], claveHorario = '';
/** Buses del horario para las rutas a la vista que no tienen ninguno en vivo. Se recalculan cada minuto o si cambia lo que se ve. */
function simulados() {
  if (!feed && !error || modo === 'mapa' && mapa.getZoom() < TODOS || quietos()) return [];
  const conVivo = new Set(alDia() ? feed.buses.filter(reciente).map(b => b.ruta) : []);
  const ver = [...(modo === 'mapa' ? Mapa.rutasALaVista() : rutasVisibles())].filter(id => porId[id] && porId[id][3] !== 7 && !conVivo.has(id));
  const { fecha, t } = Mapa.ahoraT(), k = `${ver.join()}|${fecha}|${Math.floor(t / 6)}`;
  if (k !== claveHorario) { claveHorario = k; deHorario = Mapa.enLaCalle(ver, fecha, t, 7); }
  return deHorario;
}
function globoBus(x) {
  const d = nodo('div'), r = porId[x.ruta];
  if (x.viaje) d.append(nodo('b', '', `${letrero(r)} · bus simulado`), nodo('div', '', `No es un bus real. Muestra por dónde iría según el horario, porque TransMilenio no reporta buses ${alDia() ? 'de esta ruta' : ''} ahora.`));
  else { d.append(nodo('b', '', `${letrero(r)} · bus ${x.etiqueta || x.placa || x.id}`)); if (x.placa && x.placa !== x.etiqueta) d.append(nodo('div', '', `Placa ${x.placa}`)); d.append(nodo('div', '', `En vivo. Último reporte: ${hora(x.hora)} (${hace(ahora() - x.hora)}). Desde ahí calculo su avance.`)); }
  return d;
}
function pintar() {
  if (base) {
    const cuadro = mapa.getBounds().pad(.15), fuera = m => modo === 'mapa' && !cuadro.contains(m.getLatLng());
    const vistos = new Set(), rs = rutasVisibles(), tam = modo === 'mapa' ? 28 : 36;
    const reales = alDia() && !quietos() ? feed.buses.filter(b => porId[b.ruta] && reciente(b) && (modo === 'mapa' ? enPantalla(b) : rs.has(b.ruta))) : [];
    for (const b of [...reales, ...simulados().map(v => ({ id: v.id, ruta: base.rutas[v.ruta][0], viaje: v }))]) {
      let m = marcas.get(b.id); if (m && m.bus.ruta !== b.ruta) { capaBuses.removeLayer(m); marcas.delete(b.id); m = null; }
      if (!m) {
        m = L.marker([0, 0], { zIndexOffset: b.viaje ? 500 : 1000, title: b.viaje ? 'Bus simulado' : 'Bus en vivo', icon: L.divIcon({ className: 'mueve', iconSize: [tam, tam], html: dibujoBus(Colores.de(porId[b.ruta]), tam, !!b.viaje) }) });
        m.bus = b; if (!ponerBus(m) || fuera(m)) continue; m.bindPopup(() => globoBus(m.bus), { autoPanPaddingTopLeft: [10, 260], autoPanPaddingBottomRight: [10, 80] }); m.addTo(capaBuses); marcas.set(b.id, m);
      }
      m.bus = b; if (ponerBus(m) && !fuera(m)) vistos.add(b.id);
    }
    for (const [id, m] of marcas) if (!vistos.has(id)) { capaBuses.removeLayer(m); marcas.delete(id); }
  }
  estado();
}
/** Pone el bus donde va ahora. Devuelve false si ya no está en la calle. */
function ponerBus(m) {
  const b = m.bus, { s, r } = Mapa.metros(b);
  if (s === null) { if (b.viaje) return false; m.s = null; m.setLatLng([b.lat, b.lon]); return true; }
  const d = s - m.s; // se acerca de a poco a la posición nueva; si se había adelantado, espera
  m.s = m.s == null || Math.abs(d) > 800 ? s : d >= 0 ? m.s + Math.min(d, 20 + d * .3) : d < -150 ? m.s + d * .3 : m.s;
  m.setLatLng(Mapa.punto(r, m.s)); return true;
}
function mover() { if (document.hidden || !marcas.size) return; for (const [id, m] of marcas) if (!ponerBus(m)) { capaBuses.removeLayer(m); marcas.delete(id); } }
const lejania = () => $('mapa').classList.toggle('lejos', mapa.getZoom() < 14); mapa.on('zoomend', lejania); lejania();
mapa.on('zoomstart', () => $('mapa').classList.add('acercando')); mapa.on('zoomend', () => setTimeout(() => $('mapa').classList.remove('acercando'), 50));

function estado() {
  const el = $('estado'); let clase, t;
  const edad = feed ? ahora() - feed.hora : 0;
  const rs = rutasVisibles(), n = feed ? [...rs].reduce((t, id) => t + deRuta(id).length, 0) : 0, cuantos = n === 1 ? '1 bus' : `${n} buses`;
  let vivos = 0, sim = 0; for (const m of marcas.values()) m.bus.viaje ? sim++ : vivos++;
  const falsos = sim ? ` · ${sim} ${sim === 1 ? 'simulado' : 'simulados'}` : '', solo = sim ? ' Los que ves son simulados con el horario' : '';
  if (modo === 'mapa' && Mapa.sinBuses()) { clase = 'bien'; t = 'Sin buses en este mapa, para que cargue rápido'; }
  else if (!feed) { clase = error ? 'mal' : 'cargando'; t = error ? `Sin datos en vivo: ${error}.${solo}` : 'Consultando a TransMilenio…'; }
  else if (edad > FEED_VIEJO) { clase = error ? 'mal' : 'viejo'; t = `${error ? `No pude actualizar: ${error}` : 'TransMilenio no actualiza'}. Último dato: ${hora(feed.hora)}${solo && '.' + solo}`.replace('m..', 'm.'); }
  else if (error) { clase = 'mal'; t = `No pude actualizar: ${error}. Último dato: ${hora(feed.hora)}`; }
  else { clase = vivos || !sim ? 'bien' : ''; t = modo === 'mapa' ? mapa.getZoom() < CERCA ? 'Acércate para ver paradas y buses' : `${vivos} en vivo${falsos} · ${hora(feed.hora)}` : !rs.size ? `En vivo · datos de las ${hora(feed.hora)}` : n ? `${cuantos} en vivo${falsos} · ${hora(feed.hora)}` : `Ningún bus reporta ahora${falsos} · ${hora(feed.hora)}`; }
  $('leyenda').hidden = !marcas.size;
  el.className = 'estado ' + clase; $('textoEstado').textContent = t;
  if (!$('datos').hidden) detalle();
}

function detalle() {
  const f = [['Versión de la app', version + (nativo ? ` (instalador ${nativo})` : '')], ['Actualizaciones', avisoVersion || '…'], ['Rutas y paradas del', base ? base.fecha : '…'], ['Último intento', ultimoIntento ? hora(ultimoIntento) : '…'], ['Resultado', error || (feed ? 'Bien' : 'Consultando')]];
  if (feed) {
    const rec = feed.buses.filter(reciente), con = feed.buses.filter(b => b.ruta), ok = con.filter(b => porId[b.ruta]);
    f.push(['Hora de los datos', `${hora(feed.hora)} (${hace(ahora() - feed.hora)})`], ['Buses en el archivo', feed.buses.length],
      ['Con posición de los últimos 5 min', rec.length], ['Sin posición reciente (ocultos)', feed.buses.length - rec.length],
      ['Buses con ruta conocida', con.length ? `${ok.length} de ${con.length} (${Math.floor(ok.length / con.length * 100)}\u00a0%)` : '0'],
      ['Rutas con buses ahora', new Set(rec.map(b => b.ruta).filter(r => porId[r])).size]);
  }
  f.push(...Avisos.resumen());
  $('detalle').replaceChildren(...f.map(([a, b]) => { const d = nodo('div'); d.append(nodo('dt', '', a), nodo('dd', '', b)); return d; }));
}

const plano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function listar() {
  const q = plano($('buscar').value.trim()), n = {};
  if (feed) for (const b of feed.buses) if (reciente(b)) n[b.ruta] = (n[b.ruta] || 0) + 1;
  const orden = { 1: 0, 6: 1, 3: 2, 2: 3 };
  const punt = r => { const c = plano(r[1]); return q && c === q ? 0 : q && c.startsWith(q) ? 1 : 2; };
  const g = GRUPOS[filtro];
  encontradas = base.rutas.filter(r => (!g || g.includes(r[3])) && (!q || plano(r[1] + ' ' + r[2]).includes(q))).sort((a, b) =>
    punt(a) - punt(b) || favs.has(b[0]) - favs.has(a[0]) || (orden[a[3]] ?? 4) - (orden[b[3]] ?? 4) || a[1].localeCompare(b[1], 'es', { numeric: true }));
  mostradas = 0; $('resultados').replaceChildren(); $('lista').scrollTop = 0;
  for (const b of document.querySelectorAll('#filtros button')) b.setAttribute('aria-pressed', b.dataset.g === filtro);
  $('cuantas').textContent = encontradas.length === 1 ? '1 ruta' : `${encontradas.length.toLocaleString('es-CO')} rutas`;
  if (!encontradas.length) $('resultados').append(nodo('li', 'vacio', 'No encontré esa ruta aquí. Prueba con el código o el destino, o toca Todas.'));
  mostrarMas(n);
}
let cuentas = {};
function mostrarMas(n = cuentas) {
  cuentas = n;
  $('resultados').append(...encontradas.slice(mostradas, mostradas += 60).map(r => {
    const li = nodo('li'), ir = nodo('button', 'ir'), p = nodo('span', 'placa', letrero(r)), t = nodo('span', 'txt', nombre(r));
    Colores.pintar(p, r);
    t.append(nodo('small', '', TIPO[r[3]] + (feed ? ` · ${n[r[0]] || 0} ${n[r[0]] === 1 ? 'bus' : 'buses'} ahora` : '')));
    ir.append(p, t); ir.onclick = () => { $('lista').hidden = true; elegir(r[0]); };
    const f = nodo('button', 'fav', favs.has(r[0]) ? '★' : '☆'); f.setAttribute('aria-label', `Favorita ${r[1]} ${nombre(r)}`); f.setAttribute('aria-pressed', favs.has(r[0]));
    f.onclick = () => { favs.has(r[0]) ? favs.delete(r[0]) : favs.add(r[0]); guardar('favoritas', [...favs]); Avisos.seguir(); const on = favs.has(r[0]); f.textContent = on ? '★' : '☆'; f.setAttribute('aria-pressed', on); };
    li.append(ir, f); return li;
  }));
}

// Busca la versión publicada. Recién abierta la app, se aplica sola; si ya la estás usando, avisa.
async function buscarVersion() {
  ultimaBusqueda = ahora(); avisoVersion = 'Buscando…';
  try {
    const r = await fetch('app/buscar', { cache: 'no-store' });
    if (!r.ok) throw Error();
    const v = await r.json();
    if (v.estado === 'nueva') {
      if (!tocada) return location.reload();
      avisoVersion = `Lista la ${v.version}`; $('nueva').textContent = `Versión ${v.version} lista. Toca para abrirla`; $('nueva').hidden = false;
    } else if (v.estado === 'instalar-apk') avisoVersion = `La ${v.version} necesita otro instalador`;
    else avisoVersion = `Al día (${hora(ahora())})`;
  } catch (e) { avisoVersion = 'No pude revisar; uso la copia guardada'; }
  if (!$('datos').hidden) detalle();
}

async function consultar() {
  if (pidiendo || document.hidden || base && modo === 'mapa' && Mapa.sinDescarga()) return;
  pidiendo = true; ultimoIntento = ahora();
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 40000);
  try {
    const r = await fetch('vivo/positions.pb', { cache: 'no-store', signal: corte.signal });
    if (!r.ok) throw Error(r.status === 599 ? 'no hay internet o TransMilenio no responde' : `TransMilenio respondió error ${r.status}`);
    const primera = !feed;
    feed = leerFeed(await r.arrayBuffer()); error = ''; Mapa.lectura(feed);
    if (primera && !$('lista').hidden) listar();
  } catch (e) { error = e.name === 'AbortError' ? 'TransMilenio tardó demasiado' : e.message; }
  clearTimeout(reloj); pidiendo = false; pintar();
}

/** Ubicación del celular. Bajo techo el GPS puede no contestar: ahí sirve la aproximada, por wifi y antenas. */
function dondeEstoy(bien, mal) {
  const gps = navigator.geolocation, texto = e => e.code === 1 ? 'No diste permiso de ubicación. Puedes activarlo en los ajustes de la app.' : 'No pude ubicarte. Revisa que la ubicación del celular esté encendida.';
  const listo = g => { const { latitude: lat, longitude: lon, accuracy } = g.coords; lat < 4 || lat > 5.2 || lon < -74.6 || lon > -73.7 ? mal('Parece que no estás en Bogotá. Elige una parada o un punto en el mapa.') : bien({ lat, lon, error: Math.round(accuracy) }); };
  gps.getCurrentPosition(listo, e => e.code === 1 ? mal(texto(e)) : gps.getCurrentPosition(listo, e => mal(texto(e)), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }), { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
}

function abrirLista() { $('lista').hidden = false; $('buscar').value = ''; listar(); }
$('elegir').onclick = () => base && abrirLista();
$('cerrarLista').onclick = () => { $('lista').hidden = true; };
$('buscar').oninput = listar;
$('lista').onscroll = () => { const l = $('lista'); if (mostradas < encontradas.length && l.scrollTop + l.clientHeight > l.scrollHeight - 600) mostrarMas(); };
for (const b of document.querySelectorAll('#filtros button')) b.onclick = () => { filtro = b.dataset.g; guardar('filtro', filtro); listar(); };
$('cerrarTarjeta').onclick = Tarjeta.cerrar;
$('licencias').ontoggle = () => { const p = $('licencias').querySelector('pre'); if (!p.textContent) fetch('licencias.txt').then(r => r.text()).then(t => { p.textContent = t; }); };
$('nueva').onclick = () => location.reload();
addEventListener('pointerdown', () => { tocada = true; }, true);
$('estado').onclick = () => { $('datos').hidden = false; detalle(); };
$('leyenda').onclick = $('estado').onclick;
for (const [id, sim] of [['muestraVivo', false], ['muestraSimulado', true]]) $(id).append(dibujoBus('#e51a23', 32, sim));
$('cerrarDatos').onclick = () => { $('datos').hidden = true; };
$('actualizar').onclick = () => { consultar(); buscarVersion(); };
// La tecla Atrás de Android llama a esto; devuelve true si cerró algo.
window.atras = () => { if (Tarjeta.cerrar() || Viaje.cerrarPaneles()) return true; if ((modo === 'avisos' || modo === 'mas') && $('datos').hidden) { cambiarModo('viaje'); return true; } if ( $('datos').hidden && $('lista').hidden && Mapa.atras()) return true; if (modo === 'viaje' && Viaje.atras()) return true; for (const id of ['datos', 'lista']) if (!$(id).hidden) { $(id).hidden = true; return true; } return false; };
document.addEventListener('visibilitychange', () => { if (!document.hidden) { consultar(); if (ahora() - ultimaBusqueda > 60) buscarVersion(); } });
let latidos = 0;
setInterval(() => { if (ahora() - ultimoIntento >= CADA) consultar(); else if (!document.hidden && base && ++latidos % 15 === 0) pintar(); else estado(); mover(); Avisos.cadaTanto(); if (!document.hidden && ultimaBusqueda && ahora() - ultimaBusqueda > 300) buscarVersion(); }, 1000);

/** Lo que se tocó en una notificación o en el widget. */
function irA(que) {
  if (que === 'avisos') cambiarModo('avisos');
  else if (/^ruta\//.test(que) && porId[que.slice(5)]) { ruta = porId[que.slice(5)]; cambiarModo('rutas'); }
}

function cambiarModo(m) {
  if (m !== modo) { capaBuses.clearLayers(); marcas.clear(); }
  Mapa.cerrar(); modo = m; guardar('modo', m); document.body.dataset.modo = m;
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-current', b.dataset.modo === m);
  $('lista').hidden = true; $('avisos').hidden = m !== 'avisos'; $('mas').hidden = m !== 'mas';
  if (m === 'avisos') Avisos.pantalla(); if (m === 'mas') Mas.pantalla();
  m === 'viaje' ? Viaje.mostrar() : Viaje.ocultar();
  m === 'mapa' ? Mapa.mostrar() : Mapa.ocultar();
  if (m === 'rutas') { capaRuta.addTo(mapa); ruta ? elegir(ruta[0]) : abrirLista(); } else capaRuta.remove();
  pintar();
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => base && cambiarModo(b.dataset.modo);

Promise.all(['rutas.json', 'viajes.json', 'servicios.json', 'futuras.json'].map(u => fetch(u).then(r => r.json()))).then(([d, horarios, servicios, futuras]) => {
  base = d; for (const r of d.rutas) porId[r[0]] = r;
  ruta = porId[leer('ruta', null)] || null;
  const plan = crearPlaneador(base, horarios);
  Mas.iniciar(servicios); Avisos.iniciar(); Viaje.iniciar(plan); Mapa.iniciar(plan, futuras);
  cambiarModo(modo);
  irA(location.hash.slice(1)); Nativo.al('abrir', o => irA(o.que)); Nativo.revisar().then(() => { Avisos.seguir(); if (modo === 'mas') Mas.pantalla(); });
  consultar();
  fetch('version.json').then(r => r.json()).then(v => { version = v.version; for (const e of document.querySelectorAll('.version')) e.textContent = `Versión ${version}`; });
  fetch('app/lista').then(r => r.json()).then(v => { nativo = v.nativo; Viaje.conUbicacion(nativo >= 3); Mas.conUbicacion(nativo >= 3); $('cerca').hidden = nativo < 3; }).catch(() => {}).then(buscarVersion);
});
