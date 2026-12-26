// Viaje por voz, de principio a fin, en la app de verdad: buses simulados, voz del celular fingida y avisos del celular fingidos. Uso: node por-voz.js carpetaWeb [carpetaFotos]. Con SOLO=palabras corre las pruebas que las tengan en el nombre.
const web = require('./horario-fijo.js')(process.argv[2] || 'web');
const { chromium } = require('playwright'), { servir, base, LETRA } = require('./servidor.js'), assert = require('assert'), fs = require('fs'), [, , , fotos] = process.argv, dir = web; if (fotos) fs.mkdirSync(fotos, { recursive: true });
const E = base.estaciones.findIndex(x => /^Terreros/.test(x[0]));
(async () => {
  const b = await chromium.launch(); let malas = 0;
  /** Una app abierta en Terreros. extra: lo que contesta el celular en app/estado. */
  async function app(hora, extra = {}, letra = 1, ancho = 411, sitio = base.estaciones[E]) {
    const S = servir(dir, 0, `2026-12-23T${hora}-05:00`, { voz: 'lista', ...extra }); await new Promise(r => S.srv.listening ? r() : S.srv.once('listening', r));
    const c = await b.newContext({ viewport: { width: ancho, height: ancho > 400 ? 860 : 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO', timezoneId: 'America/Bogota', geolocation: { latitude: sitio[1], longitude: sitio[2], accuracy: 12 }, permissions: ['geolocation'] }), p = await c.newPage(), dicho = [], pedido = [], errores = [];
    p.on('pageerror', e => errores.push(e.message)); p.on('request', r => { const u = new URL(r.url()); if (u.pathname === '/app/voz/decir') dicho.push(u.searchParams.get('t')); else if (/^\/app\/(viaje|voz|abrir|dictar)/.test(u.pathname)) pedido.push([u.pathname.slice(5), u.searchParams]); });
    await p.addInitScript(f => { if (!localStorage.porVoz) localStorage.porVoz = '"pida"'; window.__letra = f; window.__lector = []; window.__vibra = []; document.ariaNotify = t => { __lector.push(t); }; navigator.vibrate = x => { __vibra.push(x); return true; }; }, letra); await p.clock.install({ time: new Date(S.ahora()) }); if (letra !== 1) await p.addInitScript(LETRA(letra));
    await p.goto(`http://localhost:${S.srv.address().port}/`); await p.waitForFunction(() => document.querySelector('.version')?.textContent); await p.waitForTimeout(1500);
    const w = ms => p.waitForTimeout(ms), toca = async (s, t) => { await p.locator(s, t ? { hasText: t } : {}).first().evaluate(e => { e.scrollIntoView({ block: 'center' }); e.click(); }); await w(500); };
    const viaje = async (a, elige) => { await toca('#aDonde'); await p.fill('#buscarPunto', a); await w(900); await toca('#lugares .ir', null); await w(2500); const l = await p.locator('#viaje .opcion').allInnerTexts(), k = l.findIndex(t => elige.test(t.replace(/\s+/g, ' '))); assert(k >= 0, 'no salió la opción: ' + l.join(' | ').replace(/\s+/g, ' ')); await p.locator('#viaje .opcion').nth(k).evaluate(e => e.click()); await w(300); if (await p.locator('#viaje .ver-pasos').count()) await toca('#viaje .ver-pasos', null); await w(700); };
    const espera = async (r, ms = 9000) => { const f = Date.now() + ms; while (Date.now() < f) { const t = dicho.find(x => r.test(x)); if (t) return t; await w(150); } throw Error(`no dijo ${r}. Dijo: ${dicho.slice(-4).join(' / ')}`); };
    const pantalla = () => p.evaluate(() => ({ etapa: document.querySelector('#pasoVoz .etapa')?.textContent, frase: document.querySelector('#pasoVoz .frase')?.textContent, boton: document.getElementById('sigueVoz').textContent, abierta: !document.getElementById('porVoz').hidden }));
    /** El celular se desbloquea con el viaje por donde diga viaje: { titulo, texto }. */
    const vuelve = async viaje => { const clave = await p.evaluate(() => (JSON.parse(localStorage.viajePorVoz) || {}).clave); await p.unroute('**/app/estado*'); await p.route('**/app/estado*', r => r.fulfill({ json: { nativo: 7, nfc: 'si', voz: 'lista', lector: !!extra.lector, viaje: viaje && { clave, ...viaje } } })); dicho.length = 0; await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await w(900); };
    const foto = async n => { if (fotos) { await w(250); await p.screenshot({ path: `${fotos}/${n}.png` }); } };
    return { S, c, p, dicho, pedido, errores, w, toca, viaje, espera, pantalla, vuelve, foto, fin: async () => { await c.close(); S.srv.close(); } };
  }
  const prueba = async (nombre, fn) => { if (process.env.SOLO && !nombre.includes(process.env.SOLO)) return; const t = Date.now(); try { await fn(); console.log(`bien  ${nombre} (${Math.round((Date.now() - t) / 1000)} s)`); } catch (e) { malas++; console.log(`MAL   ${nombre}: ${e.message.split('\n').slice(0, 6).join(' ')}`); } };

  await prueba('El viaje completo, con la voz del celular', async () => {
    const a = await app('07:11:20'), { p, dicho, pedido, toca, espera, pantalla, foto, w } = a; await a.viaje('avenida chile', /E42.*B72/); await foto('1-viaje');
    await toca('#viaje .fila', 'Viaje por voz'); await espera(/^(Vas a|De Terreros a) Avenida Chile\. Un transbordo, en Paloquemao\. Llegas a las 8:\d\d\.$/); assert.equal((await pantalla()).boton, 'Empezar'); await foto('2-antes');
    await toca('#sigueVoz'); await espera(/^Tu bus es el E42\. Para en el vagón 3\. Desde la entrada, camina hacia el oriente: es el segundo que encuentras, el del fondo\. La puerta queda a tu derecha\.$/); await foto('3-busca');
    await w(6000); const s = pedido.filter(x => x[0] === 'viaje/seguir'); assert.equal(s.length, 1, 'no le pasó el viaje al celular'); const d = JSON.parse(s[0][1].get('d')); assert.equal(d.guia.voz, 'siempre'); assert.equal(d.tramos.length, 2); assert.match(d.tramos[0].dice.alistate, /\{paradas\}/); assert.match(d.tramos[0].dice.bajate, /gira a la derecha/); for (const t of d.tramos) for (const f of Object.values(t.dice)) assert(f && f.length <= 300);
    await toca('#sigueVoz'); await espera(/^Llegaste al vagón 3\. .*(E42 (pasa|llega)|Está llegando)/); await foto('4-espera'); await toca('#vieneVoz'); await espera(/^(Primero llega.* )?El E42 (llega en|pasa a)|Está llegando el E42|Están llegando/);
    await espera(/Está(n)? llegando .*E42\..*Confirma con alguien antes de subir\.$/, 150000); assert.equal((await pantalla()).etapa, 'Está llegando'); await foto('5-llega');
    await toca('#sigueVoz'); await espera(/^Vas en el E42\. Faltan 5 paradas para Paloquemao/); assert.equal((await pantalla()).boton, 'Ya me bajé'); await toca('#dondeVoz'); await espera(/^Vas en el E42\. La próxima parada es León 13\. Faltan 5 para la tuya\.$/); await foto('6-abordo');
    await p.evaluate(() => alNativo({ tipo: 'aviso', clase: 'alistate', titulo: '', texto: '', voz: 'Alístate: te bajas en Paloquemao. Es la próxima parada.' })); await espera(/^Alístate: te bajas en Paloquemao\. Es la próxima parada\.$/); assert.equal((await pantalla()).etapa, 'Alístate');
    await p.evaluate(() => alNativo({ tipo: 'aviso', clase: 'bajate', titulo: '', texto: '', voz: 'Llegando a Paloquemao. Aquí te bajas. Al bajar, gira a la derecha.' })); await espera(/^Llegando a Paloquemao/); assert.equal((await pantalla()).etapa, 'Aquí te bajas'); await foto('7-baja');
    await toca('#sigueVoz'); await espera(/^Tu otro bus es el B72\. Al bajar, gira a la derecha\. El B72 para en el siguiente vagón, el 2, a unos 70 metros\. La puerta queda a tu derecha\.$/); await foto('8-cambio');
    await toca('#ayudaVoz'); await espera(/^¿Me ayuda a tomar el B72, por favor\?$/); await foto('9-ayuda'); await toca('#hojaVoz button', 'Cerrar'); assert((await pantalla()).abierta);
    await toca('#antesVoz'); assert.equal((await pantalla()).etapa, 'A bordo'); await toca('#sigueVoz'); await toca('#sigueVoz'); await toca('#sigueVoz'); await espera(/^Vas en el B72\. Faltan 2 paradas para Avenida Chile/);
    // Se pasó: el viaje sigue con el plan nuevo.
    await p.evaluate(() => alNativo({ tipo: 'aviso', clase: 'pasaste', titulo: '', texto: '', voz: 'Te pasaste de Avenida Chile. Bájate en la próxima, Castellana.' })); await espera(/^Te pasaste de Avenida Chile/); await w(3000); assert.equal(pedido.filter(x => x[0] === 'viaje/seguir').length, 2, 'no le pasó el plan nuevo al celular'); await foto('10-pasado');
    await toca('#sigueVoz'); const q = await pantalla(); assert.match(q.etapa, /Transbordo|Camino|Tu paradero|Busca/); await toca('#salirVoz'); assert(!(await pantalla()).abierta); assert(await p.locator('#viaje').isVisible()); assert.deepEqual(a.errores, []); await a.fin();
  });

  await prueba('Con TalkBack prendido solo habla TalkBack', async () => {
    const a = await app('07:11:20', { lector: true }), { p, toca, w } = a; await a.viaje('avenida chile', /E42.*B72/); await p.locator('#viaje .fila', { hasText: 'Viaje por voz' }).focus(); await toca('#viaje .fila', 'Viaje por voz'); await w(1200); assert(await p.evaluate(() => document.getElementById('porVoz').contains(document.activeElement)), 'el foco no entró a la pantalla');
    await p.locator('#sigueVoz').focus(); await toca('#sigueVoz'); await w(1500); assert.equal(a.dicho.length, 0, 'hablaron las dos voces'); assert((await p.evaluate(() => __lector)).some(t => /^Tu bus es el E42/.test(t))); assert.equal(await p.evaluate(() => document.activeElement.id), 'sigueVoz', 'perdió el foco');
    assert(await p.evaluate(() => document.getElementById('viaje').inert), 'lo de atrás se puede leer'); await p.evaluate(() => atras()); await w(400); assert.match(await p.evaluate(() => document.activeElement.textContent), /Viaje por voz/, 'el foco no volvió al botón'); assert.deepEqual(a.errores, []); await a.fin();
  });

  await prueba('Practicar un viaje de mañana: se oyen todos los pasos y no se le pide nada al celular', async () => {
    const a = await app('20:00:00'), { p, toca, w, pantalla } = a; await toca('#cuando'); await toca('#dias button >> nth=1'); await p.evaluate(() => { const h = document.getElementById('horaViaje'); h.value = '07:10'; h.onchange(); }); await w(300); await a.viaje('avenida chile', /E42/); await toca('#viaje .fila', 'Viaje por voz'); const v = [];
    for (let k = 0; k < 40; k++) { const x = await pantalla(); if (!x.abierta) break; v.push(x.etapa); await toca('#sigueVoz'); } for (const e of ['Antes de salir', 'Esperando', 'Está llegando', 'A bordo', 'Alístate']) assert(v.includes(e), 'faltó ' + e + ' en ' + v.join()); assert(!a.pedido.some(x => x[0] === 'viaje/seguir')); assert.deepEqual(a.errores, []); await a.fin();
  });

  await prueba('Se mueve sin decir que se subió, y al volver a abrir la app sigue en el mismo paso', async () => {
    const a = await app('07:11:20'), { p, c, toca, w, espera, pantalla } = a; await a.viaje('avenida chile', /E42.*B72/); await toca('#viaje .fila', 'Viaje por voz'); await toca('#sigueVoz'); await espera(/^Tu bus es el E42/); await toca('#sigueVoz'); await espera(/^Llegaste al vagón 3/); const L = base.paradas.find(s => /^León XIII/.test(s[0])), T = base.estaciones[E];
    for (const f of [.45, .5, .55, .6]) { await c.setGeolocation({ latitude: T[1] + (L[1] - T[1]) * f, longitude: T[2] + (L[2] - T[2]) * f, accuracy: 10 }); await w(700); } await espera(/^Ya vas en camino\. Si tomaste el E42, faltan 5 paradas para Paloquemao\.$/); assert.equal((await pantalla()).etapa, 'A bordo');
    const g = await p.evaluate(() => JSON.parse(localStorage.viajePorVoz)); await p.route('**/app/estado*', r => r.fulfill({ json: { nativo: 7, nfc: 'si', voz: 'lista', viaje: { clave: g.clave, titulo: 'E42', texto: '' } } })); await p.reload(); await w(3500); const q = await pantalla(); assert(q.abierta, 'no volvió a la pantalla'); assert.equal(q.etapa, 'A bordo'); assert.deepEqual(a.errores, []); await a.fin();
  });

  await prueba('Solo arranca si la persona lo toca: ni al abrir un viaje, ni al volver a abrir la app después de Salir', async () => {
    const a = await app('07:11:20'), { p, toca, w, espera, pantalla, dicho, pedido } = a; await a.viaje('avenida chile', /E42.*B72/); await w(1500); assert.equal((await pantalla()).abierta, false); assert.equal(dicho.length + pedido.length, 0, 'habló o le pidió algo al celular sin que la tocaran');
    await toca('#viaje .fila', 'Viaje por voz'); await toca('#sigueVoz'); await espera(/^Tu bus es el E42/); await toca('#salirVoz'); await w(6000); const { clave } = await p.evaluate(() => JSON.parse(localStorage.viajePorVoz)); dicho.length = 0;
    await p.route('**/app/estado*', r => r.fulfill({ json: { nativo: 7, nfc: 'si', voz: 'lista', viaje: { clave, titulo: 'Toma E42 en Terreros', texto: '' } } })); await p.reload(); await w(4000); assert.equal((await pantalla()).abierta, false, 'se abrió sola'); assert.equal(dicho.length, 0, 'habló sola: ' + dicho[0]);
    await toca('#viajeEnMarcha .fila', 'Volver a Viaje por voz'); await espera(/^Tu bus es el E42/); const q = await pantalla(); assert(q.abierta); assert.equal(q.etapa, 'Busca tu vagón'); assert.deepEqual(a.errores, []); await a.fin();
  });

  await prueba('En un instalador anterior al 1.21 no aparece, no habla, y "Avísame al llegar" sigue igual', async () => {
    await Promise.all([[3, {}], [5, { viaje: undefined }], [6, {}], [7, {}]].map(async ([nativo, algo]) => { // 7 sin voz: una parte Android de antes de agregarla
      const a = await app('07:11:20', { nativo, voz: undefined, audifonos: undefined, dictado: undefined, lector: undefined, ...algo }), { p, toca, w, pedido } = a, nada = async (s, t) => assert.equal(await p.locator(s, { hasText: t }).filter({ visible: true }).count(), 0, `instalador ${nativo}: aparece ${t}`);
      await p.evaluate(() => localStorage.setItem('porVoz', '"si"')); // como si viniera de un celular que sí podía
      await toca('#verAjustes'); await w(700); assert(await p.locator('#ajustes', { hasText: 'Tamaño de letra' }).isVisible()); await nada('#ajustes b', 'Guía por voz'); await toca('#verAjustes'); await a.viaje('avenida chile', /E42.*B72/); await nada('#viaje .fila', 'Viaje por voz'); await nada('button', 'Dictar'); assert.equal((await a.pantalla()).abierta, false);
      const b = p.locator('#viaje button', { hasText: /^Avísame.*al llegar/ }); assert.equal(await b.count(), nativo >= 6 ? 1 : 0); if (nativo >= 6) { await toca('#viaje button', /^Avísame.*al llegar/); await w(800); const d = JSON.parse(pedido.find(x => x[0] === 'viaje/seguir')[1].get('d')); assert(!('guia' in d) && !('sigue' in d) && d.tramos.every(t => !('dice' in t)), 'le mandó frases a un celular que no las sabe decir'); }
      await w(11000); assert.equal(a.dicho.length + pedido.filter(x => x[0] !== 'viaje/seguir').length, 0, `instalador ${nativo}: ${JSON.stringify(pedido.map(x => x[0]))}`); assert.deepEqual(a.errores, [], `instalador ${nativo}`); await a.fin();
    }));
  });

  await prueba('Al desbloquear el celular sigue donde va el viaje, y nunca se devuelve', async () => {
    const a = await app('07:11:20'), { p, toca, espera, pantalla, vuelve, dicho } = a, va = (titulo, texto) => ({ titulo, texto }); await a.viaje('avenida chile', /E42.*B72/); await toca('#viaje .fila', 'Viaje por voz'); await toca('#sigueVoz'); await espera(/^Tu bus es el E42/); await a.w(6000);
    const j = JSON.parse(a.pedido.find(x => x[0] === 'viaje/seguir')[1].get('d')), [x, y] = j.tramos, toma = t => `Toma ${t.bus} en ${t.sube}${t.donde ? `, ${t.donde}` : ''}`;
    await vuelve(va(toma(x), 'Te aviso antes de Paloquemao')); assert.match(dicho[0], /^Tu bus es el E42/); assert.equal((await pantalla()).etapa, 'Busca tu vagón'); // sigue igual: lo repite
    await vuelve(va(`Te bajas en ${x.baja}`, 'Faltan 3 paradas, unos 7 min')); assert.equal(dicho[0], 'Te bajas en Paloquemao. Faltan 3 paradas, unos 7 minutos.'); assert.equal((await pantalla()).etapa, 'A bordo');
    await vuelve(va(toma(y), 'Te aviso antes de Avenida Chile')); assert.match(dicho[0], /^Tu otro bus es el B72\. Al bajar, gira a la derecha/); await toca('#sigueVoz'); await toca('#sigueVoz'); assert.equal((await pantalla()).etapa, 'A bordo');
    await vuelve(va(toma(y), 'Te aviso antes de Avenida Chile')); assert.equal((await pantalla()).etapa, 'A bordo', 'se devolvió de lo que la persona ya dijo'); assert.match(dicho[0], /^Vas en el B72/);
    await vuelve(va(`Bájate en ${y.baja}`, 'Vas a Avenida Chile')); assert.match(dicho[0], /^Avenida Chile\. Aquí te bajas\./); assert.equal((await pantalla()).etapa, 'Llegaste'); assert.deepEqual(a.errores, []); await a.fin();
  });

  await prueba('Se pasó con la pantalla apagada: al desbloquear, el viaje sigue con el plan nuevo', async () => {
    const a = await app('07:11:20'), { toca, espera, pantalla, vuelve } = a; await a.viaje('avenida chile', /E42.*B72/); await toca('#viaje .fila', 'Viaje por voz'); for (let k = 0; k < 3; k++) await toca('#sigueVoz'); assert.equal((await pantalla()).etapa, 'A bordo'); await a.w(6000);
    const j = JSON.parse(a.pedido.find(x => x[0] === 'viaje/seguir')[1].get('d')), t = j.tramos[0], q = t.puntos[t.puntos.length - 1]; await a.c.setGeolocation({ latitude: q[0], longitude: q[1], accuracy: 12 }); // el recorrido que se le pasa al celular sigue más allá de la bajada
    const y = j.tramos[1]; await vuelve({ titulo: `Toma ${y.bus} en ${y.sube}, ${y.donde}`, texto: '' }); const f = await espera(/^Te pasaste de Paloquemao\. Bájate en /); console.log('     ', f); await a.w(3000); assert.equal((await pantalla()).etapa, 'A bordo'); assert.equal(a.pedido.filter(x => x[0] === 'viaje/seguir').length, 2); assert.deepEqual(a.errores, []); await a.fin();
  });

  await prueba('Si falta un permiso lo dice en voz alta, ayuda a darlo y deja seguir', async () => {
    const a = await app('07:11:20'), { p, toca, espera, pantalla, vuelve, dicho, foto } = a, sigue = () => a.pedido.filter(x => x[0] === 'viaje/seguir').length, falla = f => p.evaluate(f => alNativo({ tipo: 'viaje', falla: f }), f); await a.viaje('avenida chile', /E42.*B72/); await toca('#viaje .fila', 'Viaje por voz'); await toca('#sigueVoz'); await espera(/^Tu bus es el E42/); await a.w(6000); assert.equal(sigue(), 1);
    await falla('ubicacion'); await espera(/^Para avisarte dónde bajarte, necesito tu ubicación precisa\.$/); await foto('11-permiso'); await vuelve(null); await a.w(3000); assert.equal(sigue(), 1, 'volvió a pedir el permiso sin que la persona lo tocara');
    await toca('#hojaVoz button', 'Dar permiso'); assert.equal(a.pedido.find(x => x[0] === 'abrir')[1].get('q'), 'ajustes'); await vuelve(null); await a.w(5000); assert.equal(sigue(), 2, 'no lo intentó al volver'); await falla(null); await espera(/^Listo: te aviso dónde bajarte\. Tu bus es el E42/); assert(await p.locator('#hojaVoz').isHidden());
    await falla('gps'); await espera(/^Para avisarte dónde bajarte, enciende la ubicación del celular\.$/); dicho.length = 0; await toca('#hojaVoz button', 'Seguir sin avisos'); await espera(/^Tu bus es el E42/); assert.equal((await pantalla()).etapa, 'Busca tu vagón'); assert.deepEqual(a.errores, []); await a.fin();
  });

  await prueba('Dictar el destino, "Más fácil" y un instalador que no tiene voz', async () => {
    const a = await app('07:11:20'), { p, toca, w } = a, escrito = () => p.evaluate(() => ({ caja: document.getElementById('buscarPunto').value, foco: document.activeElement.textContent, aviso: document.getElementById('avisoPunto').hidden ? '' : document.getElementById('avisoPunto').textContent })), dicta = o => p.evaluate(o => alNativo({ tipo: 'dictado', ...o }), o);
    await toca('#aDonde'); await toca('#dictar'); assert(a.pedido.some(x => x[0] === 'dictar')); await dicta({ falla: 'no' }); assert.match((await escrito()).aviso, /^No te entendí/); await w(2500);
    await dicta({ textos: ['caye setenta y dos', 'calle 72 número 10 34'] }); let q = await escrito(); assert.equal(q.caja, 'calle 72 número 10 34'); assert.match(q.foco, /^Calle 72 # 10-34Dirección · Chapinero/); assert.equal(q.aviso, ''); await dicta({ textos: ['avenida chile'] }); assert.match((await escrito()).foco, /Avenida Chile/);
    await p.evaluate(() => document.activeElement.click()); await w(3000); const orden = async k => { await p.evaluate(k => document.querySelectorAll('#viaje .dibujos')[1].children[{ rapido: 0, facil: 3 }[k]].click(), k); await w(2500); return p.locator('#viaje .opcion .placas').allInnerTexts(); }, rapido = await orden('rapido'), facil = await orden('facil'); assert(facil.length > 0); assert.notDeepEqual(facil, rapido); assert.deepEqual(a.errores, []); await a.fin();
    const v = await app('07:11:20', { voz: undefined, dictado: undefined, lector: undefined, nativo: 6 }); await v.viaje('avenida chile', /E42/); assert.equal(await v.p.locator('#viaje .fila', { hasText: 'Viaje por voz' }).count(), 0); assert.equal(await v.p.locator('#dictar').isVisible(), false); await v.fin();
  });

  await b.close(); process.exit(malas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
