// Inicio: a dónde vas, lo preferido, y lo demás en opciones que se abren ahí mismo. No dibuja el mapa y solo descarga posiciones si hay rutas guardadas.
const Inicio = (() => {
  const el = id => document.getElementById(id);
  const DIBUJO = { lugar: '<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>', viaje: '<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6"/>', parada: '<path d="M6 3v18M6 4h12v8H6"/>', campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>' };
  const icono = k => { const t = document.createElement('template'); t.innerHTML = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${DIBUJO[k]}</svg>`; return t.content.firstChild; };

  /** Abre o cierra un bloque. Tarjeta y Avisos no quedan abiertos a la vez. */
  function desplegar(caja, boton, si = !caja.classList.contains('abierto')) {
    if (si && caja.classList.contains('bloque')) for (const b of ['verTarjeta', 'verAvisos']) if (el(b) !== boton) desplegar(el(b).parentNode, el(b), false);
    caja.classList.toggle('abierto', si); boton.setAttribute('aria-expanded', si);
    // Si lo abierto queda por debajo de la pantalla, sube lo justo para verlo.
    if (si) setTimeout(() => { if (caja.classList.contains('abierto') && caja.isConnected) caja.scrollIntoView({ block: 'nearest', behavior: quieta.matches ? 'auto' : 'smooth' }); }, 260);
  }
  const botonesDe = l => { const d = nodo('div', 'botones'); for (const [t, al, c] of l) { const b = nodo('button', c || '', t); b.onclick = al; d.append(b); } return d; };

  /** "Mis favoritos" y, al lado, los que más se usan. Las rutas guardadas dicen en cuánto llega su bus. */
  let esperan = []; const esParada = x => x.estacion >= 0 || x.parada >= 0;
  function preferidos() {
    const todos = nodo('button', 'mis-favoritos'), d = nodo('div', 'tira'); todos.append(nodo('i', '', '★'), nodo('span', '', 'Mis favoritos')); todos.onclick = Favoritos.organizar;
    d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Los que más usas'); esperan = [];
    for (const { t, x } of Favoritos.masUsados(8)) {
      const b = nodo('button', 'atajo'), arriba = nodo('span', 'arriba'), que = t === 'bus' ? nombre(x) : x.nombre;
      arriba.append(t === 'bus' ? Colores.pintar(nodo('span', 'placa'), x) : esParada(x) ? Colores.lugar(x) : icono(t)); b.append(arriba, nodo('span', 'txt', que)); b.setAttribute('aria-label', t === 'bus' ? `Bus ${letrero(x)} ${que}` : que);
      if (t === 'viaje' && esperan.length < 4) { const c = nodo('small'); b.append(c); esperan.push({ v: x, b, c, arriba }); }
      b.onclick = () => Favoritos.abrir(t, x); d.append(b);
    }
    Lector.cambiar(el('preferidos'), [todos, d]); llegadas();
  }
  let turno = 0;
  /** Pone en cada ruta guardada cuándo pasa su bus, de a una para no trabar la pantalla. */
  function llegadas() {
    const mio = ++turno, faltan = [...esperan]; if (modo !== 'inicio' || document.hidden) return;
    const una = () => {
      const e = faltan.shift(); if (!e || mio !== turno || modo !== 'inicio') return;
      Viaje.proximo(e.v, p => { if (!e.c.isConnected) return; e.c.className = p && p.vivo ? 'vivo' : ''; e.c.textContent = p ? p.cuando : ''; e.arriba.replaceChildren(p ? Colores.pintar(nodo('span', 'placa'), p.ruta, p.letrero) : icono('viaje')); e.b.setAttribute('aria-label', e.v.nombre + (p ? `. ${p.letrero}, ${p.vivo ? 'en vivo' : 'programado'}, ${p.dia}${p.cuando}` : '')); }); setTimeout(una, 30);
    };
    setTimeout(una, 60);
  }
  setInterval(llegadas, 30000);

  function tarjeta() {
    el('verTarjetaSub').textContent = Tarjeta.ultimo() || 'Saldo, recargas y tarifa';
    Lector.cambiar(el('miTarjeta'), [botonesDe([['Leer mi tarjeta', () => Tarjeta.abrir(), 'primero'], ['Recargar', () => Tarjeta.abrir('recargar')], ['Dónde recargar', () => { cambiarModo('mapa'); Mapa.servicios('recarga'); }]]), ...Mas.tarifa()]);
  }
  function avisos() { Lector.refrescar(el('misAvisos'), [...Avisos.cortos(3), ...Avisos.interruptores()]); }
  let comoWidget = false;
  function ajustes() {
    const fila = (t, sub, al) => { const b = nodo('button', 'fila', t); if (sub) b.append(nodo('small', '', sub)); b.onclick = al; return b; };
    const w = fila('Poner el widget', comoWidget ? 'Mantén el dedo en un espacio vacío de la pantalla de inicio del celular, toca Widgets y busca Buses en vivo.' : '', () => { comoWidget = !comoWidget; ajustes(); });
    const n = [...Extra.ajustes(), nodo('b', '', 'Apariencia'), ...Mas.apariencia(ajustes), ...Extra.estilos(), nodo('b', '', 'Tamaño de letra'), ...Mas.letra(ajustes), nodo('b', '', 'Mapa'), ...Mas.fondo(ajustes), ...(PorVoz.puede() ? [nodo('b', '', 'Guía por voz en los viajes'), ...Mas.porVoz(ajustes)] : []), ...(Copito.apagado() ? [fila(Copito.nombre(), 'Crece con los viajes de tu tarjeta', Copito.abrir)] : []), ...(Nativo.estado ? [w] : []), fila(`Versión ${version}`, 'Datos y licencias', () => { $('datos').hidden = false; detalle(); })];
    n.forEach((e, i) => { e.dataset.k = `${e.className || e.nodeName}|${i}`; }); Lector.refrescar(el('ajustes'), n);
  }
  function pintar() {
    if (!base || modo !== 'inicio') return; const y = el('inicio').scrollTop;
    Viaje.activo(); // si ya terminó, se olvida
    el('viajeEnMarcha').replaceChildren(...(Acompanar.actual() ? [Acompanar.nodo('', null)] : []), ...PorVoz.volver(), ...MiTiquete.enInicio());
    Copito.enInicio(); if (Nativo.estado) CopitoHabla.enInicio(); preferidos(); tarjeta(); avisos(); ajustes(); el('inicio').scrollTop = y;
  }
  return {
    pintar, desplegar, llegadas, icono,
    /** Hay rutas guardadas a la vista: hacen falta las posiciones de los buses. */
    esperaBus: () => esperan.length > 0 || Viaje.esperando(), avisos: () => modo === 'inicio' && avisos(),
    /** Cierra lo que esté abierto. Devuelve true si había algo. */
    cerrar() { let h = false; for (const b of ['verAjustes', 'verTarjeta', 'verAvisos', 'cuando']) { const c = b === 'verAjustes' ? document.querySelector('.bloque-ajustes') : el(b).parentNode; if (c.classList.contains('abierto')) { h = true; desplegar(c, el(b), false); } } return h; },
    iniciar() {
      el('verAjustes').onclick = () => desplegar(document.querySelector('.bloque-ajustes'), el('verAjustes'));
      for (const b of ['verTarjeta', 'verAvisos']) el(b).onclick = () => desplegar(el(b).parentNode, el(b));
      el('aDonde').onclick = Viaje.nuevo; el('irBuscar').onclick = () => cambiarModo('buscar'); el('irMapa').onclick = () => cambiarModo('mapa');
    }
  };
})();
