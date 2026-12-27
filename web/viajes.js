// Calcula viajes con los horarios oficiales, en el celular (algoritmo RAPTOR). Tiempo en unidades de 10 segundos.
function crearPlaneador(base, datos, juntas = r => [r]) { // juntas: los códigos que son la misma ruta, con el principal de primero
  const DIA = 8640, HUECO = 720, INF = 1e9, RONDAS = 4, ABORDAR = 6; // 4 buses como máximo; 1 minuto para abordar
  const RODEO = 1.3, PASO = 12;                          // la calle es 1,3 veces la línea recta; 12 m cada 10 s
  const KX = Math.cos(4.65 * Math.PI / 180) * 111320, KY = 110574;
  const S = base.paradas, NS = S.length, P = datos.patrones, NP = P.length;
  const X = S.map(s => s[2] * KX), Y = S.map(s => s[1] * KY);
  const metros = (a, b) => Math.hypot((a.lon - b.lon) * KX, (a.lat - b.lat) * KY);
  const caminar = m => Math.ceil(m * RODEO / PASO);

  const numeros = s => { const r = []; let i = 0; while (i < s.length) { let v = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << d; d += 5; } while (c >= 32); r.push(v); } return r; };
  const crecientes = s => { let a = 0; return numeros(s).map(v => a += v); };
  const conSigno = s => numeros(s).map(v => v & 1 ? ~(v >> 1) : v >> 1);

  // Paradas por celdas de 400 m, y en qué rutas y posiciones aparece cada parada.
  const celda = new Map(), C = 400, clave = (x, y) => Math.floor(x / C) * 100000 + Math.floor(y / C);
  const pasan = Array.from({ length: NS }, () => []), hijas = new Map();
  P.forEach((p, k) => p[1].forEach((s, i) => pasan[s].push(k, i)));
  S.forEach((s, i) => {
    if (!pasan[i].length) return;
    const c = clave(X[i], Y[i]); celda.has(c) ? celda.get(c).push(i) : celda.set(c, [i]);
    if (s[4] >= 0) hijas.has(s[4]) ? hijas.get(s[4]).push(i) : hijas.set(s[4], [i]);
  });
  function cerca(x, y, radio) {
    const r = [], n = Math.ceil(radio / C);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const i of celda.get(clave(x + a * C, y + b * C)) || []) {
      const m = Math.hypot(X[i] - x, Y[i] - y); if (m <= radio) r.push([i, m]);
    }
    return r;
  }
  const vecinas = new Array(NS);
  function transbordos(s) {
    if (vecinas[s]) return vecinas[s];
    const m = new Map(cerca(X[s], Y[s], 400));
    if (S[s][4] >= 0) for (const h of hijas.get(S[s][4])) m.set(h, Math.hypot(X[h] - X[s], Y[h] - Y[s])); // dentro de la estación
    m.delete(s);
    return vecinas[s] = [...m].map(([i, d]) => [i, caminar(d)]);
  }

  const perfiles = P.map(p => p[3].map(d => d && Object.fromEntries(Object.entries(d[1]).map(([f, s]) => [f, crecientes(s)]))));
  // El archivo oficial solo trae los festivos del año en curso; los demás se calculan con la Ley 51 de 1983, más el 9 de julio, festivo desde 2026.
  const festivos = new Set(datos.festivos), calculados = {}, anosOficiales = new Set(datos.festivos.map(f => Math.floor(f / 10000)));
  function festivosDe(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114;
    const pascua = Date.UTC(y, Math.floor(x / 31) - 1, x % 31 + 1), D = 864e5, lunes = t => t + (8 - new Date(t).getUTCDay()) % 7 * D;
    return [...[[1, 1], [5, 1], [7, 20], [8, 7], [12, 8], [12, 25]].map(([m, d]) => Date.UTC(y, m - 1, d)), pascua - 3 * D, pascua - 2 * D,
      ...[[1, 6], [3, 19], [6, 29], [7, 9], [8, 15], [10, 12], [11, 1], [11, 11]].map(([m, d]) => lunes(Date.UTC(y, m - 1, d))), pascua + 43 * D, pascua + 64 * D, pascua + 71 * D].map(t => +new Date(t).toISOString().slice(0, 10).replace(/-/g, ''));
  }
  function esFestivo(fecha) {
    const y = fecha.getUTCFullYear(), k = y * 10000 + (fecha.getUTCMonth() + 1) * 100 + fecha.getUTCDate();
    return anosOficiales.has(y) ? festivos.has(k) : (calculados[y] = calculados[y] || new Set(festivosDe(y))).has(k);
  }
  function tipoDia(fecha) { // 0 hábil, 1 sábado, 2 domingo o festivo
    if (esFestivo(fecha)) return 2;
    return [2, 0, 0, 0, 0, 0, 1][fecha.getUTCDay()];
  }
  // Horario de un día, con la madrugada que viene del día anterior y el comienzo del siguiente.
  let armado = '', V;
  function armar(fecha) {
    const k = fecha.toISOString().slice(0, 10); if (k === armado) return;
    const dias = [-1, 0, 1].map(d => [d * DIA, tipoDia(new Date(+fecha + d * 864e5))]);
    V = P.map((p, k) => {
      const sale = [], perfil = [], escala = [], dia = [];
      for (const [mas, t] of dias) {
        const d = p[3][t]; if (!d) continue;
        const ini = crecientes(d[0]), dif = conSigno(d[2]), fr = datos.franjas[t]; let f = 0;
        ini.forEach((x, i) => {
          while (f + 1 < fr.length && x >= fr[f + 1] * 360) f++;
          const q = perfiles[k][t][f], u = q[q.length - 1];
          if (mas < 0 && x + u + dif[i] < DIA || mas > 0 && x > DIA / 2) return;
          sale.push(x + mas); perfil.push(q); escala.push((u + dif[i]) / u); dia.push(mas);
        });
      }
      return { sale, perfil, escala, dia };
    });
    armado = k;
  }
  const paso = (v, n, i) => Math.round(v.sale[n] + v.perfil[n][i] * v.escala[n]);
  // Primer bus de la variante que pasa por la posición i desde el momento t. Los buses casi no se adelantan entre sí; se miran los vecinos por si acaso.
  function primero(v, i, t) {
    let a = 0, b = v.sale.length;
    while (a < b) { const m = a + b >> 1; paso(v, m, i) >= t ? b = m : a = m + 1; }
    let mejor = -1, tm = INF;
    for (let n = Math.max(0, a - 4); n < Math.min(v.sale.length, a + 4); n++) { const x = paso(v, n, i); if (x >= t && x < tm) { tm = x; mejor = n; } }
    return mejor;
  }
  function ultimo(v, i, j, desde, hasta) { // el que sale más tarde y todavía llega a tiempo
    let mejor = -1, tm = -INF;
    for (let n = 0; n < v.sale.length; n++) { const x = paso(v, n, i); if (x >= desde && x > tm && paso(v, n, j) <= hasta) { tm = x; mejor = n; } }
    return mejor;
  }

  function buscar(ini, fin, t0, sirve) {
    const mejor = new Float64Array(NS).fill(INF), rondas = [];
    let marcadas = new Set(), tope = INF;
    const r0 = { t: new Float64Array(NS).fill(INF) };
    for (const [s, w] of ini) { r0.t[s] = mejor[s] = t0 + w; marcadas.add(s); }
    rondas.push(r0);
    const salidas = [];
    for (let k = 1; k <= RONDAS && marcadas.size; k++) {
      const ant = rondas[k - 1].t, R = { t: new Float64Array(NS).fill(INF), bus: new Float64Array(NS).fill(INF), pb: [], pp: [] };
      const cola = new Map();
      for (const s of marcadas) for (let x = 0; x < pasan[s].length; x += 2) { const p = pasan[s][x], i = pasan[s][x + 1]; if (sirve[p] && !(cola.get(p) <= i)) cola.set(p, i); }
      const nuevas = new Set();
      for (const [p, i0] of cola) {
        const v = V[p], ps = P[p][1]; let n = -1, sube = 0;
        for (let i = i0; i < ps.length; i++) {
          const s = ps[i]; let x = INF;
          if (n >= 0) { x = paso(v, n, i); if (x < R.bus[s] && x < Math.min(mejor[s], tope)) { R.bus[s] = x; R.pb[s] = [p, n, sube, i]; nuevas.add(s); } }
          if (ant[s] < INF && ant[s] + ABORDAR <= x) { const m = primero(v, i, ant[s] + ABORDAR); if (m >= 0 && (n < 0 || paso(v, m, i) < x)) { n = m; sube = i; } }
        }
      }
      marcadas = new Set();
      const poner = (s, x, de) => { if (x < mejor[s] && x < tope) { mejor[s] = R.t[s] = x; R.pp[s] = de; marcadas.add(s); } };
      for (const s of nuevas) poner(s, R.bus[s], -1);
      for (const s of nuevas) for (const [o, w] of transbordos(s)) poner(o, R.bus[s] + w, s);
      rondas.push(R);
      let llega = tope, en = -1;
      for (const s of nuevas) if (fin.has(s) && R.bus[s] + fin.get(s) < llega) { llega = R.bus[s] + fin.get(s); en = s; }
      if (en >= 0) { tope = llega; salidas.push([k, en]); }
    }
    return salidas.map(([k, en]) => {
      const buses = [];
      for (let s = en; k > 0; k--) {
        const [p, n, i, j] = rondas[k].pb[s]; buses.unshift({ p, n, i, j });
        s = P[p][1][i];
        if (k > 1 && rondas[k - 1].pp[s] >= 0) s = rondas[k - 1].pp[s];
      }
      return buses;
    });
  }

  /** Todas las parejas de rutas que llegan con un transbordo o sin ninguno, cada una con su mejor cambio. buscar() solo guarda la que llega primero:
   *  si dos rutas llevan al mismo segundo bus, o llegan un minuto después, se pierden aunque sean igual de buenas. tope: hora de llegada que ya no interesa. */
  function parejas(ini, fin, t0, sirve, tope) {
    const llevan = new Map(), mejores = new Map(), lista = [], g = p => juntas(P[p][0])[0];
    for (const s of fin.keys()) for (let x = 0; x < pasan[s].length; x += 2) { const p = pasan[s][x]; if (sirve[p]) llevan.has(p) ? llevan.get(p).push([pasan[s][x + 1], fin.get(s)]) : llevan.set(p, [[pasan[s][x + 1], fin.get(s)]]); }
    /** Dónde bajarse del bus n de la variante p, si se sube en i, para terminar primero. */
    const final = (p, n, i) => { let j = -1, t = INF; for (const [k, w] of llevan.get(p)) if (k > i) { const x = paso(V[p], n, k) + w; if (x < t) { t = x; j = k; } } return [j, t]; };
    const anota = (k, t, pie, buses) => { const m = mejores.get(k); if (!m || t < m.t || t === m.t && pie < m.pie) mejores.set(k, { t, pie, buses }); };
    // Primer bus: por cada ruta, a qué hora deja en cada parada
    const desde = new Map(); for (const s of ini.keys()) for (let x = 0; x < pasan[s].length; x += 2) { const p = pasan[s][x], i = pasan[s][x + 1]; if (sirve[p]) desde.has(p) ? desde.get(p).set(i, t0 + ini.get(s)) : desde.set(p, new Map([[i, t0 + ini.get(s)]])); }
    const deja = new Map();
    for (const [p, suben] of desde) {
      const v = V[p], ps = P[p][1], k = g(p); let n = -1, sube = 0; if (!deja.has(k)) deja.set(k, new Map()); const D = deja.get(k);
      for (let i = Math.min(...suben.keys()); i < ps.length; i++) {
        const x = n < 0 ? INF : paso(v, n, i); if (n >= 0) { const d = D.get(ps[i]); if (x < tope && (!d || x < d.t)) D.set(ps[i], { t: x, p, n, i: sube, j: i }); }
        if (suben.has(i) && suben.get(i) + ABORDAR <= x) { const m = primero(v, i, suben.get(i) + ABORDAR); if (m >= 0 && (n < 0 || paso(v, m, i) < x)) { n = m; sube = i; } }
      }
      if (llevan.has(p) && n >= 0) { const [j, t] = final(p, n, sube); if (j >= 0 && t < tope) anota(`${k}`, t, 0, [{ p, n, i: sube, j }]); }
    }
    // Segundo bus: el primero que pasa después de llegar al cambio
    for (const [a, D] of deja) for (const [s, d] of D) for (const [o, w] of [[s, 0], ...transbordos(s)]) for (let x = 0; x < pasan[o].length; x += 2) {
      const p = pasan[o][x], i = pasan[o][x + 1]; if (!llevan.has(p)) continue; const b = g(p); if (b === a) continue;
      const listo = d.t + w + ABORDAR, k = `${a},${b}`, n = primero(V[p], i, listo); if (n < 0) continue; const [j, t] = final(p, n, i); if (j < 0 || t >= tope) continue;
      anota(k, t, w, [{ p: d.p, n: d.n, i: d.i, j: d.j }, { p, n, i, j }]);
    }
    for (const m of mejores.values()) lista.push(m.buses); return lista;
  }

  // De atrás hacia adelante: sale lo más tarde posible sin perder ninguna conexión, para esperar menos.
  function ajustar(b, ini, fin, t0) {
    const pie = (a, c) => a === c ? 0 : (transbordos(a).find(x => x[0] === c) || [0, 0])[1];
    for (const x of b) { x.sube = P[x.p][1][x.i]; x.baja = P[x.p][1][x.j]; }
    for (let k = b.length - 2; k >= 0; k--) {
      const sig = b[k + 1], limite = paso(V[sig.p], sig.n, sig.i) - ABORDAR - pie(b[k].baja, sig.sube);
      const n = ultimo(V[b[k].p], b[k].i, b[k].j, paso(V[b[k].p], b[k].n, b[k].i), limite); if (n >= 0) b[k].n = n;
    }
    for (const x of b) { x.sale = paso(V[x.p], x.n, x.i); x.llega = paso(V[x.p], x.n, x.j); }
    const aPie = [ini.get(b[0].sube)]; b.forEach((x, k) => aPie.push(k < b.length - 1 ? pie(x.baja, b[k + 1].sube) : fin.get(x.baja)));
    const sale = b[0].sale - ABORDAR - aPie[0], llega = b[b.length - 1].llega + aPie[b.length], pieTotal = aPie.reduce((x, y) => x + y);
    return { sale, llega, aPie, pieTotal, buses: b, costo: llega - t0 + 36 * (b.length - 1) + pieTotal / 2 };
  }

  // Qué se usa con cada filtro, por tipo de ruta. Los alimentadores y el cable llegan a los portales: van con TransMilenio.
  const SERVICIO = { tm: [1, 6, 2, 7], sitp: [3, 4, 5] };
  const admite = {}; // por filtro: qué paradas tienen alguna ruta de ese servicio
  const tipoDe = k => base.rutas[P[k][0]][3];
  function paradasCon(servicio) {
    if (!SERVICIO[servicio]) return null;
    return admite[servicio] = admite[servicio] || pasan.map(v => { for (let x = 0; x < v.length; x += 2) if (SERVICIO[servicio].includes(tipoDe(v[x]))) return true; return false; });
  }
  function acceso(p, radio = 1000, servicio) {
    const ok = paradasCon(servicio), cerca_ = d => cerca(p.lon * KX, p.lat * KY, d).filter(([i]) => !ok || ok[i]);
    let r = cerca_(radio);
    if (r.length < 3) r = cerca_(2500);
    const m = new Map(r.map(([i, d]) => [i, caminar(d)]));
    if (p.estacion >= 0) for (const h of hijas.get(p.estacion) || []) m.set(h, 0);
    if (p.parada >= 0) m.set(p.parada, 0);
    return m;
  }

  // Cuántos minutos pasan entre un bus y otro de esa ruta en esa parada, alrededor de esa hora.
  function cada(b) {
    const s = P[b.p][1][b.i], r = P[b.p][0], pasos = new Set();
    for (let x = 0; x < pasan[s].length; x += 2) { const p = pasan[s][x], i = pasan[s][x + 1], v = V[p]; if (P[p][0] === r && i < P[p][1].length - 1) for (let n = 0; n < v.sale.length; n++) { const t = paso(v, n, i); if (Math.abs(t - b.sale) <= 360) pasos.add(t); } }
    const o = [...pasos].sort((a, b) => a - b); return o.length < 3 ? 0 : Math.max(1, Math.round((o[o.length - 1] - o[0]) / (o.length - 1) / 6));
  }

  function ordenar(v, prefiere) {
    return v.sort((a, b) => (prefiere === 'transbordos' ? a.buses.length - b.buses.length : prefiere === 'pie' ? a.pieTotal - b.pieTotal : 0) || a.costo - b.costo);
  }

  /** desde y hasta: {lat, lon, parada?, estacion?}. fecha: 'AAAA-MM-DD'. minuto: minutos desde medianoche.
   *  op.llegar: el minuto es la hora límite de llegada. op.prefiere: 'rapido', 'transbordos' o 'pie'. */
  function planear(desde, hasta, fecha, minuto, op = {}) { // op.caben: cuántas opciones devuelve, 5 si no se dice. op.ligera: solo la mejor, sin buscar alternativas. op.sin(patrón): recorridos que no se pueden usar
    armar(new Date(fecha + 'T00:00:00Z'));
    const sv = op.servicio, permite = k => !SERVICIO[sv] || SERVICIO[sv].includes(tipoDe(k)), todos = Array.from({ length: NP }, (_, k) => permite(k) && !(op.sin && op.sin(k)));
    let ini = acceso(desde, 1000, sv), fin = acceso(hasta, 1000, sv);
    if (op.llegar) {
      const limite = minuto * 6, llega = m => { const r = buscar(ini, fin, m * 6, todos); return r.length ? Math.min(...r.map(b => ajustar(b, ini, fin, m * 6).llega)) : INF; };
      let a = -72, b = 0; // la salida más tarde, de 5 en 5 minutos, que todavía llega a tiempo
      while (b - a > 1) { const m = a + b >> 1; llega(minuto + m * 5) <= limite ? a = m : b = m; }
      const por = new Map(); let r;
      for (const antes of [0, 15, 30]) {
        const x = planear(desde, hasta, fecha, minuto + a * 5 - antes, { prefiere: op.prefiere, servicio: sv, caben: op.caben }); r = r || x;
        for (const v of x.opciones) { const k = v.buses.map(b => P[b.p][0]).join(); if (v.llega <= limite && !(por.has(k) && por.get(k).sale >= v.sale)) { v.costo += limite - v.llega + antes * 6; por.set(k, v); } }
      }
      return { ...r, opciones: ordenar([...por.values()].filter((v, i, t) => v.costo <= Math.min(...t.map(o => o.costo)) + 240), op.prefiere).slice(0, op.caben || 5) };
    }
    const t0 = minuto * 6, recto = metros(desde, hasta), res = [], vistos = new Set();
    const ag = k => base.rutas[P[k][0]][3];
    const probar = sirve => {
      const lista = buscar(ini, fin, t0, todos.map((v, k) => v && sirve(k))).map(b => ajustar(b, ini, fin, t0));
      for (const v of lista) { const c = v.buses.map(b => juntas(P[b.p][0])[0]).join(); if (!vistos.has(c)) { vistos.add(c); res.push(v); } }
    };
    const solo = {
      todo: () => probar(() => true),
      tm: () => probar(k => [1, 2, 6, 7].includes(ag(k))),
      sitp: () => probar(k => ![1, 6].includes(ag(k)))
    };
    solo.todo(); if (!SERVICIO[sv] && !op.ligera) { solo.tm(); solo.sitp(); }
    if (op.prefiere === 'pie') { const a = ini, b = fin; ini = acceso(desde, 350, sv); fin = acceso(hasta, 350, sv); solo.todo(); ini = a; fin = b; }
    if (!op.ligera && res.length) {
      const mejor = Math.min(...res.map(v => v.costo));
      for (const b of parejas(ini, fin, t0, todos, t0 + mejor * 1.4 + 48)) { const c = b.map(x => juntas(P[x.p][0])[0]).join(); if (!vistos.has(c)) { vistos.add(c); res.push(ajustar(b, ini, fin, t0)); } }
    }
    // Otras opciones: repetir sin la ruta principal de las mejores.
    const quitadas = new Set();
    for (let n = 0; n < (op.ligera ? 0 : op.candidatas ? 5 : 3) && res.length; n++) {
      const m = res.filter(v => !v.buses.some(b => quitadas.has(juntas(P[b.p][0])[0]))).sort((a, b) => a.costo - b.costo)[0]; if (!m) break;
      quitadas.add(juntas(P[m.buses.reduce((a, b) => b.llega - b.sale > a.llega - a.sale ? b : a).p][0])[0]);
      probar(k => !quitadas.has(juntas(P[k][0])[0]));
    }
    // Una ruta ya incluida en otra opción con menos buses no se repite con un bus de más, salvo que llegue antes o ahorre caminar.
    const claves = new Map(res.map(v => [v, v.buses.map(b => juntas(P[b.p][0])[0])])), sobra = v => res.some(o => o.buses.length < v.buses.length && v.llega > o.llega - 18 && v.pieTotal > o.pieTotal - 30 && claves.get(o).every(r => claves.get(v).includes(r)));
    res.splice(0, res.length, ...res.filter(v => !sobra(v)));
    res.sort((a, b) => a.costo - b.costo);
    const pie = recto * RODEO <= 2000 ? caminar(recto) : 0;
    const manga = op.prefiere && op.prefiere !== 'rapido' ? 1.8 : op.candidatas ? 1.7 : 1.4;
    // Una opción que pierde en todo frente a otra solo se muestra si pierde por poco.
    const peor = v => res.some(o => o !== v && o.llega <= v.llega && o.sale >= v.sale && o.buses.length <= v.buses.length && o.pieTotal <= v.pieTotal + 6);
    const buenas = res.filter(v => v.costo <= res[0].costo * (peor(v) ? 1.15 : manga) + 48 && (!pie || v.llega - t0 < pie + 60));
    ordenar(buenas, op.prefiere);
    // Siempre se ofrece la de menos transbordos, aunque no sea de las cinco mejores.
    const simple = buenas.reduce((a, b) => b.buses.length < a.buses.length ? b : a, buenas[0]);
    const caben = op.candidatas || op.caben || 5; if (buenas.splice(caben).includes(simple)) buenas[caben - 1] = simple;
    for (const v of buenas) for (const b of v.buses) b.cada = cada(b);
    return { t0, pie, metrosPie: Math.round(recto * RODEO), opciones: buenas };
  }
  const letrero = (p, i) => { const l = P[p][4]; let r = l[0]; for (let k = 1; k < l.length; k += 2) if (l[k] <= i) r = l[k + 1]; return r; };
  const ritmo = o => o.length < 3 ? 0 : Math.max(1, Math.round((o[o.length - 1] - o[0]) / (o.length - 1) / 6));

  /** Qué pasa por unas paradas: por cada ruta y letrero, los próximos horarios y el servicio de ese día. t en unidades de 10 s. */
  function servicios(ps, fecha, t) {
    armar(new Date(fecha + 'T00:00:00Z'));
    const g = new Map();
    for (const s of ps) for (let x = 0; x < pasan[s].length; x += 2) {
      const p = pasan[s][x], i = pasan[s][x + 1], v = V[p]; if (i === P[p][1].length - 1) continue; // ahí termina
      const k = juntas(P[p][0])[0] + '|' + letrero(p, i) + '|' + s;
      if (!g.has(k)) g.set(k, { ruta: P[p][0], letrero: letrero(p, i), parada: s, en: [], hoy: [], todos: [], pronto: INF });
      const f = g.get(k); f.en.push([p, i]);
      for (let n = 0; n < v.sale.length; n++) { const h = paso(v, n, i); f.todos.push(h); if (!v.dia[n]) f.hoy.push(h); if (h >= t && h < f.pronto) { f.pronto = h; f.ruta = P[p][0]; } } // de sus códigos, el del próximo bus
    }
    return [...g.values()].map(f => {
      f.hoy.sort((a, b) => a - b); f.todos.sort((a, b) => a - b);
      return { ruta: f.ruta, letrero: f.letrero, parada: f.parada, en: f.en, siguientes: f.todos.filter(h => h >= t).slice(0, 3), corte: corte(f.todos, t), primero: f.hoy[0], ultimo: f.hoy[f.hoy.length - 1], franjas: partir(f.hoy).map(v => [v[0], v[v.length - 1]]), cada: ritmo(f.todos.filter(h => Math.abs(h - t) <= 360)) };
    });
  }
  /** Parte las horas de salida o de paso, en orden, donde hay más de 2 horas sin bus: [[horas de la mañana], [horas de la tarde]]. */
  const partir = o => { const v = []; for (const x of o) { const u = v[v.length - 1]; u && x - u[u.length - 1] <= HUECO ? u.push(x) : v.push([x]); } return v; };
  const deRuta = new Map(); P.forEach((p, k) => { deRuta.has(p[0]) ? deRuta.get(p[0]).push(k) : deRuta.set(p[0], [k]); });
  const horarios = new Map();
  /** Horario de una ruta, con todos sus códigos, por tipo de día: [hábil, sábado, domingo o festivo], cada uno null o {primero, ultimo, cada, franjas, dura}.
   *  franjas: [{primero, ultimo, cada}], más de una si a mitad del día deja de salir. dura: lo que se demora el recorrido más largo. sola: sin sus otros códigos. */
  function horario(r, sola) {
    const rs = sola ? [r] : juntas(r), k = `${rs[0]}|${!!sola}`; if (horarios.has(k)) return horarios.get(k);
    const inicio = base.rutas[rs[0]][5][0], ps = rs.flatMap(x => deRuta.get(x) || []);
    const h = [0, 1, 2].map(d => {
      const salen = f => ps.flatMap(p => P[p][3][d] && f(P[p]) ? crecientes(P[p][3][d][0]) : []).sort((a, b) => a - b), o = salen(() => true); if (!o.length) return null;
      const unos = rs.length > 1 ? salen(p => p[1].slice(0, -1).includes(inicio)) : o, cada = (a, b) => { const v = unos.filter(x => x >= a && x <= b); return ritmo(v.length ? v : o.filter(x => x >= a && x <= b)); }; // cada cuánto pasa se cuenta en una parada: ida y vuelta pueden venir con códigos distintos
      const primero = o[0], ultimo = o[o.length - 1];
      return { primero, ultimo, cada: cada(primero, ultimo), buses: o.length, franjas: partir(o).map(v => ({ primero: v[0], ultimo: v[v.length - 1], cada: cada(v[0], v[v.length - 1]) })), dura: Math.max(...ps.filter(p => P[p][3][d]).flatMap(p => Object.values(perfiles[p][d]).map(q => q[q.length - 1]))) };
    });
    horarios.set(k, h); return h;
  }
  /** Si la ruta está en la calle en el momento t: {pasa, hasta, vuelve: {dias, u}}. hasta: última salida de esta franja, si ya no sale es null. vuelve: la próxima franja, dentro de cuántos días y a qué hora. */
  function ahora(r, fecha, t) {
    const h = horario(r), dia = n => h[tipoDia(new Date(Date.parse(fecha + 'T00:00:00Z') + n * 864e5))], res = { pasa: false, hasta: null, vuelve: null };
    for (const n of [-1, 0]) { const d = dia(n), u = t - n * DIA; for (const f of d ? d.franjas : []) if (u >= f.primero && u <= f.ultimo + d.dura) { res.pasa = true; if (u <= f.ultimo) res.hasta = f.ultimo + n * DIA; } }
    for (let n = 0; n < 9 && !res.vuelve; n++) { const f = (dia(n) ? dia(n).franjas : []).find(f => f.primero + n * DIA > t); if (f) res.vuelve = { dias: n, u: f.primero }; }
    return res;
  }
  /** Minutos típicos (en unidades de 10 s) desde el comienzo hasta cada parada de la variante, a esa hora. */
  function tiempos(p, fecha, t) {
    armar(new Date(fecha + 'T00:00:00Z'));
    const v = V[p]; if (!v.sale.length) return null;
    let n = 0; for (let k = 1; k < v.sale.length; k++) if (Math.abs(v.sale[k] - t) < Math.abs(v.sale[n] - t)) n = k;
    return v.perfil[n].map(x => x * v.escala[n]);
  }
  /** Recorridos de una ruta que pasan por sube y después por baja: [variante, posición, posición]. */
  function variantes(r, sube, baja) {
    const v = [], rs = juntas(r);
    for (let x = 0; x < pasan[sube].length; x += 2) { const p = pasan[sube][x], i = pasan[sube][x + 1]; if (!rs.includes(P[p][0])) continue; const j = P[p][1].indexOf(baja, i + 1); if (j > 0) v.push([p, i, j]); }
    return v;
  }
  /** Primer bus del horario que pasa por i desde el momento t y que sale de su punto de partida después de salida. */
  function pasaDesde(p, i, j, fecha, t, salida) {
    armar(new Date(fecha + 'T00:00:00Z')); const v = V[p]; let m = -1, x = INF;
    for (let n = 0; n < v.sale.length; n++) { if (v.sale[n] < salida) continue; const y = paso(v, n, i); if (y >= t && y < x) { x = y; m = n; } }
    return m < 0 ? null : { sale: x, llega: paso(v, m, j) };
  }
  /** Mira si el servicio está por cortarse. pases: horas de paso en orden. Un corte es más de 2 horas sin bus.
   *  Devuelve {ultimo, vuelve, es}: el último antes del corte, cuándo vuelve y si el de la hora x ya es el último. null si no pasa nada pronto. */
  function corte(pases, x) {
    const i = pases.findIndex(h => h >= x - 30); if (i < 0 || pases[i] - x > HUECO) return null;
    let j = i; while (j + 1 < pases.length && pases[j + 1] - pases[j] <= HUECO) j++;
    return { ultimo: pases[j], vuelve: j + 1 < pases.length ? pases[j + 1] : null, es: pases[j] <= x + 6 };
  }
  /** Horas de paso de una ruta por la parada sube, contando solo los buses que después llegan a baja (o a cualquiera, si no se da). sola: sin sus otros códigos. */
  function pases(r, sube, baja, fecha, sola) {
    armar(new Date(fecha + 'T00:00:00Z')); const h = new Set(), rs = sola ? [r] : juntas(r);
    for (let x = 0; x < pasan[sube].length; x += 2) { const p = pasan[sube][x], i = pasan[sube][x + 1]; if (!rs.includes(P[p][0]) || (baja === undefined ? i === P[p][1].length - 1 : P[p][1].indexOf(baja, i + 1) < 0)) continue; const v = V[p]; for (let n = 0; n < v.sale.length; n++) h.add(paso(v, n, i)); }
    return [...h].sort((a, b) => a - b);
  }
  /** Para cada bus del viaje: el último antes del corte y si es el último que todavía alcanza los que siguen.
   *  [{b, ultimo, vuelve, es, conecta}], o null donde no hay corte. */
  function limites(o, fecha) {
    armar(new Date(fecha + 'T00:00:00Z')); const res = []; let tope = INF, pie = 0;
    for (let k = o.buses.length - 1; k >= 0; k--) {
      const b = o.buses[k], tramos = [];
      for (const [p, i, j] of variantes(P[b.p][0], b.sube, b.baja)) for (let n = 0; n < V[p].sale.length; n++) tramos.push([paso(V[p], n, i), paso(V[p], n, j)]);
      const c = corte(tramos.map(x => x[0]).sort((x, y) => x - y), b.sale); let sirve = b.sale;
      if (c) for (const [sale, llega] of tramos) if (sale <= c.ultimo && sale > sirve && llega + pie + ABORDAR <= tope) sirve = sale;
      res[k] = c && { b, ...c, conecta: !c.es && sirve <= b.sale + 6 };
      tope = sirve; pie = o.aPie[k];
    }
    return res;
  }
  /** Cómo va el servicio de una ruta en cada parada, en el momento t: {ultimo} si todavía pasa, {paso} si ya pasó el último, {} si aún no empieza. */
  function porParada(r, fecha, t) {
    return base.rutas[juntas(r)[0]][5].slice(0, -1).map(s => {
      const h = pases(r, s, undefined, fecha), c = corte(h, t + 30), antes = h.filter(x => x < t && x > t - DIA / 2);
      return { s, ...(c ? { ultimo: c.ultimo } : antes.length ? { paso: antes[antes.length - 1] } : {}), sigue: h.find(x => x >= t && (!c || x > c.ultimo)) };
    });
  }
  /** Jornadas de cada ruta que tocan la fecha armada: "ruta|día" → {fin, pocos}. fin: cuándo termina su último viaje. pocos: casi no tiene viajes ese día (refuerzos y viajes de cierre). */
  const CIERRE = 360, NOCHE = 7200, TARDE = 8280, POCOS = 10, cuantos = new Map(); let jornadas = null, jornadasDe = '';
  function jornada(r, dia) {
    if (jornadasDe !== armado) {
      jornadas = new Map(); jornadasDe = armado;
      P.forEach(([ru], p) => { const v = V[p]; v.sale.forEach((x, n) => { const k = `${ru}|${v.dia[n]}`, q = v.perfil[n], fin = x + q[q.length - 1] * v.escala[n], j = jornadas.get(k); j ? j.fin = Math.max(j.fin, fin) : jornadas.set(k, { fin }); }); });
    }
    const j = jornadas.get(`${r}|${dia}`);
    if (j.pocos === undefined) { // de ayer solo quedan armados los viajes que pasan de la medianoche: cuántos hubo sale del horario completo
      if (!cuantos.has(r)) cuantos.set(r, horario(r).map(h => h ? h.buses : 0));
      j.pocos = cuantos.get(r)[tipoDia(new Date(Date.parse(armado + 'T00:00:00Z') + dia / DIA * 864e5))] < POCOS;
    }
    return j;
  }
  /** Momento del servicio para un viaje: 'normal', 'cierre' (la última hora de la ruta, de noche, y todo desde las 11 p. m.) o '' (ni lo uno ni lo otro: no se dibuja). */
  function momento(r, dia, t) {
    const { fin, pocos } = jornada(r, dia), noche = t >= dia + NOCHE;
    return pocos ? noche ? 'cierre' : '' : t < Math.min(fin - CIERRE, dia + TARDE) ? 'normal' : noche ? 'cierre' : '';
  }
  /** Buses que, según el horario, están en la calle entre t y t + margen, de las rutas dadas (índices). */
  function enLaCalle(rutas, fecha, t, margen) {
    armar(new Date(fecha + 'T00:00:00Z'));
    const r = [];
    P.forEach(([ru], p) => {
      if (!rutas.has(ru)) return;
      const v = V[p];
      for (let n = 0; n < v.sale.length; n++) { const q = v.perfil[n]; if (v.sale[n] <= t + margen && v.sale[n] + q[q.length - 1] * v.escala[n] >= t) r.push({ id: `horario-${p}-${v.sale[n]}-${n}`, p, ruta: ru, sale: v.sale[n], perfil: q, escala: v.escala[n], momento: momento(ru, v.dia[n], t) }); }
    });
    return r;
  }
  const estacion = e => hijas.get(e) || [];
  const conServicio = s => pasan[s].length > 0;
  const hecho = { juntas, planear, ordenar, variantes, pasaDesde, corte, pases, limites, porParada, servicios, horario, ahora, tiempos, enLaCalle, letrero, estacion, conServicio, pie: (a, b) => a === b ? 0 : (transbordos(a).find(x => x[0] === b) || [0, 0])[1], tipoDia: f => tipoDia(new Date(f + 'T00:00:00Z')), esFestivo: f => esFestivo(new Date(f + 'T00:00:00Z')), festivosDe, P, crecientes, _llegada: (d, h, f, m) => { armar(new Date(f + 'T00:00:00Z')); const i = acceso(d), z = acceso(h); const r = buscar(i, z, m * 6, new Uint8Array(NP).fill(1)).map(b => ajustar(b, i, z, m * 6)); return r.length ? Math.min(...r.map(v => v.llega)) : INF; } };
  return hecho;
}
if (typeof module === 'object') module.exports = crearPlaneador;
