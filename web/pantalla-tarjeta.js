// Lo que la interfaz le pide a la parte Android (desde el instalador 1.0) y la pantalla del saldo.
const Nativo = (() => {
  const oyentes = {}; let estado = null;
  const pedir = (que, datos) => fetch(`app/${que}${datos ? '?' + new URLSearchParams(datos) : ''}`, { cache: 'no-store' }).then(r => { if (!r.ok) throw Error(); return r.json(); });
  window.alNativo = o => (oyentes[o.tipo] || (() => {}))(o);
  return {
    pedir, al: (tipo, fn) => { oyentes[tipo] = fn; }, get estado() { return estado; },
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
    datos = { ...r, leido: Date.now() }; recordar({ numero: r.numero, saldo: r.saldo, leido: datos.leido }); pintar();
  }
  async function copiar(n) {
    let bien = false;
    try { bien = (await Nativo.pedir('copiar', { t: n })).bien; } catch (e) { try { await navigator.clipboard.writeText(n); bien = true; } catch (e) { } }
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
  function pintar(escrito) {
    if (el('tarjeta').hidden) return;
    const n = [], e = Nativo.estado, y = el('tarjeta').scrollTop, p = Mas.valorPasaje();
    el('tituloTarjeta').textContent = vista === 'recargar' ? 'Recargar' : 'Mi tarjeta';
    if (vista === 'recargar') { n.push(...bloqueNumero(mostrada || (guardadas()[0] || {}).numero || leer('numeroTarjeta', '')), ...Mas.recarga()); el('contenidoTarjeta').replaceChildren(...n); el('tarjeta').scrollTop = y; if (typeof escrito === 'string') el('contenidoTarjeta').querySelector('input').value = escrito; return; }
    if (paso === 'esperando') {
      const d = nodo('div', 'acerca'); d.append(nodo('span', 'onda'), nodo('b', '', falla ? 'Inténtalo otra vez' : 'Acerca la tarjeta'), nodo('p', '', 'Ponla quieta contra la parte de atrás del celular, sin la funda si es gruesa.')); n.push(d);
      if (falla) { n.push(nodo('p', 'aviso ojo', falla.texto)); if (falla.codigo) n.push(nodo('p', 'aviso', `Código para reportarlo: ${falla.codigo}`)); }
      n.push(boton('Cancelar', () => { parar(); falla = null; pintar(); }, 'principal claro'));
      el('contenidoTarjeta').replaceChildren(...n); return;
    }
    if (paso === 'leida') {
      n.push(nodo('p', 'grupo', 'Saldo'), nodo('p', 'precio', pesos(datos.saldo)));
      const v = Math.floor(datos.saldo / p.valor);
      n.push(nodo('p', '', datos.saldo < 0 ? 'La tarjeta quedó debiendo. Se descuenta en la próxima recarga.' : v ? `Te alcanza para ${v} ${v === 1 ? 'pasaje' : 'pasajes'} de ${pesos(p.valor)}${p.vieja ? ` (tarifa de ${p.ano}, puede haber cambiado)` : ''}.` : `No alcanza para un pasaje de ${pesos(p.valor)}${p.vieja ? ` (tarifa de ${p.ano}, puede haber cambiado)` : ''}.`),
        nodo('p', 'aviso', 'Es lo que dice la tarjeta en este momento. Una recarga que no hayas activado todavía no aparece.'));
      n.push(...bloqueNumero(datos.numero || leer('numeroTarjeta', '')));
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
      if (g.length || leer('numeroTarjeta', '')) n.push(boton('Borrar los datos guardados de tarjetas', () => { guardar('tarjetas', []); guardar('numeroTarjeta', ''); datos = null; mostrada = ''; aviso = ''; pintar(); }, 'fila'));
    }
    el('contenidoTarjeta').replaceChildren(...n); el('tarjeta').scrollTop = y;
    const i = el('contenidoTarjeta').querySelector('input'); if (i && typeof escrito === 'string') i.value = escrito;
  }
  /** que: 'leer' o 'recargar'. */
  function abrir(que = 'leer') { vista = que; el('tarjeta').hidden = false; el('tarjeta').scrollTop = 0; paso = 'inicio'; falla = null; aviso = ''; editando = false; datos = null; mostrada = ''; pintar(); if (que === 'leer') empezar(); else Nativo.revisar().then(() => pintar()); }
  function cerrar() { if (el('tarjeta').hidden) return false; parar(); datos = null; el('tarjeta').hidden = true; Inicio.pintar(); return true; }
  Nativo.al('tarjeta', llego);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (paso === 'esperando') paso = 'inicio'; } else if (!el('tarjeta').hidden) Nativo.revisar().then(() => pintar()); });
  return { abrir, cerrar, ultimo: () => { const t = guardadas()[0]; return t && `Último saldo: ${pesos(t.saldo)}`; } };
})();
