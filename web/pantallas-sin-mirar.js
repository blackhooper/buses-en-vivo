// Las pantallas de "Usar sin mirar": cada una es un título y una lista corta. Cómo se recorren está en sin-mirar.js; lo que dicen sale de los mismos módulos que las pantallas de siempre.
const PantallasSinMirar = (() => {
  const { abrir, esperar, volver, quitar } = SinMirar, VOLVER = { t: 'Volver', k: 'volver', al: () => volver() };
  const una = t => t.charAt(0).toUpperCase() + t.slice(1), oye = () => !!Nativo.estado && !!Nativo.estado.dictado, propia = () => SinMirar.propia();
  /** El nombre de una estación trae a veces el de quien paga por él, "Portal Norte - Unicervantes": sobra, menos cuando es lo que la distingue de otra, como "Suba - Calle 95". */
  let corta = null; const deEstacion = n => { if (!corta) { corta = new Map(); for (const e of base.estaciones) { const k = e[0].split(/ [-–] /)[0]; corta.set(k, (corta.get(k) || 0) + 1); } } const k = n.split(/ [-–] /)[0]; return una(hablado(corta.get(k) > 1 ? n : k)); };
  const nombreDe = l => l.estacion >= 0 ? deEstacion(l.nombre) : l.parada >= 0 ? una(hablado(l.nombre)) : l.nombre.replace(/#/g, 'número');
  /** "la estación Calle 100": para no confundirla con la calle. */
  const aDonde = l => { const n = nombreDe(l); return l.estacion >= 0 && !/^(Portal|Estación)/.test(n) ? `la estación ${n}` : n; };
  /** "a 80 metros", "a 1,2 kilómetros". */
  const lejos = m => m < 25 ? 'aquí mismo' : m < 975 ? `a ${m < 100 ? Math.round(m / 10) * 10 : Math.round(m / 50) * 50} metros` : `a ${(m / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} kilómetros`;
  const queda = (p, l) => { const m = l.metros ?? mapa.distance([p.lat, p.lon], [l.lat, l.lon]); return m < 25 ? 'Aquí mismo' : `${una(lejos(m))}, hacia el ${PorVoz.hacia(p, l)}`; };
  /** Algo que no salió bien: se dice y se sigue donde se estaba. */
  const falla = t => { SinMirar.sonar('no', 60); Voz.decir(t); };
  const hasta = (ya, tope) => new Promise(r => { const fin = Date.now() + tope, mira = () => ya() || Date.now() > fin ? r() : setTimeout(mira, 120); mira(); });
  /** Posiciones de los buses de hace menos de tres minutos. Si no hay, se piden y se esperan un momento, no más. */
  const alMomento = () => { if (!alDia() && ahora() - ultimoIntento > 20) consultar(true); return hasta(() => alDia() || !pidiendo, 2500); };
  const interruptor = (t, si, al) => ({ t, si, al }), frase = t => t.replace(/(?<!\b[ap])\. (\p{Ll})/gu, (m, c) => `. ${c.toUpperCase()}`); // "a. m." se queda igual

  // Dónde está la persona
  /** Pide la ubicación. Android la pregunta en una ventana suya, que la voz de la app no puede leer: la primera vez se avisa. */
  function conUbicacion(al) {
    const pide = () => esperar(new Promise((si, no) => Viaje.donde(si, t => no(Error(t)))), 'Buscando dónde estás.').then(al, e => sinUbicacion(e.message, al));
    if (leer('ubicado', false) || !propia()) return pide();
    abrir(() => ({ titulo: 'Tu ubicación', dice: 'Android va a preguntar si la app puede usarla. Es una ventana del celular y esta voz no la lee: contéstala con TalkBack o con ayuda de alguien. Es una sola vez.', cosas: [{ t: 'Continuar', al: () => { quitar(); pide(); } }, VOLVER] }));
  }
  function sinUbicacion(t, al) {
    const permiso = /permiso/.test(t);
    abrir(() => ({ titulo: 'Sin ubicación', dice: t, cosas: [/^No/.test(t) && { t: permiso ? 'Abrir los ajustes de la app' : 'Abrir los ajustes de ubicación', sub: 'Son del celular: esta voz no los lee.', al: () => Nativo.pedir('abrir', { q: permiso ? 'ajustes' : 'gps' }).catch(() => {}) }, { t: 'Intentar otra vez', al: () => { quitar(); conUbicacion(al); } }, VOLVER] }));
  }

  // Escoger un sitio: hablando, escribiendo o de los guardados
  /** titulo; al(sitio); aqui: se ofrece "Desde donde estoy"; paradas: solo estaciones y paradas; menos: uno que no va en la lista. */
  function escoger(p) {
    const guardados = () => { const vistos = new Set(p.menos ? [Favoritos.idLugar(p.menos)] : []); return [...Favoritos.lista('lugar'), ...Favoritos.lista('parada'), ...Favoritos.recientes()].filter(l => l.tipo !== 'gps' && (!p.paradas || l.estacion >= 0 || l.parada >= 0) && !vistos.has(Favoritos.idLugar(l)) && vistos.add(Favoritos.idLugar(l))).slice(0, 12); };
    if (!p.paradas) Viaje.cargarDirecciones();
    abrir(() => ({ titulo: p.titulo, cosas: [
      p.aqui && { t: 'Desde donde estoy', al: () => conUbicacion(g => p.al(Viaje.aqui(g))) },
      oye() && { t: 'Dictar', al: () => SinMirar.dictar(p.paradas ? 'Di el nombre de la parada.' : 'Di el lugar o la dirección.', t => hallar(t, p)) },
      { t: 'Escribir', al: () => Escribir.abrir({ titulo: p.paradas ? 'Escribe el nombre o el código de la parada.' : 'Escribe el lugar o la dirección.', boton: 'Ver resultados', cuenta: t => Viaje.encontrar(t, p.paradas).r.length, al: t => hallar([t], p) }) },
      ...guardados().map(l => ({ t: nombreDe(l), k: 'l' + Favoritos.idLugar(l), al: () => p.al(l) })), VOLVER
    ] }));
  }
  /** "la estación de Marly", "hospital de Kennedy": lo que se dice de más no está en los nombres. */
  const sinRelleno = t => t.replace(/^(?:la |el )?(?:estaci[oó]n|paradero|parada|barrio)(?: del?)? /i, '').replace(/(?<![\p{L}])(?:al?|del?|la|las|el|los|en|y|mis?)(?![\p{L}])/giu, ' ').replace(/\s+/g, ' ').trim() || t;
  const pelado = t => plano(sinRelleno(t)).replace(/[.,]/g, '');
  /** Lo que se encontró con lo que dijo o escribió. textos: varias versiones de lo mismo; vale la primera que encuentre algo. p: { al, paradas, lista, pedido }. lista: cómo empieza el título de los resultados. pedido: lo dijo sin que se le preguntara un sitio. */
  async function hallar(textos, p) {
    const suyo = textos.map(pelado), guardado = [...(p.paradas ? [] : Favoritos.lista('lugar')), ...Favoritos.lista('parada')].find(l => suyo.includes(pelado(l.nombre))); if (guardado) return p.al(guardado); // el nombre de uno que guardó: "casa", "mi trabajo"
    const comun = !p.paradas && Favoritos.COMUNES.lugar.find(n => suyo.includes(pelado(n))); if (comun) return falla(`Todavía no has guardado ${comun}. Se guarda en Mis favoritos.`);
    const e = base.estaciones.findIndex(e => suyo.includes(pelado(deEstacion(e[0])))); if (e >= 0) return p.al(estacion(e)); // el de una estación, completo: "Portal de la 80"
    if (!p.paradas) await esperar(Viaje.cargarDirecciones(), 'Buscando.'); let q = textos[0], r = [], falta = '';
    for (const t of [...textos, ...textos.map(sinRelleno)]) { const x = Viaje.encontrar(t, p.paradas); falta = falta || x.falta; if (x.r.length) { q = t; r = x.r; break; } }
    if (!r.length) return falla(falta ? `No encontré ${textos[0]}. Una dirección se dice así: calle 72 número 10 34, o carrera 7 con calle 32. Si es en el sur, di sur.` : `No encontré ${textos[0]}.${p.pedido ? ' Di ayuda para saber qué puedes pedir.' : ''}`);
    const l = r.map(({ busca, grupo, codigo, ...x }) => x); if (l.length === 1) return p.al(l[0]); // no hay de dónde escoger, y la pantalla que sigue lo nombra
    const ver = l => l.map(x => ({ t: nombreDe(x), k: 'l' + Favoritos.idLugar(x), sub: x.parada >= 0 ? [x.tipo, ladoDe(x)].filter(Boolean).join(', ') : x.tipo === 'gps' ? '' : x.tipo, al: () => p.al(x) }));
    let cuantos = 8; const pantalla = () => ({ titulo: `${p.lista || 'Resultados de'} ${q}`, cosas: [...ver(l.slice(0, cuantos)), l.length > cuantos && { t: 'Más resultados', al: () => SinMirar.mas(() => { cuantos += 12; }) }, VOLVER] }); abrir(pantalla);
  }
  const ladoDe = l => { const h = l.parada >= 0 && base.paradas[l.parada][4] < 0 && PorVoz.lado(l.parada); return h ? `buses hacia el ${h}` : ''; };

  // Ir a un lugar
  const ir = () => escoger({ titulo: '¿A dónde vas?', al: desde });
  /** Desde dónde sale siempre lo dice la persona. */
  const desde = hasta => { Favoritos.usar(hasta); escoger({ titulo: `Vas a ${aDonde(hasta)}. ¿Desde dónde sales?`, aqui: true, menos: hasta, al: d => opciones(d, hasta) }); };
  async function opciones(de, a, en) {
    const gps = p => p.tipo === 'gps' && !p.lat; if (gps(de)) return conUbicacion(g => opciones(Viaje.aqui(g), a, en)); if (gps(a)) return conUbicacion(g => opciones(de, Viaje.aqui(g), en));
    await esperar(alMomento(), 'Buscando.'); if (de.tipo !== 'gps') Favoritos.usar(de); const r = Viaje.deOido(de, a), v = { nombre: `${Viaje.corto(de)} a ${Viaje.corto(a)}`, desde: de.tipo === 'gps' ? { nombre: 'Mi ubicación', tipo: 'gps' } : de, hasta: a.tipo === 'gps' ? { nombre: 'Mi ubicación', tipo: 'gps' } : a };
    abrir(() => { const o = r.opciones(); return {
      titulo: `Para ir a ${aDonde(a)}`, buses: !Viaje.cuando(), dice: !o.length ? r.pie ? '' : 'No encontré cómo llegar en bus a esa hora.' : r.tarde ? 'A esta hora no hay buses. Esto es lo primero que sale.' : '',
      cosas: [...(r.pie ? [{ t: `A pie son unos ${r.pie}` }] : []), ...o.map((x, i) => ({ t: x.frase, k: `op${i}`, al: () => opcion(r, i) })),
        { t: 'Cambiar la hora', sub: Viaje.hora(), k: 'hora', al: () => hora(() => opciones(de, a, 'misma')) }, { t: 'Preferencias', sub: gustosEnPalabras(), al: () => gustos(() => opciones(de, a, 'misma')) }, guardarComo('viaje', v, 'Guardar esta ruta'), VOLVER]
    }; }, en);
  }
  function opcion(r, i) {
    abrir(() => { const x = r.opciones()[i], c = x.contar(); return { titulo: `Opción ${i + 1}`, cosas: [
      { t: x.ya ? 'Empezar el viaje por voz' : 'Oír el viaje paso a paso', k: 'empezar', al: x.empezar }, c.fin && { t: c.fin }, ...c.pasos.map((t, k) => ({ t, k: `paso${k}` })), ...c.avisos.map(v => ({ t: `Aviso: ${v.titulo}`, al: () => unAviso(v) })), VOLVER
    ] }; });
  }
  const mio = ([lista, k]) => (lista.find(x => x[0] === k) || lista[0])[1], gustosEnPalabras = () => { const g = Viaje.gustos(); return `${mio(g.servicio)}, ${mio(g.prefiere).toLowerCase()}`; };
  function gustos(luego) {
    const g = () => Viaje.gustos(), fila = k => { const [lista, actual, pon] = g()[k]; return lista.map(([v, t]) => ({ t, k: v, sub: v === actual ? 'Escogido' : '', al: () => { pon(v); SinMirar.cambio('Escogido.'); } })); };
    abrir(() => ({ titulo: 'Preferencias', cosas: [{ t: 'En qué viajar' }, ...fila('servicio'), { t: 'Qué va primero' }, ...fila('prefiere'), { t: 'Listo', al: () => { quitar(); luego(); } }] }));
  }
  /** La hora del viaje, sin escribir: se va corriendo de a una hora o de a diez minutos. */
  function hora(luego) {
    const c = () => Viaje.cuando(), f = () => (c() ? c().fecha : Viaje.bogota()).slice(0, 16), mueve = m => { const h = new Date(Date.parse(f() + ':00Z') + m * 60000).toISOString(); if (h < Viaje.bogota()) return falla('Esa hora ya pasó.'); Viaje.ponerHora({ dia: h.slice(0, 10), hora: h.slice(11, 16) }); SinMirar.alDia(); Voz.decir(Viaje.hora()); };
    abrir(() => ({ titulo: '¿Cuándo viajas?', cosas: [
      { t: Viaje.hora(), k: 'cuando' }, { t: 'Una hora más', al: () => mueve(60) }, { t: 'Una hora menos', al: () => mueve(-60) }, { t: 'Diez minutos más', al: () => mueve(10) }, { t: 'Diez minutos menos', al: () => mueve(-10) }, { t: 'Un día más', al: () => mueve(1440) }, { t: 'Un día menos', al: () => mueve(-1440) },
      { ...interruptor('Llegar antes de esa hora', !!c() && c().llegar, () => { Viaje.ponerHora({ llegar: !(c() && c().llegar) }); SinMirar.cambio(`${c().llegar ? 'Prendido' : 'Apagado'}. ${Viaje.hora()}.`); }), k: 'llegar' }, c() && { t: 'Salir ahora', al: () => { Viaje.ponerHora(null); quitar(); luego(); } }, { t: 'Listo', al: () => { quitar(); luego(); } }
    ] }));
  }

  // Paradas y buses
  const cerca = () => conUbicacion(p => abrir(() => ({ titulo: 'Paradas cerca de ti', cosas: [...Viaje.cercanas(p, 8).filter((l, i) => i < 3 || l.metros < 800).map(l => ({ t: nombreDe(l), k: 'l' + Favoritos.idLugar(l), sub: [queda(p, l), una(ladoDe(l))].filter(Boolean).join('. '), al: () => parada(l) })), { t: 'Buscar otra parada', al: otraParada }, VOLVER] })));
  const otraParada = () => escoger({ titulo: '¿Qué parada?', paradas: true, al: parada });
  /** Una parada o una estación: en cuánto llega cada bus, de primero el más cercano. */
  async function parada(l) {
    await esperar(alMomento(), 'Buscando los buses.'); let cuantos = 12; const { busca, grupo, codigo, metros, ...sitio } = l, x = { ...sitio, tipo: sitio.tipo || (l.estacion >= 0 ? 'Estación de TransMilenio' : 'Parada') }, dePie = l.estacion >= 0 ? base.estaciones[l.estacion] : base.paradas[l.parada];
    const avisos = () => Avisos.deParadas(l.estacion >= 0 ? [dePie[3], ...base.paradas.filter(p => p[4] === l.estacion).map(p => p[5])] : [dePie[5]]), vagones = l.estacion >= 0 ? Viaje.vagonesDe(l.estacion) : [];
    abrir(() => { const f = Mapa.deOido(l); return { titulo: nombreDe(l), buses: true, dice: f.length ? '' : 'Por ahora no pasa ningún bus por aquí.', cosas: [
      ...avisos().slice(0, 3).map(v => ({ t: `Aviso: ${v.titulo}`, al: () => unAviso(v) })), ...f.slice(0, cuantos).map(y => ({ t: frase(y.frase), k: `bus ${y.r[0]} ${y.letrero} ${y.parada}`, al: () => bus(l, y) })), f.length > cuantos && { t: 'Más buses', al: () => SinMirar.mas(() => { cuantos = 99; }) },
      vagones.length > 1 && { t: vagones[0].nombre.length > 1 ? 'En qué plataforma para cada ruta' : 'En qué vagón para cada ruta', al: () => enVagones(l, vagones) }, { t: 'Ir hasta aquí', al: () => desde(x) }, guardarComo('parada', x, 'Guardar esta parada'), VOLVER
    ] }; });
  }
  function enVagones(l, vs) {
    const f = Mapa.deOido(l), rutas = ps => [...new Map(f.filter(y => ps.includes(y.parada)).map(y => [y.letrero, y])).values()].sort((a, b) => a.letrero.localeCompare(b.letrero, 'es', { numeric: true })).map(y => Viaje.oida(y.r, y.letrero)).join(', ');
    abrir(() => ({ titulo: vs[0].nombre.length > 1 ? 'Plataformas' : 'Vagones', cosas: [...vs.map(v => {
      const lados = [...new Set(v.lados.map(x => x.hacia))].map(h => { const r = rutas(v.lados.filter(x => x.hacia === h).map(x => x.parada)); return r && `${h ? `Hacia el ${h}: ` : ''}${r}`; }).filter(Boolean);
      return { t: `${v.nombre.length > 1 ? 'Plataforma' : 'Vagón'} ${v.nombre}${v.guia ? `, ${v.guia}` : ''}. ${lados.join('. ') || 'Ahora no pasa ninguna'}` };
    }), VOLVER] }));
  }
  /** "el B46", "la ruta 192", "el alimentador 8-1", "el TransMiCable"; y "de la ruta B46", para lo que es de ella. */
  const el = y => Viaje.laRuta(y.r, y.letrero), deLa = (r, l = rotulo(r)) => r[3] === 7 ? 'del TransMiCable' : `de la ruta ${l}`;
  const misma = (a, b) => a && a.parada === b.parada && a.letrero === b.letrero;
  function bus(l, y) {
    abrir(() => { const z = Mapa.deOido(l).find(q => misma(q, y)); return { titulo: `${una(Viaje.oida(y.r, y.letrero))} en ${nombreDe(l)}`, voz: '', buses: true, cosas: [
      { t: z ? frase(z.frase) : `${una(el(y))} ya no pasa por ahora`, k: 'viene' }, { ...interruptor('Avisarme cuando esté llegando', misma(vigila, y), () => vigilar(misma(vigila, y) ? null : { parada: y.parada, letrero: y.letrero, r: y.r })), k: 'avisar' },
      (z || y).hoy && { t: (z || y).hoy }, { t: 'Paradas que hace desde aquí', al: () => listaDe(`Paradas ${el(y).replace(/^el/, 'del').replace(/^la/, 'de la')}`, y.siguen()) }, { t: `Más ${deLa(y.r, y.letrero)}`, al: () => ruta(y.r) }, VOLVER
    ] }; });
  }
  const listaDe = (titulo, is) => abrir(() => ({ titulo, dice: `${is.length} ${is.length === 1 ? 'parada' : 'paradas'}.`, cosas: [...is.map((i, k) => ({ t: una(Viaje.sitio(i).lugar), k: `s${k}`, al: () => parada(comoLugar(i)) })), VOLVER] }));
  const estacion = e => ({ nombre: base.estaciones[e][0], lat: base.estaciones[e][1], lon: base.estaciones[e][2], estacion: e, tipo: 'Estación de TransMilenio' });
  const comoLugar = i => { const p = base.paradas[i], e = p[4]; return e >= 0 ? estacion(e) : { nombre: p[0].replace(/\.$/, ''), lat: p[1], lon: p[2], parada: i, tipo: Viaje.codigo(p) ? `Parada ${Viaje.codigo(p)}` : 'Parada' }; };

  // "Avisarme cuando esté llegando": mira los datos en vivo mientras la app esté abierta, en la pantalla que sea.
  let vigila = null, luz = null;
  const apagar = () => { if (luz) luz.release().catch(() => {}); luz = null; };
  /** La pantalla queda prendida mientras se espera: apagada, la app no puede avisar. */
  const prendida = () => navigator.wakeLock ? navigator.wakeLock.request('screen').then(l => { vigila ? luz = l : l.release(); }) : Promise.reject();
  function vigilar(v) {
    vigila = v && { ...v, dijo: '' }; SinMirar.alDia(); if (!v) { apagar(); return Voz.decir('Apagado.'); } Voz.decir('Prendido. Deja la app abierta y te aviso.');
    prendida().catch(() => Voz.decir('Toca la pantalla de vez en cuando, para que no se apague.', { sigue: true })); mirarBus();
  }
  function mirarBus() {
    if (!vigila || !SinMirar.activo()) return; const x = (Mapa.vienen(vigila.parada) || []).find(b => b.letrero === vigila.letrero); if (!x) return porHorario(); const [a, b] = Mapa.rango(x.u);
    if (b <= 2) { const cual = una(el(vigila)); vigila = null; apagar(); if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 300]); SinMirar.sonar('bien'); Voz.decir(`${cual} está llegando.`); SinMirar.alDia(); }
    else if (b <= 6 && vigila.dijo !== x.id) { vigila.dijo = x.id; if (navigator.vibrate) navigator.vibrate(150); Voz.decir(`${una(el(vigila))} llega en ${a} a ${b} minutos.`, { sigue: Voz.suena() }); }
  }
  /** Si no viene ninguno en vivo, avisa a la hora del horario, una sola vez, y sigue pendiente por si aparece. */
  function porHorario() {
    if (vigila.dijo) return; const y = Mapa.deOido({ parada: vigila.parada }).find(y => misma(vigila, y)); if (!y || y.horario === null || y.horario > 2) return;
    vigila.dijo = 'horario'; if (navigator.vibrate) navigator.vibrate(150); Voz.decir(`Según el horario, ${el(vigila)} está por pasar.`, { sigue: Voz.suena() });
  }
  document.addEventListener('visibilitychange', () => { if (!vigila || document.hidden) return; luz = null; prendida().catch(() => {}); consultar(true).then(mirarBus); });
  setInterval(mirarBus, 10000);

  // Una ruta
  const rutasCon = k => { const v = new Map(); for (const r of base.rutas) if (principal(r[0]) === r && r[6].some(l => Pedido.clave(l) === k)) v.set(r[0], r); return [...v.values()]; };
  const rotulo = r => letrero(r).replace(/\//g, ' o ');
  /** "B12, Portal Sur a Portal Norte". Si de ida lleva un letrero y de vuelta otro, cada uno con el suyo: "A153 a Centro y C153 a Suba La Gaitana". */
  function comoRuta(r) {
    const [ida, signo, vuelta] = recorrido(r).split(/ ([↔→]) /), parte = t => { const [, c, n] = (t || '').match(/^([A-Z]{1,2}\d{2,3}) (.+)$/) || [0, '', t || '']; return { c, n: una(hablado(n)) }; }, a = parte(ida), b = parte(vuelta);
    return a.c && b.c && a.c !== b.c ? `${a.c} a ${a.n} y ${b.c} a ${b.n}` : `${una(Viaje.oida(r, rotulo(r)))}, ${b.n ? `${a.n} ${signo === '→' ? 'a' : 'y'} ${b.n}` : a.n}`;
  }
  function buscarRuta() {
    const al = t => { const v = [...new Set(t.flatMap(x => { const p = Pedido.entender(x, rutasCon); return p.que === 'ruta' ? p.rutas : []; }))], nombres = v.length ? v : [...new Set(t.flatMap(x => rutasDe(x)))].slice(0, 30); if (nombres.length === 1) return ruta(nombres[0]); if (!nombres.length) return falla(`No encontré la ruta ${t[0]}.`); abrir(() => ({ titulo: `Rutas con ${t[0]}`, cosas: [...nombres.map(r => ({ t: comoRuta(r), k: 'r' + r[0], al: () => ruta(r) })), VOLVER] })); };
    abrir(() => ({ titulo: 'Buscar una ruta', cosas: [oye() && { t: 'Dictar', al: () => SinMirar.dictar('Di el número de la ruta o a dónde va.', al) }, { t: 'Escribir', al: () => Escribir.abrir({ titulo: 'Escribe el número de la ruta o a dónde va.', boton: 'Ver rutas', cuenta: t => rutasDe(t).length, al: t => al([t]) }) }, ...favoritas().map(r => ({ t: comoRuta(r), k: 'r' + r[0], al: () => ruta(r) })), VOLVER] }));
  }
  function ruta(r) {
    const ids = hermanas(r[0]), estado = () => { const n = ids.reduce((s, id) => s + deRuta(id).length, 0), c = Mapa.cuandoPasa(r); return [Mapa.corteRuta(r[0]) || c.texto, alDia() && n ? `${n} ${n === 1 ? 'bus' : 'buses'} en vivo` : ''].filter(Boolean).join(' '); };
    abrir(() => ({ titulo: comoRuta(r), dice: estado(), buses: true, cosas: [
      ...Avisos.deRuta(r[0]).slice(0, 3).map(v => ({ t: `Aviso: ${v.titulo}`, al: () => unAviso(v) })), { t: 'Dónde tomarla cerca de ti', al: () => conUbicacion(p => dondeTomarla(r, p)) },
      { t: 'Horario', al: () => abrir(() => ({ titulo: `Horario ${deLa(r)}`, cosas: [...Mapa.horarioDe(r).map(([d, h]) => ({ t: `${d}, ${h}` })), VOLVER] })) }, ...[Mapa.vigente(r), ...Mapa.otras(Mapa.vigente(r))].map((o, i) => ({ t: i ? 'Paradas del otro recorrido' : 'Paradas', al: () => listaDe(`Paradas ${deLa(o)}`, o[5]) })),
      { t: esFavorita(r[0]) ? 'Quitar de mis favoritos' : 'Guardar en mis favoritos', k: 'favorito', al: () => { const si = !esFavorita(r[0]); guardarFavs([...favs].filter(id => !ids.includes(id)).concat(si ? r[0] : [])); SinMirar.alDia(); SinMirar.sonar('bien'); Voz.decir(si ? 'Guardada.' : 'Ya no está en tus favoritos.'); } }, VOLVER
    ] }));
  }
  /** La parada más cercana de cada sentido de la ruta. */
  async function dondeTomarla(r, p) {
    await esperar(alMomento(), 'Buscando.'); const v = Mapa.vigente(r), lados = [v, ...Mapa.otras(v)].map(o => o[5].slice(0, -1).map(i => ({ i, m: mapa.distance([p.lat, p.lon], [base.paradas[i][1], base.paradas[i][2]]) })).sort((a, b) => a.m - b.m)[0]).filter(Boolean);
    abrir(() => ({ titulo: `Dónde tomar ${deLa(r).replace(/^de la |^d/, m => m === 'd' ? '' : 'la ')}`, buses: true, cosas: [...lados.map(({ i, m }) => { const s = Viaje.sitio(i), l = { lat: base.paradas[i][1], lon: base.paradas[i][2], metros: m }, f = Mapa.deOido({ parada: i }).find(y => hermanas(y.r[0]).includes(r[0])); return { t: `${una(s.completo)}. ${queda(p, l)}`, sub: f ? frase(f.frase) : '', k: `d${i}`, al: () => parada(comoLugar(i)) }; }), VOLVER] }));
  }

  // Lo guardado
  function guardarComo(t, x, texto) {
    const si = Favoritos.tiene(t, x); return { t: si ? 'Quitar de mis favoritos' : texto, k: 'favorito', al: () => { if (si) { Favoritos.cambiar(t, x, false); SinMirar.alDia(); return Voz.decir('Ya no está en tus favoritos.'); } nombrar(t, x); } };
  }
  function nombrar(t, x) {
    const pon = n => { Favoritos.cambiar(t, { ...x, nombre: n }, true); SinMirar.sonar('bien'); volver('Guardado.'); };
    abrir(() => ({ titulo: '¿Con qué nombre lo guardo?', cosas: [{ t: nombreDe(x), al: () => pon(x.nombre) }, ...(Favoritos.COMUNES[t] || []).map(n => ({ t: n, al: () => pon(n) })), oye() && { t: 'Dictar otro nombre', al: () => SinMirar.dictar('Di el nombre.', v => pon(una(v[0]).slice(0, 40))) }, { t: 'Escribir otro nombre', al: () => Escribir.abrir({ titulo: 'Escribe el nombre.', al: n => pon(una(n).slice(0, 40)) }) }, VOLVER] }));
  }
  const DE = { viaje: 'Ruta guardada', lugar: 'Lugar', bus: 'Bus', parada: 'Parada' };
  function usar({ t, x }) { if (t !== 'lugar') Favoritos.contar(t, x); t === 'lugar' ? desde(x) : t === 'viaje' ? opciones(x.desde, x.hasta) : t === 'bus' ? ruta(x) : x.estacion >= 0 || x.parada >= 0 ? parada(x) : desde(x); }
  function favoritos() {
    abrir(() => { const v = Favoritos.masUsados(40); return { titulo: 'Mis favoritos', dice: v.length ? '' : 'Todavía no hay ninguno. Puedes guardar rutas, paradas y buses desde sus pantallas.', cosas: [...v.map(f => ({ t: f.t === 'bus' ? comoRuta(f.x) : SinMirar.hablar(f.x.nombre), sub: f.t === 'parada' && f.x.estacion >= 0 ? 'Estación' : DE[f.t], k: `f${Favoritos.idCorto(f.t, f.x)}`, al: () => usar(f) })), { t: 'Guardar un lugar', al: () => escoger({ titulo: '¿Qué lugar?', al: l => { quitar(); nombrar('lugar', l); } }) }, VOLVER] }; });
  }

  // Avisos, dónde estoy, recargas y baños
  function unAviso(v) {
    const a = Avisos.enPalabras(v); abrir(() => ({ titulo: a.que, cosas: [{ t: a.titulo }, a.detalle && { t: a.detalle }, a.fecha && { t: a.fecha }, a.rutas && { t: `Rutas: ${a.rutas}` }, VOLVER].filter(Boolean) }));
  }
  async function avisos() {
    await esperar(hasta(() => Avisos.todos() || Avisos.falla(), 6000), 'Buscando avisos.');
    abrir(() => { const v = Avisos.todos(); return { titulo: 'Avisos', dice: v && v.length ? '' : v ? 'No hay avisos por ahora.' : 'No se pudieron cargar los avisos.', cosas: [...(v || []).slice(0, 40).map((x, i) => { const a = Avisos.enPalabras(x); return { t: a.titulo, k: `a${i}|${a.titulo}`, sub: [a.mia && 'En tus favoritos', a.que, a.rutas].filter(Boolean).join('. '), al: () => unAviso(x) }; }), VOLVER] }; });
  }
  const dondeEstoy_ = () => conUbicacion(async p => {
    const t = await esperar(PorVoz.dondeQueda(p), 'Buscando la esquina.');
    abrir(() => ({ titulo: 'Dónde estás', cosas: [{ t: t || 'No pude saber en qué esquina estás.' }, ...Viaje.cercanas(p, 4).map(l => ({ t: nombreDe(l), sub: queda(p, l), k: 'l' + Favoritos.idLugar(l), al: () => parada(l) })), { t: 'Ubicarme otra vez', al: () => { quitar(); dondeEstoy_(); } }, VOLVER] }));
  });
  const servicios = k => conUbicacion(async p => {
    if (k === 'recarga') await esperar(Tiendas.cargar().catch(() => {}), 'Buscando dónde recargar.');
    const v = Mas.puntos(k).lista.map(x => ({ ...x, metros: mapa.distance([p.lat, p.lon], [x.p.lat, x.p.lon]) })).sort((a, b) => a.metros - b.metros); let cuantos = 6;
    abrir(() => ({ titulo: k === 'recarga' ? 'Dónde recargar' : 'Baños', cosas: [...v.slice(0, cuantos).map(({ p: q, detalle, metros }, i) => ({ t: (q.lugar || {}).estacion >= 0 ? deEstacion(q.nombre) : una(hablado(q.nombre)), k: `p${i}`, sub: `${queda(p, { ...q, metros })}. ${SinMirar.hablar(detalle())}`, al: () => desde({ nombre: q.nombre === 'Punto de recarga' ? q.direccion : q.nombre, lat: q.lat, lon: q.lon, tipo: k === 'recarga' ? 'Punto de recarga' : 'Baño', ...(q.lugar || {}) }) })), v.length > cuantos && { t: 'Más', al: () => SinMirar.mas(() => { cuantos += 10; }) }, VOLVER] }));
  });

  // Los gestos y los ajustes
  const GESTOS = [['Un dedo hacia la derecha o hacia la izquierda', 'pasa a lo que sigue o a lo anterior'], ['Dos toques en cualquier parte', 'abren lo último que oíste'], ['El dedo quieto y después despacio', 'dice lo que va tocando'], ['Un dedo hacia abajo', 'vuelve a la pantalla anterior'], ['Un dedo hacia arriba', 'lee todo lo que sigue'], ['Un toque con dos dedos', 'calla la voz o la hace repetir'], ['Dos dedos hacia arriba o hacia abajo', 'corren una lista larga'], ['Dos toques con dos dedos', 'para decir qué necesitas']];
  /** Qué gesto, cómo se pide y para qué sirve, que se dice cuando ya salió. */
  const PRACTICA = [
    ['sigue', 'Desliza un dedo hacia la derecha, en cualquier parte de la pantalla.', 'Así pasas a lo que sigue.'], ['antes', 'Ahora hacia la izquierda.', 'Así te devuelves.'], ['abre', 'Da dos toques seguidos, en cualquier parte.', 'Así abres lo último que oíste.'],
    ['oye', 'Pon un dedo en la pantalla, déjalo quieto un momento y después muévelo despacio.', 'Así oyes lo que vas tocando.'], ['calla', 'Toca una vez con dos dedos.', 'Así callas la voz y, si ya estaba callada, repite.'], ['todo', 'Desliza un dedo hacia arriba.', 'Así te lee toda la pantalla.'], ['vuelve', 'Por último, desliza un dedo hacia abajo.', 'Así vuelves a la pantalla anterior.']
  ], FUE = { sigue: 'Ese fue hacia la derecha.', antes: 'Ese fue hacia la izquierda.', abre: 'Esos fueron dos toques.', toque: 'Ese fue un solo toque.', suelta: 'Más rápido.', calla: 'Ese fue un toque con dos dedos.', todo: 'Ese fue hacia arriba.', vuelve: 'Ese fue hacia abajo.', baja: 'Usa un solo dedo.', sube: 'Usa un solo dedo.', pide: 'Esos fueron dos toques con dos dedos.' };
  /** Enseña los gestos de a uno: dice cuál hacer y espera a que salga. Al tercer intento sigue con el otro, para que nadie se quede atascado. luego(antes): a dónde ir al terminar. */
  function practicar(luego, antes = '') {
    let n = 0, van = 0, oyo = 0; const toca = () => PRACTICA[n][0], texto = () => PRACTICA[n][1] + (n ? '' : ' O da dos toques para dejar la práctica para después.');
    const di = (...v) => { SinMirar.alDia(); Voz.decir([...v, texto()].filter(Boolean).join(' ')); }, fin = t => { SinMirar.ensenar(null); guardar('practico', true); luego(t); };
    const sigue = (...v) => { van = oyo = 0; if (++n < PRACTICA.length) return di(...v); n--; fin([...v, oye() ? 'Y dos toques con dos dedos, en cualquier pantalla, sirven para decir qué necesitas.' : '', 'Eso es todo.'].filter(Boolean).join(' ')); };
    abrir(() => ({ titulo: 'Los gestos', voz: `${antes} Vamos a practicar los gestos.`.trim(), cosas: [{ t: texto(), k: 'practica' }, ...(toca() === 'oye' ? ['Ir a un lugar', 'Qué buses vienen', 'Mis favoritos', 'Saldo de la tarjeta', 'Avisos'].map(t => ({ t })) : [])] }));
    SinMirar.ensenar((g, c) => {
      if (g === 'sale' || !n && (g === 'abre' || g === 'vuelve')) return fin('La práctica queda en Ajustes y gestos.');
      if (g === 'oye') { if (toca() === g) { oyo++; SinMirar.sonar('paso'); Voz.decir(SinMirar.dice(c)); } return; } // el dedo que explora va oyendo; cuenta cuando lo levanta
      if (g === toca() || g === 'suelta' && oyo || toca() === 'calla' && g === 'pide') { const bien = PRACTICA[n][2]; SinMirar.sonar('bien', 40); return sigue('Muy bien.', bien); }
      SinMirar.sonar('no', 40); if (++van > 2) return sigue('Sigamos con otro.'); di(toca() === 'oye' ? 'Más despacio.' : FUE[g]);
    });
  }
  function ajustes() {
    abrir(() => ({ titulo: 'Ajustes y gestos', cosas: [
      ...(propia() ? [{ t: 'Practicar los gestos', al: () => practicar(volver) }, { t: 'Lista de gestos', al: () => abrir(() => ({ titulo: 'Gestos', cosas: [...GESTOS.filter(g => oye() || !/decir/.test(g[1])).map(([a, b]) => ({ t: `${a}: ${b}` })), VOLVER] })) }] : [{ t: Voz.hay() ? 'Si apagas TalkBack, la app habla sola y se maneja con sus propios gestos.' : `Para usar la app sin TalkBack, ${Voz.FALTA}` }]),
      oye() && { t: 'Qué puedo decir', al: ayuda }, propia() && Nativo.estado.ritmo && { t: 'Velocidad de la voz', k: 'ritmo', sub: ritmo()[1], al: velocidad }, propia() && /si|falta/.test(Nativo.estado.oido) && { ...interruptor('Dictar sin que se abra otra ventana', oidoPropio(), oirAqui), k: 'oido' }, interruptor('Sonidos', leer('sonidosSinMirar', true), () => { const si = !leer('sonidosSinMirar', true); guardar('sonidosSinMirar', si); SinMirar.cambio(si ? 'Prendido.' : 'Apagado.'); }), { ...interruptor('Avisarme de mis buses en el celular', Avisos.enCelular(), avisarme), k: 'avisarme' }, { t: 'Preferencias de los viajes', sub: gustosEnPalabras(), al: () => gustos(() => {}) },
      { t: 'Salir de este modo', al: salir }, { t: `Versión ${version}` }, VOLVER
    ] }));
  }
  // Desde el instalador que trae "ritmo" y "oido"
  const RITMOS = [[.75, 'Más lenta'], [1, 'Normal'], [1.3, 'Un poco más rápida'], [1.7, 'Rápida'], [2.2, 'Muy rápida'], [3, 'La más rápida']], ritmo = () => RITMOS.reduce((a, b) => Math.abs(b[0] - Nativo.estado.ritmo) < Math.abs(a[0] - Nativo.estado.ritmo) ? b : a);
  /** Frente a la velocidad que tenga la voz del celular. Vale también para lo que avisa el viaje con la pantalla apagada. */
  function velocidad() {
    abrir(() => ({ titulo: 'Velocidad de la voz', cosas: [...RITMOS.map(r => ({ t: r[1], k: `r${r[0]}`, sub: r === ritmo() ? 'Escogido' : '', al: () => Nativo.pedir('voz/ritmo', { v: r[0] }).then(() => { Nativo.estado.ritmo = r[0]; SinMirar.cambio(`${r[1]}. Así suena la voz ahora.`); }, () => falla('No se pudo cambiar.')) })), VOLVER] }));
  }
  const oidoPropio = () => Nativo.estado.oido === 'si' && leer('oidoPropio', false);
  /** La app oye lo que se dicta sin abrir la ventana de Google encima, que esta voz no lee. Necesita el permiso del micrófono. */
  function oirAqui() {
    if (oidoPropio() || Nativo.estado.oido === 'si') { guardar('oidoPropio', !oidoPropio()); return SinMirar.cambio(oidoPropio() ? 'Prendido.' : 'Apagado.'); }
    abrir(() => ({ titulo: 'El micrófono', dice: 'Android va a preguntar si la app puede usarlo. Solo oye cuando dictas. Esta voz no lee esa ventana: contéstala con TalkBack o con ayuda de alguien. Es una sola vez.', cosas: [{ t: 'Continuar', al: () => { quitar(); Nativo.pedir('permiso/microfono').catch(() => {}); } }, VOLVER] }));
  }
  Nativo.al('permisoMicrofono', async o => { guardar('oidoPropio', !!o.si); await Nativo.revisar(); if (SinMirar.activo()) SinMirar.cambio(o.si ? 'Prendido.' : 'Android no dio el permiso.'); });
  /** Los avisos con la app cerrada. El permiso lo pregunta Android, en una ventana suya. */
  function avisarme() {
    if (Avisos.enCelular()) { Avisos.encender(false); SinMirar.alDia(); return Voz.decir('Apagado.'); }
    if (Nativo.estado.puedeAvisar || !propia()) { Avisos.encender(true); return Voz.decir('Prendido. Te aviso de tus buses favoritos aunque la app esté cerrada.', { luego: SinMirar.alDia }); }
    abrir(() => ({ titulo: 'Avisos en el celular', dice: 'Android va a preguntar si la app puede mandarte notificaciones. Esta voz no lee esa ventana: contéstala con TalkBack o con ayuda de alguien.', cosas: [{ t: 'Continuar', al: () => { quitar(); Avisos.encender(true); } }, VOLVER] }));
  }
  function salir() { abrir(() => ({ titulo: '¿Salir de este modo?', dice: 'La app vuelve a sus pantallas de siempre. Para prenderlo otra vez: Ajustes, Accesibilidad, Usar sin mirar.', cosas: [{ t: 'No, quedarme', al: () => volver() }, { t: 'Sí, salir', al: () => { SinMirar.prender(false); Voz.decir('Listo, saliste de este modo.'); } }] })); }

  /** El celular no trae voz en español y tampoco hay lector: alguien que vea tiene que ayudar. */
  const sinVoz = () => abrir(() => ({ titulo: 'Falta la voz', dice: `Para oír la app, ${Voz.FALTA}`, cosas: ['ritmo' in Nativo.estado && { t: 'Abrir los ajustes de voz del celular', al: () => Nativo.pedir('abrir', { q: 'voz' }).catch(() => {}) }, { t: 'Salir de este modo', al: () => SinMirar.prender(false) }] }));

  // El menú y lo que se pide hablando
  const menu_ = antes => SinMirar.menu(antes);
  function menu() {
    const n = (Avisos.todos() || []).length, va = PorVoz.enCurso();
    return { titulo: 'Menú principal', cosas: [
      va && { t: `Seguir el viaje a ${va}`, k: 'viaje', al: PorVoz.mostrar }, oye() && { t: 'Decir qué necesito', al: pedir }, { t: 'Ir a un lugar', al: ir }, { t: 'Qué buses vienen', al: cerca }, { t: 'Mis favoritos', al: favoritos }, { t: 'Buscar una ruta', al: buscarRuta }, { t: 'Saldo de la tarjeta', al: () => Tarjeta.abrir() },
      { t: n ? `Avisos: ${n}` : 'Avisos', k: 'avisos', al: avisos }, { t: 'Dónde estoy', al: dondeEstoy_ }, { t: 'Dónde recargar', al: () => servicios('recarga') }, { t: 'Baños cerca', al: () => servicios('banos') }, { t: 'Ajustes y gestos', al: ajustes }
    ] };
  }
  const pedir = () => SinMirar.dictar('¿Qué necesitas?', t => atender(t));
  const DECIR = ['Llévame al Portal Norte', 'De Suba a Usme', 'Qué bus me sirve para ir a Unicentro', 'Qué buses vienen', 'Qué buses pasan por Terreros', 'Cuánto le falta al B12', 'Ruta 18-3', 'Mi saldo', 'Dónde puedo recargar', 'Dónde estoy', 'Avisos', 'Mis favoritos'];
  /** Ejemplos de lo que se puede pedir. Cada uno, al abrirlo, hace lo mismo que si se hubiera dicho. */
  function ayuda() { abrir(() => ({ titulo: 'Qué puedes decir', dice: 'También el nombre de un lugar o de una ruta que hayas guardado.', cosas: [...DECIR.map(t => ({ t, al: () => atender([t], true) })), VOLVER] })); }
  /** Hace lo que se pidió. textos: hasta tres versiones de lo que se oyó. */
  function atender(textos, ejemplo) {
    const v = textos.map(t => Pedido.entender(t, rutasCon)), p = v.find(x => x.que !== 'ir') || v[0]; if (!ejemplo) SinMirar.alInicio(); // de un ejemplo se vuelve a la lista de ejemplos
    const buscar = (de, a) => hallar(textos.map((t, i) => v[i].que === 'ir' && v[i][de] || p[de]), { pedido: true, ...a });
    const mia = p.que === 'ir' && Favoritos.lista('viaje').find(x => textos.some((t, i) => [t, !v[i].desde && v[i].hasta].some(s => s && pelado(s) === pelado(x.nombre)))); if (mia) return usar({ t: 'viaje', x: mia }); // una ruta que guardó, como "Al trabajo"
    ({ viaje: () => PorVoz.enCurso() ? PorVoz.mostrar() : falla('No hay un viaje en curso.'), saldo: () => Tarjeta.abrir(), recarga: () => servicios('recarga'), banos: () => servicios('banos'), avisos, donde: dondeEstoy_, favoritos, ajustes, ayuda, menu: () => menu_(),
      ruta: () => { if (p.rutas.length === 1) return p.cuando ? conUbicacion(g => dondeTomarla(p.rutas[0], g)) : ruta(p.rutas[0]); abrir(() => ({ titulo: 'Rutas', cosas: [...p.rutas.map(r => ({ t: comoRuta(r), k: 'r' + r[0], al: () => ruta(r) })), VOLVER] })); },
      buses: () => p.en ? hallar([p.en], { paradas: true, al: parada }) : cerca(), ir: () => p.junto && Viaje.encontrar(p.junto).r.length ? hallar([p.junto], { al: desde }) : buscar('hasta', { lista: p.desde && 'A dónde: resultados de', al: a => p.desde ? buscar('desde', { lista: 'Desde dónde: resultados de', al: d => opciones(d, a) }) : desde(a) }) })[p.que]();
  }
  /** Lo que se tocó en una notificación o en el widget. */
  function irA(que) {
    const id = que.slice(4), f = /^fav\//.test(que) && Favoritos.masUsados(99).find(x => Favoritos.idCorto(x.t, x.x) === id), r = /^ruta\//.test(que) && porId[que.slice(5)]; SinMirar.alInicio();
    f ? usar(f) : r ? ruta(principal(r[0])) : ({ avisos, favoritos, tarjeta: () => Tarjeta.abrir('recargar'), viaje: () => PorVoz.enCurso() ? PorVoz.mostrar() : menu_() }[que] || (() => menu_()))();
  }
  return { menu, pedir, irA, practicar, sinVoz, comoRuta, /** Alguien pidió que le avisen de un bus: hacen falta las posiciones. */ vigilando: () => !!vigila };
})();
