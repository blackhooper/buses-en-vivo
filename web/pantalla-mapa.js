// Mapa completo del sistema, ficha de cada parada o estación, y horario de cada ruta.
const Mapa = (() => {
  const el = id => document.getElementById(id);
  let plan, vivo, capa, puntual, nombres, abierta = null, foco = null;
  const lienzo = L.canvas({ padding: .3, tolerance: 8 });
  const ahoraT = () => { const f = Viaje.bogota(); return { fecha: f.slice(0, 10), t: (+f.slice(11, 13) * 3600 + +f.slice(14, 16) * 60 + +f.slice(17, 19)) / 10 }; };
  const limpia = s => s.replace(/\.$/, '');

  function dibujar() { // lo fijo: troncales, cable y estaciones
    // Cada tramo de troncal lleva el color de la estación más cercana. Muchas rutas comparten calle: cada pedazo se dibuja una vez.
    const zonas = base.estaciones.map((e, i) => [e[1], e[2], Colores.deZona(Colores.zona(i))]), hechos = new Set(), porColor = {};
    for (const r of base.rutas) {
      if (r[3] === 7) L.polyline(decodificar(r[4]), { renderer: lienzo, interactive: false, color: Colores.de(r), weight: 4 }).addTo(capa);
      if (r[3] !== 1) continue;
      const p = decodificar(r[4]); let tramo = null, antes = '';
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], k = [a, b].map(x => x.map(v => v.toFixed(4)).join()).sort().join('|');
        if (hechos.has(k)) { tramo = null; continue; }
        hechos.add(k);
        const la = (a[0] + b[0]) / 2, lo = (a[1] + b[1]) / 2; let d = 9, c = '';
        for (const z of zonas) { const x = (z[0] - la) ** 2 + (z[1] - lo) ** 2; if (x < d) { d = x; c = z[2]; } }
        if (!tramo || c !== antes) { tramo = [a]; (porColor[c] = porColor[c] || []).push(tramo); antes = c; }
        tramo.push(b);
      }
    }
    for (const c in porColor) L.polyline(porColor[c], { renderer: lienzo, interactive: false, color: c, weight: 4 }).addTo(capa);
    base.estaciones.forEach((e, i) => {
      if (!plan.estacion(i).length) return;
      const m = L.circleMarker([e[1], e[2]], { renderer: lienzo, radius: 6, color: Colores.deZona(Colores.zona(i)), weight: 3, fillColor: '#fff', fillOpacity: 1 }).addTo(capa);
      m.on('click', () => abrir({ estacion: i }));
    });
  }
  function alMover() { // lo que depende de qué tan cerca se mire
    if (modo !== 'mapa' || !plan) return;
    puntual.clearLayers(); nombres.clearLayers();
    const z = mapa.getZoom(), b = mapa.getBounds();
    if (z >= 14) base.estaciones.forEach((e, i) => { if (plan.estacion(i).length && b.contains([e[1], e[2]])) L.marker([e[1], e[2]], { interactive: false, opacity: 0, icon: L.divIcon({ className: '', iconSize: [0, 0] }) }).bindTooltip(nodo('span', '', e[0].split(' - ')[0]), { permanent: true, direction: 'right', offset: [8, 0], className: 'nombre-estacion' }).addTo(nombres); });
    if (z >= CERCA) base.paradas.forEach((s, i) => {
      if (s[4] >= 0 || !b.contains([s[1], s[2]]) || !plan.conServicio(i)) return;
      L.circleMarker([s[1], s[2]], { renderer: lienzo, radius: 6, color: '#00608b', weight: 2, fillColor: '#fff', fillOpacity: 1 }).on('click', () => abrir({ parada: i })).addTo(puntual);
    });
    pintar();
  }

  function hoja(...n) { const h = el('ficha'), y = h.scrollTop; h.replaceChildren(...n); h.hidden = false; document.body.classList.add('con-viaje'); h.scrollTop = y; }
  function cerrar() {
    abierta = null; el('ficha').hidden = true; if (foco) { foco.remove(); foco = null; }
    if (modo !== 'viaje') document.body.classList.remove('con-viaje');
  }
  function cabecera(titulo, estrella) { const c = nodo('div', 'cabviaje'), x = nodo('button', '', 'Cerrar'); x.onclick = cerrar; c.append(nodo('span', '', titulo)); if (estrella) c.append(estrella); c.append(x); return c; }
  function placa(r, letra) { const p = nodo('span', 'placa', letra); return Colores.pintar(p, r, letra); }
  function destino(r, letra) { const partes = partesDe(r), m = partes.find(s => s.startsWith(letra + ' ')); return m ? m.slice(letra.length + 1) : partes.join(' ↔ '); }

  /** lugar: {estacion} o {parada} */
  function abrir(lugar) {
    const enEstacion = lugar.parada >= 0 ? base.paradas[lugar.parada][4] : lugar.estacion;
    lugar = enEstacion >= 0 ? { estacion: enEstacion } : { parada: lugar.parada };
    if (modo !== 'mapa') cambiarModo('mapa');
    cerrar(); abierta = { ...lugar }; el('ficha').scrollTop = 0; ficha();
    const p = lugar.estacion >= 0 ? base.estaciones[lugar.estacion] : base.paradas[lugar.parada];
    foco = L.circleMarker([p[1], p[2]], { radius: 13, color: '#0b57b7', weight: 4, fill: false, interactive: false }).addTo(mapa);
    const z = Math.max(mapa.getZoom(), 16), alto = mapa.getSize().y, abajo = el('ficha').offsetHeight + 60, arriba = document.querySelector('header').offsetHeight;
    mapa.setView(mapa.unproject(mapa.project([p[1], p[2]], z).add([0, (abajo - arriba) / 2]), z), z, { animate: false });
  }

  function ficha() {
    const { estacion, parada } = abierta, esEst = estacion >= 0, p = esEst ? base.estaciones[estacion] : base.paradas[parada];
    const { fecha, t } = ahoraT(), filas = plan.servicios(esEst ? plan.estacion(estacion) : [parada], fecha, t), viejo = !feed || ahora() - feed.hora > FEED_VIEJO;
    let sinSentido = 0;
    const porRuta = {}; if (!viejo) for (const b of feed.buses) if (reciente(b)) (porRuta[b.ruta] = porRuta[b.ruta] || []).push(b);
    for (const f of filas) {
      f.r = base.rutas[f.ruta]; const buses = porRuta[f.r[0]] || [], vistos = new Set(); f.vivos = [];
      sinSentido += buses.filter(b => vivo.ubicar(b) === null).length;
      for (const [q, i] of f.en) for (const x of vivo.hacia(q, i, buses, fecha, t, ahora())) if (!vistos.has(x.bus.id) && x.u <= 270) { vistos.add(x.bus.id); f.vivos.push(x); }
      f.vivos.sort((a, b) => a.u - b.u);
      f.orden = f.vivos.length ? f.vivos[0].u : f.siguientes.length ? 1000 + f.siguientes[0] - t : 1e6;
    }
    filas.sort((a, b) => a.orden - b.orden);
    const cod = esEst ? '' : Viaje.codigo(p), acc = nodo('div', 'acciones'), lugar = { nombre: limpia(p[0]), lat: p[1], lon: p[2], tipo: esEst ? 'Estación de TransMilenio' : cod ? `Parada ${cod}` : 'Parada', ...(esEst ? { estacion } : { parada }) };
    for (const [k, txt] of [['desde', 'Salir de aquí'], ['hasta', 'Ir hasta aquí']]) { const b = nodo('button', '', txt); b.onclick = () => { cambiarModo('viaje'); Viaje.poner(k, lugar); }; acc.append(b); }
    const n = [cabecera(lugar.nombre, Favoritos.estrella('lugar', lugar)), nodo('small', 'aviso', `${lugar.tipo} · ${new Set(filas.map(f => f.ruta + f.letrero)).size} rutas`), acc, ...Mas.en(esEst ? [base.estaciones[estacion][3]] : [p[5]]), ...Avisos.deParada(esEst ? [base.estaciones[estacion][3], ...plan.estacion(estacion).map(i => base.paradas[i][5])] : [p[5]])];
    if (viejo) n.push(nodo('p', 'aviso', feed ? `TransMilenio no actualiza desde las ${hora(feed.hora)} Solo te muestro lo programado.` : 'Sin datos en vivo por ahora. Solo te muestro lo programado.'));
    else if (sinSentido) n.push(nodo('p', 'aviso', 'Algunos buses aparecen cuando se mueven y sé en qué sentido van. Tarda cerca de un minuto.'));
    for (const f of filas) {
      const b = nodo('button', 'paso'), tx = nodo('span', 'txt', destino(f.r, f.letrero)), c = nodo('span', 'cuando');
      const hoy = f.primero === undefined ? 'Hoy no pasa' : `${Viaje.reloj(f.primero)} a ${Viaje.reloj(f.ultimo)}${f.cada ? ` · cada ${f.cada} min aprox.` : ''}`;
      if (Avisos.deRuta(f.r[0]).length) tx.append(nodo('small', 'ojo', 'Tiene un aviso'));
      tx.append(nodo('small', '', (esEst ? `${limpia(base.paradas[f.parada][0])} · ` : '') + hoy));
      if (f.vivos.length) {
        const g = u => { const [x, y] = vivo.rango(u); return y <= 2 ? 'Llegando' : `${x} a ${y} min`; };
        c.append(nodo('span', 'vivo', g(f.vivos[0].u)), nodo('small', '', 'en vivo')); if (f.vivos[1]) c.append(nodo('small', '', `luego ${g(f.vivos[1].u)}`));
      } else if (f.siguientes.length) c.append(nodo('span', '', Viaje.reloj(f.siguientes[0])), nodo('small', '', f.siguientes[0] >= 8640 ? 'mañana' : 'programado'));
      b.append(placa(f.r, f.letrero), tx, c);
      b.onclick = () => { ruta = f.r; cambiarModo('rutas'); }; n.push(b);
    }
    n.push(nodo('p', 'aviso', 'En vivo es un cálculo con la posición del bus y puede variar por el tráfico. Programado es la hora del horario oficial.'));
    hoja(...n);
  }

  function fichaRuta() {
    cerrar(); abierta = { ruta: true }; el('ficha').scrollTop = 0;
    const r = ruta, h = plan.horario(base.rutas.indexOf(r)), tb = nodo('table', 'horario'), n = [cabecera(`${letrero(r)} ${nombre(r)}`), ...Avisos.nodosDeRuta(r[0])];
    ['Lunes a viernes', 'Sábado', 'Domingo y festivo'].forEach((d, i) => {
      const tr = nodo('tr'); tr.append(nodo('th', '', d), nodo('td', '', h[i] ? `${Viaje.reloj(h[i].primero)} a ${Viaje.reloj(h[i].ultimo)}` : 'No opera'), nodo('td', '', h[i] && h[i].cada ? `cada ${h[i].cada} min` : '')); tb.append(tr);
    });
    n.push(tb, nodo('small', 'aviso', 'Hora de salida del primer y del último bus. La frecuencia es el promedio del día.'), nodo('b', '', `${r[5].length} paradas`));
    for (const i of r[5]) { const b = nodo('button', 'fila', limpia(base.paradas[i][0])), c = Viaje.codigo(base.paradas[i]); if (c) b.append(nodo('small', '', `Parada ${c}`)); b.onclick = () => abrir({ parada: i }); n.push(b); }
    hoja(...n);
  }

  return {
    abrir, cerrar, fichaRuta,
    globo(i) { const d = nodo('div'), b = nodo('button', 'ver-parada', 'Ver próximos buses'); d.append(nodo('b', '', limpia(base.paradas[i][0])), b); b.onclick = () => { mapa.closePopup(); abrir({ parada: i }); }; return d; },
    lectura(f) { if (vivo) vivo.anotar(f); if (abierta && !abierta.ruta) ficha(); },
    iniciar(p) {
      plan = p; vivo = crearLlegadas(base, plan, decodificar); capa = L.layerGroup(); puntual = L.layerGroup(); nombres = L.layerGroup(); dibujar();
      mapa.on('moveend', alMover);
      el('buscarParada').onclick = () => Viaje.buscar(abrir); el('verHorario').onclick = () => ruta && fichaRuta();
      el('cerca').onclick = () => navigator.geolocation.getCurrentPosition(g => mapa.setView([g.coords.latitude, g.coords.longitude], 16), () => { $('textoEstado').textContent = 'No pude ubicarte. Revisa el permiso y que la ubicación esté encendida.'; }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
      setInterval(() => { if (abierta && !abierta.ruta && !document.hidden) ficha(); }, 15000);
    },
    mostrar() { capa.addTo(mapa); puntual.addTo(mapa); nombres.addTo(mapa); alMover(); },
    ocultar() { capa.remove(); puntual.remove(); nombres.remove(); },
    atras() { if (!abierta) return false; cerrar(); return true; }
  };
})();
