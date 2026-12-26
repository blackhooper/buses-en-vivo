// Mi ubicación en los mapas (con y sin permiso) y lo que se le pide al celular para avisar del transbordo. Uso: node mi-lugar.js carpetaWeb carpetaFotos [viaje.json]
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), { servir } = require('./servidor.js'), [, , dir = 'web', fotos = '/tmp/accesible', sale] = process.argv; fs.mkdirSync(fotos, { recursive: true });
const w = ms => new Promise(r => setTimeout(r, ms)), YO = { latitude: 4.6097, longitude: -74.0817, accuracy: 18 };
(async () => {
  const S = servir(dir, 0); await new Promise(r => S.srv.listening ? r() : S.srv.once('listening', r)); const b = await chromium.launch(), errores = [], h = S.t0 - Date.now();
  async function abrir(permiso, sitio = YO, nativo = 8) {
    const c = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, geolocation: sitio, permissions: permiso ? ['geolocation'] : [] }), p = await c.newPage(), N = { viaje: null, pedidos: [] }; p.on('pageerror', e => errores.push(e.message));
    await p.addInitScript(h => { const D = Date.now.bind(Date), O = Date; window.Date = class extends O { constructor(...a) { a.length ? super(...a) : super(D() + h); } static now() { return D() + h; } }; const g = navigator.geolocation; window.__pide = 0; for (const k of ['watchPosition', 'getCurrentPosition']) { const f = g[k].bind(g); g[k] = (...a) => { __pide++; return f(...a); }; } }, h);
    await p.route('**/app/**', r => {
      const u = new URL(r.request().url()), q = u.pathname.slice(5); N.pedidos.push(q + (u.searchParams.get('q') || ''));
      if (q === 'lista') return r.fulfill({ json: { nativo } });
      if (q === 'estado') return r.fulfill({ json: { nativo, nfc: 'si', puedeAvisar: true, viaje: N.viaje, tiquete: '' } });
      if (q === 'viaje/seguir') N.seguir = JSON.parse(u.searchParams.get('d'));
      return r.fulfill({ json: { bien: true } });
    });
    await p.goto(`http://localhost:${S.srv.address().port}/`); await p.waitForFunction(() => document.querySelector('.version')?.textContent); await w(1300); return { c, p, N };
  }
  const viaje = async (p, a, z) => {
    await p.evaluate(([a, z]) => { cambiarModo('viaje'); const l = n => { const i = base.estaciones.findIndex(e => e[0].includes(n)); return { nombre: n, lat: base.estaciones[i][1], lon: base.estaciones[i][2], estacion: i }; }; Viaje.poner('desde', l(a)); Viaje.poner('hasta', l(z)); }, [a, z]);
    await p.waitForSelector('.opcion'); await w(400); const i = await p.$$eval('.opcion', l => { const n = l.map(e => e.querySelectorAll('.placas .placa').length); return n.indexOf(Math.max(...n)); }); await p.evaluate(i => document.querySelectorAll('.opcion')[i].click(), i); await p.click('.ver-pasos'); await w(700);
  };
  const centro = p => p.evaluate(() => { const c = mapa.getCenter(); return [c.lat, c.lng, mapa.getZoom()]; }), ve = (p, s) => p.$eval(s, e => getComputedStyle(e).display !== 'none'), puntos = p => p.$$eval('.mi-punto', l => l.length);
  /** El punto se ve en la pantalla y ningún panel lo tapa. */
  const alaVista = p => p.evaluate(() => { const r = document.querySelector('.mi-punto').getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return x > 0 && x < innerWidth && y > document.querySelector('header').getBoundingClientRect().bottom && y < innerHeight - parseFloat(document.body.style.getPropertyValue('--hoja') || 0); });
  const choca = p => p.evaluate(() => { const a = document.getElementById('miLugar').getBoundingClientRect(); return [...document.querySelectorAll('#estado,#viaje,#ficha,#planear,.leaflet-control-attribution')].filter(e => { const b = e.getBoundingClientRect(); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map(e => e.id || e.className); });
  const tapaRuta = p => p.evaluate(() => { const a = document.getElementById('miLugar').getBoundingClientRect(); return [...document.querySelectorAll('.leaflet-overlay-pane path')].some(e => { const n = e.getTotalLength(), m = e.getScreenCTM(); for (let i = 0; i <= n; i += 4) { const q = e.getPointAtLength(i).matrixTransform(m); if (q.x > a.left && q.x < a.right && q.y > a.top && q.y < a.bottom) return true; } return false; }); });

  { // Con permiso
    const { p, N, c } = await abrir(true); assert(!await ve(p, '#miLugar'), 'en el inicio no hay mapa'); await viaje(p, 'Terreros', 'Portal Norte');
    assert(await ve(p, '#miLugar')); assert.deepEqual(await choca(p), []); assert(!await tapaRuta(p), 'el botón no tapa la ruta'); assert.equal(await puntos(p), 0, 'nadie ha pedido la ubicación'); const antes = await centro(p); await p.screenshot({ path: `${fotos}/lugar-1.png` });
    await p.click('#miLugar'); await w(1500); assert(await alaVista(p)); assert((await centro(p))[2] >= 16); await p.screenshot({ path: `${fotos}/lugar-2.png` });
    await p.evaluate(() => cambiarModo('inicio')); await viaje(p, 'Terreros', 'Portal Norte'); await w(500); const d = await centro(p); assert(Math.abs(d[0] - antes[0]) < .01 && d[2] === antes[2], 'al abrir el viaje se ve la ruta, no la persona'); assert.equal(await puntos(p), 1, 'el punto ya sale solo'); await p.screenshot({ path: `${fotos}/lugar-3.png` });
    await c.setGeolocation({ ...YO, latitude: 4.65 }); await w(900); assert.deepEqual(await centro(p), d, 'el punto se mueve con la persona; el mapa no');
    await p.evaluate(() => abrirRuta(base.rutas.find(r => r[6].includes('B46')))); await w(900); assert(await ve(p, '#miLugar')); assert.equal(await puntos(p), 1); assert.deepEqual(await choca(p), []); await p.screenshot({ path: `${fotos}/lugar-4.png` });
    await p.evaluate(() => cambiarModo('mapa')); await w(700); assert.equal(await puntos(p), 1); assert.deepEqual(await choca(p), []); await p.screenshot({ path: `${fotos}/lugar-5.png` });
    await p.evaluate(() => Mapa.abrir({ estacion: 5 })); await w(900); assert.deepEqual(await choca(p), []); await p.screenshot({ path: `${fotos}/lugar-6.png` }); await p.click('#miLugar'); await w(1200); assert(await alaVista(p));
    // Avisar del transbordo
    await p.evaluate(() => cambiarModo('inicio')); await viaje(p, 'Terreros', 'Portal Norte'); const t = await p.$eval('.acompanar .principal', e => e.textContent); assert(/^Avísame en (el transbordo|los transbordos) y al llegar$/.test(t), t);
    await p.click('.acompanar .principal'); await w(500); const v = N.seguir, T = v.tramos; assert(T.length > 1); T.forEach((x, k) => T[k + 1] ? assert(x.baja.endsWith(`, transbordo al ${T[k + 1].bus}`), x.baja) : assert(!/transbordo/.test(x.baja)));
    if (sale) fs.writeFileSync(sale, JSON.stringify(v)); await c.close();
  }
  { // Sin permiso: no se pide hasta tocar el botón, se dice, y el mapa sigue sirviendo
    const { p, N, c } = await abrir(false); await viaje(p, 'Terreros', 'Portal Norte'); assert.equal(await p.evaluate(() => __pide), 0); const antes = await centro(p); await p.click('#miLugar'); await w(700);
    assert(/No diste permiso/.test(await p.$eval('#avisoLugar', e => e.innerText))); await p.screenshot({ path: `${fotos}/lugar-7.png` }); assert.deepEqual(await centro(p), antes); await p.click('#avisoLugar button'); await w(200); assert(N.pedidos.includes('abrirajustes')); assert(!await ve(p, '#avisoLugar'));
    await p.evaluate(() => mapa.setZoom(14, { animate: false })); await w(400); assert(await p.$$eval('#mapa :is(.bus,.modelo)', l => l.length > 0)); await c.close();
  }
  { // Fuera de Bogotá no se va para allá; con un instalador muy viejo no sale el botón
    const { p, c } = await abrir(true, { latitude: 6.24, longitude: -75.57, accuracy: 20 }); await p.evaluate(() => cambiarModo('mapa')); await p.click('#miLugar'); await w(700); assert(/no estás en Bogotá/.test(await p.$eval('#avisoLugar', e => e.innerText))); await c.close();
    const v = await abrir(true, YO, 2); await v.p.evaluate(() => cambiarModo('mapa')); assert(!await ve(v.p, '#miLugar')); await v.c.close();
  }
  assert.deepStrictEqual(errores, []); console.log('Todo bien'); await b.close(); S.srv.close();
})().catch(e => { console.error(e); process.exit(1); });
