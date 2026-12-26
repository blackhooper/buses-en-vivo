// Comparar opciones de viaje: tocar una solo la escoge, la muestra en el mapa y no saca de la lista; los dibujos cambian en qué viajar y el orden; la franja lleva el número de la ruta. Uso: node comparar.js carpetaWeb carpetaFotos
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), { servir } = require('./servidor.js'), [, , dir = 'web', fotos = '/tmp/accesible'] = process.argv; fs.mkdirSync(fotos, { recursive: true });
const w = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const S = servir(dir, 0); await new Promise(r => S.srv.listening ? r() : S.srv.once('listening', r)); const b = await chromium.launch(), errores = [], h = S.t0 - Date.now();
  for (const [ancho, letra] of [[411, 1], [360, 1.9]]) {
    const c = await b.newContext({ viewport: { width: ancho, height: 850 }, isMobile: true, hasTouch: true }), p = await c.newPage(); p.on('pageerror', e => errores.push(e.stack));
    await p.addInitScript(([h, l]) => { localStorage.tamano = l; const D = Date.now.bind(Date), O = Date; window.Date = class extends O { constructor(...a) { a.length ? super(...a) : super(D() + h); } static now() { return D() + h; } }; }, [h, letra]);
    await p.goto(`http://localhost:${S.srv.address().port}/`); await p.waitForFunction(() => document.querySelector('.version')?.textContent); await w(1200);
    const lineas = () => p.evaluate(() => [...document.querySelectorAll('.leaflet-overlay-pane path')].map(x => x.getAttribute('stroke')).join().length + '|' + document.querySelectorAll('.leaflet-overlay-pane path').length), cual = () => p.$$eval('.opcion', l => l.map(e => e.getAttribute('aria-pressed')).join()), modo = () => p.$$eval('.linea-viaje', l => l.length);
    for (const [desde, hasta] of [[[4.5905, -74.2150], [4.7625, -74.0455]], [[4.6275, -74.1650], [4.6900, -74.0350]]]) {
      await p.evaluate(([d, h]) => { cambiarModo('viaje'); const l = (n, x) => ({ nombre: n, lat: x[0], lon: x[1], tipo: 'Dirección' }); Viaje.poner('desde', l('Casa', d)); Viaje.poner('hasta', l('Trabajo', h)); }, [desde, hasta]);
      await p.waitForSelector('.opcion'); await w(1200); const n = await p.locator('.opcion').count(); assert(n > 2); assert.match(await cual(), /^true(,false)+$/, 'la primera ya se ve en el mapa');
      const cabe = await p.evaluate(d => { const m = document.getElementById('mapa').getBoundingClientRect(), v = document.getElementById('viaje').getBoundingClientRect(); return d.map(x => mapa.latLngToContainerPoint(x)).every(q => q.x >= 0 && q.x <= m.width && q.y >= 0 && q.y <= v.top + 1); }, [desde, hasta]); if (letra === 1) assert(cabe, 'el mapa se acomoda a la opción');
      for (const i of [2, 1, n - 1]) {
        const antes = await lineas(), y = await p.evaluate(i => { const e = document.querySelectorAll('.opcion')[i]; e.scrollIntoView({ block: 'center' }); const y = e.getBoundingClientRect().top; e.click(); return [y, document.querySelectorAll('.opcion')[i].getBoundingClientRect().top]; }, i);
        assert(Math.abs(y[0] - y[1]) < 2 || await p.evaluate(() => { const v = document.getElementById('viaje'); return v.scrollTop < 1 || v.scrollTop + v.clientHeight >= v.scrollHeight - 1; }), `la tarjeta no salta: ${y}`); await w(700);
        assert.equal(await modo(), 0, 'no abre otra pantalla'); assert.equal(await p.locator('.opcion').count(), n); assert.equal((await cual()).split(',').indexOf('true'), i); assert.equal(await p.locator('.ver-pasos').count(), 1); if (i === 2) assert.notEqual(await lineas(), antes, 'el mapa muestra la que se tocó');
      }
      await p.screenshot({ path: `${fotos}/comparar-${ancho}.png` });
      // La franja lleva el número de la ruta completo, y los minutos van debajo
      for (const t of await p.$$eval('.opcion .tramo', l => l.map(e => ({ c: e.querySelector('.placa b').textContent, m: e.querySelector('small').textContent, corta: [...e.querySelectorAll('.placa b,.placa i,small')].some(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline'), fuera: e.getBoundingClientRect().right > e.closest('.opcion').getBoundingClientRect().right - 8 })))) { assert.match(t.c, /^[A-Z]{0,3}\d/); assert.match(t.m, /^(\d+ h ?)?(\d+ min)?$/); assert(!t.corta && !t.fuera, JSON.stringify(t)); }
      assert(!/TransMilenio|SITP y|transbordos?\b|Directo/.test((await p.$$eval('.opcion', l => l.map(e => e.innerText).join(' ')))), 'no repite en texto lo que ya se ve');
      // Llega otra lectura: la escogida sigue escogida
      const mia = await p.$eval('.opcion[aria-pressed=true]', e => e.dataset.k); await p.evaluate(() => Viaje.lectura()); assert.equal(await p.$eval('.opcion[aria-pressed=true]', e => e.dataset.k), mia);
      await p.click('.ver-pasos'); await w(600); assert.equal(await modo(), 1); await p.evaluate(() => atras()); await w(500); assert.equal(await p.$eval('.opcion[aria-pressed=true]', e => e.dataset.k), mia, 'al volver sigue la misma');
    }
    // Los dibujos: tienen nombre, son parejos y cambian la búsqueda
    await p.click('.escogido'); await w(400); const g = await p.$$eval('.dibujos', l => l.map(d => [...d.children].map(x => { const r = x.getBoundingClientRect(); return [x.textContent, Math.round(r.width), Math.round(r.height), !!x.querySelector('svg')]; }))); assert.deepEqual(g.map(f => f.map(x => x[0])), [['Combinado', 'TransMilenio', 'SITP'], ['Más rápido', 'Menos transbordos', 'Menos caminata', 'Más fácil']]);
    for (const f of g) assert(f.every(x => x[3] && Math.abs(x[1] - f[0][1]) <= 1 && x[2] === f[0][2]), JSON.stringify(f)); await p.screenshot({ path: `${fotos}/dibujos-${ancho}.png` });
    await p.click('.dibujos [aria-pressed=true]'); await w(300); assert(!await p.$('.gustos.abierto')); await p.click('.escogido'); await w(400); await p.click('.dibujos button:has-text("TransMilenio")'); await w(1500); assert.equal(await p.$eval('.escogido', e => e.getAttribute('aria-label')), 'TransMilenio, más rápido. Cambiar'); assert(!await p.$('.gustos.abierto')); assert.equal(await p.$$eval('.opcion .placa.calle', l => l.length), 0);
    await p.click('.escogido'); await w(400); await p.click('.dibujos button:has-text("Menos transbordos")'); await w(1500); assert.equal(await p.evaluate(() => JSON.parse(localStorage.prefiere)), 'transbordos'); await c.close();
  }
  assert.deepStrictEqual(errores, []); console.log('Todo bien'); await b.close(); S.srv.close();
})().catch(e => { console.error(e.message, e.stack.split('\n').slice(1, 4).join('\n')); process.exit(1); });
