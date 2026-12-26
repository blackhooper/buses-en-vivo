// Volver al viaje que el celular está acompañando: desde el inicio y desde la notificación, con la app abierta, cerrada o actualizada en pleno viaje. Uso: node viaje-en-curso.js carpetaWeb carpetaFotos
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), { servir } = require('./servidor.js'), [, , dir = 'web', fotos = '/tmp/accesible'] = process.argv; fs.mkdirSync(fotos, { recursive: true });
const w = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const S = servir(dir, 0); await new Promise(r => S.srv.listening ? r() : S.srv.once('listening', r)); const url = `http://localhost:${S.srv.address().port}/`, b = await chromium.launch(), errores = [], h = S.t0 - Date.now();
  const c = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, geolocation: { latitude: 4.6097, longitude: -74.0817, accuracy: 15 }, permissions: ['geolocation'] }), N = { viaje: null, tiquete: '', pedidos: [] };
  await c.addInitScript(h => { const D = Date.now.bind(Date), O = Date; window.Date = class extends O { constructor(...a) { a.length ? super(...a) : super(D() + h + (+localStorage.pasa || 0)); } static now() { return D() + h + (+localStorage.pasa || 0); } }; }, h);
  await c.route('**/app/**', r => {
    const u = new URL(r.request().url()), q = u.pathname.slice(5); N.pedidos.push(q);
    if (q === 'lista') return r.fulfill({ json: { nativo: 9 } });
    if (q === 'estado') return r.fulfill({ json: { nativo: 9, nfc: 'si', puedeAvisar: true, viaje: N.viaje, tiquete: N.tiquete } });
    if (q === 'viaje/seguir') { const d = JSON.parse(u.searchParams.get('d')); N.ultimo = d; N.largo = u.href.length; N.viaje = { clave: d.clave, titulo: `Te bajas en ${d.tramos[0].baja}`, texto: 'Faltan 3 paradas, unos 9 min', aviso: '', midiendo: !!d.medir }; if (d.medir) N.tiquete = 'midiendo'; setTimeout(() => N.p.evaluate(() => window.alNativo && alNativo({ tipo: 'viaje', falla: null })).catch(() => {}), 50); }
    return r.fulfill({ json: { bien: true } });
  });
  const abrir = async (que = '') => { const p = N.p = await c.newPage(); p.on('pageerror', e => errores.push(e.stack)); await p.goto(url + que); await p.waitForFunction(() => document.querySelector('.version')?.textContent); await w(1300); return p; };
  /** Lo que se ve del viaje: rutas, horas y paradas. */
  const pasos = p => p.$eval('.linea-viaje', e => [...e.querySelectorAll('.renglon')].map(x => x.innerText.replace(/\s+/g, ' ')).join('|')), modo = p => p.evaluate(() => document.body.dataset.modo);
  const seVe = async p => { assert.equal(await modo(p), 'viaje'); assert.equal(await p.$eval('#viaje', e => e.hidden), false); assert.equal(await p.$$eval('.mi-punto', l => l.length), 1, 'se ve la persona'); assert(await p.evaluate(() => document.querySelectorAll('.leaflet-overlay-pane path').length > 3), 'se ve la ruta'); };

  let p = await abrir();
  await p.evaluate(() => { cambiarModo('viaje'); const l = n => { const i = base.estaciones.findIndex(e => e[0].includes(n)); return { nombre: n, lat: base.estaciones[i][1], lon: base.estaciones[i][2], estacion: i }; }; Viaje.poner('desde', l('Terreros')); Viaje.poner('hasta', l('Portal Norte')); });
  await p.waitForSelector('.opcion'); await w(400); await p.click('.opcion[aria-expanded=false]'); await w(500); const antes = await pasos(p);
  await p.click('#viaje .pastilla'); await w(200); await p.click('#tiquete button:has-text("Medir este viaje")'); await w(900); assert(N.viaje && N.viaje.midiendo);
  // Lo que muestra la notificación: curiosidades sin repetir y por dónde viene cada bus
  { const d = N.ultimo; assert(d.datos.length === 14 && new Set(d.datos).size === 14 && d.datos.every(t => /\.$/.test(t)), JSON.stringify(d.datos)); for (const t of d.tramos) { assert(t.vivo.ids.length && t.vivo.ids.every(i => typeof i === 'string'), JSON.stringify(t.vivo.ids)); assert(t.vivo.v.length > 3 && t.vivo.v.every(m => m.length >= 3 && m.every(Number.isFinite)), JSON.stringify(t.vivo.v[0])); } console.log('mide', N.largo, 'letras;', d.tramos.map(t => `${t.bus}: ${t.vivo.ids} · ${t.vivo.v.length} puntos · ${JSON.stringify(t.vivo.v[0])}`).join(' | ')); }
  // 1. Desde el inicio, con la app abierta y pasados 25 minutos
  await p.evaluate(() => { localStorage.pasa = 25 * 60000; cambiarModo('inicio'); }); await w(600); await p.screenshot({ path: `${fotos}/curso-1.png` });
  await p.click('#viajeEnMarcha .abre'); await w(1200); await seVe(p); assert.equal(await pasos(p), antes, 'los mismos buses y horas'); await p.screenshot({ path: `${fotos}/curso-2.png` });
  // 2. La app se cerró, o se actualizó, y se vuelve a abrir más tarde de lo previsto: nada se corta ni se borra
  await p.evaluate(() => { localStorage.pasa = 130 * 60000; }); const guardado = await p.evaluate(() => localStorage.tiquete); await p.close(); N.pedidos = [];
  p = await abrir(); assert.equal(await p.evaluate(() => localStorage.tiquete), guardado); assert(!N.pedidos.some(q => /^(tiquete|viaje\/)/.test(q)), N.pedidos.join());
  await p.click('#viajeEnMarcha .abre'); await w(1200); await seVe(p); assert.equal(await pasos(p), antes);
  assert(await p.$('#viaje .acompanar.va'), 'sigue el aviso, aunque vaya tarde'); assert(/Midiendo/.test(await p.$eval('#viaje', e => e.innerText))); await p.screenshot({ path: `${fotos}/curso-3.png` });
  await p.evaluate(() => atras()); await w(300); assert.equal(await modo(p), 'inicio', 'Atrás vuelve al inicio');
  // 3. Al tocar la notificación, con la app abierta y cerrada
  await p.evaluate(() => alNativo({ tipo: 'abrir', que: 'viaje' })); await w(1200); await seVe(p); assert.equal(await pasos(p), antes); await p.close();
  p = await abrir('#viaje'); await w(600); await seVe(p); assert.equal(await pasos(p), antes);
  // "Ver opciones" busca con la hora de ahora, y el viaje en curso se puede volver a abrir
  await p.click('.cabviaje button'); await p.waitForSelector('.opcion, #viaje .aviso'); await w(700); await p.evaluate(() => cambiarModo('inicio')); await w(300); await p.click('#viajeEnMarcha .abre'); await w(900); assert.equal(await pasos(p), antes);
  // 4. Al terminar no queda guardado de dónde salió ni a dónde iba
  N.viaje = null; N.tiquete = ''; await p.close(); p = await abrir(); assert(!/Terreros/.test(await p.evaluate(() => localStorage.viajeEnCurso || ''))); assert.equal(await p.$('#viajeEnMarcha .abre'), null);
  assert.deepStrictEqual(errores, []); console.log('Todo bien'); await b.close(); S.srv.close();
})().catch(e => { console.error(e.message, e.stack.split('\n')[2]); process.exit(1); });
