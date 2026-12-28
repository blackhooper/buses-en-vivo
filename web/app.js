const CADA = 30, BUS_VIEJO = 300, FEED_VIEJO = 180; // segundos
const TIPO = { 1: 'TransMilenio troncal', 6: 'Dual', 3: 'SITP urbano', 2: 'Alimentador', 4: 'SITP complementario', 5: 'SITP especial', 7: 'TransMiCable' };
const $ = id => document.getElementById(id), ahora = () => Date.now() / 1000;
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
let base, porId = {}, ruta = null, feed = null, error = '', pidiendo = false, ultimoIntento = 0;
let favs = new Set(leer('favoritas', [])), filtro = leer('filtro', 'todas'), encontradas = [], mostradas = 0;
let version = '…', nativo = 0, avisoVersion = '', ultimaBusqueda = 0, tocada = false;
const GRUPOS = { todas: null, tm: [1, 6], sitp: [3, 4, 5], alim: [2, 7] };

const mapa = L.map('mapa', { zoomControl: false, zoomSnap: 0 }).setView([4.65, -74.1], 12);
const calles = L.tileLayer('tiles/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap', updateWhenZooming: false, updateWhenIdle: true, keepBuffer: 1 }); // se agrega al abrir la primera pantalla con mapa
const propio = capaPropia(mapa, () => { const t = document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro'; return Contraste.si() ? `contraste-${t}` : Extra.mapa(t); }, () => Math.max(Contraste.si() ? 1.2 : 1, Math.min(1.5, Tamano.elegido())));
let sinCalles = 0; // pedazos seguidos que no llegaron: si pasan de tres, sigue con el mapa propio
const conPropio = () => leer('mapa', 'actual') === 'nuevo' || Contraste.si() || sinCalles > 3;
/** Pone el mapa elegido en Ajustes. El propio también entra solo cuando el otro no responde y en alto contraste, porque del otro no se pueden cambiar los colores ni agrandar los nombres. */
function ponerFondo() {
  const quiere = conPropio() ? propio : calles, otro = quiere === propio ? calles : propio; if (mapa.hasLayer(quiere)) return;
  if (quiere === calles) { otro.remove(); calles.addTo(mapa); return; }
  propio.cargar().then(() => { if (conPropio()) { calles.remove(); propio.addTo(mapa); } }).catch(() => { if (!mapa.hasLayer(calles)) calles.addTo(mapa); });
}
calles.on('tileload', () => { sinCalles = 0; }).on('tileerror', () => { if (++sinCalles === 4) ponerFondo(); });
addEventListener('online', () => { if (sinCalles > 3) { sinCalles = 0; if (mapa.hasLayer(propio)) ponerFondo(); } });
mapa.attributionControl.setPrefix('');
/** En alto contraste, cada línea y cada parada del mapa va sin transparencia y con un filo negro (blanco en la oscura): un amarillo sobre blanco no se ve, por grueso que sea. */
for (const [Clase, copia] of [[L.Polyline, (l, o) => L.polyline(l.getLatLngs(), o)], [L.CircleMarker, (l, o) => L.circleMarker(l.getLatLng(), { ...o, radius: l.getRadius(), fill: false })]]) Clase.addInitHook(function () {
  const o = this.options; if (o.filo || o.className === 'a-pie' || this instanceof L.Circle || this instanceof L.Polygon) return; let filo = null, antes;
  this.on('add', () => {
    if (!Contraste.si()) return; antes = { opacity: o.opacity, weight: o.weight }; this.setStyle({ opacity: 1, weight: o.opacity < .6 ? o.weight - 2 : o.weight }); // la que iba más clara, ahora va más delgada
    filo = copia(this, { filo: true, renderer: o.renderer, interactive: false, color: colorTinta(), weight: o.weight + 4, dashArray: o.dashArray }).addTo(this._map).bringToBack();
  }).on('remove', () => { if (filo) { filo.remove(); filo = null; Object.assign(o, antes); } });
});
const capaRuta = L.layerGroup().addTo(mapa), capaBuses = L.layerGroup().addTo(mapa), marcas = new Map();

const hora = s => new Date(s * 1000).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', second: '2-digit' });
const hace = s => s < 5 ? 'ahora mismo' : s < 90 ? `hace ${Math.round(s)} s` : s < 5400 ? `hace ${Math.round(s / 60)} min` : `hace ${Math.round(s / 3600)} h`;
/** El color principal de la app. */
const colorPrincipal = () => getComputedStyle(document.documentElement).getPropertyValue('--principal').trim(), colorTinta = () => getComputedStyle(document.documentElement).getPropertyValue('--tinta').trim();
function nodo(tag, clase, texto) { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; }
function decodificar(s) {
  const out = []; let i = 0, a = 0, o = 0;
  const n = () => { let r = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { a += n(); o += n(); out.push([a / 1e5, o / 1e5]); }
  return out;
}
const ubicado = b => b.lat > 3.7 && b.lat < 5.3 && b.lon > -74.9 && b.lon < -73.5;
const reciente = b => ubicado(b) && b.hora && feed.hora - b.hora <= BUS_VIEJO;
let modo = 'inicio'; // inicio, viaje, mapa, buscar, rutas (una sola) o avisos
const conMapa = () => modo === 'viaje' || modo === 'mapa' || modo === 'rutas';
/** Una misma ruta puede venir con varios códigos: los últimos buses de la noche, ciclovía, un solo sentido. Son la misma si comparten letrero, servicio y al menos la mitad de las paradas. */
const familias = new Map();
function familia(id) {
  if (!familias.has(id)) {
    const r = porId[id], mias = new Set(r[5]), clase = x => x[3] === 6 ? 1 : x[3];
    familias.set(id, base.rutas.filter(x => x === r || hermanas(id).includes(x[0]) || clase(x) === clase(r) && x[6].some(l => r[6].includes(l)) && new Set(x[5].filter(p => mias.has(p))).size >= Math.min(mias.size, new Set(x[5]).size) / 2).map(x => x[0]));
  }
  return familias.get(id);
}
/** Los códigos que se muestran como una sola ruta, con el principal de primero. Ver grupos.js. */
let grupos = [], lugarDe = new Map();
const hermanas = id => lugarDe.has(id) ? grupos[lugarDe.get(id)].map(i => base.rutas[i][0]) : [id], principal = id => porId[hermanas(id)[0]];
const esFavorita = id => hermanas(id).some(x => favs.has(x));
const favoritas = () => [...new Set([...favs].filter(id => porId[id]).map(principal))];
function guardarFavs(ids) { favs = new Set(ids); guardar('favoritas', [...favs]); Avisos.seguir(); Salidas.enviar(); }
/** Abre la ruta con el código que está saliendo a esta hora: de ahí salen sus paradas y sus vagones. */
function abrirRuta(r) { ruta = Mapa.vigente(r); cambiarModo('rutas'); }
const rutasVisibles = () => modo === 'mapa' || quietos() ? new Set() : modo === 'rutas' ? new Set(ruta ? familia(ruta[0]) : []) : Viaje.rutas();
const CERCA = 15; // acercamiento desde el que el mapa muestra todos los buses
const quietos = () => !conMapa() || modo === 'mapa' && Mapa.sinBuses();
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
const nombre = r => partesDe(r).map(s => hermanas(r[0]).length > 1 ? s.replace(/ (Ciclovía|Festivo|Extensión|AM|PM)$/, '') : s).join(' ↔ ');
/** "7 de Agosto → San Mateo" en las troncales, donde la ida y la vuelta son rutas distintas. */
function recorrido(r) {
  const e = base.paradas[r[5][0]][4], n = nombre(r); if (![1, 6].includes(r[3]) || e < 0 || n.includes('↔')) return n;
  const de = limpiarDestino(base.estaciones[e][0].split(/ [-–] /)[0]); return plano(de) === plano(n) ? n : `${de} → ${n}`;
}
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
  for (const o of Mapa.otras(ruta)) L.polyline(decodificar(o[4]), { color, weight: 5, opacity: .45 }).addTo(capaRuta);
  mapa.fitBounds(linea.getBounds(), { paddingTopLeft: [20, 130], paddingBottomRight: [66, 50] });
  Avisos.enRuta(id); pintar();
}

// Los buses simulados con el horario titilan, todos a la vez, y con ellos el botón de la última actualización.
const BUS = 'M6 3h12a2 2 0 0 1 2 2v12a2 2 0 0 1-1 1.7V21h-3v-2H8v2H5v-2.3A2 2 0 0 1 4 17V5a2 2 0 0 1 2-2zm0 3v6h12V6zm1.5 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z';
function dibujoBus(color, tam) {
  const d = nodo('div', 'bus'); d.style.cssText = `width:${tam}px;height:${tam}px;background:${color = Colores.fondo(color)}`;
  d.innerHTML = `<svg style="fill:${Colores.tinta(color)}" viewBox="0 0 24 24"><path d="${BUS}"/></svg>`; return d;
}
const quieta = matchMedia('(prefers-reduced-motion: reduce)');
/** Titileo suave. Todo lo que titila va al mismo ritmo porque comparte el comienzo. Con "reducir movimiento" queda una marca fija. */
function titilar(e, si) {
  const fijo = si && quieta.matches; e.classList.toggle('titila-fijo', fijo);
  if (si && !fijo) { if (!e.titileo) { e.titileo = e.animate([{ opacity: 1 }, { opacity: 1, offset: .35 }, { opacity: .35, offset: .7 }, { opacity: 1 }], { duration: 2400, iterations: Infinity, easing: 'ease-in-out' }); e.titileo.startTime = 0; } }
  else if (e.titileo) { e.titileo.cancel(); e.titileo = null; }
}
mapa.createPane('simulados').style.zIndex = 590; // una sola capa que titila: cuesta lo mismo con un bus que con cien
mapa.createPane('horario').style.zIndex = 580;
let hayTitilando = false;
function revisarTitileo() {
  const c = mapa.getBounds(); hayTitilando = false;
  for (const m of marcas.values()) if (m.bus.viaje && !soloHorario(m.bus) && c.contains(m.getLatLng())) { hayTitilando = true; break; }
  titilar(mapa.getPane('simulados'), hayTitilando); estado();
}
/** Hay posiciones en vivo de ahora. TransMilenio a veces publica un archivo recién hecho pero sin ningún bus: ese no cuenta. */
const alDia = () => !!feed && ahora() - feed.hora <= FEED_VIEJO && feed.buses.some(reciente);
/** Hora de la última posición real recibida; se recuerda al cerrar la app. 0 si no hay o ya es de otra jornada. */
let ultimaPosicion = leer('ultimaPosicion', 0);
function anotarPosicion() { const h = Math.max(0, ...feed.buses.filter(b => ubicado(b) && b.hora <= feed.hora + 60).map(b => b.hora)); if (h > ultimaPosicion) guardar('ultimaPosicion', ultimaPosicion = h); }
const posicionReal = () => ahora() - ultimaPosicion < 12 * 3600 ? ultimaPosicion : 0;
let deHorario = [], claveHorario = '';
const SALTO = .5; // cada cuánto se mueve, en unidades de 10 s, un bus del que solo se sabe el horario
/** Bus de la última hora de la ruta sin ninguno en vivo: transparente, con letrero y a saltos, porque nadie lo está rastreando. */
const soloHorario = b => !!b.viaje && b.viaje.momento === 'cierre';
/** Buses del horario para las rutas a la vista. En horas normales, solo si TransMilenio no manda posiciones: si manda las de otras rutas y no las de esta, lo más probable es que no haya. Al cierre, si la ruta no tiene ninguno en vivo. */
function simulados() {
  if (!feed && !error || modo === 'mapa' && mapa.getZoom() < TODOS || quietos()) return [];
  const hay = alDia(), conVivo = new Set(hay ? feed.buses.filter(b => porId[b.ruta] && reciente(b)).flatMap(b => familia(b.ruta)) : []);
  const ver = [...(modo === 'mapa' ? Mapa.rutasALaVista() : rutasVisibles())].filter(id => porId[id] && porId[id][3] !== 7 && !conVivo.has(id));
  const { fecha, t } = Mapa.ahoraT(), k = `${ver.join()}|${fecha}|${Math.floor(t / 6)}`;
  if (k !== claveHorario) { claveHorario = k; deHorario = Mapa.enLaCalle(ver, fecha, t, 7); }
  return deHorario.filter(v => v.momento === 'cierre' || v.momento === 'normal' && !hay);
}
function globoBus(x) {
  const d = nodo('div'), r = porId[x.ruta], titulo = t => { const b = nodo('b'); b.append(Colores.insignia(r), ` ${t}`); return b; };
  if (soloHorario(x)) d.append(titulo('solo horario'), nodo('div', '', 'No se está rastreando ningún bus de esta ruta.'));
  else if (x.viaje) d.append(titulo('simulado'), nodo('div', '', 'Va según el horario.'));
  else { d.append(titulo(`bus ${x.etiqueta || x.placa || x.id}`)); if (x.placa && x.placa !== x.etiqueta) d.append(nodo('div', '', `Placa ${x.placa}`)); d.append(nodo('div', '', `En vivo. Último reporte: ${hora(x.hora)} (${hace(ahora() - x.hora)}).`)); }
  return d;
}
const deLejos = () => mapa.getZoom() < 14;
function pintar() {
  if (base && (conMapa() || marcas.size)) {
    if (modo === 'rutas' && ruta) Avisos.enRuta(ruta[0]);
    const cuadro = mapa.getBounds().pad(.15), fuera = m => modo === 'mapa' && !cuadro.contains(m.getLatLng());
    const vistos = new Set(), rs = rutasVisibles(), tam = modo === 'mapa' ? 28 : deLejos() ? 11 : 24;
    const reales = alDia() && !quietos() ? feed.buses.filter(b => porId[b.ruta] && reciente(b) && (modo === 'mapa' ? enPantalla(b) : rs.has(b.ruta))) : [];
    for (const b of [...reales, ...simulados().map(v => ({ id: v.id, ruta: base.rutas[v.ruta][0], viaje: v }))]) {
      let m = marcas.get(b.id); if (m && (m.tam !== tam || m.bus.ruta !== b.ruta || soloHorario(m.bus) !== soloHorario(b))) { capaBuses.removeLayer(m); marcas.delete(b.id); m = null; }
      if (!m) {
        m = L.marker([0, 0], { pane: soloHorario(b) ? 'horario' : b.viaje ? 'simulados' : 'markerPane', zIndexOffset: b.viaje ? 500 : 1000, title: soloHorario(b) ? 'Solo horario' : b.viaje ? 'Bus simulado' : 'Bus en vivo', icon: L.divIcon({ className: soloHorario(b) ? '' : 'mueve', iconSize: [tam, tam], html: nodo('div', soloHorario(b) ? 'caja solo-horario' : 'caja') }) });
        m.tam = tam; m.caja = m.options.icon.options.html; m.bus = b; if (!ponerBus(m) || fuera(m)) continue; m.bindPopup(() => globoBus(m.bus), { autoPanPaddingTopLeft: [10, 260], autoPanPaddingBottomRight: [10, 80] }); m.addTo(capaBuses); marcas.set(b.id, m);
      }
      m.bus = b; if (ponerBus(m) && !fuera(m)) vistos.add(b.id);
    }
    for (const [id, m] of marcas) if (!vistos.has(id)) { capaBuses.removeLayer(m); marcas.delete(id); }
    separarLetreros();
  }
  revisarTitileo();
}
/** Pone el bus donde va ahora. Devuelve false si ya no está en la calle. */
function ponerBus(m) {
  const b = m.bus, { s, r } = Mapa.metros(b);
  if (s === null) { if (b.viaje) return false; m.s = null; m.setLatLng([b.lat, b.lon]); vestir(m); return true; }
  if (soloHorario(b)) { m.s = s; m.setLatLng(Mapa.punto(r, s)); vestir(m, r); return true; }
  const d = s - m.s; // se acerca de a poco a la posición nueva; si se había adelantado, espera
  m.s = m.s == null || Math.abs(d) > 800 ? s : d >= 0 ? m.s + Math.min(d, 20 + d * .3) : d < -150 ? m.s + d * .3 : m.s;
  m.setLatLng(Mapa.punto(r, m.s)); vestir(m, r); return true;
}
// Hojas bus-TIPO.png, de herramientas/modelos: 24 rumbos cada 15 grados (el primero al norte, en sentido horario) y dos filas; se usa la primera.
const LARGO = { biarticulado: 19.6, dualArticulado: 14.3, dual: 9.4, alimentador: 8.8, urbano: 8.8, complementario: 7.8, especial: 7.2 }; // en unidades del modelo; el cuadro mide 26
const TAMANO = { 11: 36, 12: 42, 13: 48, 14: 54, 15: 58, 16: 64, 17: 84, 18: 108 }; // lado del cuadro en pantalla según el acercamiento
/** Modelo de una ruta. Los datos en vivo no dicen el tipo de bus: sale del servicio. En las troncales va el biarticulado, que es la mayoría de esa flota. */
const modeloDe = r => r[3] === 6 ? r[6].some(l => /^[FZ]+63$/.test(l)) ? 'dualArticulado' : 'dual' : { 1: 'biarticulado', 2: 'alimentador', 3: 'urbano', 4: 'complementario', 5: 'especial' }[r[3]];
/** Letrero de la ruta sobre el bus. El que no se está rastreando lo dice ahí mismo. */
function ponerLetrero(m, ru, color) {
  const solo = soloHorario(m.bus), l = m.letrero = nodo('span', 'letrero-bus', letrero(ru));
  l.style.background = Colores.fondo(color); l.style.color = Colores.tinta(color); if (solo) l.append(nodo('small', '', 'Solo horario'));
  m.ancho = letrero(ru).length * 7 + 14 + (solo ? 74 : 0); l.hidden = true; return l;
}
/** De cerca, el modelo 3D girado según el recorrido; de lejos o si no se sabe hacia dónde va, el ícono simple. Solo toca la página si cambió algo. */
function vestir(m, r) {
  const b = m.bus, z = Math.min(18, Math.floor(mapa.getZoom())), lado = m.s == null || modo === 'mapa' && z < TODOS ? 0 : TAMANO[Math.max(11, z)], ru = porId[b.ruta], tipo = lado && modeloDe(ru), color = Colores.de(ru);
  if (!tipo) {
    if (m.vista !== 'icono') { m.vista = 'icono'; m.lado = 0; m.letrero = null; m.caja.replaceChildren(dibujoBus(color, m.tam)); if (soloHorario(b)) { m.caja.append(ponerLetrero(m, ru, color)); m.sube = m.tam / 2 + 3; m.letrero.style.transform = `translate(-50%, -100%) translateY(${-m.sube}px)`; } }
    return;
  }
  // El rumbo es el de la calle bajo todo el largo del bus dibujado, así no brinca en cada quiebre de la línea.
  const media = LARGO[tipo] / 26 * lado / 2 * 156543 * Math.cos(4.65 * Math.PI / 180) / 2 ** mapa.getZoom(), p = Mapa.punto(r, m.s + media), q = Mapa.punto(r, m.s - media), n = p[0] - q[0], o = (p[1] - q[1]) * .9967;
  const g = n || o ? (Math.round(Math.atan2(o, n) * 12 / Math.PI) + 24) % 24 : m.giro || 0, vista = `${lado}|${g}`; if (m.vista === vista) return;
  if (!m.letrero || m.vista === 'icono') {
    m.caja.replaceChildren(nodo('i', `modelo ${tipo}`), ponerLetrero(m, ru, color));
  }
  const a = g * Math.PI / 12, u = lado / 26, carril = 1.95 * u, d = m.caja.firstChild; // cada sentido por su derecha, para que no se monten los que se cruzan
  if (m.lado !== lado) { m.lado = lado; d.style.width = d.style.height = lado + 'px'; d.style.margin = -lado / 2 + 'px'; d.style.backgroundSize = `${lado * 24}px ${lado * 2}px`; }
  d.style.backgroundPosition = `${-g * lado}px 0`; d.style.transform = `translate(${Math.round(Math.cos(a) * carril)}px, ${Math.round(Math.sin(a) * carril)}px)`;
  m.sube = Math.round((Math.abs(Math.cos(a)) * LARGO[tipo] / 2 + Math.abs(Math.sin(a)) * 1.7 + 2.9) * u - Math.sin(a) * carril + 2);
  m.letrero.style.transform = `translate(-50%, -100%) translateY(${-m.sube}px)`; m.vista = vista; m.giro = g;
}
/** Al ver una ruta de lejos, donde los modelos se montarían queda uno, y al acercarse salen los demás. El que ya se veía va primero, para que no salten. */
function separarModelos() {
  const lejos = modo !== 'mapa' && mapa.getZoom() < 15, puestos = []; if (!lejos && !hayTapados) return; hayTapados = lejos;
  for (const m of [...marcas.values()].filter(m => m.lado).sort((a, b) => !!a.tapado - !!b.tapado || !!a.bus.viaje - !!b.bus.viaje)) {
    const p = mapa.latLngToLayerPoint(m.getLatLng()), choca = lejos && puestos.some(q => Math.hypot(q.x - p.x, q.y - p.y) < m.lado * .95);
    if (!choca) puestos.push(p); m.tapado = choca; m.getElement().classList.toggle('tapado', choca);
  }
}
let hayTapados = false;
/** Donde los letreros se montarían, queda uno. Los que ya se veían y los de buses en vivo van primero. */
function separarLetreros() {
  separarModelos();
  const puestos = [], turno = m => (m.letrero.hidden ? 2 : 0) + (m.bus.viaje ? 1 : 0);
  for (const m of [...marcas.values()].filter(m => m.letrero && !(m.lado && m.tapado)).sort((a, b) => turno(a) - turno(b))) {
    const p = mapa.latLngToLayerPoint(m.getLatLng()), y = p.y - m.sube, a = m.ancho / 2, choca = m.lado > 0 && mapa.getZoom() < 13 || puestos.some(q => Math.abs(q.y - y) < 19 && Math.abs(q.x - p.x) < q.a + a);
    if (m.letrero.hidden !== choca) m.letrero.hidden = choca; if (!choca) puestos.push({ x: p.x, y, a });
  }
}
function mover() { if (document.hidden || !marcas.size) return; for (const [id, m] of marcas) if (!ponerBus(m)) { capaBuses.removeLayer(m); marcas.delete(id); } separarLetreros(); revisarTitileo(); }
const lejania = () => $('mapa').classList.toggle('lejos', deLejos()); mapa.on('zoomend', lejania); lejania(); mapa.on('zoomend', () => { if (base && (modo === 'viaje' || modo === 'rutas')) pintar(); else mover(); });
mapa.on('zoomstart', () => $('mapa').classList.add('acercando')); mapa.on('zoomend', () => setTimeout(() => $('mapa').classList.remove('acercando'), 50));

/** Botón redondo que pasa de verde a rojo según la edad del dato, entre `bien` y `mal` segundos. Al tocarlo muestra la hora y, antes, el texto. */
const vistos = {};
function semaforo(b, clave, dato, bien, mal, texto = '') {
  const edad = dato ? ahora() - dato : 0, tono = dato ? Math.round(140 * (1 - Math.min(1, Math.max(0, (edad - bien) / (mal - bien))))) : 0;
  const vacio = clave === 'buses' && !dato && !!feed && !error, cuando = dato ? `Última actualización: ${hora(dato)}` : vacio ? 'Sin posiciones en vivo' : error ? 'Sin conexión con TransMilenio' : 'Cargando…', abierto = vistos[clave] > ahora();
  b.className = 'estado semaforo'; b.style.setProperty('--tono', dato || error || vacio ? `hsl(${tono} 75% 38%)` : '#8a94a3'); b.dataset.nivel = tono > 90 || !(dato || error || vacio) ? 'bien' : tono > 30 ? 'medio' : 'mal';
  if (b.getAttribute('aria-label') !== cuando + (texto && '. ' + texto)) b.setAttribute('aria-label', cuando + (texto && '. ' + texto));
  const t = abierto ? [texto && dato ? `${texto} · ${hora(dato)}` : cuando, clave === 'buses' && hayTitilando ? 'Los que titilan son simulados' : ''].filter(Boolean).join('. ') : ''; b.classList.toggle('solo', !t);
  if (!b.firstChild) b.append(nodo('i'), nodo('span')); if (b.lastChild.textContent !== t) b.lastChild.textContent = t;
  b.onclick = () => { vistos[clave] = vistos[clave] > ahora() ? 0 : ahora() + 5; semaforo(b, clave, dato, bien, mal, texto); };
  return b;
}

function estado() {
  const rs = rutasVisibles(), n = alDia() ? [...rs].reduce((t, id) => t + deRuta(id).length, 0) : 0;
  $('estado').hidden = modo === 'mapa' && Mapa.sinBuses();
  semaforo($('estado'), 'buses', feed || error ? posicionReal() : 0, 60, 480, modo === 'mapa' || !rs.size || !alDia() ? '' : n ? `${n === 1 ? '1 bus' : `${n} buses`} en vivo` : '');
  titilar($('estado').firstChild, hayTitilando && !$('estado').hidden);
  $('datos').hidden ? titilar($('muestraSimulado').firstChild, false) : detalle(); // fuera de la vista no gasta
}

function detalle() {
  titilar($('muestraSimulado').firstChild, true);
  const f = [['Versión de la app', version + (nativo ? ` (instalador ${nativo})` : '')], ['Actualizaciones', avisoVersion || '…'], ['Rutas y paradas del', base ? base.fecha : '…'], ['Último intento', ultimoIntento ? hora(ultimoIntento) : '…'], ['Resultado', error || (feed ? 'Bien' : 'Consultando')]];
  if (feed) {
    const rec = feed.buses.filter(reciente), con = feed.buses.filter(b => b.ruta), ok = con.filter(b => porId[b.ruta]);
    const sin = {}; for (const b of rec) if (!porId[b.ruta]) sin[b.ruta || 'sin ruta'] = (sin[b.ruta || 'sin ruta'] || 0) + 1;
    f.push(['Hora de los datos', `${hora(feed.hora)} (${hace(ahora() - feed.hora)})`], ['Última posición real', posicionReal() ? hora(ultimaPosicion) : 'Ninguna'], ['Tamaño del archivo', `${feed.bytes.toLocaleString('es-CO')} bytes, ${feed.entidades} registros`], ['Buses en el archivo', feed.buses.length],
      ['Con posición de los últimos 5 min', rec.length], ['Sin posición reciente (ocultos)', feed.buses.length - rec.length],
      ['Buses con ruta conocida', con.length ? `${ok.length} de ${con.length} (${Math.floor(ok.length / con.length * 100)}\u00a0%)` : '0'],
      ['Buses sin cruzar', Object.entries(sin).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} (${n})`).join(', ') || 'Ninguno'],
      ['Rutas con buses ahora', new Set(rec.map(b => b.ruta).filter(r => porId[r])).size]);
  }
  $('copiarLectura').hidden = !leer('ultimaLectura', null);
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
  const dice = r => hermanas(r[0]).some(id => plano(porId[id][1] + ' ' + porId[id][2]).includes(q));
  encontradas = base.rutas.filter(r => principal(r[0]) === r && (!g || g.includes(r[3])) && (!q || dice(r))).sort((a, b) =>
    punt(a) - punt(b) || esFavorita(b[0]) - esFavorita(a[0]) || (orden[a[3]] ?? 4) - (orden[b[3]] ?? 4) || a[1].localeCompare(b[1], 'es', { numeric: true }));
  if (q) { // con algo escrito, también estaciones y paradas: después de las rutas que se llaman así
    const ps = filtro === 'alim' ? [] : Viaje.paradas(q).filter(l => filtro === 'todas' || (l.estacion >= 0) === (filtro === 'tm')), i = encontradas.findIndex(r => punt(r) === 2), k = i < 0 ? encontradas.length : i, n = encontradas.length, corte = ps.length > 8 && k < n ? 8 : 60;
    if (ps.length) encontradas = [...encontradas.slice(0, k), 'Estaciones y paradas', ...ps.slice(0, corte), ...(k < n ? ['Rutas con ese destino'] : []), ...encontradas.slice(k)];
  }
  mostradas = 0; $('resultados').replaceChildren(); $('lista').scrollTop = 0;
  for (const b of document.querySelectorAll('#filtros button')) b.setAttribute('aria-pressed', b.dataset.g === filtro);
  const total = encontradas.filter(r => Array.isArray(r)).length; $('cuantas').textContent = total === 1 ? '1 ruta' : `${total.toLocaleString('es-CO')} rutas`;
  if (!encontradas.length) $('resultados').append(nodo('li', 'vacio', 'No encontré rutas ni paradas con ese nombre. Prueba con el código o el destino, o toca Todas.'));
  mostrarMas(n);
}
let cuentas = {};
function mostrarMas(n = cuentas) {
  cuentas = n;
  $('resultados').append(...encontradas.slice(mostradas, mostradas += 60).map(r => {
    if (typeof r === 'string') return nodo('li', 'grupo', r);
    if (!Array.isArray(r)) { const { busca, codigo, ...l } = r, li = nodo('li'), b = nodo('button', 'ir'), t = nodo('span', 'txt', l.nombre); t.append(nodo('small', '', l.tipo)); b.append(Colores.lugar(l), t); b.onclick = () => Mapa.abrir(l); li.append(b, Favoritos.estrella('parada', l)); return li; }
    const li = nodo('li'), ir = nodo('button', 'ir'), p = nodo('span', 'placa', letrero(r)), t = nodo('span', 'txt', recorrido(r)), van = hermanas(r[0]).reduce((s, id) => s + (n[id] || 0), 0);
    Colores.pintar(p, r);
    const c = Mapa.cuandoPasa(r);
    t.append(nodo('small', '', TIPO[r[3]] + (alDia() && (c.pasa || van) ? ` · ${van} ${van === 1 ? 'bus' : 'buses'} ahora` : '')));
    if (c.texto && !(van && !c.pasa)) t.append(nodo('small', c.pasa ? '' : 'fin', c.texto));
    ir.append(p, t); ir.onclick = () => abrirRuta(r);
    const f = nodo('button', 'fav', esFavorita(r[0]) ? '★' : '☆'); f.setAttribute('aria-label', `Favorita ${r[1]} ${nombre(r)}`); f.setAttribute('aria-pressed', esFavorita(r[0]));
    f.onclick = () => { const on = !esFavorita(r[0]); guardarFavs([...favs].filter(id => !hermanas(r[0]).includes(id)).concat(on ? r[0] : [])); f.textContent = on ? '★' : '☆'; f.setAttribute('aria-pressed', on); };
    li.append(ir, f); return li;
  }));
}

// Busca la versión publicada. Recién abierta la app, o si la persona lo pidió, se abre sola; si ya la estás usando, avisa en el inicio.
let buscandoVersion = false, pedida = 0; // pedida: hasta cuándo seguir intentando, porque lo publicado tarda unos minutos en llegar a todos los celulares
const ACTUALIZAR = 'Actualizar ahora', mayor = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); return x[0] - y[0] || x[1] - y[1]; };
async function buscarVersion() {
  if (buscandoVersion) return; buscandoVersion = true; ultimaBusqueda = ahora(); avisoVersion = 'Buscando…'; const boton = $('actualizar'), contesta = !!pedida; if (contesta) boton.textContent = 'Buscando…';
  try {
    const r = await fetch('app/buscar', { cache: 'no-store' });
    if (!r.ok) throw Error();
    const v = await r.json();
    if (v.estado === 'nueva') {
      if (!tocada || pedida && !$('datos').hidden) return location.reload();
      avisoVersion = `Lista la ${v.version}`; $('nueva').textContent = `Versión ${v.version} lista. Toca para abrirla`; $('nueva').hidden = false;
    } else if (v.estado === 'instalar-apk') { avisoVersion = `La ${v.version} necesita otro instalador`; pedida = 0; }
    else if (mayor(v.version, version) > 0) { avisoVersion = `La ${v.version} no abrió bien en este celular`; pedida = 0; }
    else avisoVersion = `Tienes la última, ${version} (${hora(ahora())})`;
  } catch (e) { avisoVersion = pedida ? 'No se pudo descargar. Lo intento otra vez en un momento' : 'No se pudo descargar. Revisa el internet'; }
  buscandoVersion = false; boton.textContent = ACTUALIZAR; if (contesta) $('respuestaVersion').textContent = avisoVersion; if (ahora() > pedida) pedida = 0; if (!$('datos').hidden) detalle();
}

/** ya: hacen falta en este momento, sin mirar en qué pantalla se está. */
async function consultar(ya) {
  if (pidiendo || document.hidden || ya !== true && (modo === 'inicio' && !SinMirar.esperaBus() && (!Inicio.esperaBus() || ahora() - ultimoIntento < 60) || base && modo === 'mapa' && Mapa.sinDescarga())) return;
  pidiendo = true; ultimoIntento = ahora();
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 40000);
  try {
    const r = await fetch('vivo/positions.pb', { cache: 'no-store', signal: corte.signal });
    if (!r.ok) throw Error(r.status === 599 ? 'no hay internet o TransMilenio no responde' : `TransMilenio respondió error ${r.status}`);
    const primera = !feed;
    feed = leerFeed(await r.arrayBuffer()); error = ''; anotarPosicion(); Mapa.lectura(feed);
    if (primera && modo === 'buscar' && !$('lista').scrollTop) listar();
  } catch (e) { error = e.name === 'AbortError' ? 'TransMilenio tardó demasiado' : e.message; }
  clearTimeout(reloj); pidiendo = false; pintar(); if (SinMirar.esperaBus()) SinMirar.alDia();
}

/** Ubicación del celular. Bajo techo el GPS puede no contestar: ahí sirve la aproximada, por wifi y antenas. */
function dondeEstoy(bien, mal) {
  const gps = navigator.geolocation, texto = e => e.code === 1 ? 'No diste permiso de ubicación. Puedes activarlo en los ajustes de la app.' : 'No pude ubicarte. Revisa que la ubicación del celular esté encendida.';
  const listo = g => { const { latitude: lat, longitude: lon, accuracy } = g.coords; lat < 4 || lat > 5.2 || lon < -74.6 || lon > -73.7 ? mal('Parece que no estás en Bogotá. Elige una parada o un punto en el mapa.') : (guardar('ubicado', true), bien({ lat, lon, error: Math.round(accuracy) })); };
  let hecho = false, aprox = 0, precisa = true; const una = f => x => { if (!hecho) { hecho = true; f(x); } }, si = una(listo), no = una(e => mal(texto(e)));
  // La aproximada entra si la precisa falla o si pasan 4 segundos; vale la primera que llegue
  const aproximada = () => { if (hecho || aprox) return; aprox = 1; gps.getCurrentPosition(si, e => { aprox = 2; if (!precisa) no(e); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }); };
  gps.getCurrentPosition(si, e => { precisa = false; if (e.code === 1 || aprox === 2) return no(e); aproximada(); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }); setTimeout(aproximada, 4000);
}

function abrirLista() { $('buscar').value = ''; listar(); }
$('elegir').onclick = () => cambiarModo('buscar');
$('cercaLista').onclick = () => { cambiarModo('mapa'); MiLugar.centrar(); };
$('buscar').oninput = listar;
$('lista').onscroll = () => { const l = $('lista'); if (mostradas < encontradas.length && l.scrollTop + l.clientHeight > l.scrollHeight - 600) mostrarMas(); };
for (const b of document.querySelectorAll('#filtros button')) b.onclick = () => { filtro = b.dataset.g; guardar('filtro', filtro); listar(); };
$('cerrarTarjeta').onclick = Tarjeta.cerrar;
$('licencias').ontoggle = () => { const p = $('licencias').querySelector('pre'); if (!p.textContent) fetch('licencias.txt').then(r => r.text()).then(t => { p.textContent = t; }); };
$('nueva').onclick = () => location.reload();
addEventListener('pointerdown', () => { tocada = true; }, true);
for (const id of ['muestraVivo', 'muestraSimulado', 'muestraHorario']) $(id).append(dibujoBus('#e51a23', 32));

$('copiarLectura').onclick = async () => { const b = $('copiarLectura').lastChild, bien = await Tarjeta.alPortapapeles(JSON.stringify(leer('ultimaLectura', null))); b.textContent = bien ? 'Copiada' : 'No pude copiarla'; };
$('cerrarDatos').onclick = () => { $('datos').hidden = true; };
$('actualizar').onclick = () => { pedida = ahora() + 360; $('respuestaVersion').textContent = ''; consultar(); buscarVersion(); };
/** Cierra lo último que se abrió. Devuelve true si había algo. */
const cadenaAtras = () => { if (Escribir.cerrar() || Globito.cerrar() || PorVoz.atras() || Salidas.cerrar()) return true; if (!$('guardar').hidden && Viaje.cerrarPaneles() || Copito.cerrar() || Tarjeta.cerrar() || MiTiquete.cerrar() || Viaje.cerrarPaneles()) return true; if (!$('organizar').hidden) { Favoritos.cerrarOrganizar(); return true; } if (!$('datos').hidden) { $('datos').hidden = true; return true; } if (modo === 'viaje' && Viaje.atras()) return true; if (Mapa.atras()) return true; return volver() || Inicio.cerrar(); };
// La tecla Atrás de Android llama a esto.
window.atras = () => Ayudas.cerrar() || (SinMirar.activo() ? SinMirar.atras() : cadenaAtras());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { consultar(); if (ahora() - ultimaBusqueda > 60) buscarVersion(); } });
let latidos = 0;
setInterval(() => { if (ahora() - ultimoIntento >= CADA) consultar(); else if (!document.hidden && base && ++latidos % 15 === 0) pintar(); else estado(); mover(); Avisos.cadaTanto(); if (!document.hidden && ultimaBusqueda && ahora() - ultimaBusqueda > (pedida ? 30 : 300)) buscarVersion(); }, 1000);

/** Lo que se tocó en una notificación o en el widget. */
function irA(que) {
  if (SinMirar.activo()) { if (que) PantallasSinMirar.irA(que); }
  else if (que === 'avisos') cambiarModo('avisos');
  else if (que === 'favoritos') { cambiarModo('inicio'); if (Favoritos.masUsados(1).length) Favoritos.organizar(); }
  else if (que === 'tarjeta') { cambiarModo('inicio'); Tarjeta.abrir('recargar'); }
  else if (/^fav\//.test(que)) { cambiarModo('inicio'); Favoritos.abrirId(que.slice(4)); }
  else if (que === 'tiquete') { cambiarModo('inicio'); Nativo.revisar().then(MiTiquete.abrir); }
  else if (que === 'viaje') Nativo.revisar().then(() => Viaje.abrirActivo() || cambiarModo(Viaje.hayViaje() ? 'viaje' : 'inicio'));
  else if (/^ruta\//.test(que) && porId[que.slice(5)]) abrirRuta(porId[que.slice(5)]);
}

const camino = []; let vistaMapa = null; // pantallas por las que se pasó, para la flecha y la tecla Atrás
function cambiarModo(m, atras) {
  if (!base) return; const antes = modo, otra = m !== antes;
  if (otra) {
    capaBuses.clearLayers(); marcas.clear(); if (antes === 'mapa') vistaMapa = Mapa.recordar(); Inicio.cerrar();
    if (!atras) { const i = camino.indexOf(m); if (i >= 0) camino.length = i; else camino.push(antes); } if (m === 'inicio') camino.length = 0;
  }
  Mapa.cerrar(); modo = m; document.body.dataset.modo = m; MiLugar.revisar();
  if (conMapa()) { mapa.invalidateSize({ animate: false }); ponerFondo(); if (feed && !error && ahora() - ultimoIntento > FEED_VIEJO) { feed = null; error = ''; } } // lo que se descargó hace rato no se muestra
  $('lista').hidden = m !== 'buscar'; $('avisos').hidden = m !== 'avisos';
  if (m === 'avisos') Avisos.pantalla(); if (m === 'buscar' && !atras) abrirLista(); if (m === 'inicio') Inicio.pintar();
  Viaje.ponerReloj(); m === 'viaje' ? Viaje.mostrar() : Viaje.ocultar();
  m === 'mapa' ? Mapa.mostrar() : Mapa.ocultar();
  if (m === 'rutas') { capaRuta.addTo(mapa); if (ruta) elegir(ruta[0]); } else capaRuta.remove();
  if (atras && m === 'mapa' && vistaMapa) Mapa.volverA(vistaMapa);
  pintar();
}
/** Vuelve a la pantalla anterior. false si ya está en el inicio. */
function volver() { if (modo === 'inicio') return false; cambiarModo(camino.pop() || 'inicio', true); return true; }
for (const b of document.querySelectorAll('.volver:not(#verAjustes)')) b.onclick = () => { if (!(modo === 'viaje' && Viaje.atras())) volver(); };

const extra = Extra.iniciar();
Promise.all(['rutas.json', 'viajes.json', 'servicios.json', 'futuras.json', 'accesos.json'].map(u => fetch(u).then(r => r.json()))).then(([d, horarios, servicios, futuras, accesos]) => {
  base = d; for (const r of d.rutas) porId[r[0]] = r;
  ruta = porId[leer('ruta', null)] || null;
  grupos = crearGrupos(base.rutas, partesDe); lugarDe = new Map(base.rutas.map((r, i) => [r[0], i]));
  const plan = crearPlaneador(base, horarios, i => grupos[i]);
  Mas.iniciar(servicios); Avisos.iniciar(); Viaje.iniciar(plan, accesos); Mapa.iniciar(plan, futuras); Salidas.iniciar(plan); PorVoz.iniciar(plan, accesos); MiTiquete.iniciar(plan); Inicio.iniciar(); Inicio.pintar(); Viaje.ponerReloj();
  const que = location.hash.slice(1), sinMirar = leer('sinMirar', false); if (!sinMirar) irA(que); Nativo.al('abrir', o => irA(o.que));
  Promise.all([Nativo.revisar(), extra]).then(() => {
    if (sinMirar && SinMirar.puede()) { if (que) { SinMirar.prender(true); irA(que); } else SinMirar.empezar('Buses en vivo.'); } else if (sinMirar) { delete document.documentElement.dataset.sinMirar; irA(que); }
    Copito.enMapa(); PorVoz.retomar(); MiTiquete.recoger(); Avisos.seguir(); Inicio.pintar(); Salidas.enviar(); if (!SinMirar.activo() && !Ayudas.preguntar()) CopitoHabla.abrir();
  });
  fetch('version.json').then(r => r.json()).then(v => { version = v.version; for (const e of document.querySelectorAll('.version')) e.textContent = `Versión ${version}`; Inicio.pintar(); });
  fetch('app/lista').then(r => r.json()).then(v => { nativo = v.nativo; Viaje.conUbicacion(nativo >= 3); $('cercaLista').hidden = nativo < 3; MiLugar.mostrar(nativo >= 3); }).catch(() => {}).then(buscarVersion);
});
