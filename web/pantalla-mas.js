// Pestaña "Más": tarifa, recarga, servicios cercanos y apariencia.
const Mas = (() => {
  const el = id => document.getElementById(id);
  const TEMAS = { claro: 'Claro', oscuro: 'Oscuro', noche: 'Oscuro de noche', celular: 'Como el celular' };
  const notaTiendas = () => { const r = Tiendas.resumen(); return r ? `${r.ubicadas.toLocaleString('es-CO')} tiendas y cajeros de los ${r.total.toLocaleString('es-CO')} que publica TuLlave. Los demás tienen direcciones que no pude ubicar. Lista leída el ${new Date(r.leida).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'También recargan miles de tiendas, papelerías y droguerías.'; };
  /** "09:24-18:02" → "9:24 a. m. a 6:02 p. m." */
  const horas = h => h ? h.split('-').map(x => { const [a, b] = x.split(':'); return Viaje.reloj((+a * 60 + +b) * 6); }).join(' a ') : 'Sin servicio';
  let datos, clase = 'recarga', cerca = null, cuantos = 6, conGps = false, mensaje = '';
  const pesos = n => '$' + n.toLocaleString('es-CO');
  const dia = s => new Date(s + 'T12:00:00Z').toLocaleDateString('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const enlace = (texto, url, clase = 'fila') => { const a = nodo('a', clase, texto); a.href = url; return a; };
  const vieja = () => Viaje.bogota().slice(0, 4) > datos.tarifa.desde.slice(0, 4); // la tarifa suele cambiar en enero

  // Oscuro de noche: de 6 p. m. a 6 a. m.
  function tema() {
    const t = leer('tema', 'claro'), h = +Viaje.bogota().slice(11, 13);
    document.documentElement.dataset.tema = t === 'oscuro' || t === 'noche' && (h >= 18 || h < 6) || t === 'celular' && matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  }

  function sitioDe(id) {
    const e = base.estaciones.findIndex(x => x[3] === id), p = e < 0 ? base.paradas.findIndex(x => x[5] === id) : -1, s = e < 0 ? base.paradas[p] : base.estaciones[e];
    return s && { nombre: s[0] === 'Cable portal tunal' ? 'Portal Tunal (TransMiCable)' : s[0], lat: s[1], lon: s[2], lugar: e < 0 ? { parada: p } : { estacion: e } };
  }
  const tipoHoy = () => Mapa.tipoDia(Viaje.bogota().slice(0, 10));
  const cupos = b => `${b[1].toLocaleString('es-CO')} cupos${b[2] ? ` (${b[2]})` : ''}`;
  function sitios() {
    if (clase === 'banos') return datos.banos.lista.map(b => [sitioDe(b[0]), datos.banos.horarios[b[1]]]);
    if (clase === 'bicis') return datos.bicis.lista.map(b => [sitioDe(b[0]), cupos(b)]);
    const usadas = new Set(base.paradas.map(s => s[4]));
    const i = tipoHoy();
    return [...base.estaciones.map((e, i) => [usadas.has(i) && sitioDe(e[3]), 'Taquilla de la estación']), ...Tiendas.puntos().map(p => [p, () => `${p.direccion} · Hoy: ${p.horas[i] ? horas(p.horas[i]) : 'sin servicio'}`])];
  }
  const metros = (a, b) => mapa.distance([a.lat, a.lon], [b.lat, b.lon]);
  const distancia = m => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km`;

  function ubicar() {
    mensaje = 'Buscando tu ubicación…'; pantalla();
    dondeEstoy(p => { mensaje = ''; cerca = { nombre: 'tu ubicación', lat: p.lat, lon: p.lon }; pantalla(); }, t => { mensaje = t; pantalla(); });
  }
  function opciones(lista, actual, al, nombre) {
    const d = nodo('div', 'chips'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', nombre);
    for (const [k, t] of lista) { const b = nodo('button', '', t); b.setAttribute('aria-pressed', k === actual); b.onclick = () => al(k); d.append(b); }
    return d;
  }

  function pantalla() {
    const t = datos.tarifa, r = datos.recarga, n = [], y = el('mas').scrollTop, aviso = s => nodo('p', 'aviso', s);
    const s1 = nodo('button', 'principal', 'Ver el saldo de mi TuLlave'); s1.onclick = Tarjeta.abrir;
    n.push(nodo('h3', '', 'Tu tarjeta'), s1, aviso('Lee el saldo con el NFC del celular y copia el número para recargar en Nequi.'), ...Avisos.ajustes());
    n.push(nodo('h3', '', 'Tarifa'), nodo('p', 'precio', pesos(t.pasaje)), aviso(`TransMilenio, SITP (TransMiZonal) y TransMiCable. Rige desde el ${dia(t.desde)}.`));
    if (vieja()) n.push(nodo('p', 'aviso ojo', `Esta es la tarifa de ${t.desde.slice(0, 4)} y puede haber cambiado. Compruébala en la página de la Alcaldía.`));
    n.push(nodo('p', '', `Los transbordos son gratis durante ${t.ventana} minutos si tu tarjeta TuLlave está personalizada.`),
      nodo('p', '', `TransMiPass: ${pesos(t.pase)} por ${t.viajesPase} viajes, máximo ${t.maximoDia} al día.`),
      enlace('Ver la tarifa en la página de la Alcaldía', t.fuente), aviso(`Revisada el ${dia(datos.revisado)}.`));

    n.push(nodo('h3', '', 'Recargar TuLlave'), enlace('Recargar en la página oficial', r.url, 'principal'),
      nodo('p', '', `Se abre en tu navegador. La recarga mínima es de ${pesos(r.minimo)} y cobran ${pesos(r.cargo)} por usar la plataforma. Esta app no ve tu tarjeta ni tu pago.`),
      nodo('p', '', `Después de pagar, espera al menos ${r.espera} minutos y activa la recarga: acerca la tarjeta al lector de un bus del SITP hasta que diga "recarga realizada", o hazlo en la entrada o la taquilla de una estación.`));

    n.push(nodo('h3', '', 'Servicios cercanos'), opciones([['recarga', 'Recarga'], ['banos', 'Baños'], ['bicis', 'Cicloparqueaderos']], clase, k => { clase = k; cuantos = 6; pantalla(); }, 'Tipo de servicio'));
    const acc = nodo('div', 'acciones'), a = nodo('button', '', 'Cerca de una parada'); a.onclick = () => Viaje.buscar(l => { mensaje = ''; cerca = l; pantalla(); });
    if (conGps) { const g = nodo('button', '', 'Cerca de mí'); g.onclick = ubicar; acc.append(g); }
    const v = nodo('button', '', 'Ver en el mapa'); v.onclick = () => Mapa.servicios(clase, cerca); acc.append(a, v); n.push(acc);
    if (mensaje) n.push(aviso(mensaje));
    const s = sitios().filter(x => x[0]).map(([p, d]) => ({ p, d, m: cerca ? metros(cerca, p) : 0 }));
    n.push(aviso(cerca ? `Los más cercanos a ${cerca.nombre}, en línea recta.` : 'En orden alfabético. Elige desde dónde buscar para ver los más cercanos.'));
    const orden = cerca ? (a, b) => a.m - b.m : (a, b) => !!a.p.tienda - !!b.p.tienda || a.p.nombre.localeCompare(b.p.nombre, 'es', { numeric: true });
    s.sort(orden);
    for (const { p, d, m } of s.slice(0, cuantos)) {
      const b = nodo('button', 'paso servicio'), tx = nodo('span', 'txt', p.nombre); tx.append(nodo('small', '', typeof d === 'function' ? d() : d));
      b.append(tx, nodo('span', 'cuando', cerca ? distancia(m) : '')); b.onclick = () => p.tienda ? Mapa.tienda(p) : Mapa.abrir(p.lugar); n.push(b);
    }
    if (s.length > cuantos) { const b = nodo('button', 'fila', `Ver más (${s.length - cuantos})`); b.onclick = () => { cuantos += 20; pantalla(); }; n.push(b); }
    if (clase === 'recarga') n.push(aviso(notaTiendas()), enlace('Ver las tiendas en la página de TuLlave', r.puntos));
    else {
      const f = datos[clase];
      if (clase === 'bicis') n.push(aviso('Gratis, en el horario de la estación. Lleva tu cédula y la tarjeta de propiedad de la bici. Los cupos son el total, no los que hay libres ahora, y son de octubre de 2024.'));
      n.push(enlace('Ver la lista oficial', f.fuente), aviso(`TransMilenio la actualizó el ${dia(f.fecha)}.`));
    }

    n.push(nodo('h3', '', 'Apariencia'), opciones(Object.entries(TEMAS).filter(([k]) => k !== 'celular' || Nativo.estado), leer('tema', 'claro'), k => { guardar('tema', k); tema(); pantalla(); }, 'Apariencia'), aviso('"Oscuro de noche" cambia solo: oscuro de 6 p. m. a 6 a. m.'));
    const e = nodo('button', 'fila', 'Estado de los datos y versión'); e.onclick = () => $('estado').onclick(); n.push(e, aviso('App independiente, no es oficial.'));
    el('contenidoMas').replaceChildren(...n); el('mas').scrollTop = y;
  }

  return {
    pantalla, tema, opciones, distancia, horas,
    /** Lo que se dibuja en el mapa para una clase de servicio. */
    puntos(k) {
      const antes = clase; clase = k; const lista = sitios().filter(x => x[0]).map(([p, detalle]) => ({ p, detalle: () => typeof detalle === 'function' ? detalle() : detalle })); clase = antes;
      return { lista, nota: k === 'recarga' ? notaTiendas() : `TransMilenio actualizó esta lista el ${dia(datos[k].fecha)}.`, enlace: k === 'recarga' ? enlace('Ver las tiendas en la página de TuLlave', datos.recarga.puntos) : enlace('Ver la lista oficial', datos[k].fuente) };
    }, valorPasaje: () => ({ valor: datos.tarifa.pasaje, vieja: vieja(), ano: datos.tarifa.desde.slice(0, 4) }),
    iniciar(d) { datos = d; if (leer('tiendas', null)) Tiendas.cargar().catch(() => {}); tema(); setInterval(tema, 60000); },
    conUbicacion(si) { conGps = si; if (modo === 'mas') pantalla(); },
    /** Servicios de una estación o parada, por sus códigos oficiales. */
    en(ids) {
      const v = [], w = datos.banos.lista.find(b => ids.includes(b[0])), b = datos.bicis.lista.find(x => ids.includes(x[0]));
      if (w) v.push(`Baño: ${datos.banos.horarios[w[1]]}`); if (b) v.push(`Cicloparqueadero: ${cupos(b)}`);
      return v.map(s => nodo('small', 'aviso', s));
    },
    /** Lo que cuesta un viaje. pagos: veces que se valida la tarjeta. u: tiempo entre subirse al primer y al último bus, en unidades de 10 s. */
    pasaje(buses, pagos, u) {
      const t = datos.tarifa, x = vieja() ? ` (tarifa de ${t.desde.slice(0, 4)}, puede haber cambiado)` : '';
      if (pagos < 2) return `Pasaje: ${pesos(t.pasaje)}${x}.${buses > 1 ? ' Pagas uno solo: cambias de bus sin salir de la estación.' : ''}`;
      if (u > t.ventana * 6) return `Pasaje: ${pesos(t.pasaje)}${x}. Este viaje pasa de los ${t.ventana} minutos de transbordo gratis, así que te pueden cobrar otro.`;
      return `Pasaje: ${pesos(t.pasaje)}${x}, con transbordos gratis si tu TuLlave está personalizada. Si no, pagas cada bus en el que valides.`;
    }
  };
})();
