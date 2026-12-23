// Mide cuánto tarda en aparecer un cierre en el reporte de la Alcaldía y en los avisos de TransMilenio. No usa la app ni avisa a nadie.
// Guarda horas, lugares, estaciones y enlace; nunca el texto de la página. Uso: node medir_cierres.js CARPETA
const fs = require('fs'), path = require('path'), crypto = require('crypto'), base = require('../web/rutas.json');
const leerAvisos = new Function(fs.readFileSync(path.join(__dirname, '../web/feed.js'), 'utf8') + ';return leerAvisos')(); // el mismo lector de la app
const SITIO = 'https://bogota.gov.co', MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const plano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), clave = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
const bogota = (ms = Date.now()) => new Date(ms - 5 * 36e5).toISOString().slice(0, 19), unicos = l => [...new Set(l)];
async function traer(url) { const r = await fetch(url, { signal: AbortSignal.timeout(40000), headers: { 'user-agent': 'Mozilla/5.0 (compatible)' } }); if (!r.ok) throw Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); }

/** Enlace del reporte del día. La dirección cambia de forma, así que se busca por el día y el mes. */
function enlaceDe(html, hoy) {
  const [a, m, d] = hoy.split('-').map(Number), r = new RegExp(`(?:^|-)0?${d}-(?:de-)?${MESES[m - 1]}(?:-|$)`);
  return unicos([...html.matchAll(/href="([^"#?]+)"/g)].map(x => x[1])).find(u => u.includes(`/${a}-`) && /movilidad.*(vivo|hoy)|(vivo|hoy).*movilidad/.test(u) && r.test(u.split('/').pop()));
}
const estaciones = base.estaciones.map(e => e[0].split(/ [-–] /)[0].trim()).filter(n => n.length > 4).map(n => [n, new RegExp(`(?:^|[^a-z0-9])${plano(n).replace(/\bav\b\.?/g, 'avenida').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`)]);
/** Solo cuenta lo que se nombra como estación o portal: "av. Boyacá" es una vía, no la estación Boyacá. */
const entera = s => s.replace(/\bav\b\.?/g, 'avenida');
function estacionesEn(texto) {
  const t = entera(texto), nombradas = [...t.matchAll(/\bestacion(?:es)?\b([^.;\n]*)/g)].map(m => m[1].replace(/\b(?:con|sobre|en) (?:la )?(?:avenida|calle|carrera)\b.*$/, '')).join('\n');
  return estaciones.filter(([n, r]) => { const d = /^Portal /.test(n) ? t : nombradas, m = d.match(r); return m && !/\bavenida$/.test(d.slice(0, m.index).trim()); }).map(e => e[0]).slice(0, 12);
}
/** Cada "Corte" del reporte: hora del dato, lugares, estaciones y de qué trata. */
function cortes(html) {
  const cuerpo = html.slice(html.indexOf('v2024-article__title')).split('related-links')[0], lineas = cuerpo.replace(/&nbsp;/g, ' ').replace(/<(h[1-6])[^>]*>/g, '\n#').replace(/<(p|li|br|div|\/h[1-6])[^>]*>/g, '\n').replace(/<[^>]+>/g, '').split('\n').map(s => s.trim()).filter(Boolean);
  const v = []; let titulo = '', x = null;
  for (const l of lineas) {
    if (l[0] === '#') { titulo = l.slice(1); x = null; continue; }
    const m = l.match(/^corte:?\s*(\d{1,2})[:.](\d{2})\s*([ap])\.?\s*m/i);
    if (m) { v.push(x = { hora: `${String(m[1] % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0)).padStart(2, '0')}:${m[2]}`, titulo, texto: '' }); continue; }
    if (x) x.texto += l + '\n';
  }
  return v.map(({ hora, titulo, texto }) => {
    const t = plano(titulo + '\n' + texto), via = '(?:calle|carrera|avenida|av\\.?|autopista|diagonal|transversal|nqs|autonorte)(?: (?!con |entre |y |a )[a-z]+)?(?: \\d+[a-z]?)?(?: (?:sur|bis|este|norte))?';
    return { hora, lugares: unicos([...t.matchAll(new RegExp(`${via}(?: (?:con|entre|y|a la altura de) (?:la )?${via})?`, 'g'))].map(m => m[0].trim()).filter(s => s.includes(' ') || s === 'nqs')).slice(0, 6), estaciones: estacionesEn(t),
      temas: unTema([['cierre', /cierr|cerrad|bloque/], ['protesta', /manifest|protest|marcha|planton/], ['desvio', /desv/], ['siniestro', /siniestro|accidente|choque|volc/], ['reapertura', /reapert|reabr|se restablec|normaliza|habilitad|retoma|finaliza/]].filter(([, r]) => r.test(t)).map(x => x[0])), clave: clave(titulo + hora + texto) };
  });
}
/** Con varios temas en un mismo corte no se sabe qué pasó. */
const unTema = l => l.length > 1 ? 'sin definir' : l;
/** El reporte puede traer una hora que todavía no ha llegado: la fila se guarda, sin corregirla. */
const evento = (hora, leido) => hora > leido.slice(11, 16) ? 'nuevo, hora dudosa' : 'nuevo';
const celda = s => { s = String(Array.isArray(s) ? s.join(' | ') : s ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

async function medir(carpeta) {
  const leido = bogota(), hoy = leido.slice(0, 10), en = f => path.join(carpeta, f), estado = fs.existsSync(en('estado.json')) ? JSON.parse(fs.readFileSync(en('estado.json'))) : { cortes: {}, avisos: null, enlace: '' }, filas = []; let alcaldia = '', avisos = '';
  const anotar = o => filas.push(['leido', 'fuente', 'evento', 'hora_dato', 'lugares', 'estaciones', 'temas', 'rutas', 'enlace', 'clave'].map(k => celda(k === 'leido' ? leido : o[k])).join(','));
  try {
    if (!estado.enlace || estado.dia !== hoy) { estado.dia = hoy; estado.enlace = ''; estado.cortes = {}; for (const p of ['/mi-ciudad/movilidad', '/tag/marchas']) if (!estado.enlace) estado.enlace = enlaceDe((await traer(SITIO + p)).toString(), hoy) || ''; }
    if (!estado.enlace) alcaldia = 'sin reporte del dia';
    else {
      const url = new URL(estado.enlace, SITIO).href, v = cortes((await traer(url)).toString()); alcaldia = `${v.length} cortes`;
      for (const c of v) if (!estado.cortes[c.clave]) { estado.cortes[c.clave] = leido; anotar({ ...c, fuente: 'alcaldia', evento: evento(c.hora, leido), hora_dato: `${hoy}T${c.hora}`, enlace: url }); }
    }
  } catch (e) { alcaldia = `falla: ${e.message}`; }
  try {
    const b = await traer('https://gtfs.transmilenio.gov.co/alerts.pb'), f = leerAvisos(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), antes = estado.avisos, ya = {}; avisos = `${f.avisos.length} avisos`;
    if (f.avisos.length || !antes) { // de madrugada llega vacío: eso no es que los retiren
      const nombre = new Map(base.rutas.map(r => [r[0], r[1]])), sitio = new Map([...base.estaciones.map(e => [e[3], e[0]]), ...base.paradas.map(p => [p[5], p[4] >= 0 ? base.estaciones[p[4]][0] : p[0]])]);
      for (const a of f.avisos) { const k = clave(JSON.stringify([a.titulo, a.detalle, a.efecto, a.periodos])); (ya[k] = ya[k] || { r: [], s: [], a }).r.push(...a.rutas); ya[k].s.push(...a.paradas); }
      for (const k in ya) if (!antes || !antes[k]) { const { a, r, s } = ya[k], d = a.periodos.map(p => p.desde).filter(Boolean)[0]; anotar({ fuente: 'transmilenio', evento: antes ? 'nuevo' : 'ya estaba', hora_dato: d ? bogota(d * 1000).slice(0, 16) : '', estaciones: unicos(s.map(x => sitio.get(x) || x)).slice(0, 12), temas: `efecto ${a.efecto} causa ${a.causa}`, rutas: unicos(r.map(x => nombre.get(x) || x)).slice(0, 20), enlace: 'alerts.pb', clave: k }); }
      for (const k in antes || {}) if (!ya[k]) anotar({ fuente: 'transmilenio', evento: 'retirado', enlace: 'alerts.pb', clave: k });
      estado.avisos = Object.fromEntries(Object.keys(ya).map(k => [k, antes && antes[k] || leido]));
    }
  } catch (e) { avisos = `falla: ${e.message}`; }
  const sumar = (f, cab, l) => { if (!fs.existsSync(en(f))) fs.writeFileSync(en(f), cab + '\n'); if (l.length) fs.appendFileSync(en(f), l.join('\n') + '\n'); };
  sumar('cierres.csv', 'leido,fuente,evento,hora_dato,lugares,estaciones,temas,rutas,enlace,clave', filas); sumar('pasadas.csv', 'leido,alcaldia,transmilenio', [[leido, alcaldia, avisos].map(celda).join(',')]);
  fs.writeFileSync(en('estado.json'), JSON.stringify(estado)); console.log(leido, alcaldia, '/', avisos, '/', filas.length, 'filas nuevas');
}
if (require.main === module) medir(process.argv[2]); else module.exports = { enlaceDe, cortes, evento };
