// Tarifa, recarga, servicios del mapa (recargas, baños y bicis) y apariencia.
const Mas = (() => {
  const el = id => document.getElementById(id);
  const TEMAS = { claro: ['Clara'], oscuro: ['Oscura'], noche: ['De noche', 'Oscura solo de noche.'], celular: ['Celular', 'La misma que tenga el celular.'] };
  const notaTiendas = () => { const r = Tiendas.resumen(); return r ? `${r.ubicadas.toLocaleString('es-CO')} tiendas y cajeros, además de las estaciones.` : 'También recargan miles de tiendas, papelerías y droguerías.'; };
  /** "09:24-18:02" → "9:24 a. m. a 6:02 p. m." */
  const horas = h => h ? h.split('-').map(x => { const [a, b] = x.split(':'); return Viaje.reloj((+a * 60 + +b) * 6); }).join(' a ') : 'Sin servicio';
  let datos;
  const pesos = n => '$' + n.toLocaleString('es-CO');
  const dia = s => new Date(s + 'T12:00:00Z').toLocaleDateString('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const enlace = (texto, url, clase = 'fila') => { const a = nodo('a', clase, texto); a.href = url; return a; };
  const vieja = () => Viaje.bogota().slice(0, 4) > datos.tarifa.desde.slice(0, 4); // la tarifa suele cambiar en enero

  // Oscuro de noche: de 6 p. m. a 6 a. m.
  function tema() {
    const t = leer('tema', 'claro'), h = +Viaje.bogota().slice(11, 13);
    const antes = document.documentElement.dataset.tema; document.documentElement.dataset.tema = t === 'oscuro' || t === 'noche' && (h >= 18 || h < 6) || t === 'celular' && matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro'; if (antes !== document.documentElement.dataset.tema) ponerVestido();
    if (antes && antes !== document.documentElement.dataset.tema && mapa.hasLayer(propio)) propio.redraw();
  }

  function sitioDe(id) {
    const e = base.estaciones.findIndex(x => x[3] === id), p = e < 0 ? base.paradas.findIndex(x => x[5] === id) : -1, s = e < 0 ? base.paradas[p] : base.estaciones[e];
    return s && { nombre: s[0] === 'Cable portal tunal' ? 'Portal Tunal (TransMiCable)' : s[0], lat: s[1], lon: s[2], lugar: e < 0 ? { parada: p } : { estacion: e } };
  }
  const tipoHoy = () => Mapa.tipoDia(Viaje.bogota().slice(0, 10));
  const cupos = b => `${b[1].toLocaleString('es-CO')} cupos${b[2] ? ` (${b[2]})` : ''}`;
  function sitios(clase) {
    if (clase === 'banos') return datos.banos.lista.map(b => [sitioDe(b[0]), datos.banos.horarios[b[1]]]);
    if (clase === 'bicis') return datos.bicis.lista.map(b => [sitioDe(b[0]), cupos(b)]);
    const usadas = new Set(base.paradas.map(s => s[4]));
    const i = tipoHoy();
    return [...base.estaciones.map((e, i) => [usadas.has(i) && sitioDe(e[3]), 'Taquilla de la estación']), ...Tiendas.puntos().map(p => [p, () => `${p.direccion} · Hoy: ${p.horas[i] ? horas(p.horas[i]) : 'sin servicio'}`])];
  }
  const distancia = m => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km`;

  function opciones(lista, actual, al, nombre) {
    const d = nodo('div', 'partes'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', nombre);
    for (const [k, t] of lista) { const b = nodo('button', '', t); b.setAttribute('aria-pressed', k === actual); b.onclick = () => al(k); d.append(b); }
    return d;
  }

  const aviso = (s, c = 'aviso') => nodo('p', c, s);
  /** Lo que cuesta el pasaje, para "Mi tarjeta". */
  function tarifa() {
    const t = datos.tarifa, p = nodo('p', '', 'Pasaje: '); p.append(nodo('b', '', pesos(t.pasaje)), `. Transbordos gratis por ${t.ventana} minutos con tarjeta personalizada.`);
    return [p, ...(vieja() ? [aviso(`Esta es la tarifa de ${t.desde.slice(0, 4)} y puede haber cambiado. Compruébala en la página de la Alcaldía.`, 'aviso ojo')] : [])];
  }
  /** Lo que hay que saber para recargar por internet y para el TransMiPass. */
  function recarga() {
    const t = datos.tarifa, r = datos.recarga;
    return [nodo('h3', '', 'Por la página oficial'), enlace('Recargar en la página oficial', r.url, 'principal claro'), aviso(`Se abre en tu navegador. La recarga mínima es de ${pesos(r.minimo)} y cobran ${pesos(r.cargo)} por usar la plataforma.`),
      nodo('h3', '', 'Activa la recarga'), nodo('p', '', `Después de pagar, espera al menos ${r.espera} minutos. Luego acerca la tarjeta al lector de un bus del SITP hasta que diga "recarga realizada", o hazlo en la entrada o la taquilla de una estación.`),
      nodo('h3', '', 'TransMiPass'), nodo('p', '', `${pesos(t.pase)} por ${t.viajesPase} viajes, máximo ${t.maximoDia} al día.`),
      nodo('h3', '', 'Tarifa'), nodo('p', '', `${pesos(t.pasaje)} en TransMilenio, SITP (TransMiZonal) y TransMiCable, desde el ${dia(t.desde)}.`), enlace('Ver la tarifa en la página de la Alcaldía', t.fuente)];
  }
  /** Un selector en una fila y, si la elegida lo necesita, qué hace. */
  const apariencia = luego => [opciones(Object.entries(TEMAS).filter(([k]) => k !== 'celular' || Nativo.estado).map(([k, [t]]) => [k, t]), leer('tema', 'claro'), k => { guardar('tema', k); tema(); luego(); }, 'Apariencia'), ...[(TEMAS[leer('tema', 'claro')] || [])[1]].filter(Boolean).map(s => aviso(s))];
  /** Lo mismo en alto contraste: todo lo que ya está pintado, el mapa incluido, toma los colores nuevos. */
  function ponerContraste(si) { Contraste.poner(si); if (mapa.hasLayer(calles) || mapa.hasLayer(propio)) { if (mapa.hasLayer(propio)) propio.redraw(); ponerFondo(); } Inicio.pintar(); }
  /** Con qué mapa se dibujan las calles. */
  const fondo = luego => [opciones([['actual', 'Actual'], ['nuevo', 'Nuevo']], leer('mapa', 'actual'), k => { guardar('mapa', k); if (conMapa() || mapa.hasLayer(calles) || mapa.hasLayer(propio)) ponerFondo(); luego(); }, 'Mapa')];
  /** Tamaño de letras, botones e iconos. Se suma al que ya tenga el celular. */
  const letra = luego => [opciones(Tamano.OPCIONES.map(([t, z]) => [z, t]), Tamano.elegido(), z => { Tamano.poner(z); luego(); el('ajustes').querySelector('[aria-label="Tamaño de letra"] [aria-pressed=true]').scrollIntoView({ block: 'center' }); }, 'Tamaño de letra')];
  /** Si al escoger un viaje se abre de una vez paso a paso y con voz. */
  const porVoz = luego => [opciones(Nativo.estado.lector ? [['', 'Cuando lo pida'], ['si', 'En todos los viajes']] : [['', 'No'], ['pida', 'Cuando la pida'], ['si', 'Siempre']], Nativo.estado.lector && leer('porVoz', '') === 'pida' ? '' : leer('porVoz', ''), k => { guardar('porVoz', k); luego(); }, 'Guía por voz en los viajes')];

  function sinMirar() { const b = Avisos.interruptor('Usar sin mirar', false, () => SinMirar.empezar()); b.firstChild.append(nodo('small', '', 'La app habla y se maneja con gestos')); return b; }
  /** Todo lo que ayuda a quien ve poco o nada, en un solo sitio. */
  const accesibilidad = luego => {
    const parte = (t, n) => { const d = nodo('div', 'parte'); d.append(nodo('span', '', t), ...n); return d; };
    return [parte('Tamaño de letra', letra(luego)), Avisos.interruptor('Alto contraste', Contraste.si(), ponerContraste), ...(PorVoz.puede() ? [parte('Guía por voz en los viajes', porVoz(luego))] : []), ...(SinMirar.puede() ? [sinMirar()] : (Nativo.estado || {}).voz === 'no' ? [aviso(`Para usar la app sin mirar, ${Voz.FALTA}`)] : [])];
  };

  return {
    tarifa, recarga, apariencia, accesibilidad, ponerContraste, fondo, tema, transbordos: () => ({ ventana: datos.tarifa.ventana, maximo: datos.tarifa.transbordos }), distancia, horas,
    /** Lo que se dibuja en el mapa para una clase de servicio. */
    puntos(k) {
      const lista = sitios(k).filter(x => x[0]).map(([p, detalle]) => ({ p, detalle: () => typeof detalle === 'function' ? detalle() : detalle }));
      return { lista, nota: k === 'recarga' ? notaTiendas() : k === 'bicis' ? 'Gratis, en el horario de la estación. Lleva tu cédula y la tarjeta de propiedad de la bici. Cupos totales.' : '', enlace: k === 'recarga' ? enlace('Ver las tiendas en la página de TuLlave', datos.recarga.puntos) : enlace('Ver la lista oficial', datos[k].fuente) };
    }, valorPasaje: () => ({ valor: datos.tarifa.pasaje, vieja: vieja(), ano: datos.tarifa.desde.slice(0, 4) }),
    iniciar(d) { datos = d; if (leer('tiendas', null)) Tiendas.cargar().catch(() => {}); tema(); setInterval(tema, 60000); },
    /** Servicios de una estación o parada, por sus códigos oficiales. */
    en(ids) {
      const v = [], w = datos.banos.lista.find(b => ids.includes(b[0])), b = datos.bicis.lista.find(x => ids.includes(x[0]));
      if (w) v.push(`Baño: ${datos.banos.horarios[w[1]]}`); if (b) v.push(`Cicloparqueadero: ${cupos(b)}`);
      return v.map(s => nodo('small', 'aviso', s));
    },
    /** "Pasaje: $3.550", o la suma si se paga más de uno. */
    pesosPasaje: n => `${n > 1 ? `${n} pasajes` : 'Pasaje'}: ${pesos(datos.tarifa.pasaje * n)}`,
    /** Lo que cuesta un viaje. cobrado: la combinación no entra en los transbordos gratis. pagos: veces que se valida la tarjeta. u: tiempo entre subirse al primer y al último bus, en unidades de 10 s. */
    pasaje(buses, pagos, u, cobrado) {
      const t = datos.tarifa, x = vieja() ? ` (tarifa de ${t.desde.slice(0, 4)}, puede haber cambiado)` : '';
      if (pagos < 2) return `Pasaje: ${pesos(t.pasaje)}${x}.${buses > 1 ? ' Pagas uno solo.' : ''}`;
      if (cobrado) return `Pasaje: ${pesos(t.pasaje)}${x}. En este viaje te cobran otro, porque ${cobrado}.`;
      if (u > t.ventana * 6) return `Pasaje: ${pesos(t.pasaje)}${x}. Este viaje pasa de los ${t.ventana} minutos de transbordo gratis, así que te pueden cobrar otro.`;
      return `Pasaje: ${pesos(t.pasaje)}${x}, con transbordos gratis si tu TuLlave está personalizada. Si no, pagas cada bus en el que valides.`;
    }
  };
})();
