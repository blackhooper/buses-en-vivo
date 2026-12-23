// Avisarme antes de salir y lo que muestra el widget: se calcula aquí y la parte Android lo revisa sola. Los viajes y las horas no salen del celular.
/** Prepara los datos. No toca la pantalla, para poder probarlo aparte. */
function crearSalidas(base, plan, deEstaRuta) { // deEstaRuta(b): {letrero, color, tinta, ids}
  const P = plan.P, oficial = i => base.paradas[i][5], estacion = i => base.paradas[i][4];
  const nombreDe = i => (estacion(i) >= 0 ? base.estaciones[estacion(i)][0].split(/ [-–] /)[0] : base.paradas[i][0]).replace(/\.$/, '');
  const juntar = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`, unicos = l => [...new Set(l)];
  /** Lo que hay que comparar con los avisos para saber si una forma de llegar está afectada. */
  function resumir(o, t0) {
    const r = [], rl = [], p = new Set(), e = {};
    for (const b of o.buses) {
      const v = P[b.p][1], i = v.indexOf(b.sube), j = v.indexOf(b.baja, i + 1), x = deEstaRuta(b); for (const id of x.ids) { r.push(id); rl.push(x.letrero); }
      for (const s of v.slice(i, j + 1)) { p.add(oficial(s)); if (estacion(s) >= 0) p.add(base.estaciones[estacion(s)][3]); }
      for (const s of [b.sube, b.baja]) for (const id of estacion(s) >= 0 ? [base.estaciones[estacion(s)][3], ...plan.estacion(estacion(s)).map(oficial)] : [oficial(s)]) { e[id] = nombreDe(s); p.add(id); }
    }
    return { l: juntar(unicos(rl)), m: Math.round((o.llega - t0) / 6), r, rl, p: [...p], e };
  }
  /** La forma de siempre y otras que sirvan si una estación o una ruta se cierra. */
  function planes(desde, hasta, fecha, min, op) {
    const pedir = x => plan.planear(desde, hasta, fecha, min, { ...op, ...x }).opciones, todas = pedir({ candidatas: 10 }); if (!todas.length) return [];
    const usual = todas[0], sitios = s => new Set(estacion(s) >= 0 ? plan.estacion(estacion(s)) : [s]);
    for (const s of unicos(usual.buses.flatMap(b => [b.sube, b.baja]))) { const evita = sitios(s); todas.push(...pedir({ ligera: true, sin: k => P[k][1].some(x => evita.has(x)) }).slice(0, 1)); }
    const vistas = new Set(), v = todas.map(o => resumir(o, min * 6)).filter(x => { const k = x.l + Object.values(x.e).join(); return !vistas.has(k) && vistas.add(k); });
    return [v[0], ...v.slice(1).sort((a, b) => a.m - b.m).slice(0, 8)];
  }
  /** Las formas de llegar a distintas horas, con las salidas del primer bus que alcanzan a conectar con los demás. fechas: un día hábil, un sábado y un domingo. */
  function llegadas(desde, hasta, fechas, op, muestras) {
    const formas = new Map();
    for (const [d, h] of [[0, 390], [0, 720], [0, 1050], [1, 600], [2, 600], [0, 1260]]) { const o = plan.planear(desde, hasta, fechas[d], h, { ...op, ligera: true }).opciones[0]; if (o) { const k = o.buses.map(b => plan.juntas(P[b.p][0])[0]).join(); if (!formas.has(k)) formas.set(k, o); } }
    return [...formas.values()].slice(0, 4).map(o => {
      const b = o.buses[0], x = deEstaRuta(b), v = P[b.p][1], i = v.indexOf(b.sube);
      const sale = fechas.map(f => {
        const pasos = o.buses.map(b => plan.pases(P[b.p][0], b.sube, b.baja, f));
        return unicos(pasos[0].filter(h => { if (h < 0 || h >= 8640) return false; let t = h; return o.buses.every((b, k) => { if (k) { const listo = t + o.aPie[k] + 6, q = pasos[k].find(y => y >= listo); if (q === undefined || q - listo > 240) return false; t = q; } t += b.llega - b.sale; return true; }); }).map(h => Math.floor(h / 6)));
      });
      return { l: x.letrero, c: x.color, t: x.tinta, pie: (o.aPie[0] + (desde.estacion >= 0 ? 12 : 6)) * 10, dura: (o.llega - b.sale) * 10, sale, ids: x.ids, v: muestras(b.p, i, fechas[0]) };
    });
  }
  return { planes, llegadas, resumir };
}

/** La pantalla y el envío a la parte Android. */
const Salidas = (() => {
  const el = id => document.getElementById(id), DIAS = [[1, 'L', 'lunes'], [2, 'M', 'martes'], [3, 'X', 'miércoles'], [4, 'J', 'jueves'], [5, 'V', 'viernes'], [6, 'S', 'sábado'], [0, 'D', 'domingo']];
  let plan, arma, tareas = 0;
  const puede = () => !!Nativo.estado && Nativo.estado.nativo >= 7, fija = v => v.desde.tipo !== 'gps' && v.hasta.tipo !== 'gps';
  const todas = () => leer('avisosSalida', {}), de = v => todas()[Favoritos.idCorto('viaje', v)];
  const sumar = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), hoy = () => Viaje.bogota().slice(0, 10);
  const diaDe = f => plan.esFestivo(f) ? 0 : new Date(f + 'T00:00:00Z').getUTCDay();
  const proximo = sirve => { for (let n = 0; n < 40; n++) { const f = sumar(hoy(), n); if (sirve(diaDe(f))) return f; } return hoy(); };
  const festivos = () => { const y = +hoy().slice(0, 4); return Array.from({ length: 400 }, (_, n) => sumar(hoy(), n - 1)).filter(f => plan.esFestivo(f)).map(f => +f.replace(/-/g, '')); };
  const hora = h => Viaje.reloj(h * 6);
  function textoDias(d) { const o = DIAS.filter(([k]) => d.includes(k)); if (o.length === 7) return 'todos los días'; const s = o.map(([k]) => k).join(); return s === '1,2,3,4,5' ? 'de lunes a viernes' : s === '1,2,3,4,5,6' ? 'de lunes a sábado' : s === '6,0' ? 'los fines de semana' : o.map(([, , n]) => n).join(', ').replace(/, ([^,]*)$/, ' y $1'); }
  const opciones = () => ({ prefiere: leer('prefiere', 'rapido'), servicio: leer('servicio', 'todos') });

  /** Si se quita la ruta guardada, se olvida su aviso: al guardarla otra vez empieza apagado. */
  function limpiar(viajes) { const a = todas(), hay = new Set(viajes.map(v => Favoritos.idCorto('viaje', v))), k = Object.keys(a).filter(x => hay.has(x)); if (k.length < Object.keys(a).length) guardar('avisosSalida', Object.fromEntries(k.map(x => [x, a[x]]))); }
  /** Le pasa todo a la parte Android, de a poco para no trabar la pantalla. Lo pesado se guarda y solo se rehace si cambia el viaje o los datos. */
  function enviar() {
    if (!puede() || !plan) return; const mio = ++tareas, listos = leer('preparados', {}), quedan = {}, cola = [];
    const con = (clave, firma, hacer) => new Promise(r => {
      const f = JSON.stringify([base.fecha, firma]); if (listos[clave] && listos[clave].f === f) { quedan[clave] = listos[clave]; return r(listos[clave].v); }
      cola.push(() => { const v = hacer(); quedan[clave] = { f, v }; r(v); });
    });
    const viajes = Favoritos.lista('viaje'); limpiar(viajes); const activas = viajes.filter(v => fija(v) && de(v) && de(v).si), sitio = p => [p.lat, p.lon, p.estacion >= 0];
    const salidas = Promise.all(activas.map(async v => { const id = Favoritos.idCorto('viaje', v), a = de(v); return { id, n: v.nombre, dias: a.dias, h: a.h, planes: await con('s' + id, [sitio(v.desde), sitio(v.hasta), a.dias, a.h, opciones()], () => arma.planes(v.desde, v.hasta, proximo(d => a.dias.includes(d)), a.h, opciones())) }; }));
    let conHora = 0;
    const filas = Promise.all(Favoritos.masUsados(6).map(async ({ t, x }) => {
      const id = Favoritos.idCorto(t, x), f = { id, tipo: t, n: t === 'bus' ? nombre(x) : x.nombre }; if (t === 'bus') { const c = Colores.de(x); return { ...f, ruta: x[0], l: letrero(x), c, t: Colores.tinta(c) }; }
      if (t === 'viaje' && fija(x) && conHora++ < 3) f.ops = await con('w' + id, [sitio(x.desde), sitio(x.hasta), opciones()], () => arma.llegadas(x.desde, x.hasta, [proximo(d => d > 0 && d < 6), proximo(d => d === 6), proximo(d => d === 0)], opciones(), Mapa.muestras));
      return f;
    }));
    const sigue = () => { if (mio !== tareas) return; const u = cola.shift(); if (u) { u(); setTimeout(sigue, 200); } }; setTimeout(sigue, 1500);
    Promise.all([salidas, filas]).then(([s, f]) => {
      if (mio !== tareas) return; guardar('preparados', quedan); const d = festivos();
      Nativo.pedir('salidas', { d: JSON.stringify({ festivos: d, salidas: s.filter(x => x.planes.length) }) }).catch(() => {}); Nativo.pedir('widget', { d: JSON.stringify({ festivos: d, filas: f }) }).catch(() => {});
    });
  }

  /** Pantalla para activarlo en una ruta guardada. */
  function abrir(v, luego = () => {}) {
    const id = Favoritos.idCorto('viaje', v), a = { dias: [1, 2, 3, 4, 5], h: 390, si: false, ...(todas()[id] || {}) }; let nota = '';
    const poner = si => { guardar('avisosSalida', { ...todas(), [id]: { ...a, si } }); el('salida').hidden = true; enviar(); luego(); };
    const activar = () => { if (!a.dias.length) { nota = 'Elige al menos un día.'; return pintar(); } Avisos.permiso(si => { if (si) poner(true); else { nota = 'Android no dio permiso para avisarte. Puedes darlo en los ajustes de la app.'; pintar(); } }); };
    function pintar() {
      const d = nodo('div', 'partes'), h = nodo('input'), c = nodo('label', 'campo', 'Hora en que sales'), b = nodo('button', 'principal', a.si ? 'Guardar' : 'Activar'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Días');
      for (const [k, t, largo] of DIAS) { const x = nodo('button', '', t); x.setAttribute('aria-label', largo); x.setAttribute('aria-pressed', a.dias.includes(k)); x.onclick = () => { a.dias = a.dias.includes(k) ? a.dias.filter(y => y !== k) : [...a.dias, k]; nota = ''; pintar(); }; d.append(x); }
      h.type = 'time'; h.value = `${String(Math.floor(a.h / 60)).padStart(2, '0')}:${String(a.h % 60).padStart(2, '0')}`; h.onchange = () => { const m = h.value.match(/^(\d\d):(\d\d)/); if (m) a.h = +m[1] * 60 + +m[2]; }; c.append(h); b.onclick = activar;
      const n = [nodo('b', '', v.nombre), nodo('p', '', 'Si TransMilenio publica un cierre o un desvío en esta ruta, te aviso antes de tu salida y te digo por dónde más puedes ir.'), c, d, nodo('p', 'aviso', 'Los festivos cuentan como domingo.'), ...(nota ? [nodo('p', 'aviso ojo', nota)] : []), b];
      if (a.si) { const q = nodo('button', 'fila', 'Apagar los avisos de esta ruta'); q.onclick = () => poner(false); n.push(q); }
      Lector.cambiar(el('contenidoSalida'), n); if (nota) Lector.decir(nota);
    }
    pintar(); el('salida').hidden = false; el('salida').scrollTop = 0;
  }
  return {
    enviar, abrir, puede: v => puede() && fija(v), activa: v => !!(de(v) && de(v).si),
    /** "Te aviso de lunes a viernes, antes de las 6:30 a. m." */
    texto: v => { const a = de(v); return a && a.si ? `Te aviso ${textoDias(a.dias)}, antes de la${/^1:/.test(hora(a.h)) ? '' : 's'} ${hora(a.h)}` : 'Avisarme antes de salir'; },
    cerrar() { if (el('salida').hidden) return false; el('salida').hidden = true; return true; },
    iniciar(p) { plan = p; arma = crearSalidas(base, plan, b => { const r = Viaje.rutaDe(b), l = Viaje.letreroDe(b), c = Colores.de(r, l); return { letrero: l, color: c, tinta: Colores.tinta(c), ids: hermanas(r[0]) }; }); el('cerrarSalida').onclick = () => { el('salida').hidden = true; }; }
  };
})();
if (typeof module === 'object') module.exports = crearSalidas;
