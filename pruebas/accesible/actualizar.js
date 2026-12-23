// "Actualizar ahora" siempre responde, sigue intentando y abre la versión nueva sin tocar el viaje en curso. Uso: node actualizar.js carpetaWeb
const { chromium } = require('playwright'), assert = require('assert'), { servir } = require('./servidor.js'), [, , dir = 'web'] = process.argv, w = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const S = servir(dir, 0); await new Promise(r => S.srv.listening ? r() : S.srv.once('listening', r)); const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage(), errores = []; p.on('pageerror', e => errores.push(e.message));
  let da = { estado: 'al-dia', version: '0.1' }, cargas = 0, pedidos = []; p.on('load', () => { cargas++; if (da && da.estado === 'nueva') da = { estado: 'al-dia', version: '0.1' }; }); // al recargar ya es la nueva
  await p.clock.install({ time: new Date(S.ahora()) });
  await p.route('**/app/**', async r => { const q = new URL(r.request().url()).pathname.slice(5); pedidos.push(q); if (q === 'buscar') { await w(150); return da ? r.fulfill({ json: da }) : r.fulfill({ status: 599, body: '' }); } if (q === 'lista') return r.fulfill({ json: { nativo: 8 } }); if (q === 'estado') return r.fulfill({ json: { nativo: 8, nfc: 'si', viaje: { clave: 'x', titulo: 'Te bajas en Alcalá', texto: 'Faltan 2 paradas', midiendo: true }, tiquete: 'midiendo' } }); return r.fulfill({ json: { bien: true } }); });
  await p.addInitScript(() => { localStorage.tiquete = localStorage.tiquete || '{"clave":"x","va":true}'; }); await p.goto(`http://localhost:${S.srv.address().port}/`); await p.waitForFunction(() => /\d/.test(document.querySelector('.version')?.textContent)); await w(900);
  const abrir = async () => { await p.click('#inicio .titulo h1'); await p.evaluate(() => { document.getElementById('datos').hidden = false; }); }, dice = () => p.$eval('#respuestaVersion', e => e.textContent), toca = async () => { await p.click('#actualizar'); await w(50); assert.equal(await p.$eval('#actualizar', e => e.textContent), 'Buscando…'); await w(400); assert.equal(await p.$eval('#actualizar', e => e.textContent), 'Actualizar ahora'); };
  await abrir(); assert.equal(await dice(), ''); await toca(); assert.match(await dice(), /^Tienes la última, \d/);
  da = null; await toca(); assert.match(await dice(), /^No se pudo descargar/);
  da = { estado: 'instalar-apk', version: '9.9' }; await toca(); assert.match(await dice(), /9\.9 necesita otro instalador/); da = { estado: 'al-dia', version: '9.9' }; await toca(); assert.match(await dice(), /9\.9 no abrió bien/);
  // Todavía no ha llegado; a los 30 segundos sí, y se abre sola
  da = { estado: 'al-dia', version: '0.1' }; await toca(); const antes = cargas; pedidos = []; da = { estado: 'nueva', version: '9.9' }; await p.clock.runFor(33000); await w(1500); assert.equal(cargas, antes + 1, 'se abrió la versión nueva');
  assert(!pedidos.some(q => /^(tiquete|viaje\/)/.test(q)), pedidos.join()); assert.equal(await p.evaluate(() => JSON.parse(localStorage.tiquete).va), true);
  // Si solo se está usando la app, no se recarga: avisa en el inicio
  da = { estado: 'al-dia', version: '0.1' }; await p.reload(); await w(900); await p.click('#inicio .titulo h1'); const n = cargas; da = { estado: 'nueva', version: '9.9' }; await p.clock.runFor(302000); await w(500); assert.equal(cargas, n); assert.match(await p.$eval('#nueva', e => e.innerText), /9\.9 lista/);
  assert.deepStrictEqual(errores, []); console.log('Todo bien'); await b.close(); S.srv.close();
})().catch(e => { console.error(e); process.exit(1); });
