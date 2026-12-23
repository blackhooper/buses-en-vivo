// Tiquete de viaje de principio a fin, con la parte Android fingida: preguntar, medir, sacar los tiempos, imagen y compartir. Uso: node tiquete.js carpetaWeb carpetaFotos
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), { servir } = require('./servidor.js'), [, , dir = 'web', fotos = '/tmp/accesible'] = process.argv; fs.mkdirSync(fotos, { recursive: true });
const KX = 110950, KY = 110574, w = ms => new Promise(r => setTimeout(r, ms));
const en = (p, t) => { let i = 1; while (i < p.length - 1 && p[i][2] < t) i++; const a = p[i - 1], b = p[i], L = b[2] - a[2], g = L <= 0 ? 1 : Math.max(0, Math.min(1, (t - a[2]) / L)); return [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g]; };
(async () => {
  const S = servir(dir, 0); await new Promise(r => S.srv.listening ? r() : S.srv.once('listening', r)); const url = `http://localhost:${S.srv.address().port}/`, b = await chromium.launch(), errores = [];
  async function abrir(op = {}, estado = {}) {
    const x = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, ...op }), p = await x.newPage(), h = S.t0 - Date.now(), N = { viaje: null, tiquete: '', datos: {}, pedidos: [], partes: [], ...estado }; p.on('pageerror', e => errores.push(e.message));
    await p.addInitScript(h => { const D = Date.now.bind(Date), O = Date; window.Date = class extends O { constructor(...a) { a.length ? super(...a) : super(D() + h + (+localStorage.pasa || 0)); } static now() { return D() + h + (+localStorage.pasa || 0); } }; }, h);
    await p.route('**/app/**', r => { const u = new URL(r.request().url()), q = u.pathname.slice(5), si = json => r.fulfill({ json }); N.pedidos.push(q);
      if (q === 'estado') { const e = { nativo: 8, nfc: 'si', puedeAvisar: true, voz: 'apagada', lector: false, viaje: N.viaje, tiquete: N.tiquete }; if (N.viejo) { delete e.tiquete; e.nativo = 7; } return si(e); }
      if (q === 'viaje/seguir') { const d = JSON.parse(u.searchParams.get('d')); N.seguir = d; N.viaje = { clave: d.clave, titulo: 'Toma x', texto: 'y', aviso: '', midiendo: !!d.medir }; if (d.medir) N.tiquete = 'midiendo'; setTimeout(() => p.evaluate(() => alNativo({ tipo: 'viaje', falla: null })), 40); return si({ bien: true }); }
      if (q === 'tiquete') return si(N.datos); if (q === 'tiquete/borrar') { N.tiquete = ''; N.datos = {}; return si({ bien: true }); }
      if (q === 'compartir/parte') { N.partes[+u.searchParams.get('i')] = Buffer.from(u.searchParams.get('d'), 'base64url'); N.largo = Math.max(N.largo || 0, u.href.length); return si({ bien: true }); }
      if (q === 'lista') return si({ nativo: N.viejo ? 7 : 8 }); return si({ bien: true }); });
    await p.goto(url); await p.waitForFunction(() => document.querySelector('.version')?.textContent); await w(1200); return { p, N };
  }
  const ir = async (p, a, z) => { await p.evaluate(([a, z]) => { cambiarModo('viaje'); const l = n => { const i = base.estaciones.findIndex(e => e[0].includes(n)); return n.lat ? n : { nombre: base.estaciones[i][0], lat: base.estaciones[i][1], lon: base.estaciones[i][2], estacion: i }; }; Viaje.poner('desde', l(a)); Viaje.poner('hasta', l(z)); }, [a, z]); await p.waitForSelector('.opcion'); await p.click('.opcion'); await w(400); };
  const boton = (p, t) => p.click(`#tiquete button:has-text("${t}")`), texto = (p, s) => p.$eval(s, e => e.innerText);
  /** Lo que habría guardado el celular: 6 min a pie, 9 de espera en el primer bus, 5 en los demás, y el bus 4 min más lento. */
  function recorrido(d, t0) {
    const m = []; let t = t0, i = 0; const pon = q => m.push([t, q[0] + Math.sin(i * 2.1) * 9 / KY, q[1] + Math.cos(i++ * 1.7) * 9 / KX, 14]), pie = (a, z, s) => { for (let k = 0; k <= s; k += 15, t += 15000) pon([a[0] + (z[0] - a[0]) * k / s, a[1] + (z[1] - a[1]) * k / s]); };
    d.tramos.forEach((x, k) => { const q = x.puntos, a = q[0], fin = x.dura + 240; if (!k) pie([a[0] + 460 / KY, a[1]], a, 360); const f = t + (k ? 5 : 9) * 60000; while (t < f) { pon(a); t += 15000; } for (let s = 0; s <= fin; s += 15, t += 15000) pon(en(q, s * x.dura / fin)); });
    pie(m[m.length - 1].slice(1, 3), d.medir.destino, 300); return { clave: d.clave, fin: true, puntos: m };
  }
  const casa = { nombre: 'Mi casa', lat: 4.6938, lon: -74.0585, tipo: 'Punto en el mapa' };
  const { p, N } = await abrir(); await ir(p, 'Terreros', casa); assert(/Tiquete de viaje/.test(await texto(p, '#viaje'))); await p.screenshot({ path: `${fotos}/tiquete-1.png` });
  await p.click('#viaje .fila:has-text("Tiquete de viaje")'); await w(300); await p.screenshot({ path: `${fotos}/tiquete-2.png` }); await boton(p, 'No, gracias'); assert(!N.seguir, 'dijo que no: no se mide nada'); assert.strictEqual(await p.evaluate(() => localStorage.tiquete), undefined);
  await p.click('#viaje .fila:has-text("Tiquete de viaje")'); await boton(p, 'Medir este viaje'); await w(700); assert(N.seguir.medir && Math.abs(N.seguir.medir.destino[0] - casa.lat) < 1e-6); assert(await p.$eval('#tiquete', e => e.hidden)); assert(/Midiendo este viaje/.test(await texto(p, '#viaje')));
  // Pasa el viaje con la app cerrada
  const d = recorrido(N.seguir, await p.evaluate(() => Date.now())); N.viaje = null; N.tiquete = 'listo'; N.datos = d; await p.evaluate(ms => localStorage.setItem('pasa', ms), d.puntos[d.puntos.length - 1][0] - d.puntos[0][0]); await p.goto(url + '#tiquete'); await p.reload(); await p.waitForFunction(() => document.querySelector('img.tiquete')?.src, null, { timeout: 20000 }); await w(400);
  const alt = await p.$eval('img.tiquete', e => e.alt), g = await p.evaluate(() => JSON.parse(localStorage.tiquete)); console.log(alt); await p.screenshot({ path: `${fotos}/tiquete-3.png` });
  assert(/Caminata de salida: [67] min/.test(alt), alt); assert(/Espera en [^:]*: (8|9|10) min/.test(alt), alt); assert(/[345] min más que el horario/.test(alt), alt); assert(!/Mi casa/.test(alt));
  assert(N.tiquete === '' && !g.destino && !JSON.stringify(g).includes(String(casa.lat)), 'no queda la casa ni las posiciones');
  await boton(p, 'Compartir'); await w(800); const png = Buffer.concat(N.partes); fs.writeFileSync(`${fotos}/tiquete.png`, png); assert.strictEqual(png.slice(1, 4).toString(), 'PNG'); assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350]); assert(N.pedidos.includes('compartir')); console.log('imagen', Math.round(png.length / 1024), 'KB en', N.partes.length, 'pedazos');
  // La tarjeta da la hora exacta de entrada
  const antes = g.tiempos.buses[0].llega, hhmm = new Date(antes + 2 * 60000 - 5 * 36e5).toISOString().slice(0, 16); await p.evaluate(f => MiTiquete.pagos([{ tipo: 'Viaje', fecha: f, valor: 3550 }]), hhmm); await w(1500); const alt2 = await p.$eval('img.tiquete', e => e.alt), e1 = +alt.match(/Espera en [^:]*: (\d+)/)[1], e2 = +alt2.match(/Espera en [^:]*: (\d+)/)[1]; assert(e2 < e1, `${e1} ${e2}`);
  await p.evaluate(() => atras()); assert(await p.$eval('#tiquete', e => e.hidden)); assert(/Tu tiquete de viaje/.test(await texto(p, '#viajeEnMarcha'))); await p.click('#viajeEnMarcha .fila'); await w(300); await boton(p, 'Borrar este tiquete'); assert.strictEqual(await p.$eval('#viajeEnMarcha', e => e.innerText), ''); assert.strictEqual(await p.evaluate(() => localStorage.tiquete), 'null');
  // Sin señal no se inventa, y dejar de medir borra
  await p.evaluate(() => localStorage.setItem('pasa', 0)); await p.goto(url); await w(1500); await ir(p, 'Terreros', casa); await p.click('#viaje .fila:has-text("Tiquete de viaje")'); await boton(p, 'Medir este viaje'); await w(600); await p.click('#viaje .fila:has-text("Midiendo")'); await boton(p, 'Dejar de medir'); await w(600); assert(!N.seguir.medir && N.seguir.sigue && N.tiquete === ''); assert(/Mide tus esperas/.test(await texto(p, '#viaje')));
  await p.click('#viaje .fila:has-text("Tiquete de viaje")'); await boton(p, 'Medir este viaje'); await w(600); N.viaje = null; N.tiquete = 'listo'; N.datos = { clave: N.seguir.clave, fin: true, puntos: recorrido(N.seguir, await p.evaluate(() => Date.now())).puntos.slice(0, 12) }; await p.evaluate(() => MiTiquete.abrir()); await p.evaluate(() => Nativo.revisar().then(MiTiquete.abrir)); await w(500); assert(/No se pudo medir/.test(await texto(p, '#tiquete')));
  // Con el instalador anterior no aparece
  const v = await abrir({}, { viejo: true }); await ir(v.p, 'Terreros', casa); assert(!/Tiquete/.test(await texto(v.p, '#viaje'))); await v.p.click('.acompanar .principal'); await w(300); assert(v.N.seguir && !('medir' in v.N.seguir)); await v.p.goto(url + '#tiquete'); await v.p.reload(); await w(1000); assert(await v.p.$eval('#tiquete', e => e.hidden));
  assert.deepStrictEqual(errores, []); console.log('Todo bien'); await b.close(); S.srv.close();
})().catch(e => { console.error(e); process.exit(1); });
