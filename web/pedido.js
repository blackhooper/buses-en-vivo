// Lo que la persona pide hablando: "qué buses vienen", "cuánto le falta al B12", "llévame al Portal Norte", "de Suba a Usme".
// Primero va lo que la app sabe hacer. Lo que no reconoce lo toma como el nombre de un sitio a donde quiere ir.
const Pedido = (() => {
  /** Sin tildes y en minúscula, con las mismas letras contadas: así se puede cortar el texto original por el mismo sitio. */
  const llano = t => [...t.toLowerCase()].map(c => c.normalize('NFD')[0]).join('');
  // Como suenan las letras de las rutas cuando el dictado las escribe con todas sus letras
  const LETRA = { be: 'B', ve: 'B', uve: 'V', ce: 'C', se: 'C', de: 'D', e: 'E', efe: 'F', ge: 'G', je: 'G', hache: 'H', ache: 'H', i: 'I', jota: 'J', ka: 'K', ca: 'K', ele: 'L', eme: 'M', ene: 'N', pe: 'P', ere: 'R', erre: 'R', ese: 'S', te: 'T', equis: 'X', zeta: 'Z', ceta: 'Z', seta: 'Z' };
  const NUMERO = {}; 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'.split(' ').forEach((p, i) => { NUMERO[p] = i + 1; });
  const DECENA = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
  /** Los números que lleguen con letras, en cifras: "cuarenta y dos" es una sola palabra, 42. */
  function enCifras(w) {
    const v = []; for (let i = 0; i < w.length; i++) { const d = DECENA[w[i]], u = NUMERO[w[i + 2]]; if (d && w[i + 1] === 'y' && u < 10) { v.push(String(d + u)); i += 2; } else v.push(d || NUMERO[w[i]] ? String(d || NUMERO[w[i]]) : w[i]); } return v;
  }
  /** Cómo se compara un letrero: "18-3" y "18 3" son el mismo. */
  const clave = l => l.toUpperCase().replace(/[^A-Z0-9]/g, '');
  /** El código de ruta que haya en la frase, si existe, y las palabras que ocupa. rutas(clave): las que lo llevan. */
  function codigo(w, rutas) {
    for (let n = 3; n > 0; n--) for (let i = 0; i + n <= w.length; i++) {
      const v = w.slice(i, i + n), k = clave(v.map((p, j) => /^\d/.test(v[j + 1] || '') && LETRA[p] || p).join('')); if (!/\d/.test(k)) continue; const r = rutas(k); if (r.length) return { rutas: r, desde: i, n };
    }
    return null;
  }
  const HACE = [
    ['ayuda', /^(ayuda|ayudame|instrucciones|que (cosas )?(puedo|se puede|puedes|sabes) (decir|pedir|hacer)|que (te )?puedo (decir|pedir)(te)?)$/],
    ['viaje', /\b(seguir|sigue|sigamos|continuar|volver)\b.*\bviaje\b/], ['recarga', /\brecarg|\bcarg(ar|o)\b.*\btarjeta\b/], ['banos', /\bbanos?\b/],
    ['saldo', /\bsaldo\b|\b(leer|lee|mirar) (mi |la )?tarjeta\b|^(mi )?tarjeta$|\btullave\b|\bcuanta plata\b|\bcuanto (tengo|me queda) (en|de) /], ['donde', /\b(donde|en que (calle|esquina|parte|sitio)) (estoy|me encuentro|voy)\b|\bmi ubicacion\b/],
    ['avisos', /\b(avisos?|desvios?|cierres?|novedades|bloqueos?|protestas?|marchas?|manifestacion(es)?|trancon(es)?|accidentes?|problemas?|demoras?)\b|\bcomo esta (el )?(transmilenio|sistema|servicio)\b/], ['favoritos', /\bfavorit[oa]s?\b/], ['ajustes', /\b(ajustes|configuracion|gestos|practica|practicar|salir de este modo)\b/], ['menu', /^(menu|inicio|menu principal|volver( al (menu|inicio))?|atras|cancelar|cerrar|salir|nada|olvidalo)$/]
  ];
  const VA = /^(?:(?:por favor|oye|quiero|quisiera|necesito|me gustaria|me|nos|puedes|podrias|ayudame a|vamos a|tengo que|hay que) )*(?:(?:ir|irme|irnos|llegar|viajar|llevame|llevarme|como llego|como llegar|como voy|como me voy|como (?:hago|puedo|hacer) (?:para )?(?:ir|irme|llegar)|por donde me voy)(?: (?:a|al|hasta|hacia|para))?(?= )|(?:vamos|voy|ruta|viaje) (?:(?:a|al|hasta|hacia|para)(?= )|(?=(?:del?|desde) ))|para(?= )) ?/, FINAL = /[\s.,;:!?]+$/;
  /** "Qué bus me sirve para ir al centro", "qué ruta cojo para Fontibón", "qué buses van a Suba". */
  const CUAL = /^(?:que|cual(?:es)?) (?:es )?(?:el |la |los |las )?(?:bus(?:es)?|rutas?|transmilenios?|sitp|alimentador(?:es)?) (?:que )?(?:(?:me|nos|se|puedo|debo|tengo que|hay que) )*(?:sirven?|llevan?|van?|hay|cojo|tomo|agarro|coger?|tomar|agarrar|necesito)(?: para)?(?: (?:ir|irme|llegar))?(?: (?:a|al|hasta|hacia|para))?(?= ) ?/;
  /** { que, rutas, cuando, hasta, desde, en, junto }. que: uno de los de arriba, o 'ruta' (rutas; cuando: quiere saber cuánto le falta), 'buses' (en: el sitio, vacío si es aquí) o 'ir' (hasta y, si lo dijo, desde). junto: "Marsella a Suba" también puede ser el nombre de un solo sitio. */
  function entender(texto, rutas) {
    const original = texto.replace(/[¿¡"“”]/g, '').replace(/\s+/g, ' ').trim().replace(FINAL, ''), t = llano(original), palabras = enCifras(t.split(/[\s,.;]+/).filter(Boolean)), sitio = (i, j) => original.slice(i, j).replace(/^(?:(?:a|al|hasta|para|el|la|los|las) )+/i, '').replace(FINAL, '').trim();
    for (const [que, r] of HACE) if (r.test(t)) return { que };
    const va = t.match(CUAL) || t.match(VA), resto = va ? t.slice(va[0].length) : t, i0 = va ? va[0].length : 0, tramo = resto.match(/^(?:desde|del?) (.+?) (?:a|al|hasta|hacia|para) (.+)$/), alReves = !tramo && va && resto.match(/^(.+?) desde (.+)$/);
    if (tramo) { const j = i0 + resto.indexOf(tramo[1]), k = original.length - tramo[2].length; return { que: 'ir', desde: sitio(j, j + tramo[1].length), hasta: sitio(k) }; }
    if (alReves) return { que: 'ir', hasta: sitio(i0, i0 + alReves[1].length), desde: sitio(original.length - alReves[2].length) };
    if (!va) {
      const por = t.match(/\b(?:bus(?:es)?|rutas?)\b.*\b(?:pasan?|vienen?|paran?|llegan?|siguen?|hay)\b(?: (?:por|en|a|al)(?= ))? ?(.*)$/) || t.match(/\b(?:que|cuales?) (?:pasan?|vienen?|llegan?) (?:por|en|a|al) (.+)$/);
      const c = codigo(palabras, rutas), sueltas = c ? palabras.filter((p, i) => (i < c.desde || i >= c.desde + c.n) && !/^(el|la|un|una|del|de|al|bus|ruta|por|favor|alimentador)$/.test(p)).length : 0; if (c && (sueltas === 0 || /\b(ruta|bus|alimentador|pasa|viene|falta|llega|demora|donde|horario|cuando|cuanto|hora|vagon|plataforma)\b/.test(t) && !/^(calle|carrera|avenida|diagonal|transversal)\b/.test(t))) return { que: 'ruta', rutas: c.rutas, cuando: /\b(pasa|viene|falta|llega|demora|donde|cuando|cuanto|hora|vagon|plataforma)\b/.test(t) };
      if (/\bcuanto\b.*\bllegar\b|\ba que hora lleg(o|amos)\b|\bdonde (me|nos) baj|\bproxima parada\b/.test(t)) return { que: 'viaje' };
      if (por) { const s = por[1] ? sitio(original.length - por[1].length) : ''; return { que: 'buses', en: /^(aqui|aca|aqui cerca|cerca|cerca de (mi|aqui)|esta parada|este paradero|esta estacion|mi|ahora|ya)?$/.test(llano(s)) ? '' : s }; }
      if (/\b(paradas?|paraderos?|estacion(es)?)\b.*\bcerca/.test(t) || /^(paradas?|paraderos?|(proximos )?buses)$/.test(t)) return { que: 'buses', en: '' };
      const dos = t.match(/^(.+?) (?:a|al|hasta) (.+)$/); if (dos) return { que: 'ir', desde: sitio(0, dos[1].length), hasta: sitio(original.length - dos[2].length), junto: sitio(0) };
    }
    return { que: 'ir', hasta: sitio(i0) };
  }
  return { entender, clave };
})();
if (typeof module === 'object') module.exports = Pedido;
