// Copito en pantalla: en el inicio, en la tarjeta recién leída y en su propio panel.
const Copito = (() => {
  const C = cuentaCopito, el = id => document.getElementById(id), g = () => ({ ...C.nuevo(), ...leer('copito', null) }), poner = x => guardar('copito', x), boton = (t, al, c = 'principal') => { const b = nodo('button', c, t); b.onclick = al; return b; };
  /** Sin lector de tarjetas no puede crecer: no se ofrece. */
  const puede = () => !!Nativo.estado && !!Nativo.estado.nfc && Nativo.estado.nfc !== 'no';
  const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  /** El dibujo de una etapa, quieto y respirando. */
  function dibujo(i, px) { const d = nodo('i', 'copito'); d.setAttribute('aria-hidden', 'true'); d.style.width = d.style.height = `${px}px`; d.style.backgroundImage = `url(copito-${C.ETAPAS[i][0]}.webp)`; return d; }
  /** Un salto. Si cambió de etapa, salta el de antes, se transforma y salta el nuevo. */
  function saltar(d, luego) { d.classList.remove('salta'); void d.offsetWidth; d.classList.add('salta'); d.onanimationend = () => { d.classList.remove('salta'); d.onanimationend = null; if (luego !== undefined) { d.style.backgroundImage = `url(copito-${C.ETAPAS[luego][0]}.webp)`; saltar(d); } }; }
  /** Cuánto le falta para la etapa que sigue. */
  function avance(puntos) {
    const i = C.etapa(puntos), sig = C.ETAPAS[i + 1], d = nodo('div', 'avance'); if (!sig) return [];
    const b = nodo('i'); b.style.width = `${Math.round((puntos - C.ETAPAS[i][2]) / (sig[2] - C.ETAPAS[i][2]) * 100)}%`; d.append(b); d.setAttribute('aria-hidden', 'true');
    return [d, nodo('small', '', `Le faltan ${cuantos(sig[2] - puntos, 'punto', 'puntos')} para ser ${sig[1].toLowerCase()}`)];
  }
  function permiso(al) {
    const d = nodo('div', 'copito-caja'), t = nodo('div', 'txt'), b = nodo('div', 'botones'); b.append(boton('Sí, contarlos', () => al(true), ''), boton('No', () => al(false), ''));
    t.append(nodo('b', '', '¿Cuento tus viajes para que Copito crezca?'), nodo('small', '', 'Miro los pasajes y transbordos que trae tu tarjeta. Todo queda en este celular.'), b); d.append(dibujo(0, 76), t); return d;
  }

  // En la tarjeta recién leída
  let leida = null, premio = null;
  /** Llegó una lectura. Suma lo nuevo si hay permiso y la tarjeta es de la persona. */
  function leyo(numero, movimientos) { leida = { numero, movimientos }; premio = null; contar(); }
  function contar() {
    const e = g(); if (e.si !== true || !leida || C.deQuien(e, leida.numero) !== 'propia') return; const r = C.sumar(e, leida.numero, leida.movimientos); poner(r.estado); if (!r.gana) return;
    const d = nodo('div', 'copito-caja'), t = nodo('div', 'txt'), a = dibujo(r.antes, 76), que = [r.pasajes && cuantos(r.pasajes, 'pasaje', 'pasajes'), r.transbordos && cuantos(r.transbordos, 'transbordo', 'transbordos')].filter(Boolean).join(' y ');
    t.append(nodo('b', '', r.ahora > r.antes ? `¡Copito ya es ${C.ETAPAS[r.ahora][1].toLowerCase()}!` : `¡Copito ganó ${r.gana} puntos!`), nodo('small', '', `${r.ahora > r.antes ? `Ganó ${r.gana} puntos por ` : 'Por '}${que}`), ...avance(r.estado.puntos)); d.append(a, t); premio = d;
    setTimeout(() => saltar(a, r.ahora > r.antes ? r.ahora : undefined), 500);
  }
  /** Lo que va en la pantalla de la tarjeta. repintar: la vuelve a dibujar después de contestar. */
  function enTarjeta(repintar) {
    const e = g(); if (!leida) return []; if (premio) return [premio];
    if (e.si === undefined) return leida.movimientos.some(m => m.tipo === 'Viaje') ? [permiso(si => { poner({ ...g(), si }); contar(); repintar(); })] : [];
    if (e.si && C.deQuien(e, leida.numero) === undefined) {
      const d = nodo('div', 'pregunta-corta'), b = nodo('div', 'botones'), di = suya => () => { poner(C.anotar(g(), leida.numero, suya)); contar(); repintar(); }; b.append(boton('Sí', di(true), ''), boton('No', di(false), ''));
      d.append(nodo('p', '', '¿Esta tarjeta también es tuya? Así sus viajes suman para Copito.'), b); return [d];
    }
    return [];
  }

  // En el inicio y en su panel
  function enInicio() {
    const b = el('verCopito'), e = g(); b.hidden = !puede() || e.si === false; if (b.hidden) return; const i = C.etapa(e.puntos); if (b.dataset.etapa !== String(i)) { b.dataset.etapa = i; b.replaceChildren(dibujo(i, 48)); }
  }
  function pintar() {
    const e = g(), i = C.etapa(e.puntos), n = [];
    if (e.si !== true) n.push(permiso(si => { poner({ ...g(), si }); if (si) { contar(); pintar(); } else cerrar(); }));
    else {
      const a = nodo('button', 'copito-grande'), t = nodo('div', 'copito-datos'), fila = nodo('div', 'etapas'); a.setAttribute('aria-label', `Copito, ${C.ETAPAS[i][1].toLowerCase()}. Hacerlo saltar`); a.append(dibujo(i, 180)); a.onclick = () => saltar(a.firstChild);
      t.append(nodo('b', '', C.ETAPAS[i][1]), nodo('span', '', cuantos(e.puntos, 'punto', 'puntos')), ...avance(e.puntos));
      C.ETAPAS.forEach(([, nombre, desde], k) => { const x = nodo('span', k > i ? 'falta' : k === i ? 'esta' : ''); x.append(dibujo(k, [40, 44, 48, 56, 56][k]), nodo('small', '', k > i ? desde.toLocaleString('es-CO') : nombre.replace('Copetón d', 'D'))); if (k > i) x.setAttribute('aria-label', `${nombre}, a los ${desde} puntos`); x.setAttribute('role', 'img'); if (k <= i) x.setAttribute('aria-label', nombre); fila.append(x); });
      n.push(a, t, fila, nodo('p', 'aviso', `Cada pasaje le da ${C.PASAJE} puntos y cada transbordo, ${C.TRANSBORDO}. La tarjeta solo guarda los últimos 10 movimientos: léela seguido para que no se pierda ninguno.`), boton('Leer mi tarjeta', () => { cerrar(); Tarjeta.abrir(); }), boton('Dejar de contar mis viajes', () => { poner({ ...g(), si: false }); cerrar(); }, 'fila'));
    }
    Lector.cambiar(el('contenidoCopito'), n);
  }
  function abrir() { el('copito').hidden = false; el('copito').scrollTop = 0; pintar(); }
  function cerrar() { if (el('copito').hidden) return false; el('copito').hidden = true; Inicio.pintar(); return true; }
  el('verCopito').onclick = abrir; el('cerrarCopito').onclick = cerrar;
  return { leyo, enTarjeta, enInicio, abrir, cerrar, apagado: () => puede() && g().si === false, olvidar() { leida = premio = null; if (leer('copito', null)) poner(C.olvidar(g(), Viaje.bogota().slice(0, 16))); } };
})();
