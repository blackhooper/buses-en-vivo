// "Viaje por voz": una sola pantalla que acompaña todo el viaje, hecha para usarla sin mirar. Las frases las arma viaje-por-voz.js; aquí se decide cuándo se oyen.
// Habla una sola voz: TalkBack si está prendido y, si no, la del celular. Nada de esto sale del teléfono.
const PorVoz = (() => {
  const el = id => document.getElementById(id), VIBRA = { bien: [70], ojo: [70, 90, 70], cambio: [280, 120, 70, 90, 70], baja: [420, 140, 420, 140, 420] }, suma = a => a.reduce((s, x) => s + x, 0);
  // El cuarto botón dice lo que la persona confirma. A los pasos SOLOS no se llega con el botón: pasan cuando pasan.
  const YA = { plan: 'Empezar', camina: 'Ya llegué', busca: 'Ya llegué', cambio: 'Ya llegué', espera: 'Ya me subí', llega: 'Ya me subí', abordo: 'Ya me bajé', alistate: 'Ya me bajé', baja: 'Ya me bajé', sale: 'Terminar' }, SOLOS = ['llega', 'alistate', 'baja'];
  // Lo que le puede faltar al celular para avisar la bajada: cómo se dice, el botón y a dónde lleva.
  const FALTA = { ubicacion: ['necesito tu ubicación precisa', 'Dar permiso', 'ajustes'], avisos: ['necesito permiso de mandar notificaciones', 'Dar permiso', 'ajustes'], gps: ['enciende la ubicación del celular', 'Encenderla', 'gps'] };
  let plan, accesos, voz, guia, esquina = null, buscaEsquinas = null, v = null, gps = null, luz = null;

  function preparar() {
    if (voz) return; guia = crearGuia(base, plan, crearVagones(base, accesos), decodificar);
    voz = crearViajeVoz({ base, plan, guia, sitio: Viaje.sitio, hablado, rango: Mapa.rango, esquina: (a, o) => esquina && esquina(a, o) });
  }
  /** Los nombres de las esquinas pesan 3 MB: solo cuando se abre un viaje. Mientras llegan, las frases salen sin esquina. */
  function traerEsquinas() {
    return buscaEsquinas = buscaEsquinas || fetch('direcciones.json').then(r => r.json()).then(d => { esquina = crearEsquinas(d); if (v) { armar(); pintar(); } }).catch(() => { buscaEsquinas = null; });
  }
  const armar = () => { v.pasos = voz.pasos(v.o, v.desde, v.hasta, v.fecha); }, paso = () => v.pasos[v.n], indice = (id, k) => v.pasos.findIndex(s => s.id === id && s.k === k), abierta = () => !!v && !el('porVoz').hidden;

  // Hablar
  const decir = (t, espera = 0) => Voz.decir(t, { espera });
  /** Lo que dice el paso ahora. Mientras espera, incluye en cuánto llega el bus. */
  const texto = () => { const p = paso(); return v.dicho || [p.texto, p.id === 'espera' && llegada(p.k).texto].filter(Boolean).join(' '); };
  /** Vibra y lo dice. Los avisos que manda el celular ya vibraron. */
  function contar(quieto) { const w = VIBRA[paso().vibra]; if (!quieto && navigator.vibrate) navigator.vibrate(w); decir([texto(), SinMirar.propia() && `Dos toques: ${el('sigueVoz').textContent}.`].filter(Boolean).join(' '), quieto ? 0 : suma(w) + 120); }
  function responder(t) { v.responde = t; pintar(); el('porVoz').scrollTop = 0; decir(t); }

  function pintar() {
    if (!v) return; const p = paso(), b = p.k >= 0 && v.o.buses[p.k], c = b ? Colores.fondo(Colores.de(Viaje.rutaDe(b), p.bus)) : colorPrincipal(), s = el('porVoz').style, t = v.responde || texto(); s.setProperty('--c', c); s.setProperty('--t', b ? Colores.tinta(c) : '#ffffff');
    el('pasoVoz').replaceChildren(nodo('span', 'etapa', p.etapa), nodo('b', p.bus.length > 4 ? 'largo' : '', p.bus), nodo('span', 'frase', t)); el('pasoVoz').setAttribute('aria-label', `${p.etapa}. ${t}`);
    el('antesVoz').disabled = v.n === 0; el('sigueVoz').textContent = v.vivo ? YA[p.id] : v.n < v.pasos.length - 1 ? 'Siguiente paso' : 'Terminar';
  }
  function ir(n, dicho = '', quieto) { v.n = n; v.dicho = dicho; v.responde = ''; recordar(); pintar(); el('porVoz').scrollTop = 0; contar(quieto); vigilar(); }

  // Pasar de un paso a otro
  function siguiente() {
    const p = paso(); let n = v.n + 1; if (!v.vivo) return n < v.pasos.length ? ir(n) : terminar(); // para practicar en la casa se oyen todos
    if (p.id === 'plan') acompanar(); if (p.id === 'espera' || p.id === 'llega') subio(p.k);
    while (n < v.pasos.length && SOLOS.includes(v.pasos[n].id)) n++; n < v.pasos.length ? ir(n) : terminar();
  }
  function anterior() { let n = v.n - 1; while (n > 0 && v.vivo && SOLOS.includes(v.pasos[n].id)) n--; if (n >= 0) ir(n); }
  /** Dijo que se subió. Si el que estaba llegando era otro de los que también sirven, el viaje sigue en ese. */
  function subio(k) {
    const c = v.cerca; v.cerca = null; if (!c || c.k !== k || c.letrero === paso().bus) return;
    const { fecha, t } = Mapa.ahoraT(), o = voz.tomar(v.o, k, c.letrero, fecha, t); if (o) { v.o = o; armar(); acompanar(true); }
  }
  function terminar() {
    const a = Acompanar.actual(); if (a && a.clave === v.clave) Acompanar.terminar(); v = null; recordar(); cerrar(); setTimeout(() => decir('Fin del viaje.'), 700); // al terminar, el celular apaga su voz y la vuelve a prender
  }

  // Lo que pasa solo
  /** En cuánto llega el bus k: en vivo y, sin datos, el próximo del horario. */
  function llegada(k) {
    const b = v.o.buses[k], s = v.pasos[indice('espera', k)]; if (!v.vivo) return { texto: s.viene };
    const { fecha, t } = Mapa.ahoraT(), h = plan.variantes(plan.P[b.p][0], b.sube, b.baja).map(([p, i, j]) => plan.pasaDesde(p, i, j, fecha, t, -Infinity)).filter(Boolean).sort((x, y) => x.sale - y.sale)[0];
    return voz.llega(h ? { ...b, sale: h.sale } : b, Mapa.vienen(b.sube) || [], s.ahi.sirven);
  }
  function mirarBuses() {
    if (!abierta() || !v.vivo || document.hidden) return; const p = paso(); if (p.id !== 'espera' && p.id !== 'llega') return; const r = llegada(p.k);
    if (r.cerca && !v.vistos.includes(r.id)) { v.vistos.push(r.id); v.cerca = { k: p.k, letrero: r.letrero, id: r.id }; ir(indice('llega', p.k), r.texto); }
    else if (p.id === 'llega' && v.cerca && r.id !== v.cerca.id) { v.cerca = null; ir(indice('espera', p.k), `Ya pasó. Si te subiste, toca “Ya me subí”. Si no: ${r.texto[0].toLowerCase()}${r.texto.slice(1)}`); }
    else if (p.id === 'espera' && !v.responde && !v.dicho) pintar(); // los minutos cambian en la pantalla, sin hablar
  }
  /** El GPS de la página, solo con la pantalla prendida y cuando sirve: al caminar hacia la parada y mientras espera. */
  function vigilar() {
    const si = abierta() && v.vivo && !document.hidden && ['camina', 'espera', 'llega'].includes(paso().id);
    if (si && gps === null) gps = navigator.geolocation.watchPosition(ubicar, () => {}, { enableHighAccuracy: true, maximumAge: 5000 }); else if (!si && gps !== null) { navigator.geolocation.clearWatch(gps); gps = null; }
  }
  const metros = (g, i) => Math.hypot((base.paradas[i][1] - g.lat) * 110574, (base.paradas[i][2] - g.lon) * 110950);
  function ubicar({ coords: { latitude: lat, longitude: lon, accuracy: error } }) {
    if (!v) return; const g = v.pos = { lat, lon, error, hora: Date.now() }, p = paso(), b = p.k >= 0 && v.o.buses[p.k]; if (!b || error > 50) return;
    if (p.id === 'camina') { const e = base.paradas[b.sube][4], m = Math.min(...(e < 0 ? [b.sube] : plan.estacion(e)).map(i => metros(g, i))); if (m < Math.max(e < 0 ? 30 : 60, error)) ir(v.n + 1); } // entre un vagón y otro hay unos 70 metros
    else if (p.id === 'espera' || p.id === 'llega') { const a = guia.avance(b.p, b.i, b.j, lat, lon); v.lejos = a.metros > 200 + error && a.lejos < 60 ? (v.lejos || 0) + 1 : 0; if (v.lejos > 2) { v.lejos = 0; subio(p.k); ir(indice('abordo', p.k), voz.yaVa(v.o.buses[p.k])); } }
  }
  /** Lo que avisa el celular durante el viaje: una parada antes, al llegar y si se pasó. Con la app a la vista, lo dice esta página. */
  function aviso(a) {
    const p = v && v.vivo && paso(); if (!p) return decir(a.voz);
    if (a.clase === 'pasaste') return ['abordo', 'alistate', 'baja'].includes(p.id) ? sePaso(p.k, undefined, a.voz) : undefined; // si ya dijo que se bajó, no
    const id = a.clase === 'bajate' ? 'baja' : 'alistate', n = v.pasos.findIndex((s, i) => i >= v.n && s.id === id); if (n < 0) decir(a.voz); else ir(n, a.voz, true);
  }
  /** Siguió derecho en la bajada del bus k: el viaje sigue con el plan nuevo. va: por dónde va, si se sabe. dicho: lo que ya oyó del celular. */
  function sePaso(k, va, dicho) {
    const b = v.o.buses[k], r = voz.pasado(b, v.hasta, v.fecha, va); if (!r) return dicho && ir(v.n, dicho, true);
    v.o = voz.seguir(va || { p: b.p, i: b.j, t: b.llega }, r, v.fecha); armar(); ir(indice('abordo', 0), dicho || r.texto, true); acompanar();
  }
  /** Al desbloquear, el celular ya daba por bajada la persona del bus k. Si va bien adelante sobre esa misma ruta, en realidad se pasó. En la calle no se mira: puede ir a pie hacia el otro paradero. */
  async function revisarBajada(k) {
    const mio = v, n = v.n, b = v.o.buses[k], sig = v.o.buses[k + 1], e = base.paradas[b.baja][4]; if (!sig || e < 0 || base.paradas[sig.sube][4] !== e) return;
    const g = await posicion(true); if (v !== mio || v.n !== n || !g || g.error > 100) return;
    const a = guia.avance(b.p, b.j, plan.P[b.p][1].length - 1, g.lat, g.lon); if (a.metros > 400 && a.lejos < 60) sePaso(k, { p: b.p, i: a.i, t: Mapa.ahoraT().t });
  }
  /** Con la pantalla apagada esta página se duerme y el celular sigue el viaje. Al volver se pone donde él va, y nunca se devuelve de lo que la persona ya dijo. false si no se movió. */
  function alDia() {
    const p = paso(), a = Acompanar.actual(), T = a && a.clave === v.clave && v.titulos || [], k = T.findIndex(([toma, baja], i) => i >= p.k && (a.titulo === toma || a.titulo === baja)), fin = T.length - 1; let n = -1, dicho = '';
    if (k >= 0 && a.titulo === T[k][1]) { n = indice('abordo', k); dicho = Lector.largo(`${a.titulo}. ${a.texto}.`); } else if (k > p.k && p.k >= 0) n = v.pasos.findIndex(s => s.k === k); else if (fin >= 0 && a.titulo === T[fin][2]) n = indice('baja', fin);
    const si = n > v.n || n === v.n && !!dicho; if (si) ir(n, dicho, true); if (si && k > p.k && !dicho) revisarBajada(k - 1); return si;
  }
  /** Lo que contestó el celular al pasarle el viaje. Quien no ve cuenta con que le avisen la bajada: si falta algo para poder hacerlo, se dice en voz alta. */
  function recibio(falla) {
    if (!abierta() || !v.vivo) return; if (!falla) { if (v.falto) { v.falto = false; quitarHoja(); responder(`Listo: te aviso dónde bajarte. ${texto()}`); } return; }
    const [que, boton, lugar] = FALTA[falla] || []; v.falto = true;
    hoja('Avisos de la bajada', que ? `Para avisarte dónde bajarte, ${que}.` : 'No pude activar los avisos de la bajada.', [que ? [boton, () => { v.vuelve = true; Nativo.pedir('abrir', { q: lugar }).catch(() => {}); }] : ['Intentar otra vez', () => { quitarHoja(); acompanar(); }], ['Seguir sin avisos', () => { v.falto = false; quitarHoja(); contar(true); }]]);
  }
  /** La pantalla se volvió a ver. Si la persona viene de dar un permiso, se intenta otra vez; solo entonces, porque pedirlo también oculta la app. */
  function volvio() { if (!abierta() || !v.vivo) return; v.pos = null; if (v.vuelve) { v.vuelve = false; acompanar(); } else if (!alDia() && !(Nativo.estado && Nativo.estado.lector)) contar(true); } // TalkBack repite solo lo que estaba leyendo
  /** Le pasa el viaje al celular, para que siga y hable con la pantalla apagada. Las frases se arman de a un bus: buscar por dónde seguir si se pasa es lo que más se demora. */
  function acompanar(sigue) {
    if (!Acompanar.puede()) return; const mio = v, dice = [];
    const uno = () => {
      if (v !== mio) return; const k = dice.length; if (k < v.o.buses.length) { dice.push(voz.dice(v.o, v.hasta, v.fecha, k)); return setTimeout(uno, 30); }
      const j = armarSeguimiento(v.o, { plan, base, decodificar, cero: Date.parse(v.fecha + 'T00:00:00-05:00'), fecha: v.fecha, lugar: Viaje.sitio, letrero: Viaje.letreroDe, destino: v.destino }); j.tramos.forEach((t, i) => { t.dice = dice[i]; });
      v.titulos = j.tramos.map(t => [`Toma ${t.bus} en ${t.sube}${t.donde && `, ${t.donde}`}`, `Te bajas en ${t.baja}`, `Bájate en ${t.baja}`]); recordar(); // así dice el celular por dónde va: Seguidor.titulo()
      Acompanar.empezar(v.clave, { ...j, sigue: !!sigue, guia: { voz: 'siempre', veces: 2, golpes: { alistate: [0, ...VIBRA.ojo], bajate: [0, ...VIBRA.baja], pasaste: [0, ...VIBRA.cambio] } } }, recibio, { o: v.o, desde: v.desde, hasta: v.hasta, fecha: v.fecha });
    };
    setTimeout(uno, 400);
  }

  // Los otros tres botones
  /** Dónde está, si el GPS contesta en 6 segundos. Una posición de hace rato no sirve: a bordo, en 30 segundos se avanzan unos 300 metros. */
  const posicion = callado => new Promise(listo => {
    if (v.pos && Date.now() - v.pos.hora < 5000) return listo(v.pos); const calma = setTimeout(() => callado || decir('Un momento.'), 1200), fin = g => { clearTimeout(calma); clearTimeout(tope); listo(g); }, tope = setTimeout(() => fin(null), 6000);
    navigator.geolocation.getCurrentPosition(({ coords: c }) => fin({ lat: c.latitude, lon: c.longitude, error: c.accuracy }), () => fin(null), { enableHighAccuracy: true, maximumAge: 5000 });
  });
  async function donde() {
    const p = paso(), b = v.o.buses[Math.max(0, p.k)], bordo = p.id === 'abordo' || p.id === 'alistate', calle = ['plan', 'camina', 'sale'].includes(p.id) || p.id === 'busca' && base.paradas[b.sube][4] < 0; let t = '';
    if (v.vivo && (bordo || calle)) {
      const g = await posicion(); if (!v || paso() !== p) return;
      if (g && calle) t = voz.enLaCalle(g, p.id === 'sale' ? v.hasta : b.sube); else if (g && g.error < 100) { const a = guia.avance(b.p, b.i, b.j, g.lat, g.lon); if (a.lejos < 100) t = voz.voy(b, Math.min(a.i, b.j - 1)); }
    }
    responder(t || p.donde);
  }
  const viene = () => { const p = paso(); responder(['busca', 'cambio', 'espera', 'llega'].includes(p.id) ? llegada(p.k).texto : p.viene); };
  /** Una sola frase en letras enormes: para mostrársela a otra persona, o cuando al celular le falta algo. botones: [[nombre, al tocarlo]]. */
  function hoja(nombre, t, botones) {
    const h = el('hojaVoz'); h.setAttribute('aria-label', nombre); h.firstElementChild.textContent = t; h.lastElementChild.replaceChildren(...botones.map(([n, al]) => { const b = nodo('button', '', n); b.onclick = al; return b; })); h.hidden = false; decir(t);
  }
  const quitarHoja = () => { el('hojaVoz').hidden = true; };
  function ayuda() { const t = paso().ayuda; hoja('Pedir ayuda', t, [['Repetir', () => decir(t)], ['Abrir Be My Eyes', () => Nativo.pedir('abrir', { q: 'bemyeyes' }).catch(() => {})], ['Cerrar', quitarHoja]]); }

  // Abrir, cerrar y seguir donde iba
  const recordar = () => guardar('viajePorVoz', v && v.vivo ? { ...v, pasos: 0, pos: 0, responde: '', fuera: el('porVoz').hidden, datos: base.fecha } : null);
  function prender() { if (abierta() && !document.hidden && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { luz = l; }).catch(() => {}); }
  function mostrar() { preparar(); traerEsquinas(); armar(); pintar(); el('porVoz').hidden = false; el('porVoz').scrollTop = 0; recordar(); prender(); vigilar(); Nativo.revisar().then(() => { if (abierta() && !(v.vivo && alDia())) contar(); }); }
  function cerrar() { el('porVoz').hidden = true; quitarHoja(); Voz.callar(); if (luz) { luz.release().catch(() => {}); luz = null; } vigilar(); if (v && !v.vivo) v = null; recordar(); if (modo === 'inicio') Inicio.pintar(); }
  const puede = () => !!Nativo.estado && 'voz' in Nativo.estado;
  return {
    /** Se puede con este instalador: necesita la voz del celular y el viaje con la pantalla apagada (1.21). */
    puede,
    /** Se ofrece en los viajes solo con el lector de pantalla prendido, o si se prendió en Ajustes. */
    ofrece: () => puede() && (!!Nativo.estado.lector || !!leer('porVoz', '') || SinMirar.activo()),
    /** En qué esquina queda un punto: "Estás cerca de la Calle 72 con Carrera 11, en Chapinero." Vacío si no se sabe. */
    async dondeQueda(p) { preparar(); await traerEsquinas(); const t = voz.enLaCalle({ ...p, error: Math.min(60, p.error) }); return p.error > 60 ? t.replace('Estás cerca', 'Estás más o menos cerca') : t; },
    /** Hacia dónde queda b desde a: "norte", "suroccidente". */
    hacia(a, b) { preparar(); return voz.hacia(a, b); },
    /** Para dónde van los buses que paran en un paradero: es lo que lo distingue del que queda al frente. */
    lado(parada) { preparar(); const { fecha, t } = Mapa.ahoraT(), f = plan.servicios([parada], fecha, t)[0]; return f ? voz.rumbo(...f.en[0]) : ''; },
    /** El viaje que va en curso por voz: a dónde, o null. */
    enCurso: () => v && v.vivo && v.n > 0 ? v.destino : null, mostrar,
    /** o: viaje elegido. desde y hasta: los puntos. Si el viaje no es para ya, se practica: nada en vivo, y se oyen todos los pasos. */
    abrir(o, desde, hasta, fecha, clave, destino) {
      const cero = Date.parse(fecha + 'T00:00:00-05:00'), vivo = cero + o.sale * 1e4 - Date.now() < 90 * 60000 && cero + o.llega * 1e4 > Date.now(); if (v && v.vivo && v.clave === clave && v.n > 0) return mostrar();
      v = { o, desde, hasta, fecha, clave, destino, vivo, n: 0, dicho: '', responde: '', vistos: [], cerca: null }; mostrar();
    },
    /** Al volver a abrir la app en pleno viaje, sigue en el mismo paso. Si la persona ya había salido de esta pantalla, no se abre ni habla sola: queda "Volver a Viaje por voz" en el inicio. */
    retomar() {
      const g = leer('viajePorVoz', null), a = Acompanar.actual(); if (v || !g) return; if (!a || a.clave !== g.clave || g.datos !== base.fecha) return guardar('viajePorVoz', null);
      v = { ...g, pasos: [], pos: null }; if (!g.fuera) return mostrar(); preparar(); armar();
    },
    volver() { if (!v || !v.vivo || v.n === 0) return []; const b = nodo('button', 'fila', 'Volver a Viaje por voz'); b.onclick = mostrar; return [b]; },
    atras() { if (!el('hojaVoz').hidden) { quitarHoja(); return true; } if (!abierta()) return false; cerrar(); return true; },
    lectura: mirarBuses,
    iniciar(p, a) {
      plan = p; accesos = a;
      el('pasoVoz').onclick = () => { v.responde = ''; pintar(); contar(); }; el('dondeVoz').onclick = donde; el('vieneVoz').onclick = viene; el('ayudaVoz').onclick = ayuda; el('sigueVoz').onclick = siguiente; el('antesVoz').onclick = anterior; el('salirVoz').onclick = cerrar;
      Nativo.al('aviso', aviso); Nativo.al('voz', o => { if (o.estado === 'no' && abierta()) { v.responde = 'Este celular no tiene una voz en español. Se instala en los ajustes del celular, en Salida de texto a voz.'; pintar(); } });
      setInterval(mirarBuses, 10000); document.addEventListener('visibilitychange', () => { prender(); vigilar(); if (document.hidden) return; const antes = Nativo.estado && Nativo.estado.lector; if (abierta()) Nativo.revisar().then(volvio); else if (Nativo.estado) Nativo.revisar().then(() => { if (!Nativo.estado || Nativo.estado.lector === antes) return; Inicio.pintar(); Viaje.repintar(); }); });
    }
  };
})();
