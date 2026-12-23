// Comprueba lo que se oye en Viaje por voz: el viaje de la muestra, palabra por palabra, y cientos de viajes al azar por toda la ciudad. Uso: node pruebas/viaje_por_voz.js
const assert = require('assert'), fs = require('fs'), W = process.env.WEB || __dirname + '/../web/', lee = f => JSON.parse(fs.readFileSync(W + f));
const base = lee('rutas.json'), datos = lee('viajes.json'), plan = require(W + 'viajes.js')(base, datos), vagones = require(W + 'vagones.js')(base, lee('accesos.json')), P = base.paradas, hablado = require(W + 'hablado.js');
const decodificar = s => { const r = []; let i = 0, a = 0, o = 0; const n = () => { let v = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << d; d += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < s.length) { a += n(); o += n(); r.push([a / 1e5, o / 1e5]); } return r; };
// sitio() y limpiarDestino() son los de la app, tomados de su código: así la prueba habla con los mismos nombres.
const trozo = (f, ini, fin) => { const t = fs.readFileSync(W + f, 'utf8'), i = t.indexOf(ini), j = t.indexOf(fin, i); assert(i >= 0 && j > i, ini); return t.slice(i, j + fin.length); };
const sitio = new Function('base', 'vagones', `${trozo('app.js', 'const PORTALES', '};')} ${trozo('app.js', 'function limpiarDestino', '\n}')}
  const codigo = s => /^\\d+[A-Z]\\d+$/i.test(s[3]) ? s[3] : '', nombreParada = i => base.paradas[i][0].replace(/\\.$/, ''); ${trozo('pantalla-viaje.js', 'function sitio(i)', '\n  }')} return sitio;`)(base, vagones);
const rango = u => { const m = u / 6; return [Math.max(0, Math.floor(m * .8)), Math.max(1, Math.ceil(m * 1.3 + .5))]; }; // el de llegadas.js
const guia = require(W + 'guia.js')(base, plan, vagones, decodificar), esquina = require(W + 'esquina.js')(lee('direcciones.json')), voz = require(W + 'viaje-por-voz.js')({ base, plan, guia, sitio, hablado, rango, esquina });
const est = n => base.estaciones.findIndex(e => e[0].startsWith(n)), estacion = i => ({ nombre: base.estaciones[i][0], lat: base.estaciones[i][1], lon: base.estaciones[i][2], estacion: i });

// 1. El viaje de la muestra, en la mañana.
{
  let F; const A = estacion(est('Terreros')), B = estacion(est('Avenida Chile'));
  // El horario cambia a diario: se busca en qué día de las próximas dos semanas y a qué hora de la mañana sale este viaje.
  let o; for (let k = 0; k < 14 * 7 && !o; k++) { const m = 390 + k % 7 * 15; F = new Date(Date.now() - 5 * 36e5 + Math.floor(k / 7) * 864e5).toISOString().slice(0, 10); o = plan.planear(A, B, F, m, { prefiere: 'rapido', servicio: 'tm', candidatas: 8 }).opciones.find(o => o.buses.map(b => plan.letrero(b.p, b.i)).join() === 'E42,B72' && P[o.buses[0].baja][0].startsWith('Paloquemao')); }
  assert(o, 'el viaje de la muestra ya no sale en el horario');
  const v = voz.pasos(o, A, B, F); if (process.argv.includes('-v')) { for (const x of v) console.log(`[${x.id}] ${x.texto}\n        ¿Dónde estoy? ${x.donde}  ¿Qué bus llega? ${x.viene}  Pedir ayuda: ${x.ayuda}`); console.log(o.buses.map((b, k) => voz.dice(o, B, F, k))); }
  const di = (id, k) => v.find(x => x.id === id && x.k === k).texto;
  assert.match(di('plan', -1), /^De Terreros a avenida Chile\. Un transbordo, en Paloquemao\. Llegas a las [789]:\d\d\.$/i);
  assert.equal(di('busca', 0), 'Tu bus es el E42. Para en el vagón 3. Desde la entrada, camina hacia el oriente: es el segundo que encuentras, el del fondo. La puerta queda a tu derecha.');
  assert.equal(di('alistate', 0), 'Esta es Comuneros. La próxima es Paloquemao: ahí te bajas.');
  assert.equal(di('baja', 0), 'Paloquemao. Aquí te bajas. Al bajar, gira a la derecha.');
  assert.equal(di('cambio', 1), 'Tu otro bus es el B72. Al bajar, gira a la derecha. El B72 para en el siguiente vagón, el 2, a unos 70 metros. La puerta queda a tu derecha.');
}

// 2. Paradas seguidas que se llaman igual, lo que se dice en la calle y cuándo se timbra.
{
  const F = '2026-12-23', casos = []; // un bus que se baja en la segunda de dos paradas con el mismo nombre
  for (let p = 0; p < plan.P.length && casos.length < 40; p += 7) {
    const [r, ps] = plan.P[p], j = ps.findIndex((s, k) => k > 6 && P[s][4] < 0 && P[ps[k - 1]][4] < 0 && P[s][0] === P[ps[k - 1]][0] && P[ps[k - 2]][0] !== P[s][0] && (!ps[k + 1] || P[ps[k + 1]][0] !== P[s][0])), h = j > 0 && plan.tiempos(p, F, 2880);
    if (h) casos.push({ p, i: j - 5, j, sube: ps[j - 5], baja: ps[j], sale: 2880, llega: 2880 + h[j] - h[j - 5] });
  }
  assert(casos.length > 10); const lugar = i => ({ nombre: P[i][0], lat: P[i][1], lon: P[i][2], parada: i });
  for (const b of casos) {
    const o = { buses: [b], aPie: [0, 0], llega: b.llega }, v = voz.pasos(o, lugar(b.sube), lugar(b.baja), F), di = id => v.find(s => s.id === id).texto, d = voz.dice(o, lugar(b.baja), F, 0); assert.deepEqual(voz.repetidas(b), { cual: 2, son: 2 });
    assert.match(di('abordo'), /Hay 2 paradas seguidas con ese nombre: la tuya es la segunda\.$/); assert.match(di('alistate'), /^Esta también se llama .+, pero todavía no te bajas\. Es en la próxima\./); assert.match(d.alistate, /la tuya es la segunda\.$/);
    assert.doesNotMatch(d.alistate, /Timbra/); if (b.j < plan.P[b.p][1].length - 1) { assert.match(d.bajate, /Timbra para que pare\. Aquí te bajas\./); assert.match(di('alistate'), /Timbra para que pare\.$/); }
  }
  const aca = { lat: 4.6767, lon: -74.0483, error: 12 }; assert.equal(voz.enLaCalle(aca), 'Estás cerca de la Carrera 11A con Calle 93A, en Chapinero.'); assert.equal(voz.enLaCalle({ ...aca, error: 90 }), '');
  assert.match(voz.enLaCalle(aca, estacion(est('Virrey'))), /en Chapinero\. Virrey queda a unos \d+ metros, hacia el (sur)?occidente\.$/);
  if (process.argv.includes('-v')) { const b = casos[3], q = P[b.sube], o = { buses: [b], aPie: [12, 0], llega: b.llega }; for (const s of voz.pasos(o, { nombre: 'Mi ubicación', lat: q[1] + .002, lon: q[2] }, lugar(b.baja), F)) console.log(`[${s.id}] ${s.texto} | ${s.donde}`); console.log(voz.enLaCalle({ lat: q[1] + .002, lon: q[2], error: 12 }, b.sube), '\n', voz.dice(o, lugar(b.baja), F, 0)); }
}

// 3. Cientos de viajes al azar por toda la ciudad, a distintas horas y días: ninguna frase queda rota, larga o peligrosa.
let x = +(process.env.SEMILLA || 11); const azar = () => (x = x * 16807 % 2147483647) / 2147483647, uno = v => v[Math.floor(azar() * v.length)], CUANTOS = +(process.env.CUANTOS || 60);
const usables = P.map((p, i) => i).filter(i => plan.conServicio(i)), enEst = base.estaciones.map((e, i) => i).filter(i => plan.estacion(i).length), sueltas = usables.filter(i => P[i][4] < 0);
const parada = i => ({ nombre: P[i][0].replace(/\.$/, ''), lat: P[i][1], lon: P[i][2], parada: i }), cerca = i => ({ nombre: 'Mi ubicación', lat: P[i][1] + (azar() - .5) * .006, lon: P[i][2] + (azar() - .5) * .006 });
const MAL = [[/undefined|null|NaN|\[object/, 'dato vacío'], [/ {2}|\.\.|,,| [.,]|,\.|\.,|: ?\.|^ | $/, 'puntuación'], [/(?<!\p{L})(s[uú]be(te)?|s[uú]base|avanza|cruza|corre|camina r[aá]pido)(?!\p{L})/iu, 'orden peligrosa'], [/(?<![\p{L}\d.])(Br|Urb|Pq|Cl|CL|Cra|Kr|KR|Tv|TV|Dg|Av|AV|Hsp|Col|IED)(?![\p{L}\d])/u, 'abreviatura'], [/ a el | de el (?!Portal|\d|[A-Z]\d)/, 'contracción'], [/\p{Ll}\. \p{Ll}/u, 'minúscula tras punto']];
const mirar = (t, de, largo) => { for (const [r, que] of MAL) assert(!r.test(t), `${que} en ${de}: ${t}`); assert(t.length > 0 && t.length <= largo, `${t.length} letras en ${de}: ${t}`); assert(/[.?]$/.test(t), `sin punto final en ${de}: ${t}`); };
for (const p of P) if (p[4] < 0) mirar(`Estás en el paradero ${hablado(p[0])}.`, p[0], 160); // todos los paraderos
const palabras = {}, muestra = [], tipos = {}, t0 = Date.now(); let viajes = 0, frases = 0, planes = 0, tarda = 0, lento = 0, sinPlan = 0, sirve = 0, puntos = 0, comparten = 0, igual = 0, cambiados = 0;
while (viajes < CUANTOS) {
  const clase = viajes % 4, A = clase === 0 ? estacion(uno(enEst)) : clase === 1 ? parada(uno(sueltas)) : cerca(uno(usables)), B = clase === 0 ? estacion(uno(enEst)) : clase === 1 ? parada(uno(sueltas)) : uno([() => estacion(uno(enEst)), () => parada(uno(sueltas))])();
  const F = uno(['2026-12-23', '2026-12-23', '2026-12-26', '2026-12-27']), r = plan.planear(A, B, F, 330 + Math.floor(azar() * 960), { servicio: ['tm', 'todos', 'todos', 'sitp'][clase], candidatas: 6 }), o = uno(r.opciones); if (!o || !o.buses.length) continue; viajes++;
  const v = voz.pasos(o, A, B, F), d = o.buses.map((b, k) => voz.dice(o, B, F, k));
  for (const s of v) { if (s.id === 'espera') s.texto = [s.texto, s.viene].filter(Boolean).join(' '); mirar(s.texto, s.id, 500); mirar(s.ayuda, 'ayuda de ' + s.id, 160); mirar(s.donde, 'dónde de ' + s.id, 300); mirar(s.viene, 'viene de ' + s.id, 160); assert(/^¿.*\?$/.test(s.ayuda)); (palabras[s.id] = palabras[s.id] || []).push(s.texto.split(/\s+/).length); frases++; }
  for (const f of d) for (const k of ['alistate', 'bajate', 'pasaste']) { mirar(f[k].replace('{paradas}', 'Faltan 3 paradas'), k, 300); frases++; }
  o.buses.forEach((b, k) => {
    if (k) { const c = voz.cambio(o.buses[k - 1], b, o.aPie[k]); tipos[c.tipo] = (tipos[c.tipo] || 0) + 1; }
    const c = voz.ahiMismo(b, F); puntos++; if (c.sirven.length + c.otros.length) comparten++; if (c.sirven.length) sirve++;
    // Bus equivocado: otro de los que paran ahí mismo.
    const otro = plan.servicios([b.sube], F, b.sale - 30).filter(f => f.letrero !== plan.letrero(b.p, b.i) && f.siguientes.length && f.siguientes[0] - b.sale < 90); if (!otro.length) return;
    const f = uno(otro), [p, i] = f.en.find(([p, i]) => plan.tiempos(p, F, b.sale) && i < plan.P[p][1].length - 1) || f.en[0], t1 = Date.now(), e = voz.equivocado({ p, i, t: f.siguientes[0] }, b, B, F), ms = Date.now() - t1; tarda += ms; lento = Math.max(lento, ms); planes++;
    if (!e) { sinPlan++; return; } mirar(e.texto, 'equivocado', 420); mirar(voz.yaVa(b), 'ya va', 160);
    const va = { p, i, t: f.siguientes[0] }, x = voz.seguir(va, e, F); for (const s of voz.pasos(x, A, B, F)) if (s.k === 0 && s.id === 'baja') assert.equal(x.buses[0].baja, e.baja); x.buses.forEach((q, n) => { assert.equal(plan.P[q.p][1][q.i], q.sube); assert.equal(plan.P[q.p][1][q.j], q.baja); assert(q.j > q.i && (!n || q.sale >= x.buses[n - 1].llega - 1), 'el plan nuevo no encadena'); });
    if (c.sirven.length) { const y = voz.tomar(o, k, uno(c.sirven), F, b.sale); assert(y && plan.P[y.buses[k].p][1][y.buses[k].j] === b.baja, 'no se puede cambiar por el que también sirve'); cambiados++; } assert(e.j > i && e.llega >= f.siguientes[0], 'plan imposible'); if (e.sirve) igual++; frases++;
    if (muestra.length < 40 && azar() < .3) muestra.push(e.texto);
  });
  if (muestra.length < 60 && azar() < .12) muestra.push(...v.map(s => `   [${s.id}] ${s.texto}  | ${s.donde} | ${s.viene} | ${s.ayuda}`), ...d.map(f => `   [apagada] ${f.alistate} | ${f.bajate} | ${f.pasaste}`));
}
if (process.argv.includes('-m')) console.log(muestra.join('\n'));
const mitad = l => l.sort((a, b) => a - b)[l.length >> 1], alto = l => l[Math.floor(l.length * .95)];
console.log(`${viajes} viajes y ${frases} frases sin errores en ${Math.round((Date.now() - t0) / 1000)} s`);
console.log('palabras por paso, mitad de las veces y 95 %:', Object.entries(palabras).map(([k, l]) => `${k} ${mitad(l)}/${alto(l)}`).join('  '));
console.log('transbordos:', JSON.stringify(tipos), `| en ${Math.round(100 * comparten / puntos)} % de los puntos para otra ruta y en ${Math.round(100 * sirve / puntos)} % hay otra que también sirve`);
console.log(`bus equivocado: ${planes} casos, ${sinPlan} sin plan, ${igual} en los que también servía, ${cambiados} viajes cambiados al otro que sirve, ${Math.round(tarda / planes)} ms de promedio y ${lento} ms el más lento`);
