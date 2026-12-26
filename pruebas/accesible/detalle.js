// Pasos de un viaje: el transbordo se dice solo en la franja, hay un solo cierre, el encabezado va de lado a lado y de lejos los buses no tapan la ruta. Uso: node detalle.js carpetaWeb carpetaFotos
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), { servir } = require('./servidor.js'), [, , dir = 'web', fotos = '/tmp/accesible'] = process.argv; fs.mkdirSync(fotos, { recursive: true });
const w = ms => new Promise(r => setTimeout(r, ms)), punto = (nombre, lat, lon) => ({ nombre, lat, lon, tipo: 'Punto en el mapa' });
const VIAJES = [['Terreros', 'Portal Norte', 'todos'], ['Portal Tunal', punto('Mi casa', 4.7527, -74.1010), 'todos'], [punto('Oficina', 4.6938, -74.0585), punto('Donde mi tía', 4.5702, -74.1330), 'sitp'], ['Portal Américas', punto('Calle 163', 4.7441, -74.0270), 'todos']];
(async () => {
  const S = servir(dir, 0); await new Promise(r => S.srv.listening ? r() : S.srv.once('listening', r)); const b = await chromium.launch(), errores = [], h = S.t0 - Date.now();
  const p = await (await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => errores.push(e.message));
  await p.addInitScript(h => { const D = Date.now.bind(Date), O = Date; window.Date = class extends O { constructor(...a) { a.length ? super(...a) : super(D() + h); } static now() { return D() + h; } }; }, h);
  await p.goto(`http://localhost:${S.srv.address().port}/`); await p.waitForFunction(() => document.querySelector('.version')?.textContent); await w(1500);
  const buses = () => p.$$eval('#mapa .bus', l => l.length); let franjas = 0, directos = 0, caminando = 0;
  for (const [a, z, s] of VIAJES) {
    await p.evaluate(([a, z, s]) => { localStorage.servicio = JSON.stringify(s); cambiarModo('viaje'); const l = n => { if (n.lat) return n; const i = base.estaciones.findIndex(e => e[0].includes(n)); return { nombre: n, lat: base.estaciones[i][1], lon: base.estaciones[i][2], estacion: i }; }; Viaje.poner('desde', l(a)); Viaje.poner('hasta', l(z)); }, [a, z, s]);
    await p.waitForSelector('.opcion'); await w(500);
    const i = await p.$$eval('.opcion', l => { const n = l.map(e => e.querySelectorAll('.placas .placa').length); return n.indexOf(Math.max(...n)); }); await p.evaluate(i => document.querySelectorAll('.opcion')[i].click(), i); await p.click('.ver-pasos'); await p.waitForSelector('.linea-viaje'); await w(600);
    const t = (await p.$eval('.linea-viaje', e => e.innerText)).split('\n').map(x => x.trim()).filter(Boolean), cuantas = r => t.filter(x => r.test(x)).length, trans = await p.$$eval('.transbordo', l => l.map(e => e.innerText));
    franjas += trans.length; assert.strictEqual(cuantas(/^Súbete en/), 1, 'solo el primer bus dice dónde subirse'); assert(trans.every(x => /Espera|Pasa|Cambia|Ve a|Sal de/.test(x)), trans.join());
    // Lo que oye el lector de pantalla no pierde lo que dice la franja: vagón o paradero
    const oye = (await p.$$eval('.linea-viaje .transbordo .voz', l => l.map(e => e.textContent))).map(x => x.replace(/\u00a0/g, ' '));
    trans.forEach((x, k) => { for (const d of x.replace(/\u00a0/g, ' ').match(/(vagón|paradero) \w+/g) || []) assert(oye[k] && oye[k].includes(d), `«${d}» también se oye: ${oye[k]}`); });
    const meta = t.filter(x => /^(Bájate en|Llegas a) [^.]*$/.test(x)).pop(); assert(t.some(x => /^Pasaje/.test(x)), 'el pasaje sigue ahí');
    if (typeof z === 'string') { directos++; assert(/^Bájate en Portal Norte/.test(meta), meta); assert.strictEqual(cuantas(/^(Bájate en|Llegas a) Portal Norte$/), 1, t.join('|')); assert(!t.some(x => /^Llegas a/.test(x) && !/ a las /.test(x))); }
    else { caminando++; assert.strictEqual(meta, `Llegas a ${z.nombre}`); assert(cuantas(/^Camina \d+ min$/) >= 1); }
    await p.$eval('#viaje', v => { v.scrollTop = v.querySelector('.transbordo').offsetTop - 30; }); await w(150);
    const [c, v] = await p.evaluate(() => ['.cabviaje', '#viaje'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right, r.top]; })); assert(c[0] <= v[0] + 1 && c[1] >= v[1] - 1 && Math.abs(c[2] - v[2]) <= 5, `el encabezado ocupa todo el ancho: ${c} / ${v}`);
    await p.screenshot({ path: `${fotos}/viaje-${franjas}.png` }); assert(await p.$$eval('#mapa .modelo', l => l.every(e => e.getBoundingClientRect().width <= 54)), 'de lejos los modelos son pequeños: no tapan la ruta');
  }
  assert(franjas >= 5 && directos && caminando);
  const modelos = () => p.$$eval('#mapa .leaflet-marker-icon:not(.tapado) .modelo', l => l.map(e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  const M = await modelos(); assert(M.length > 1, 'de lejos se ven los modelos 3D, sin encender nada'); M.forEach((a, i) => M.slice(i + 1).forEach(b => assert(Math.hypot(a[0] - b[0], a[1] - b[1]) > 30, 'no se amontonan'))); assert.strictEqual(await p.$('#busesDeLejos'), null);
  await p.evaluate(() => mapa.setZoom(15, { animate: false })); await w(900); assert.strictEqual(await p.$$eval('#mapa .tapado', l => l.length), 0, 'de cerca salen todos'); assert((await modelos()).length > 0);
  await p.evaluate(() => cambiarModo('inicio')); assert.deepStrictEqual(errores, []); console.log('Todo bien'); await b.close(); S.srv.close();
})().catch(e => { console.error(e); process.exit(1); });
