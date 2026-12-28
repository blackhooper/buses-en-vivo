// Lo que la interfaz le pide a la parte Android (desde el instalador 1.0) y la pantalla del saldo.
const Nativo = (() => {
  const oyentes = {}; let estado = null;
  const pedir = (que, datos) => fetch(`app/${que}${datos ? '?' + new URLSearchParams(datos) : ''}`, { cache: 'no-store' }).then(r => { if (!r.ok) throw Error(); return r.json(); });
  window.alNativo = o => { for (const fn of oyentes[o.tipo] || []) fn(o); };
  return {
    pedir, al: (tipo, fn) => { (oyentes[tipo] = oyentes[tipo] || []).push(fn); }, get estado() { return estado; },
    /** Estado de NFC, permisos y avisos. null en los instaladores anteriores. */
    revisar: () => pedir('estado').catch(() => null).then(e => estado = e)
  };
})();

const Tarjeta = (() => {
  const el = id => document.getElementById(id), pesos = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-CO');
  let paso = 'inicio', datos = null, falla = null, aviso = '', editando = false, ver = 4, mostrada = '', vista = 'leer';
  const cuando = f => new Date(f + ':00Z').toLocaleString('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  // Se guardan en el celular el último saldo y el número, por tarjeta. No salen de él.
  const guardadas = () => leer('tarjetas', []);
  function recordar(t) { guardar('tarjetas', [t, ...guardadas().filter(x => x.numero !== t.numero)].slice(0, 4)); }
  const boton = (texto, al, clase = 'principal') => { const b = nodo('button', clase, texto); b.onclick = al; return b; };
  const ERRORES = {
    otra: 'Esa tarjeta no es una TuLlave que este celular pueda leer.', 'no-tullave': 'La tarjeta respondió, pero no como una TuLlave. Puede ser de otro sistema o de un modelo protegido que no se deja leer.',
    movida: 'La tarjeta se movió antes de terminar. Déjala quieta detrás del celular un par de segundos.', 'sin-saldo': 'La tarjeta respondió, pero no entregó el saldo. No voy a mostrar un número que no sea seguro.', 'saldo-raro': 'La tarjeta entregó un saldo que no parece correcto, así que no lo muestro.'
  };

  async function empezar() {
    falla = null; aviso = ''; editando = false; const e = await Nativo.revisar();
    if (!e || e.nfc !== 'si') { paso = 'inicio'; return pintar(); }
    paso = 'esperando'; pintar();
    Nativo.pedir('nfc/leer', { o: TuLlave.ORDENES.join() }).catch(() => { paso = 'inicio'; falla = { texto: 'No pude encender el lector. Cierra la app y vuelve a intentarlo.' }; pintar(); });
  }
  const parar = () => { if (paso === 'esperando') { paso = 'inicio'; Nativo.pedir('nfc/parar').catch(() => {}); } };
  function llego(o) {
    if (paso !== 'esperando') return;
    if (o.error === 'apagado') { paso = 'inicio'; Nativo.revisar().then(pintar); return; }
    const r = o.error ? { error: o.error } : TuLlave.leer(o.respuestas || []);
    if (r.error) { falla = { texto: ERRORES[r.error] || 'No pude leer la tarjeta.', codigo: r.codigo }; return pintar(); } // sigue esperando otro intento
    parar(); paso = 'leida'; falla = null; ver = 4;
    datos = { ...r, leido: Date.now() }; guardar('ultimaLectura', { leido: Viaje.bogota().slice(0, 19), registros: (o.respuestas || []).slice(4) }); // sin el número de la tarjeta
 recordar({ numero: r.numero, saldo: r.saldo, leido: datos.leido }); MiTiquete.pagos(r.movimientos); Copito.leyo(r.numero, r.movimientos); pintar();
    const c = el('contenidoTarjeta'), v = Math.floor(r.saldo / Mas.valorPasaje().valor), t = c.querySelector('.transbordo-tarjeta .fuerte'), co = c.querySelector('.copito-caja b'); // sin puntos ni signo de pesos: algunas voces leen "18.200" como un decimal y "$" como dólares
    Lector.ir(el('tituloTarjeta')); Lector.decir(Lector.largo(`Saldo: ${r.saldo < 0 ? 'menos ' : ''}${Math.abs(r.saldo)} pesos. ${v > 0 ? `Te alcanza para ${v} ${v === 1 ? 'pasaje' : 'pasajes'}.` : 'No alcanza para un pasaje.'}${t ? ` Transbordo: ${t.textContent}.` : ''}${co ? ` ${co.textContent}` : ''}`), true);
  }
  async function alPortapapeles(t) { try { return (await Nativo.pedir('copiar', { t })).bien; } catch (e) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } } }

  // Transbordo. La tarjeta dice cuándo y cuánto se pagó, pero no en qué servicio: eso se pregunta con un toque.
  const sinDoble = s => s.replace(/m\.\./g, 'm.'), horaDe = t => new Date(t).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
  const quedan = v => { const m = Math.floor((v - Date.now()) / 60000); return m < 1 ? 'menos de 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
  function pregunta(texto, lista, al) { const d = nodo('div', 'pregunta-corta'), b = nodo('div', 'botones'); for (const [t, v] of lista) b.append(boton(t, () => al(v), '')); d.append(nodo('p', '', texto), b); return d; }
  const ponerRecordatorio = vence => Nativo.pedir('transbordo', { vence }).then(() => Nativo.revisar()), quitarRecordatorio = () => { guardar('recordatorio', null); ponerRecordatorio(0).catch(() => {}); };
  function bloqueTransbordo() {
    const { ventana, maximo } = Mas.transbordos(), x = Transbordo.buscar(datos.movimientos, Date.now(), ventana, maximo), n = [nodo('h3', '', 'Transbordo')], clave = datos.numero || 'sin';
    const caja = (c, fuerte, texto) => { const d = nodo('div', `transbordo-tarjeta ${c}`); d.append(nodo('b', 'fuerte', fuerte), nodo('div', '', sinDoble(texto))); return d; };
    // Si esta tarjeta ya gastó sus transbordos o pagó otra vez, el recordatorio que tenía sobra.
    const r = leer('recordatorio', null); if (r && r.numero === clave && (r.vence !== x.vence || x.estado === 'usados')) quitarRecordatorio();
    if (x.estado === 'nada') return [];
    if (x.estado === 'hora') return [...n, caja('', 'No sé cuánto te queda', `El último pago aparece a las ${horaDe(x.paga)}, después de la hora de tu celular. Revisa que la hora del celular esté bien.`)];
    if (x.estado === 'vencido') return [...n, caja('', 'No te queda transbordo', Date.now() - x.vence < 6 * 36e5 ? `El de tu último pago venció a las ${horaDe(x.vence)}. El próximo viaje se cobra.` : 'El próximo viaje se cobra.')];
    if (x.estado === 'usados') return [...n, caja('', 'Ya usaste los dos transbordos', `Pagaste a las ${horaDe(x.paga)}. El próximo viaje se cobra.`)];
    const personales = leer('personalizadas', null) || {}, si = Transbordo.personalizada(datos.movimientos) || personales[clave];
    if (si === undefined) return [...n, pregunta('¿Tu tarjeta está personalizada, a tu nombre?', [['Sí', true], ['No', false]], v => { guardar('personalizadas', { ...personales, [clave]: v }); pintar(); })];
    if (!si) return [...n, caja('', 'Cada viaje se cobra', 'Los transbordos gratis son solo para tarjetas personalizadas.'), boton('Ya la personalicé', () => { guardar('personalizadas', { ...personales, [clave]: true }); pintar(); }, 'fila')];
    if (x.estado === 'dudoso') return [...n, caja('', 'No es seguro que tengas transbordo', `Pagaste dos pasajes completos en poco tiempo, a las ${horaDe(x.antes)} y a las ${horaDe(x.paga)}. El próximo viaje se puede cobrar.`)];
    const g = leer('transbordo', null) || {}, usos = g.numero === clave && g.paga === x.paga ? [...g.usos] : [];
    if (usos.length < x.usados + 1 && usos.length && usos[usos.length - 1] === 'tm') usos.push('sitp'); // desde TransMilenio solo es gratis hacia el SITP
    const anotar = u => { guardar('transbordo', { numero: clave, paga: x.paga, vence: x.vence, usos: u }); pintar(); };
    if (usos.length <= x.usados) return [...n, pregunta(usos.length ? 'Después hiciste un transbordo. ¿A qué te subiste?' : `¿Dónde pagaste a las ${horaDe(x.paga)}?`, [['TransMilenio', 'tm'], ['SITP', 'sitp']], v => anotar([...usos, v]))];
    const gr = Transbordo.gratis(usos), t = nodo('span', 'cuenta', quedan(x.vence)), fuerte = nodo('b', 'fuerte', 'Te quedan '), linea = (c, a, b) => { const d = nodo('div', c); d.append(nodo('b', '', a), ' ' + b); return d; }; fuerte.append(t);
    const d = nodo('div', 'transbordo-tarjeta si');
    d.append(fuerte, linea('', 'Gratis:', gr.tm ? 'subir a otra ruta del SITP o entrar a TransMilenio.' : 'subir a un SITP.'), linea('', 'Se cobra:', gr.tm ? 'la misma ruta, o subir en el mismo paradero.' : usos[usos.length - 1] === 'sitp' ? 'entrar otra vez a TransMilenio, la misma ruta, o subir en el mismo paradero.' : 'entrar otra vez a TransMilenio.'), nodo('small', '', sinDoble(`Vence a las ${horaDe(x.vence)}.${x.usados ? ' Es el último de este pago.' : ' Son máximo dos por pago, contando los que ya hiciste.'}`)));
    // El recordatorio lo guarda Android: suena aunque la app esté cerrada.
    const e = Nativo.estado, rec = e && e.nativo >= 7 ? e.transbordo === x.vence : null, pedir = v => { guardar('recordatorio', v ? { numero: clave, vence: v } : null); ponerRecordatorio(v).then(pintar).catch(() => {}); };
    if (rec !== null && (rec || x.vence - Date.now() > 22 * 60000)) n.push(d, rec ? boton('Quitar el recordatorio', () => pedir(0), 'fila') : boton('Recordarme 20 minutos antes', () => Avisos.permiso(si => { if (si) pedir(x.vence); else { aviso = 'Android no dio permiso para avisarte. Puedes darlo en los ajustes de la app.'; pintar(); } }), 'fila')); else n.push(d);
    return [...n, boton('Cambiar dónde pagué', () => anotar([]), 'fila')];
  }
  /** "Transbordo hasta las 3:05 p. m.", si ya se sabe que hay uno. */
  const transbordoHasta = () => { const g = leer('transbordo', null); return g && g.usos.length && g.vence > Date.now() ? ` · transbordo hasta las ${horaDe(g.vence)}` : ''; };
  setInterval(() => { if (document.hidden || paso !== 'leida' || !datos || el('tarjeta').hidden) return; const c = el('contenidoTarjeta').querySelector('.cuenta'); if (!c) return; const g = leer('transbordo', null); if (!g || g.vence <= Date.now()) pintar(); else if (c.textContent !== quedan(g.vence)) c.textContent = quedan(g.vence); }, 1000);
  async function copiar(n) {
    const bien = await alPortapapeles(n);
    aviso = bien ? 'Número copiado. En Nequi, mantén el dedo sobre la casilla y toca Pegar.' : 'No pude copiarlo. Escríbelo como aparece arriba.'; pintar();
  }
  function bloqueNumero(n) {
    const r = [];
    if (n && !editando) {
      r.push(nodo('p', 'grupo', 'Número de la tarjeta'), nodo('p', 'numero', TuLlave.grupos(n)), boton('Copiar número', () => copiar(n)));
      if (aviso) r.push(nodo('p', 'aviso ojo', aviso));
      const e = Nativo.estado;
      if (e) r.push(boton(e.nequi ? 'Abrir Nequi para recargar' : 'Ver Nequi en Play Store', () => Nativo.pedir('abrir', { q: 'nequi' }), 'principal claro'));
      r.push(nodo('p', 'aviso', 'En Nequi: Servicios, Transportes y viajes, Transporte masivo, Maas tullave. Compara el número con el que está impreso en tu tarjeta antes de pagar.'));
      if (!datos || !datos.numero) r.push(boton('Cambiar el número', () => { editando = true; pintar(); }, 'fila'));
      return r;
    }
    const l = nodo('label', 'campo', 'Número impreso en la tarjeta'), i = nodo('input'), ok = boton('Guardar número', () => {
      const x = i.value.replace(/\D/g, ''); if (x.length !== 16) { aviso = 'El número debe tener 16 cifras.'; return pintar(i.value); }
      aviso = ''; editando = false; guardar('numeroTarjeta', x); mostrada = x; pintar();
    });
    i.inputMode = 'numeric'; i.autocomplete = 'off'; i.maxLength = 22; l.append(i);
    r.push(l); if (aviso) r.push(nodo('p', 'aviso ojo', aviso)); r.push(ok, nodo('p', 'aviso', 'Lo escribes una vez y queda guardado solo en este celular.')); r.casilla = i;
    return r;
  }
  /** Lo que acaba de pasar, para quien no ve la pantalla. No repite lo mismo. */
  let dicho = ''; const contar = t => { if (t && t !== dicho) Lector.decir(t); dicho = t || ''; };
  function pintar(escrito) {
    if (el('tarjeta').hidden) return;
    contar(paso === 'esperando' ? falla ? `${falla.texto} Inténtalo otra vez.` : 'Acerca la tarjeta a la parte de atrás del celular y déjala quieta.' : aviso || falla && falla.texto);
    const n = [], e = Nativo.estado, y = el('tarjeta').scrollTop, p = Mas.valorPasaje();
    el('tituloTarjeta').textContent = vista === 'recargar' ? 'Recargar' : 'Mi tarjeta';
    if (vista === 'recargar') { n.push(...bloqueNumero(mostrada || (guardadas()[0] || {}).numero || leer('numeroTarjeta', '')), ...Mas.recarga()); Lector.cambiar(el('contenidoTarjeta'), n); el('tarjeta').scrollTop = y; if (typeof escrito === 'string') el('contenidoTarjeta').querySelector('input').value = escrito; return; }
    if (paso === 'esperando') {
      const d = nodo('div', 'acerca'); d.append(nodo('span', 'onda'), nodo('b', '', falla ? 'Inténtalo otra vez' : 'Acerca la tarjeta'), nodo('p', '', 'Ponla quieta contra la parte de atrás del celular, sin la funda si es gruesa.')); n.push(d);
      if (falla) { n.push(nodo('p', 'aviso ojo', falla.texto)); if (falla.codigo) n.push(nodo('p', 'aviso', `Código para reportarlo: ${falla.codigo}`)); }
      n.push(boton('Cancelar', () => { parar(); falla = null; pintar(); }, 'principal claro'));
      Lector.cambiar(el('contenidoTarjeta'), n); return;
    }
    if (paso === 'leida') {
      n.push(nodo('p', 'grupo', 'Saldo'), nodo('p', 'precio', pesos(datos.saldo)));
      const v = Math.floor(datos.saldo / p.valor);
      n.push(nodo('p', '', datos.saldo < 0 ? 'La tarjeta quedó debiendo. Se descuenta en la próxima recarga.' : v ? `Te alcanza para ${v} ${v === 1 ? 'pasaje' : 'pasajes'} de ${pesos(p.valor)}${p.vieja ? ` (tarifa de ${p.ano}, puede haber cambiado)` : ''}.` : `No alcanza para un pasaje de ${pesos(p.valor)}${p.vieja ? ` (tarifa de ${p.ano}, puede haber cambiado)` : ''}.`),
        nodo('p', 'aviso', 'Es lo que dice la tarjeta en este momento. Una recarga que no hayas activado todavía no aparece.'));
      n.push(...bloqueTransbordo(), ...Copito.enTarjeta(() => pintar()), ...bloqueNumero(datos.numero || leer('numeroTarjeta', '')));
      if (datos.movimientos.length) {
        n.push(nodo('h3', '', 'Últimos movimientos'));
        for (const m of datos.movimientos.slice(0, ver)) { const d = nodo('div', 'paso servicio'), t = nodo('span', 'txt', m.tipo), c = nodo('span', 'cuando', (m.suma ? '+' : '') + pesos(m.valor)); t.append(nodo('small', '', m.fecha ? cuando(m.fecha) : 'Sin fecha')); c.append(nodo('small', '', `quedó en ${pesos(m.queda)}`)); d.append(t, c); n.push(d); }
        if (datos.movimientos.length > ver) n.push(boton('Ver todos', () => { ver = 10; pintar(); }, 'fila'));
      }
      n.push(boton('Leer otra tarjeta', empezar, 'principal claro'));
    } else {
      if (falla) n.push(nodo('p', 'aviso ojo', falla.texto));
      if (!e) n.push(nodo('p', '', 'Para leer el saldo necesitas el instalador 1.2.'));
      else if (e.nfc === 'no') n.push(nodo('p', '', 'Este celular no tiene NFC, así que no puede leer la tarjeta. Puedes guardar el número para recargarla.'));
      else if (e.nfc === 'apagado') n.push(nodo('p', '', 'El NFC está apagado. Enciéndelo y vuelve aquí.'), boton('Abrir los ajustes de NFC', () => Nativo.pedir('abrir', { q: 'nfc' })), boton('Ya lo encendí', empezar, 'principal claro'));
      else n.push(nodo('p', '', 'Sirve para la TuLlave verde y la roja. La app solo lee: no puede cobrar ni cambiar nada en la tarjeta.'), boton('Leer mi tarjeta', empezar));
      const g = guardadas();
      if (g.length) { n.push(nodo('h3', '', 'Última lectura')); for (const t of g) { const d = nodo('button', 'paso servicio'), x = nodo('span', 'txt', t.numero ? `Tarjeta terminada en ${t.numero.slice(-4)}` : 'Tarjeta'); x.append(nodo('small', '', `Leída el ${cuando(new Date(t.leido - 5 * 36e5).toISOString().slice(0, 16))} · puede haber cambiado`)); d.onclick = () => { mostrada = t.numero; aviso = ''; pintar(); }; d.append(x, nodo('span', 'cuando', pesos(t.saldo))); n.push(d); } }
      n.push(...bloqueNumero(mostrada || (g[0] || {}).numero || leer('numeroTarjeta', '')));
      if (g.length || leer('numeroTarjeta', '')) n.push(boton('Borrar los datos guardados de tarjetas', () => { guardar('tarjetas', []); guardar('numeroTarjeta', ''); for (const k of ['transbordo', 'personalizadas', 'ultimaLectura']) guardar(k, null); Copito.olvidar(); if (leer('recordatorio', null)) quitarRecordatorio(); datos = null; mostrada = ''; aviso = ''; pintar(); }, 'fila'));
    }
    Lector.cambiar(el('contenidoTarjeta'), n); el('tarjeta').scrollTop = y;
    const i = el('contenidoTarjeta').querySelector('input'); if (i && typeof escrito === 'string') i.value = escrito;
  }
  /** que: 'leer' o 'recargar'. */
  function abrir(que = 'leer') { vista = que; el('tarjeta').hidden = false; el('tarjeta').scrollTop = 0; paso = 'inicio'; falla = null; aviso = ''; editando = false; datos = null; mostrada = ''; pintar(); if (que === 'leer') empezar(); else Nativo.revisar().then(() => pintar()); }
  function cerrar() { if (el('tarjeta').hidden) return false; parar(); datos = null; el('tarjeta').hidden = true; Inicio.pintar(); return true; }
  Nativo.al('tarjeta', llego);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (paso === 'esperando') paso = 'inicio'; } else if (!el('tarjeta').hidden) Nativo.revisar().then(() => pintar()); });
  return { abrir, cerrar, alPortapapeles, ultimo: () => { const t = guardadas()[0]; return t && `Último saldo: ${pesos(t.saldo)}${transbordoHasta()}`; } };
})();
