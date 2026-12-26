// "Avísame al llegar": el botón del viaje y lo que se ve mientras el celular lo acompaña. Quien avisa es la parte Android (desde el instalador 1.12).
const Acompanar = (() => {
  const FALLAS = {
    ubicacion: ['Para avisarte a tiempo necesito tu ubicación precisa.', 'Dar permiso', 'ajustes'], avisos: ['Para avisarte necesito permiso de mandar notificaciones.', 'Dar permiso', 'ajustes'],
    gps: ['Enciende la ubicación del celular y vuelve a tocar el botón.', 'Encender', 'gps'], no: ['No se pudo activar. Inténtalo otra vez.']
  };
  let caja = null, clave = '', armar = null, cambios = 0, falla = '', nuevo = false, contar = null;
  const actual = () => Nativo.estado && Nativo.estado.viaje, boton = (t, al, c) => { const b = nodo('button', c, t); b.onclick = al; return b; };
  const terminar = () => Nativo.pedir('viaje/terminar').then(() => setTimeout(refrescar, 300)).catch(() => {});
  /** Antes de un transbordo, el aviso lo dice desde el título: "Bájate en Comuneros, transbordo al B12". Debajo, la parte Android dice en qué vagón. Viaje por voz trae sus propias frases. */
  const conTransbordos = d => d.guia ? d : { ...d, tramos: d.tramos.map((t, k) => d.tramos[k + 1] ? { ...t, baja: `${t.baja}, transbordo al ${d.tramos[k + 1].bus}` } : t) };
  const completo = ({ antes, ...datos }) => ({ clave, ...conTransbordos(datos), ...MiTiquete.extra(clave, { antes, ...datos }) });
  const cuando = () => cambios > 1 ? 'Avísame en los transbordos y al llegar' : cambios ? 'Avísame en el transbordo y al llegar' : 'Avísame al llegar';
  function empezar() { Viaje.recordar(clave); falla = ''; nuevo = true; contar = null; Nativo.pedir('viaje/seguir', { d: JSON.stringify(completo(armar())) }).catch(() => { falla = 'no'; pintar(); }); }
  function pintar() {
    if (!caja) return; const v = actual(), n = [];
    if (!v && !armar && caja.isConnected) { caja = null; Inicio.pintar(); return; }
    if (v && (v.clave === clave || !armar)) {
      const abre = !armar && Viaje.activo(), t = nodo(abre ? 'button' : 'span', abre ? 'abre' : ''); t.append(nodo('b', '', v.titulo), nodo('small', '', /, transbordo al /.test(v.titulo) ? v.texto.replace(/^(Faltan \d+ paradas),/, '$1 para el transbordo,') : v.texto)); Colores.enTexto(t, Viaje.rutasEnCurso()); if (abre) { t.append(nodo('span', '', 'Ver en el mapa')); t.onclick = Viaje.abrirActivo; }
      n.push(t, boton('Terminar', terminar)); const viene = Viaje.mientrasEspera(); if (viene.length) { const d = nodo('div', 'espera todo'); d.dataset.k = 'espera'; d.append(...viene); n.push(d); }
      const dice = CopitoHabla.enViaje(v, viene.some(x => x.hasAttribute('data-cerca'))); if (dice) n.unshift(dice);
      if (v.clave === clave && nuevo) n.push(nodo('small', 'todo', 'Puedes apagar la pantalla o usar otra app. El celular suena y vibra antes de cada transbordo y al llegar.'));
    } else if (armar) {
      n.push(boton(cuando(), empezar, 'principal'));
      if (falla) { const [t, b, que] = FALLAS[falla]; n.push(nodo('small', 'todo', t)); if (b) n.push(boton(b, () => Nativo.pedir('abrir', { q: que }))); }
    }
    caja.className = v && (v.clave === clave || !armar) ? 'acompanar va' : 'acompanar'; caja.hidden = !n.length; n.forEach((e, i) => { e.dataset.k = e.dataset.k || `${e.nodeName}|${e.className}|${i}`; });
    const antes = caja.querySelector('.espera'), ya = n.find(e => e.matches('.espera')); if (antes && ya) { Lector.refrescar(antes, [...ya.children]); n[n.indexOf(ya)] = antes; } Lector.refrescar(caja, n);
  }
  function refrescar() { return Nativo.revisar().then(pintar); }
  setInterval(() => { if (!document.hidden && actual() && caja && caja.isConnected) refrescar(); }, 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && caja && caja.isConnected) refrescar(); });
  Nativo.al('viaje', o => { falla = o.falla || ''; if (contar) contar(falla); setTimeout(refrescar, 300); });
  return {
    /** Se puede con este instalador. */
    puede: () => !!Nativo.estado && 'viaje' in Nativo.estado,
    /** Botón o estado para un viaje. arma: función que devuelve lo que necesita el celular; null si ya no aplica. transbordos: cuántos tiene. */
    nodo(clave_, arma, transbordos = 0) { cambios = transbordos; if (clave !== clave_) { falla = ''; nuevo = false; } clave = clave_; armar = arma; caja = nodo('div', 'acompanar'); pintar(); return caja; },
    /** Empieza o cambia un viaje con las frases que se van a oír. datos: lo mismo que arma(), con guia y dice. al(falla): '' si el celular pudo, o qué le falta: ubicacion, avisos, gps o no. */
    empezar(clave_, datos, al, viaje) { clave = clave_; Viaje.recordar(clave_, viaje); falla = ''; nuevo = true; contar = al; return Nativo.pedir('viaje/seguir', { d: JSON.stringify(completo(datos)) }).catch(() => al('no')); },
    actual, terminar
  };
})();
