// Inicio: a dónde vas, lo preferido, y lo demás en opciones que se abren ahí mismo. No dibuja el mapa ni descarga posiciones.
const Inicio = (() => {
  const el = id => document.getElementById(id);
  const DIBUJO = { lugar: '<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>', viaje: '<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6"/>', parada: '<path d="M6 3v18M6 4h12v8H6"/>' };
  const icono = k => { const t = document.createElement('template'); t.innerHTML = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${DIBUJO[k]}</svg>`; return t.content.firstChild; };

  /** Abre o cierra un bloque. Tarjeta y Avisos no quedan abiertos a la vez. */
  function desplegar(caja, boton, si = !caja.classList.contains('abierto')) {
    if (si && caja.classList.contains('bloque')) for (const b of ['verTarjeta', 'verAvisos']) if (el(b) !== boton) desplegar(el(b).parentNode, el(b), false);
    caja.classList.toggle('abierto', si); boton.setAttribute('aria-expanded', si);
    // Si lo abierto queda por debajo de la pantalla, sube lo justo para verlo.
    if (si) setTimeout(() => { if (caja.classList.contains('abierto') && caja.isConnected) caja.scrollIntoView({ block: 'nearest', behavior: quieta.matches ? 'auto' : 'smooth' }); }, 260);
  }
  const botonesDe = l => { const d = nodo('div', 'botones'); for (const [t, al, c] of l) { const b = nodo('button', c || '', t); b.onclick = al; d.append(b); } return d; };

  /** Una tira de botones con su título. mas: [texto, qué hace] para agregar uno. */
  function tira(titulo, cual, botones, mas) {
    const c = nodo('div', 'preferidos-cab'), d = nodo('div', 'tira'); c.append(nodo('span', '', titulo)); d.setAttribute('role', 'group'); d.setAttribute('aria-label', titulo);
    if (botones.length) { const e = nodo('button', '', 'Editar'); e.setAttribute('aria-label', `Editar ${titulo.toLowerCase()}`); e.onclick = () => Favoritos.organizar(cual); c.append(e); }
    d.append(...botones); if (mas) { const b = nodo('button', 'mas', botones.length ? '+' : mas[0]); b.setAttribute('aria-label', mas[0]); b.onclick = mas[1]; d.append(b); }
    return [c, d];
  }
  function preferidos() {
    const boton = (k, x, al) => { const b = nodo('button'); b.append(icono(k), nodo('span', '', x.nombre)); b.onclick = al; return b; };
    const lugares = Favoritos.lista('lugar').map(l => boton('lugar', l, () => Viaje.ir(l)));
    const rutas = Favoritos.lista('viaje').map(v => boton('viaje', v, () => Viaje.cargar(v)));
    const buses = [...favs].map(id => porId[id]).filter(Boolean).map(r => { const b = nodo('button'); b.append(Colores.pintar(nodo('span', 'placa', letrero(r)), r)); b.setAttribute('aria-label', `Bus ${letrero(r)} ${nombre(r)}`); b.onclick = () => { ruta = r; cambiarModo('rutas'); }; return b; });
    const paradas = Favoritos.lista('parada').map(l => boton('parada', l, () => l.estacion >= 0 || l.parada >= 0 ? Mapa.abrir(l) : Viaje.ir(l)));
    el('preferidos').replaceChildren(...tira('Tus lugares', 'lugar', lugares, ['+ Agregar lugar', Viaje.nuevoLugar]), ...tira('Tus rutas', 'viaje', rutas, ['+ Agregar ruta', Viaje.nuevaRuta]), ...(buses.length + paradas.length ? tira('Buses y paradas', 'bus', [...buses, ...paradas]) : []));
  }

  function tarjeta() {
    el('verTarjetaSub').textContent = Tarjeta.ultimo() || 'Saldo, recargas y tarifa';
    el('miTarjeta').replaceChildren(botonesDe([['Leer mi tarjeta', () => Tarjeta.abrir(), 'primero'], ['Recargar', () => Tarjeta.abrir('recargar')], ['Dónde recargar', () => { cambiarModo('mapa'); Mapa.servicios('recarga'); }]]), ...Mas.tarifa());
  }
  function avisos() { el('misAvisos').replaceChildren(...Avisos.cortos(3), ...Avisos.interruptores()); }
  let comoWidget = false;
  function ajustes() {
    const fila = (t, sub, al) => { const b = nodo('button', 'fila', t); if (sub) b.append(nodo('small', '', sub)); b.onclick = al; return b; };
    const w = fila('Poner el widget', comoWidget ? 'Mantén el dedo en un espacio vacío de la pantalla de inicio del celular, toca Widgets y busca Buses en vivo.' : '', () => { comoWidget = !comoWidget; ajustes(); });
    el('ajustes').replaceChildren(nodo('b', '', 'Apariencia'), Mas.apariencia(ajustes), ...(Nativo.estado ? [w] : []), fila(`Versión ${version}`, 'Datos y licencias', () => { $('datos').hidden = false; detalle(); }));
  }
  function pintar() {
    if (!base || modo !== 'inicio') return; const y = el('inicio').scrollTop;
    el('viajeEnMarcha').replaceChildren(...(Acompanar.actual() ? [Acompanar.nodo('', null)] : []));
    preferidos(); tarjeta(); avisos(); ajustes(); el('inicio').scrollTop = y;
  }
  return {
    pintar, desplegar, avisos: () => modo === 'inicio' && avisos(),
    /** Cierra lo que esté abierto. Devuelve true si había algo. */
    cerrar() { let h = false; for (const b of ['verAjustes', 'verTarjeta', 'verAvisos', 'cuando']) { const c = b === 'verAjustes' ? document.querySelector('.bloque-ajustes') : el(b).parentNode; if (c.classList.contains('abierto')) { h = true; desplegar(c, el(b), false); } } return h; },
    iniciar() {
      el('verAjustes').onclick = () => desplegar(document.querySelector('.bloque-ajustes'), el('verAjustes'));
      for (const b of ['verTarjeta', 'verAvisos']) el(b).onclick = () => desplegar(el(b).parentNode, el(b));
      el('aDonde').onclick = Viaje.nuevo; el('irBuscar').onclick = () => cambiarModo('buscar'); el('irMapa').onclick = () => cambiarModo('mapa');
    }
  };
})();
