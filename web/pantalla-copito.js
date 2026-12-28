// Copito en pantalla: en el inicio, en la tarjeta recién leída y en su propio panel.
const Copito = (() => {
  const C = cuentaCopito, el = id => document.getElementById(id), g = () => ({ ...C.nuevo(), ...leer('copito', null) }), vista = () => { const e = g(), p = Extra.copito(); return p ? { ...e, si: true, ...p } : e; }, cual = e => e.pro ? e.etapa : C.luce(e), nombre = () => (Extra.copito() || {}).nombre || 'Copito', poner = x => guardar('copito', x), boton = (t, al, c = 'principal') => { const b = nodo('button', c, t); b.onclick = al; return b; };
  /** Sin lector de tarjetas no puede crecer: no se ofrece. */
  const puede = () => !!Nativo.estado && !!Nativo.estado.nfc && Nativo.estado.nfc !== 'no';
  /** La personalidad con que se ve y habla la etapa i. El huevo no tiene. */
  const como = i => i > 0 && vista().personalidad || 'tranquilo';
  /** La hoja de dibujos de una etapa. */
  const hoja = (i, p = como(i), prenda = vista().prenda) => { const e = `copito-${C.ETAPAS[i][0]}`, m = !i || p === 'tranquilo' ? '' : `-${p}`; return prenda && Extra.dibujo(`${e}-${prenda}${m}.webp`) || `${e}${m}.webp`; };
  /** Cómo se llama: "Copetón enojón". */
  const nombreDe = i => `${C.ETAPAS[i][1]}${i > 0 && vista().personalidad ? ` ${C.PERSONALIDADES[vista().personalidad]}` : ''}`;
  /** En el mapa va la que se luce. Quien no quiso que se contaran sus viajes sigue con el copetón. */
  function enMapa() { const e = vista(), si = e.si === true && puede(), s = document.body.style; document.body.classList.toggle('con-copito', si); if (si) s.setProperty('--copito', `url(${hoja(cual(e))})`); else s.removeProperty('--copito'); }
  /** La hoja del Copito que se luce, para dibujarlo en el tiquete. null si no tiene o no se pudo cargar. */
  async function imagen() { const e = vista(); if (e.si !== true || !puede()) return null; const i = new Image(); i.src = hoja(cual(e)); try { await i.decode(); return i; } catch (x) { return null; } }
  const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  /** El dibujo de una etapa, quieto y respirando. */
  function dibujo(i, px, p, prenda) { const d = nodo('i', 'copito'); d.setAttribute('aria-hidden', 'true'); d.style.width = d.style.height = `${px}px`; d.style.backgroundImage = `url(${hoja(i, p, prenda)})`; return d; }
  /** Un salto. Si cambió de etapa, salta el de antes, se transforma y salta el nuevo. */
  function saltar(d, luego) { d.classList.remove('salta'); void d.offsetWidth; d.classList.add('salta'); d.onanimationend = () => { d.classList.remove('salta'); d.onanimationend = null; if (luego !== undefined) { d.style.backgroundImage = `url(${hoja(luego)})`; saltar(d); } }; }
  /** Cuánto le falta para la etapa que sigue. */
  function avance(puntos) {
    const i = C.etapa(puntos), sig = C.ETAPAS[i + 1], d = nodo('div', 'avance'); if (!sig) return [];
    const b = nodo('i'); b.style.width = `${Math.round((puntos - C.ETAPAS[i][2]) / (sig[2] - C.ETAPAS[i][2]) * 100)}%`; d.append(b); d.setAttribute('aria-hidden', 'true');
    return [d, nodo('small', '', `Le faltan ${cuantos(sig[2] - puntos, 'punto', 'puntos')} para ser ${sig[1].toLowerCase()}`)];
  }
  function permiso(al) {
    const d = nodo('div', 'copito-caja'), t = nodo('div', 'txt'), b = nodo('div', 'botones'); b.append(boton('Sí, contarlos', () => al(true), ''), boton('No', () => al(false), ''));
    t.append(nodo('b', '', `¿Cuento tus viajes para que ${nombre()} crezca?`), nodo('small', '', 'Miro los pasajes y transbordos que trae tu tarjeta. Todo queda en este celular.'), b); d.append(dibujo(0, 76), t); return d;
  }

  // En la tarjeta recién leída
  let leida = null, premio = null;
  /** Llegó una lectura. Suma lo nuevo si hay permiso y la tarjeta es de la persona. */
  function leyo(numero, movimientos) { leida = { numero, movimientos }; premio = null; contar(); }
  function contar() {
    const e = g(); if (e.si !== true || !leida || C.deQuien(e, leida.numero) !== 'propia') return; const r = C.sumar(e, leida.numero, leida.movimientos); const rompe = !r.antes && r.ahora > 0 && !e.personalidad; poner(rompe ? { ...C.sortear(r.estado), presentado: true } : r.estado); enMapa(); if (!r.gana) return;
    const d = nodo('div', 'copito-caja'), t = nodo('div', 'txt'), a = dibujo(r.ahora > r.antes ? r.antes : cual(vista()), 76), que = [r.pasajes && cuantos(r.pasajes, 'pasaje', 'pasajes'), r.transbordos && cuantos(r.transbordos, 'transbordo', 'transbordos')].filter(Boolean).join(' y ');
    t.append(nodo('b', '', r.ahora > r.antes ? `¡${nombre()} ya es ${C.ETAPAS[r.ahora][1].toLowerCase()}!` : `¡${nombre()} ganó ${r.gana} puntos!`), nodo('small', '', `${r.ahora > r.antes ? `Ganó ${r.gana} puntos por ` : 'Por '}${que}`), ...(rompe ? [nodo('span', '', `Te tocó un ${nombre()} ${C.PERSONALIDADES[g().personalidad]}. ${CopitoHabla.nace()}`.trim())] : []), ...avance(r.estado.puntos)); d.append(a, t); premio = d;
    setTimeout(() => saltar(a, r.ahora > r.antes ? r.ahora : undefined), 500);
  }
  /** Lo que va en la pantalla de la tarjeta. repintar: la vuelve a dibujar después de contestar. */
  function enTarjeta(repintar) {
    const e = g(); if (!leida || SinMirar.activo()) return []; if (premio) return [premio]; // quien usa la app sin mirar no lo tiene en ninguna pantalla
    if (e.si === undefined) return leida.movimientos.some(m => m.tipo === 'Viaje') ? [permiso(si => { poner({ ...g(), si }); contar(); repintar(); })] : [];
    if (e.si && C.deQuien(e, leida.numero) === undefined) {
      const d = nodo('div', 'pregunta-corta'), b = nodo('div', 'botones'), di = suya => () => { poner(C.anotar(g(), leida.numero, suya)); contar(); repintar(); }; b.append(boton('Sí', di(true), ''), boton('No', di(false), ''));
      d.append(nodo('p', '', `¿Esta tarjeta también es tuya? Así sus viajes suman para ${nombre()}.`), b); return [d];
    }
    return [];
  }

  // En el inicio y en su panel
  function enInicio() {
    enMapa(); const b = el('verCopito'), e = vista(); b.setAttribute('aria-label', nombre()); b.hidden = !puede() || e.si === false; if (b.hidden) return; const i = cual(e); if (b.dataset.etapa !== hoja(i)) { b.dataset.etapa = hoja(i); b.replaceChildren(dibujo(i, 48)); }
  }
  function pintar() {
    el('tituloCopito').textContent = nombre(); if (Extra.copito()) { enMapa(); Lector.cambiar(el('contenidoCopito'), [...Extra.panel(), ...CopitoHabla.ajustes()]); return; }
    if (g().si === true && C.etapa(g().puntos)) poner({ ...C.sortear(g()), presentado: true }); enMapa();
    const e = g(), i = C.etapa(e.puntos), v = C.luce(e), n = [];
    if (e.si !== true) n.push(permiso(si => { poner({ ...g(), si }); if (si) { contar(); pintar(); } else cerrar(); }), ...CopitoHabla.ajustes());
    else {
      const a = nodo('button', 'copito-grande'), t = nodo('div', 'copito-datos'), fila = nodo('div', 'etapas'); a.setAttribute('aria-label', `${nombre()}, ${nombreDe(v).toLowerCase()}. Hacerlo saltar`); a.append(dibujo(v, 180)); a.onclick = () => saltar(a.firstChild);
      t.append(nodo('b', '', nombreDe(v)), nodo('span', '', cuantos(e.puntos, 'punto', 'puntos')), ...avance(e.puntos));
      C.ETAPAS.forEach(([id, nombre, desde], k) => {
        const abierta = k <= i, x = nodo(abierta ? 'button' : 'span', abierta ? '' : 'falta'); x.append(dibujo(k, [40, 44, 48, 56, 56][k], abierta ? undefined : 'tranquilo'), nodo('small', '', abierta ? nombre.replace('Copetón d', 'D') : desde.toLocaleString('es-CO')));
        x.setAttribute('aria-label', abierta ? `Lucir ${nombre.toLowerCase()}` : `${nombre}, a los ${desde} puntos`); if (abierta) { x.setAttribute('aria-pressed', k === v); x.onclick = () => { poner({ ...g(), luce: id }); enMapa(); pintar(); saltar(el('contenidoCopito').querySelector('.copito-grande .copito')); }; } else x.setAttribute('role', 'img'); fila.append(x);
      });
      n.push(a, t, fila, nodo('p', 'aviso', `Cada pasaje le da ${C.PASAJE} puntos y cada transbordo, ${C.TRANSBORDO}. La tarjeta solo guarda los últimos 10 movimientos: léela seguido para que no se pierda ninguno.`), boton('Leer mi tarjeta', () => { cerrar(); Tarjeta.abrir(); }), ...CopitoHabla.ajustes(), boton('Dejar de contar mis viajes', () => { poner({ ...g(), si: false }); cerrar(); }, 'fila'));
    }
    Lector.cambiar(el('contenidoCopito'), n);
  }
  function abrir() { el('copito').hidden = false; el('copito').scrollTop = 0; pintar(); }
  function cerrar() { if (el('copito').hidden) return false; el('copito').hidden = true; Inicio.pintar(); return true; }
  el('verCopito').onclick = abrir; el('cerrarCopito').onclick = cerrar;
  /** Cuál Copito se ve, o null si no lo tiene. */
  const etapa = () => puede() && vista().si !== false ? cual(vista()) : null;
  /** La personalidad recién descubierta, si todavía no se la ha mostrado. Si le falta, la sortea. */
  function descubre() { if (Extra.copito() || etapa() === null || g().si !== true || !C.etapa(g().puntos) || g().presentado) return ''; poner(C.sortear(g())); return C.PERSONALIDADES[g().personalidad]; }
  return { como: () => como(etapa()), nombre, nombreDe, personalidad: () => vista().personalidad || 'tranquilo', descubre, presentado: () => poner({ ...g(), presentado: true }), dibujo, saltar, pintar, etapa, leyo, enTarjeta, enInicio, enMapa, imagen, abrir, cerrar, apagado: () => puede() && vista().si === false, olvidar() { leida = premio = null; if (leer('copito', null)) poner(C.olvidar(g(), Viaje.bogota().slice(0, 16))); } };
})();
