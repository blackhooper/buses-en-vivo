// Esperando un bus del viaje en curso: cuánto le falta, otro que llega antes y cambiar a ese, desde el inicio y desde el viaje. También el botón del tiquete y cuándo aparece Viaje por voz. Uso: node en-el-transbordo.js carpetaWeb carpetaFotos
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), { servir } = require('./servidor.js'), [, , dir = 'web', fotos = '/tmp/accesible'] = process.argv; fs.mkdirSync(fotos, { recursive: true });
const w = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const S = servir(dir, 0); await new Promise(r => S.srv.listening ? r() : S.srv.once('listening', r)); const url = `http://localhost:${S.srv.address().port}/`, b = await chromium.launch(), errores = [], h = S.t0 - Date.now();
  const c = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 }), N = { viaje: null, tiquete: '', lector: false, seguir: null };
  await c.addInitScript(h => { const D = Date.now.bind(Date), O = Date; window.Date = class extends O { constructor(...a) { a.length ? super(...a) : super(D() + h); } static now() { return D() + h; } }; }, h);
  const toma = t => `Toma ${t.bus} en ${t.sube}${t.donde ? `, ${t.donde}` : ''}`;
  await c.route('**/app/**', r => {
    const u = new URL(r.request().url()), q = u.pathname.slice(5);
    if (q === 'lista') return r.fulfill({ json: { nativo: 9 } });
    if (q === 'estado') return r.fulfill({ json: { nativo: 9, nfc: 'si', puedeAvisar: true, voz: 'apagada', lector: N.lector, viaje: N.viaje, tiquete: N.tiquete } });
    if (q === 'viaje/seguir') { const d = N.seguir = JSON.parse(u.searchParams.get('d')); N.viaje = { clave: d.clave, titulo: toma(d.tramos[0]), texto: `Te aviso antes de ${d.tramos[0].baja}`, aviso: '', midiendo: !!d.medir }; if (d.medir) N.tiquete = 'midiendo'; setTimeout(() => p.evaluate(() => alNativo({ tipo: 'viaje', falla: null })).catch(() => {}), 50); }
    return r.fulfill({ json: { bien: true } });
  });
  const p = await c.newPage(); p.on('pageerror', e => errores.push(e.stack)); await p.goto(url); await p.waitForFunction(() => document.querySelector('.version')?.textContent); await w(1500);
  const texto = s => p.$eval(s, e => e.innerText.replace(/\s+/g, ' ')), ve = async s => { await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await w(600); };
  await p.evaluate(() => cambiarModo('mapa')); await p.waitForFunction(() => alDia()); // ya hay buses en vivo
  // Un viaje con un transbordo donde, a esta hora, otro bus que sirve llega antes
  const caso = await p.evaluate(async () => {
    const plan = crearPlaneador(base, await (await fetch('viajes.json')).json()), { fecha, t } = Mapa.ahoraT(), v = ['Portal Norte', 'Portal Suba', 'Portal 80', 'Portal Américas', 'Portal Sur', 'Portal Tunal', 'Portal Usme', 'Terreros', 'Calle 100', 'Calle 45', 'Avenida Chile', 'Comuneros', 'Calle 72'].map(n => base.estaciones.findIndex(e => e[0].includes(n))).filter(i => i >= 0);
    const l = i => ({ nombre: base.estaciones[i][0], lat: base.estaciones[i][1], lon: base.estaciones[i][2], estacion: i });
    for (const a of v) for (const z of v) if (a !== z) for (const o of plan.planear(l(a), l(z), fecha, t / 6, { ligera: true }).opciones) if (o.buses.length > 1) { const r = Mapa.esperando(o, 1); if (r.otros.length) return { a: l(a), z: l(z), o }; }
  });
  assert(caso, 'a esta hora no hay un caso para probar'); console.log(caso.a.nombre, 'a', caso.z.nombre);

  // 1. Las opciones dicen de una vez en cuánto llega el primer bus
  await p.evaluate(({ a, z }) => { cambiarModo('viaje'); Viaje.poner('desde', a); Viaje.poner('hasta', z); }, caso); await p.waitForSelector('.opcion'); await w(700);
  for (const t of await p.$$eval('.opcion', l => l.map(e => e.children[1].className + ' ' + e.children[1].textContent))) assert.match(t, /^llega-bus vivo \S+?(llega en \d+ a \d+ min|está llegando) · en vivo$|^llega-bus \S+?(en \d+ min|pasa a las .*) · programado$/);
  for (const t of await p.$$eval('.opcion', l => l.map(e => e.getAttribute('aria-label')))) assert.match(t, /en vivo|programado/);
  await p.screenshot({ path: `${fotos}/transbordo-1.png` });
  // 2. El tiquete es un botón pequeño al lado del aviso, y Viaje por voz no aparece
  await p.click('.opcion[aria-expanded=false]'); await w(600); assert(!/Viaje por voz/.test(await texto('#viaje'))); const caja = await (await p.$('.pastilla span')).boundingBox(); assert(caja.width < 130 && caja.height < 40, JSON.stringify(caja)); await p.screenshot({ path: `${fotos}/transbordo-2.png` });
  assert(await p.$eval('#viaje', e => !e.querySelector('.llega-bus') || !!e.querySelector('.llega-bus.vivo')));
  await p.evaluate(() => { Viaje.lectura(); }); await w(100);
  // 3. Prendido el lector de pantalla, aparece solo; apagado, se va. También con el ajuste
  N.lector = true; await ve(); assert(/Viaje por voz/.test(await texto('#viaje'))); N.lector = false; await ve(); assert(!/Viaje por voz/.test(await texto('#viaje')));
  await p.evaluate(() => { cambiarModo('inicio'); document.getElementById('verAjustes').click(); }); await w(500); await p.click('#ajustes [aria-label="Guía por voz en los viajes"] button:has-text("Cuando la pida")'); await w(200); await p.locator('#ajustes [aria-label="Guía por voz en los viajes"]').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${fotos}/transbordo-3.png` });
  await p.evaluate(() => { cambiarModo('viaje'); Viaje.repintar(); }); await w(400); if (await p.$('.linea-viaje')) assert(/Viaje por voz/.test(await texto('#viaje'))); await p.evaluate(() => localStorage.removeItem('porVoz'));

  // 4. Midiendo el viaje, ya bajó del primer bus y espera el segundo
  await p.evaluate(({ a, z, o }) => {
    window.cl = o.buses.map(b => `${b.p}`).join(); const clave = 'x'; const g = { o: { ...o, clave }, desde: a, hasta: z, fecha: Mapa.ahoraT().fecha }; localStorage.setItem('viajeEnCurso', JSON.stringify({ ...g, clave: clave + '|' + z.nombre.split(' - ')[0], datos: base.fecha, hora: Date.now() }));
    localStorage.setItem('tiquete', JSON.stringify({ clave: clave + '|' + z.nombre.split(' - ')[0], va: true, dia: '', destino: [z.lat, z.lon], espera: 300, tramos: [] }));
  }, caso);
  const espera = await p.evaluate(o => { const b = o.buses[1], s = Viaje.sitio(b.sube); return { bus: Viaje.letreroDe(b), sube: s.lugar, donde: s.donde || '', baja: Viaje.sitio(b.baja).lugar }; }, caso.o);
  N.viaje = { clave: 'x|' + caso.z.nombre.split(' - ')[0], titulo: toma(espera), texto: `Te aviso antes de ${espera.baja}`, aviso: '', midiendo: true }; N.tiquete = 'midiendo';
  await p.goto(url); await p.waitForFunction(() => document.querySelector('.version')?.textContent); await p.waitForSelector('#viajeEnMarcha .espera .otro-bus', { timeout: 20000 }); await w(300);
  const t = await texto('#viajeEnMarcha'); console.log(t); assert.match(t, new RegExp(`${espera.bus} (llega en|está llegando|en \\d|pasa a)`)); assert.match(t, /(Llega antes, en \d+ a \d+ min|Está llegando).* También te sirve\. Llegas a las/); await p.screenshot({ path: `${fotos}/transbordo-4.png` });
  await p.click('#viajeEnMarcha .abre'); await w(1200); assert(await p.$('#viaje .espera .otro-bus')); assert.equal(await p.$$eval('.linea-viaje .llega-bus', l => l.length), 0, 'no se repite más abajo'); await p.screenshot({ path: `${fotos}/transbordo-5.png` });
  // El celular lo refresca cada 4 segundos sin moverle el foco a quien lo está leyendo
  await p.focus('#viaje .otro-bus button'); const id = await p.evaluate(() => { document.activeElement.id = 'elmismo'; return document.activeElement.getAttribute('aria-label'); }); await w(9000); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), id);
  // 5. Tomar el otro: el celular recibe solo lo que falta, con la misma clave, y el tiquete conserva lo ya medido
  const nuevo = id.replace('Tomar el ', ''); await p.click('#viaje .otro-bus button'); await w(900); assert.equal(N.seguir.clave, 'x|' + caso.z.nombre.split(' - ')[0]); assert.equal(N.seguir.tramos[0].bus, nuevo); assert(N.seguir.medir && N.seguir.medir.sigue); assert.equal(N.seguir.antes, undefined);
  const T = await p.evaluate(() => JSON.parse(localStorage.tiquete)); assert.equal(T.tramos.length, 1 + N.seguir.tramos.length); assert.equal(T.tramos[1].bus, nuevo); const P = await p.$$eval('.linea-viaje .placa', l => l.map(e => e.textContent)); assert(P[1].endsWith(nuevo), P[1]); assert.match(await texto('#viaje .acompanar'), new RegExp(`Toma (\\S+ ?)?${nuevo} `)); await p.screenshot({ path: `${fotos}/transbordo-6.png` });
  await p.evaluate(() => cambiarModo('inicio')); await w(500); assert.match(await texto('#viajeEnMarcha'), new RegExp(`${nuevo} (llega en|está llegando)`)); await p.click('#viajeEnMarcha .abre'); await w(900); assert((await p.$$eval('.linea-viaje .placa', l => l.map(e => e.textContent)))[1].endsWith(nuevo));
  // 6. A bordo no se dice nada de esto
  N.viaje = { ...N.viaje, titulo: `Te bajas en ${N.seguir.tramos[0].baja}` }; await w(5000); assert.equal(await p.$('#viaje .espera'), null);
  assert.deepStrictEqual(errores, []); console.log('Todo bien'); await b.close(); S.srv.close();
})().catch(e => { console.error(e.message, e.stack.split('\n').slice(1, 4).join('\n')); process.exit(1); });
