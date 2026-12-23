// Viaje por voz: convierte un viaje elegido en pasos que se oyen de a uno. Aquí solo se arman frases y planes; no toca la pantalla, el GPS ni la voz.
// Tres reglas: nunca dice "sube" ni "avanza", lo que no sabe no lo dice, y cada paso trae una sola cosa por hacer.
/** guia: guia.js. sitio(parada): el de la pantalla de viaje. hablado(nombre): hablado.js. rango(u): minutos en vivo, el del mapa. esquina(lat, lon): esquina.js, si ya se bajaron las direcciones.
 *  Tiempos en unidades de 10 s, como en viajes.js. */
function crearViajeVoz({ base, plan, guia, sitio, hablado, rango, esquina = () => null }) {
  const P = base.paradas, KY = 110574, KX = 110950, est = i => P[i][4], una = t => t.charAt(0).toUpperCase() + t.slice(1);
  const ANDAR = 6, ORDEN = ['', 'primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava']; // 1 minuto a pie

  // Palabras
  const nombres = new Map(), N = i => { if (!nombres.has(i)) { const t = hablado(sitio(i).lugar); nombres.set(i, est(i) < 0 ? t : una(t)); } return nombres.get(i); };
  const tipo = b => base.rutas[plan.P[b.p][0]][3], codigo = b => plan.letrero(b.p, b.i), decir = c => c.replace(/(\d)-(\d)/g, '$1 $2'); // "8-1" es "8 1"; con guion, algunas voces dicen "8 menos 1"
  /** "el E42", "el alimentador 8 1", "el TransMiCable". */
  const bus = b => tipo(b) === 7 ? 'el TransMiCable' : tipo(b) === 2 ? `el alimentador ${decir(codigo(b))}` : `el ${decir(codigo(b))}`;
  const hora = u => { const m = (Math.round(u / 6) % 1440 + 1440) % 1440, h = Math.floor(m / 60) % 12 || 12; return `${h === 1 ? 'la' : 'las'} ${h}:${String(m % 60).padStart(2, '0')}`; };
  const cuantos = (n, uno, varios = uno + 's') => `${n} ${n === 1 ? uno : varios}`, minutos = u => { const m = Math.max(1, Math.round(u / 6)), h = Math.floor(m / 60); return h ? cuantos(h, 'hora') + (m % 60 ? ` y ${cuantos(m % 60, 'minuto')}` : '') : cuantos(m, 'minuto'); };
  const lista = v => v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} y ${v[v.length - 1]}`, junta = (...v) => v.filter(Boolean).join(' '), a_ = t => t.replace(/^el /, 'al ').replace(/^la /, 'a la '), de_ = t => t.replace(/^el /, 'del ').replace(/^la /, 'de la ');
  /** "la estación Terreros", "el Portal Sur", "el paradero barrio Mandalay". */
  const lugar = i => est(i) < 0 ? `el paradero ${N(i)}` : /^portal /i.test(N(i)) ? `el ${N(i)}` : `la estación ${N(i)}`;
  /** "el vagón 3", "la plataforma T6", o nada si no se sabe. */
  const donde = i => { const s = sitio(i); return !s.donde || est(i) < 0 ? '' : /^T/.test(s.donde) ? `la plataforma ${s.donde}` : /^plat/.test(s.donde) ? `la ${s.donde}` : /^vag/.test(s.donde) ? `el ${s.donde.replace('\u00a0', ' ')}` : ''; };
  const meta = p => p.estacion >= 0 ? una(hablado(p.nombre.split(/ [-–] /)[0])) : hablado(p.nombre), aqui = p => /^Mi ubicación/.test(p.nombre);
  const VIENTOS = ['oriente', 'nororiente', 'norte', 'noroccidente', 'occidente', 'suroccidente', 'sur', 'suroriente'];
  /** Hacia dónde apunta [este, norte]. Lo intermedio, como nororiente, solo si de verdad va en diagonal. */
  const viento = ([x, y]) => { const g = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, k = Math.round(g / 90) % 4; return Math.abs((g - k * 90 + 540) % 360 - 180) <= 30 ? VIENTOS[k * 2] : VIENTOS[Math.round(g / 45) % 8]; };
  const entre = (a, b) => [(b[2] - a[2]) * KX, (b[1] - a[1]) * KY];

  // Paraderos con el mismo nombre
  /** Los que se llaman igual a menos de 300 metros. Primero mira la distancia, que es rápido; armar los nombres de los 7.000 paraderos traba un celular lento. */
  function tocayos(i) {
    const n = N(i).toLowerCase(), v = []; P.forEach((p, k) => { if (k !== i && p[4] < 0 && Math.abs(p[1] - P[i][1]) < .003 && Math.hypot(...entre(P[i], p)) < 300 && plan.conServicio(k) && N(k).toLowerCase() === n) v.push(k); }); return v;
  }
  const esq = i => { const e = esquina(P[i][1], P[i][2]); return e && e.metros <= 60 ? e.texto : ''; };
  /** Lo que distingue el paradero del bus b: la esquina y, si no alcanza, para dónde van sus buses. */
  function senas(b) {
    const o = tocayos(b.sube), e = esq(b.sube); if (!o.length) return '';
    return `${e ? `, cerca de la ${e}` : ''}${e && o.every(k => esq(k) !== e) ? '' : `, del lado de los buses que van hacia el ${viento(guia.rumbo(b.p, b.i))}`}`;
  }
  /** Si hay varias paradas seguidas que se llaman como la bajada: { cual, son }. Pasa en 3 de cada 4 rutas del SITP, y quien solo oye el nombre se baja en la que no es. */
  function repetidas(b) { const ps = plan.P[b.p][1], n = N(b.baja); let a = b.j, z = b.j; while (a > b.i + 1 && N(ps[a - 1]) === n) a--; while (z + 1 < ps.length && N(ps[z + 1]) === n) z++; return z > a ? { cual: b.j - a + 1, son: z - a + 1 } : null; }
  const cualDe = b => { const r = repetidas(b); return r ? `Hay ${r.son} paradas seguidas con ese nombre: la tuya es la ${ORDEN[r.cual] || `número ${r.cual}`}.` : ''; };
  const timbra = b => est(b.baja) < 0 && tipo(b) !== 7 && b.j < plan.P[b.p][1].length - 1 ? 'Timbra para que pare.' : '';

  // Dentro de la estación
  /** De las respuestas por entrada (o por salida), la que queda más cerca de cerca: { lat, lon }. null si dos quedan casi igual de cerca. */
  function masCerca(e, respuestas, cerca) {
    if (respuestas.length < 2) return respuestas[0] || null; if (!cerca) return null;
    const v = guia.fila(e), n = v.length, medio = (a, b, f) => ({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }), puerta = x => x === 0 ? medio(v[0], v[1], -.5) : x === n ? medio(v[n - 1], v[n - 2], -.5) : medio(v[x - 1], v[x], .5);
    const o = respuestas.map((r, i) => { const q = puerta(v.entradas[i]); return { r, m: Math.hypot((q.lat - cerca.lat) * KY, (q.lon - cerca.lon) * KX) }; }).sort((a, b) => a.m - b.m);
    return o[1].m - o[0].m < 40 ? null : o[0].r;
  }
  const punto = i => ({ lat: P[i][1], lon: P[i][2], ...(est(i) >= 0 ? { estacion: est(i) } : { parada: i }) });
  /** Dónde se espera el bus b cuando se llega de la calle. cerca: de dónde viene la persona. */
  function buscar(b, cerca) {
    if (est(b.sube) < 0) return `Para en ${lugar(b.sube)}${senas(b)}.`;
    const v = guia.subir(b), t = masCerca(est(b.sube), v, cerca), d = donde(b.sube); if (v.length) return t ? t.texto : v.general;
    return d ? `${/plataforma/.test(d) ? 'Sale de' : 'Para en'} ${d}.` : 'Pregunta en qué vagón para.';
  }
  /** Cómo se pasa del bus a al bus b. u: tiempo a pie. corto: lo que cabe en el aviso de la bajada. */
  function cambio(a, b, u) {
    const g = est(a.baja) >= 0 && guia.cambiar(a, b, decir(codigo(b)));
    if (g) return { ...g, corto: g.tipo === 'otro' ? `Al bajar, gira a la ${g.giro}.` : g.tipo === 'ahi' ? 'Quédate ahí mismo.' : 'Quédate en este vagón.' };
    if (a.baja === b.sube) return { tipo: 'ahi', texto: `Quédate ahí mismo. ${una(bus(b))} para en ese mismo paradero.`, corto: 'Quédate ahí mismo.' };
    if (est(a.baja) >= 0 && est(a.baja) === est(b.sube)) { const d = donde(b.sube); return { tipo: 'largo', texto: `${una(bus(b))} ${d ? `${/plataforma/.test(d) ? 'sale de' : 'para en'} ${d}` : 'para en otro punto'}, en esta misma estación${u >= ANDAR ? `, a ${minutos(u)} a pie` : ''}. No salgas de la estación.`, corto: 'No salgas de la estación.' }; }
    const v = entre(P[a.baja], P[b.sube]), igual = est(a.baja) < 0 && est(b.sube) < 0 && N(a.baja).toLowerCase() === N(b.sube).toLowerCase();
    return { tipo: 'sale', texto: `${est(a.baja) >= 0 ? 'Sal de la estación y ve' : 'Ve'} ${igual ? 'al otro paradero con este mismo nombre' : a_(lugar(b.sube))}, a ${minutos(u)} a pie hacia el ${viento(v)}.`, corto: est(a.baja) >= 0 ? 'Tienes que salir de la estación.' : '' };
  }
  /** "Quedas en el vagón 1, el del lado sur." */
  function quedas(b) {
    const v = guia.fila(est(b.baja)), k = v.findIndex(u => u.lados.some(l => l.parada === b.baja)); if (k < 0 || v.length === 1) return '';
    return `Quedas en el vagón ${v[k].nombre}${k === 0 || k === v.length - 1 ? `, el del lado ${v[k].extremo}` : v.length === 3 ? ', el del medio' : ` de ${v.length}`}.`;
  }
  /** Por dónde se sale. hacia: a dónde va la persona; sin eso, todas las salidas conocidas. */
  function salida(b, hacia) { if (est(b.baja) < 0) return ''; const v = guia.salir(b), t = masCerca(est(b.baja), v, hacia); return t ? t.texto : v.map(x => x.texto).join(' '); }

  // Los buses
  /** Qué más para en el mismo punto a esa hora. sirven: también llegan a la misma bajada y sin demorarse más de 5 minutos; otros: los que no son. */
  function ahiMismo(b, fecha) {
    const mio = codigo(b), sirven = new Set(), otros = new Set();
    for (const f of plan.servicios([b.sube], fecha, b.sale - 30)) {
      if (f.letrero === mio || !f.siguientes.length || f.siguientes[0] - b.sale > 180) continue;
      const va = f.en.some(([p, i]) => { const j = plan.P[p][1].indexOf(b.baja, i + 1), h = j > 0 && plan.tiempos(p, fecha, b.sale); return h && h[j] - h[i] <= b.llega - b.sale + 30; });
      (va ? sirven : otros).add(f.letrero);
    }
    for (const x of sirven) otros.delete(x); return { sirven: [...sirven], otros: [...otros] };
  }
  function comparte({ sirven, otros }) {
    const el = v => lista(v.map(x => `el ${decir(x)}`));
    return junta(sirven.length ? `También te ${sirven.length === 1 ? 'sirve' : 'sirven'} ${el(sirven.slice(0, 3))}.` : '', !otros.length ? '' : otros.length === 1 ? `Ahí mismo para ${el(otros)}, que no es el tuyo.` : otros.length <= 3 ? `Ahí mismo paran ${el(otros)}, que no son los tuyos.` : `Ahí mismo paran otras ${otros.length} rutas.`);
  }
  const conAlguien = b => est(b.sube) < 0 ? 'Hazle la señal para que pare y confirma con alguien antes de subir.' : 'Confirma con alguien antes de subir.', porHorario = b => `${una(bus(b))} pasa a ${hora(b.sale)}, según el horario.`;
  /** "¿Qué bus llega?". vienen: los buses en vivo hacia ese punto, de primero el que llega antes: [{ letrero, u, id }]. Devuelve { cerca: ya está llegando, texto, letrero, id }. */
  function llega(b, vienen = [], sirven = []) {
    const mios = [codigo(b), ...sirven], k = vienen.findIndex(x => mios.includes(x.letrero)); if (k < 0) return { cerca: false, texto: porHorario(b) };
    const x = vienen[k], nombre = x.letrero === codigo(b) ? bus(b) : `el ${decir(x.letrero)}`, [min, max] = rango(x.u), antes = [...new Set(vienen.slice(0, k).map(y => y.letrero))].slice(0, 3).map(decir);
    const es = { letrero: x.letrero, id: x.id }; if (max <= 2) return { ...es, cerca: true, texto: junta(antes.length ? `Están llegando ${lista([...antes.map(y => `el ${y}`), nombre])}. El tuyo es ${nombre}.` : `Está llegando ${nombre}.`, conAlguien(b)) };
    return { ...es, cerca: false, texto: junta(!antes.length ? '' : antes.length === 1 ? `Primero llega un ${antes[0]}: no es el tuyo.` : `Primero llegan ${lista(antes.map(y => `un ${y}`))}: no son los tuyos.`, `${una(nombre)} llega en ${min < 1 ? `menos de ${max}` : `${min} a ${max}`} minutos.`) };
  }
  /** El GPS dice que ya se mueve por la ruta, pero la persona no ha dicho que se subió. */
  const yaVa = b => `Ya vas en camino. Si tomaste ${bus(b)}, ${b.j - b.i === 1 ? `la próxima parada es ${N(b.baja)}: ahí te bajas` : `faltan ${b.j - b.i} paradas para ${N(b.baja)}`}.`;
  /** A bordo del bus b, cuando ya pasó por la parada de la posición i. */
  function voy(b, i = b.i) { const n = b.j - i, sig = N(plan.P[b.p][1][i + 1]); return `Vas en ${bus(b)}. ${n <= 1 ? `La próxima parada es ${N(b.baja)}: ahí te bajas.` : `La próxima parada es ${sig}${sig === N(b.baja) ? ', pero todavía no te bajas' : ''}. Faltan ${n} para la tuya.`}`; }

  /** "¿Dónde estoy?" en la calle. pos: { lat, lon, error } del GPS, con el error en metros. va: a dónde camina, una parada o { nombre, lat, lon }. Con más de 60 metros de error no lo dice: devuelve '' y se contesta con el paso. */
  function enLaCalle(pos, va) {
    if (!pos || !(pos.error <= 60)) return ''; const e = esquina(pos.lat, pos.lon), es = typeof va === 'number', q = va === undefined ? '' : una(es ? lugar(va) : meta(va)), v = q && entre([0, pos.lat, pos.lon], es ? P[va] : [0, va.lat, va.lon]), m = q && Math.hypot(...v), n = m < 100 ? 10 : m < 1000 ? 50 : 100;
    return junta(e ? `Estás cerca de la ${e.texto}${e.zona && e.zona !== 'Bogotá' ? `, en ${e.zona}` : ''}.` : '', !q ? '' : m < Math.max(25, pos.error) ? `${q} está muy cerca.` : `${q} queda a unos ${Math.round(m / n) * n} metros, hacia el ${viento(v)}.`);
  }

  /** Los pasos del viaje o. desde y hasta: { nombre, lat, lon, estacion?, parada? }.
   *  Cada paso: { id, k, etapa, bus, texto, donde, viene, ayuda, vibra, ahi? }. k: a qué bus pertenece. donde, viene y ayuda: lo que contestan los otros tres botones cuando no hay un dato en vivo mejor.
   *  En "espera", al texto se le suma "viene" o lo que diga llega() en ese momento. */
  function pasos(o, desde, hasta, fecha) {
    const B = o.buses, n = B.length, v = [], fin = B[n - 1], pieFin = o.aPie[n], alFinal = pieFin >= ANDAR ? hasta : null, cambias = B.slice(0, -1).map(b => N(b.baja)), D = meta(hasta), llegar = i => `¿Me ayuda a llegar ${a_(lugar(i))}, por favor?`;
    const pon = (id, k, etapa, texto, x) => v.push({ id, k, etapa, bus: k < 0 ? '' : codigo(B[k]), texto, vibra: 'bien', ...x });
    const lejos = o.aPie[0] >= ANDAR, salgo = lejos ? `Estás a ${minutos(o.aPie[0])} a pie ${de_(lugar(B[0].sube))}.` : `Estás en ${lugar(B[0].sube)}.`;
    pon('plan', -1, 'Antes de salir', `${aqui(desde) ? `Vas a ${D}` : `De ${meta(desde)} a ${D}`}. ${n === 1 ? 'Sin transbordos' : n === 2 ? `Un transbordo, en ${cambias[0]}` : `${n - 1} transbordos: en ${lista(cambias)}`}. Llegas a ${hora(o.llega)}.`, { donde: salgo, viene: porHorario(B[0]), ayuda: llegar(B[0].sube) });
    B.forEach((b, k) => {
      const calle = est(b.sube) < 0, ant = B[k - 1], cerca = k ? punto(ant.baja) : desde, c = k ? cambio(ant, b, o.aPie[k]) : { tipo: 'sale' }, faltan = b.j - b.i, ahi = ahiMismo(b, fecha), g = guia.subir(b), vagon = g.length ? `el vagón ${g[0].vagon}` : donde(b.sube), Y = N(b.baja), sig = B[k + 1];
      const estoy = `Estás en ${lugar(b.sube)}`, pasa = { viene: porHorario(b) }, luego = { viene: sig ? `Después tomas ${bus(sig)}, a ${hora(sig.sale)}.` : 'Este es tu último bus.', ayuda: `¿Me avisa en ${Y}, por favor?` };
      const llevar = `¿Me ayuda a llegar ${calle || !vagon ? a_(calle ? lugar(b.sube) : `el punto donde para ${bus(b)}`) : a_(vagon)}, por favor?`, tuyo = `Tu ${k ? 'otro ' : ''}${tipo(b) === 7 ? 'transporte' : 'bus'} es ${bus(b)}.`;
      if (c.tipo === 'sale') {
        if (o.aPie[k] >= ANDAR) pon('camina', k, calle ? 'Camino al paradero' : 'Camino a la estación', k ? c.texto : `Primero llega ${a_(lugar(b.sube))}, a ${minutos(o.aPie[k])} a pie.`, { ...pasa, donde: k ? `Estás en ${lugar(ant.baja)}.` : salgo, ayuda: llegar(b.sube) });
        pon('busca', k, calle ? 'Tu paradero' : vagon ? /plataforma/.test(vagon) ? 'Busca tu plataforma' : 'Busca tu vagón' : 'Busca tu bus', junta(tuyo, buscar(b, cerca)), { ...pasa, donde: calle ? `Estás cerca ${de_(lugar(b.sube))}. La placa en braille trae el nombre y la dirección.` : junta(`${estoy}.`, guia.describir(est(b.sube))), ayuda: llevar });
      } else pon('cambio', k, 'Transbordo', junta(tuyo, c.texto), { ...pasa, donde: `Estás en ${lugar(ant.baja)}${donde(ant.baja) ? `, en ${donde(ant.baja)}` : ''}.`, ayuda: `¿Me ayuda a tomar ${bus(b)}, por favor?` });
      const lado = c.tipo === 'otro' ? c.lado : c.tipo === 'sale' && !calle ? (masCerca(est(b.sube), g, cerca) || {}).lado : '', aca = { ...pasa, donde: `${estoy}${calle ? `${senas(b)}.` : vagon ? `, en ${vagon}.` : '.'}`, ayuda: calle ? `¿Me avisa cuando llegue ${bus(b)}, por favor?` : `¿Este es ${bus(b)}?` };
      pon('espera', k, 'Esperando', junta(c.tipo === 'ahi' || c.tipo === 'vagon' ? '' : `Llegaste ${a_(calle || !vagon ? lugar(b.sube) : vagon)}.`, lado ? `La puerta queda a tu ${lado}.` : '', comparte(ahi)), { ...aca, ahi });
      pon('llega', k, 'Está llegando', `Está llegando ${bus(b)}. ${conAlguien(b)}`, { ...aca, viene: `Está llegando ${bus(b)}, el tuyo.`, vibra: 'ojo' });
      pon('abordo', k, 'A bordo', `Vas en ${bus(b)}. ${faltan === 1 ? junta(`La próxima es ${Y}: ahí te bajas.`, timbra(b)) : junta(`Faltan ${faltan} paradas para ${Y}, unos ${minutos(b.llega - b.sale)}.`, cualDe(b))}`, { ...luego, donde: voy(b) });
      if (faltan > 1) { const x = N(plan.P[b.p][1][b.j - 1]); pon('alistate', k, 'Alístate', junta(x === Y ? `Esta también se llama ${Y}, pero todavía no te bajas. Es en la próxima.` : `Esta es ${x}. La próxima es ${Y}: ahí te bajas.`, timbra(b)), { ...luego, donde: voy(b, b.j - 1), vibra: 'ojo' }); }
      const alla = `Estás en ${lugar(b.baja)}${donde(b.baja) ? `, en ${donde(b.baja)}` : ''}.`;
      pon('baja', k, sig ? 'Aquí te bajas' : 'Llegaste', junta(`${una(Y)}. Aquí te bajas.`, sig ? cambio(b, sig, o.aPie[k + 1]).corto : quedas(b)), { ...luego, donde: alla, ayuda: sig ? `¿Me ayuda a tomar ${bus(sig)}, por favor?` : est(b.baja) < 0 ? `¿Me ayuda a llegar a ${D}, por favor?` : '¿Me ayuda a salir de la estación, por favor?', vibra: 'baja' });
    });
    const sal = salida(fin, alFinal); if (sal || alFinal) pon('sale', n - 1, 'Para salir', junta(sal, alFinal ? `${una(D)} queda a ${minutos(pieFin)} a pie, hacia el ${viento(entre(P[fin.baja], [0, hasta.lat, hasta.lon]))}.` : ''), { donde: v[v.length - 1].donde, viene: 'Ya no tomas más buses.', ayuda: `¿Me ayuda a llegar a ${D}, por favor?` });
    return v;
  }

  // Cuando algo sale mal
  /** Dónde le conviene bajarse a quien va en otro bus o se pasó. va: { p, i, t }: recorrido, posición de la última parada por la que pasó y hora en que pasó. antes: el bus que debía tomar.
   *  Prueba las seis paradas que siguen y las del viaje, y entre dos planes parecidos prefiere el que no obliga a caminar. Devuelve { j, baja, paradas, viaje, llega, texto, sirve } o null. */
  function recuperar(va, hasta, fecha, antes, servicio = [1, 6].includes(base.rutas[plan.P[va.p][0]][3]) ? 'tm' : undefined) {
    const ps = plan.P[va.p][1], h = plan.tiempos(va.p, fecha, va.t); if (!h) return null; const v = [], esa = s => antes && (est(s) >= 0 ? est(s) === est(antes.baja) : s === antes.baja), ahiEs = s => hasta.estacion >= 0 && est(s) === hasta.estacion || s === hasta.parada;
    for (let j = va.i + 1; j < ps.length; j++) {
      const s = ps[j], t = va.t + h[j] - h[va.i]; if (j > va.i + 6 && !esa(s) && !ahiEs(s)) continue;
      if (ahiEs(s)) { v.push({ j, baja: s, llega: t, costo: t, viaje: null }); continue; }
      const r = plan.planear(punto(s), hasta, fecha, Math.ceil(t / 6), { ligera: true, servicio }), o = r.opciones[0]; if (!o) { if (r.pie) v.push({ j, baja: s, llega: t + r.pie, costo: t + r.pie, viaje: null, pie: r.pie }); continue; }
      const c = cambio({ p: va.p, j, baja: s }, o.buses[0], o.aPie[0]); v.push({ j, baja: s, llega: o.llega, costo: o.llega + 18 * (peso(c) - 1) + 36 * (o.buses.length - 1), viaje: o, c });
    }
    const m = v.sort((a, b) => a.costo - b.costo)[0]; if (!m) return servicio ? recuperar(va, hasta, fecha, antes, null) : null; // sin salir de TransMilenio, y si no se puede, con todo
    const n = m.j - va.i, S = N(m.baja), b = m.viaje && m.viaje.buses[0], c = m.c, llegas = `Llegas a ${hora(m.llega)}.`;
    const que = !b ? m.pie ? `. Desde ahí son ${minutos(m.pie)} a pie.` : '. Es tu destino.' : c.tipo === 'ahi' ? `, y quédate ahí mismo: en ese punto también para ${bus(b)}.` : c.tipo === 'vagon' ? `, y quédate en ese vagón: ahí también para ${bus(b)}.`
      : c.tipo === 'otro' ? `. Gira a la ${c.giro}: ${bus(b)} para en el ${c.pasos === 1 ? 'siguiente vagón, el ' : 'vagón '}${c.vagon}.` : c.tipo === 'largo' ? `. ${c.texto}` : `. ${c.texto} Ahí tomas ${bus(b)}.`;
    return { ...m, paradas: n, sirve: esa(m.baja) || !b && !m.pie, texto: `Bájate en ${n === 1 ? `la próxima, ${S}` : `${S}, en ${n} paradas`}${que} ${llegas}` };
  }
  /** La persona va en el bus va y no en b. */
  function equivocado(va, b, hasta, fecha) { const r = recuperar(va, hasta, fecha, b), X = bus({ p: va.p, i: va.i }); return r && { ...r, texto: `Vas en ${X}, no en ${bus(b)}${r.sirve ? ', pero también te sirve' : ''}. ${r.texto}` }; }
  /** Siguió derecho en la bajada del bus b. va: por dónde va, si se sabe; si no, acaba de pasarla a la hora prevista. */
  function pasado(b, hasta, fecha, va = { p: b.p, i: b.j, t: b.llega }) { const r = recuperar(va, hasta, fecha); return r && { ...r, texto: `Te pasaste de ${N(b.baja)}. ${r.texto}` }; }

  /** El viaje que queda después de recuperar(): el mismo bus hasta la nueva bajada y, de ahí, el plan nuevo. */
  function seguir(va, r, fecha) {
    const h = plan.tiempos(va.p, fecha, va.t), b = { p: va.p, i: va.i, j: r.j, sube: plan.P[va.p][1][va.i], baja: r.baja, sale: va.t, llega: va.t + h[r.j] - h[va.i] };
    return r.viaje ? { ...r.viaje, buses: [b, ...r.viaje.buses], aPie: [0, ...r.viaje.aPie] } : { buses: [b], aPie: [0, r.pie || 0], llega: r.llega };
  }
  /** El mismo viaje, pero en el bus k tomó otro de los que también sirven. null si esa ruta no llega a la misma bajada. */
  function tomar(o, k, letrero, fecha, t) {
    const b = o.buses[k]; let m = null;
    for (const f of plan.servicios([b.sube], fecha, t)) if (f.letrero === letrero) for (const [p, i] of f.en) { const j = plan.P[p][1].indexOf(b.baja, i + 1), h = j > 0 && plan.tiempos(p, fecha, t); if (h && (!m || h[j] - h[i] < m.llega - m.sale)) m = { ...b, p, i, j, sale: t, llega: t + h[j] - h[i] }; }
    return m && { ...o, buses: o.buses.map((x, n) => n === k ? m : x) };
  }

  /** Lo que dice el celular con la pantalla apagada, en el bus k: va en tramos[k].dice de viaje/seguir. {paradas} lo llena la parte Android. */
  function dice(o, hasta, fecha, k) {
    const cabe = (...v) => v.find(t => t.length <= 300) || '', n = o.buses.length, b = o.buses[k];
    const sig = o.buses[k + 1], c = sig && cambio(b, sig, o.aPie[k + 1]), Y = N(b.baja), ya = junta(`Llegando a ${Y}.`, timbra(b), 'Aquí te bajas.'), p = pasado(b, hasta, fecha), sinPlan = `Te pasaste de ${Y}. Bájate en la próxima y pide ayuda.`;
    return {
      alistate: junta(`Alístate: te bajas en ${Y}. {paradas}.`, cualDe(b)),
      bajate: sig ? cabe(junta(ya, c.texto), junta(ya, c.corto)) : cabe(junta(ya, quedas(b), salida(b, o.aPie[n] >= ANDAR ? hasta : null)), ya),
      pasaste: p ? cabe(p.texto, sinPlan) : sinPlan
    };
  }

  // Más fácil
  /** Qué tan enredado es un cambio: 1 quedarse ahí, 5 salir de la estación. */
  const peso = c => ({ ahi: 1, vagon: 1, otro: 1 + (c.pasos || 1), largo: 3, sale: 5 })[c.tipo];
  /** Para ordenar por "Más fácil": pesan los cambios de vagón, salir de la estación y cada 5 minutos a pie al comienzo y al final. */
  const dificultad = o => o.buses.slice(1).reduce((t, b, k) => t + peso(cambio(o.buses[k], b, o.aPie[k + 1])), 0) + Math.floor((o.aPie[0] + o.aPie[o.buses.length]) / 30);

  return { pasos, llega, voy, yaVa, enLaCalle, ahiMismo, equivocado, pasado, seguir, tomar, dice, dificultad, buscar, cambio, salida, repetidas, tocayos, hora, minutos };
}
if (typeof module === 'object') module.exports = crearViajeVoz;
