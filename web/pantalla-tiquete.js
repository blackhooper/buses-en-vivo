// "Tiquete de viaje": se pregunta antes de cada viaje, el celular guarda por dónde se va y al final queda una imagen para compartir.
// Las posiciones se borran apenas se sacan los tiempos. Nada sale del celular, salvo la imagen que la persona comparta.
const MiTiquete = (() => {
  const el = id => document.getElementById(id), boton = (t, al, c = 'principal') => { const b = nodo('button', c, t); b.onclick = al; return b; };
  const g = () => leer('tiquete', null), poner = x => guardar('tiquete', x), puede = () => !!Nativo.estado && 'tiquete' in Nativo.estado;
  let plan, propio = null, imagen = null, listo = null, falla = '', turno = 0;
  const andando = () => { const t = g(), a = Acompanar.actual(); return !!(t && !t.tiempos && a && a.midiendo && a.clave === t.clave); };

  /** De cada bus, lo que hace falta para medirlo y dibujarlo. */
  const guardable = tramos => tramos.map((t, k) => {
    const r = base.rutas[plan.P[t.p][0]], c = Colores.de(r, t.bus), e = base.paradas[t.de][4], ant = k && tramos[k - 1];
    return { bus: t.bus, sube: t.sube, baja: t.baja, dura: t.dura, puntos: t.puntos.slice(0, t.paradas[t.paradas.length - 1] + 1), paradas: [0, t.paradas[t.paradas.length - 1]], sitios: (e < 0 ? [t.de] : plan.estacion(e)).map(i => [base.paradas[i][1], base.paradas[i][2]]), tm: Colores.servicio(r)[1] === 'tm', color: c, tinta: Colores.tinta(c), dentro: !!ant && (ant.a === t.de || e >= 0 && base.paradas[ant.a][4] === e) };
  });
  /** Lo que se le agrega a un viaje para que el celular lo mida, si la persona lo pidió para ese viaje. */
  function extra(clave, datos) {
    const t = g(); if (!puede() || !t || t.tiempos || t.clave !== clave) return {};
    poner({ ...t, tramos: guardable([...(datos.antes || []), ...datos.tramos]) }); return { medir: { destino: t.destino, espera: t.espera, sigue: !!t.va } };
  }

  // Antes del viaje
  function empezar(o, clave, datos, destino) {
    const u = o.aPie[o.buses.length] * 10, a = Acompanar.actual(), dia = new Date().toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' });
    falla = ''; Nativo.pedir('tiquete/borrar').catch(() => {}).then(() => {
      poner({ clave, dia, destino: [destino.lat, destino.lon], espera: Math.round(Math.max(300, u * 1.6 + 300)) });
      return Acompanar.empezar(clave, { ...datos, sigue: !!a && a.clave === clave }, f => { falla = f; const t = g(); if (f) poner(null); else if (t) poner({ ...t, va: true }); cerrar(); refrescar(); });
    });
  }
  let refrescar = () => {};
  function preguntar(o, clave, arma, destino) {
    abrir('Tiquete de viaje', [nodo('p', 'pregunta', '¿Medir este viaje?'),
      nodo('p', '', 'Actívalo antes de salir. Al final ves cuánto caminaste, cuánto esperaste cada bus y cuánto duró cada trayecto, con una imagen para compartir.'),
      nodo('p', '', 'Para medirlo, el celular guarda por dónde vas solo durante este viaje. No se envía a nadie y se borra al sacar los tiempos. También te aviso antes de cada transbordo y al llegar.'),
      boton('Medir este viaje', () => empezar(o, clave, arma(), destino)), boton('No, gracias', cerrar, 'principal claro')]);
  }
  const DIBUJO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 7v2M14 11v2M14 15v2"/></svg>';
  /** El botón en los pasos de un viaje. arma: lo mismo que "Avísame al llegar". */
  function boton_(o, clave, arma, destino) {
    if (!puede()) return []; const caja = nodo('div', 'del-tiquete'), pinta = () => {
      const mide = andando() && g().clave === clave, b = nodo('button', mide ? 'pastilla va' : 'pastilla'), i = nodo('i', 'icono'), t = nodo('span'); i.setAttribute('aria-hidden', 'true'); i.innerHTML = DIBUJO; t.append(i, mide ? 'Midiendo' : 'Tiquete'); b.append(t);
      b.setAttribute('aria-label', mide ? 'Midiendo este viaje para tu tiquete. Toca para dejar de medir' : 'Tiquete de viaje');
      b.onclick = () => andando() && g().clave === clave ? dejar(o, clave, arma) : preguntar(o, clave, arma, destino); Lector.cambiar(caja, [b]);
    };
    refrescar = () => Nativo.revisar().then(() => { if (caja.isConnected) pinta(); }); pinta(); return [caja];
  }
  function dejar(o, clave, arma) {
    abrir('Tiquete de viaje', [nodo('p', 'pregunta', '¿Dejar de medir este viaje?'), nodo('p', '', 'Se borra lo guardado hasta ahora. Los avisos del viaje siguen.'),
      boton('Dejar de medir', () => { poner(null); Acompanar.empezar(clave, { ...arma(), sigue: true }, () => { Nativo.pedir('tiquete/borrar').catch(() => {}).then(() => { cerrar(); refrescar(); }); }); }), boton('Seguir midiendo', cerrar, 'principal claro')]);
  }

  // Al terminar
  /** Saca los tiempos de lo que guardó el celular y borra las posiciones. */
  async function recoger() {
    const e = Nativo.estado, t = g(); if (!e || !(e.tiquete === 'listo' || e.tiquete === 'midiendo' && !e.viaje)) return;
    try {
      const d = await Nativo.pedir('tiquete'), u = d.puntos && d.puntos[d.puntos.length - 1]; if (!d.puntos || !d.fin && u && Date.now() - u[0] < 6e5) return; // sin terminar y sin viaje: el celular se apagó en el camino
      if (t && !t.tiempos && t.tramos && d.clave === t.clave) { const { destino, espera, va, ...queda } = t; poner({ ...queda, tiempos: Tiquete.tiempos(t.tramos, d.puntos, destino), hora: Date.now() }); }
      await Nativo.pedir('tiquete/borrar'); await Nativo.revisar(); Inicio.pintar();
    } catch (e) { }
  }
  const hecho = () => { const t = g(); if (!t || !t.tiempos) return null; if (t.visto && Date.now() - t.hora > 48 * 36e5) { poner(null); return null; } return t; };
  function cuentas(t) { const T = t.pagos ? Tiquete.conPagos(t.tiempos, t.tramos, t.pagos) : t.tiempos, v = Tiquete.pedazos(T, t.tramos); return { v, r: Tiquete.resumen(T, v) }; }
  async function mostrar() {
    const t = hecho(), mio = ++turno; if (!t) return; const { v, r } = cuentas(t); listo = null; falla = '';
    if (!r.medido) { abrir('Tiquete de viaje', [nodo('p', 'pregunta', 'No se pudo medir este viaje'), nodo('p', '', 'El celular no tuvo suficiente señal de ubicación en el camino.'), boton('Listo', () => { poner(null); cerrar(); Inicio.pintar(); })]); return; }
    poner({ ...t, visto: true }); imagen = nodo('img', 'tiquete'); imagen.alt = ImagenTiquete.enPalabras(t, v, r); pintar(t);
    await mapaDeImagen(); if (mio !== turno) return;
    const copito = await Copito.imagen(); if (mio !== turno) return;
    ImagenTiquete.dibujar(t, v, r, propio, copito).toBlob(b => { if (mio !== turno || !b) return; listo = b; if (imagen.src) URL.revokeObjectURL(imagen.src); imagen.src = URL.createObjectURL(b); }, 'image/png');
  }
  function pintar(t) {
    const conTarjeta = Nativo.estado && Nativo.estado.nfc !== 'no' && !t.pagos;
    abrir('Tiquete de viaje', [imagen, boton('Compartir', compartir), ...(falla ? [nodo('p', 'aviso ojo', falla)] : []), ...(conTarjeta ? [boton('Leer mi tarjeta para tener la hora exacta del pago', () => Tarjeta.abrir(), 'fila')] : []), boton('Borrar este tiquete', () => { poner(null); cerrar(); Inicio.pintar(); }, 'fila')]);
  }
  /** El mapa con que se dibujan las imágenes. Se lee la primera vez que hace falta. */
  const mapaDeImagen = async () => propio || (propio = crearMapaPropio(await (await fetch('calles.json')).json()));
  const compartir = async () => { if (!listo) return; falla = ''; if (!await enviar(listo)) { falla = NO_SALIO; pintar(g()); } }, NO_SALIO = 'No se pudo compartir. Inténtalo otra vez.';
  /** Abre el menú de compartir del celular con una imagen. false si no se pudo. */
  async function enviar(imagen) {
    try {
      const b = new Uint8Array(await imagen.arrayBuffer()), N = 45000; // múltiplo de 3: cada pedazo se puede leer solo
      for (let i = 0; i * N < b.length; i++) { const d = btoa(String.fromCharCode(...b.subarray(i * N, (i + 1) * N))).replace(/\+/g, '-').replace(/\//g, '_'); if (!(await Nativo.pedir('compartir/parte', { i, d })).bien) throw Error(); }
      if (!(await Nativo.pedir('compartir', { imagen: 1, t: '' })).bien) throw Error();
      return true;
    } catch (e) { return false; }
  }

  function abrir(titulo, n) { el('tituloTiquete').textContent = titulo; Lector.cambiar(el('contenidoTiquete'), n); const s = el('tiquete'), nueva = s.hidden; s.hidden = false; if (nueva) s.scrollTop = 0; }
  function cerrar() { if (el('tiquete').hidden) return false; el('tiquete').hidden = true; turno++; return true; }
  return {
    puede, extra, boton: boton_, recoger, cerrar, andando, enviar, mapaDeImagen, NO_SALIO, panel: abrir,
    /** Desde la notificación. */
    abrir: () => recoger().then(mostrar),
    /** La fila del inicio, cuando hay un tiquete listo. */
    enInicio() { const t = hecho(); if (!t) return []; const b = nodo('button', 'fila', 'Tu tiquete de viaje'); b.append(nodo('small', '', `${t.tramos[0].sube} a ${t.tramos[t.tramos.length - 1].baja}`)); b.onclick = mostrar; return [b]; },
    /** Se leyó una tarjeta: si hay un tiquete, sus pagos dan la hora exacta de entrada. Solo se guardan las horas. */
    pagos(m) {
      const t = g(); if (!t) return; const desde = (t.tiempos && t.tiempos.ini || Date.now()) - 36e5, hasta = t.hora || Date.now();
      const p = m.filter(x => x.tipo === 'Viaje' && x.fecha).map(x => Date.parse(x.fecha + ':00-05:00')).filter(x => x > desde - (t.tiempos ? 0 : 3 * 36e5) && x <= hasta).sort((a, b) => a - b);
      if (!p.length) return; poner({ ...t, pagos: [...new Set([...(t.pagos || []), ...p])] }); if (t.tiempos && !el('tiquete').hidden) mostrar();
    },
    iniciar(p) { plan = p; el('cerrarTiquete').onclick = cerrar; Nativo.al('tiquete', () => Nativo.revisar().then(recoger)); document.addEventListener('visibilitychange', () => { if (!document.hidden && g() && !g().tiempos) Nativo.revisar().then(recoger); }); }
  };
})();
