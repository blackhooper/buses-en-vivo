// En qué vagón para cada ruta. Los datos oficiales nombran cada punto de parada de una estación como "Calle 72 A - 4 ó 6".
// La letra es el vagón: A es el vagón 1 de los boletines y los letreros, B el 2 y así. Se comprobó con boletines de varias estaciones (pruebas/vagones.js).
// No se halló qué significan los números, así que no se muestran.
function crearVagones(base, accesos = {}) {
  const LARGO = 66, KY = 110574, KX = 110950, seguras = new Map(); // un vagón mide menos de 66 m entre sus puntos de parada
  const partir = i => { const p = base.paradas[i], m = p[4] >= 0 && p[0].match(/^(.*?)\s+([A-H])\s*-?\s*\d/); return m ? { nombre: m[1], numero: String('ABCDEFGH'.indexOf(m[2]) + 1) } : null; };
  /** En unas pocas estaciones la misma letra aparece en dos plataformas alejadas: ahí no basta para saber a dónde ir. */
  function seguraEn(e) {
    if (!seguras.size) {
      const grupos = new Map();
      base.paradas.forEach((p, i) => { const m = partir(i); if (!m) return; const k = p[4] + m.numero; grupos.has(k) ? grupos.get(k).push(p) : grupos.set(k, [p]); seguras.set(p[4], true); });
      for (const v of grupos.values()) for (const a of v) for (const b of v) if (Math.hypot((a[1] - b[1]) * KY, (a[2] - b[2]) * KX) > LARGO) seguras.set(a[4], false);
    }
    return !!seguras.get(e);
  }
  const donde = i => { const m = partir(i), t = !m && base.paradas[i][4] >= 0 && base.paradas[i][0].match(/\sT-?(\d+)\s?([A-H]?)\.?$/); return m ? (seguraEn(base.paradas[i][4]) ? m.numero : '') : t ? 'T' + t[1] + t[2] : ''; };
  const RUMBOS = ['norte', 'oriente', 'sur', 'occidente'], rumbo = (x, y) => Math.abs(y) >= Math.abs(x) ? y > 0 ? 0 : 2 : x > 0 ? 1 : 3;
  /** Le pone a cada vagón una frase para encontrarlo. entradas: posiciones de accesos.json. */
  function guiar(r, entradas) {
    const n = r.length, a = r[0].extremo, b = r[n - 1].extremo, medio = i => n === 3 && i === 1 ? 'el del medio' : ''; r.entradas = entradas;
    const desde = (i, lado) => i === 0 ? `el primero, entrando por el ${lado}` : i === n - 1 ? `el del fondo, entrando por el ${lado}` : n === 3 ? 'el del medio' : `el ${i + 1}.º, entrando por el ${lado}`;
    const puente = entradas.find(x => x > 0 && x < n);
    r.forEach((u, i) => {
      u.guia = puente !== undefined && entradas.length === 1 ? i < puente ? `desde la entrada, hacia el ${a}${puente > 1 ? i === puente - 1 ? ', el primero' : i === 0 ? ', el del fondo' : '' : ''}` : `desde la entrada, hacia el ${b}${n - puente > 1 ? i === puente ? ', el primero' : i === n - 1 ? ', el del fondo' : '' : ''}`
        : entradas.length === 1 ? entradas[0] === 0 ? desde(i, a) : i === n - 1 ? `el primero, entrando por el ${b}` : i === 0 ? `el del fondo, entrando por el ${b}` : n === 3 ? 'el del medio' : `el ${n - i}.º, entrando por el ${b}`
          : entradas.length === 2 && (i === 0 || i === n - 1) ? `junto a la entrada del ${i ? b : a}` : i === 0 || i === n - 1 ? `lado ${i ? b : a}` : medio(i);
    });
  }
  /** Los vagones (o plataformas T de un portal) de una estación, en orden: [{nombre, extremo, lat, lon, lados: [{parada, hacia}]}].
   *  guia: cuál es, según por dónde se entra. extremo: en qué punta de la estación queda. entradas (en la lista): cuántos vagones hay antes de cada una. hacia: para dónde salen los buses de ese lado. patrones: recorridos, con sus paradas en [1]. */
  function deEstacion(e, patrones) {
    const v = new Map();
    base.paradas.forEach((p, i) => { const d = p[4] === e && donde(i); if (d) { v.has(d) || v.set(d, { nombre: d, lados: [] }); v.get(d).lados.push({ parada: i, x: 0, y: 0 }); } });
    const lado = new Map([...v.values()].flatMap(u => u.lados.map(l => [l.parada, l])));
    if (!lado.size) return [];
    for (const p of patrones) p[1].forEach((s, k) => { const l = lado.get(s), sig = l && base.paradas[p[1][k + 1]]; if (sig) { const x = (sig[2] - base.paradas[s][2]) * KX, y = (sig[1] - base.paradas[s][1]) * KY, m = Math.hypot(x, y) || 1; l.x += x / m; l.y += y / m; } });
    const r = [...v.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })), vagones = r.every(u => u.nombre.length === 1);
    for (const u of r) {
      u.lat = u.lados.reduce((t, l) => t + base.paradas[l.parada][1], 0) / u.lados.length; u.lon = u.lados.reduce((t, l) => t + base.paradas[l.parada][2], 0) / u.lados.length; u.extremo = '';
      // El eje de los buses en este vagón sale de todos sus lados juntos; cada lado va para una punta o para la otra.
      const eje = u.lados.reduce((t, l) => { const q = l.x * t[0] + l.y * t[1] < 0 ? -1 : 1; return [t[0] + q * l.x, t[1] + q * l.y]; }, [0, 0]), k = rumbo(...eje);
      for (const l of u.lados) { const d = l.x * eje[0] + l.y * eje[1]; l.hacia = vagones && d ? RUMBOS[d > 0 ? k : (k + 2) % 4] : ''; }
    }
    if (vagones && r.length > 1) { const a = r[0], b = r[r.length - 1], k = rumbo((a.lon - b.lon) * KX, (a.lat - b.lat) * KY); a.extremo = RUMBOS[k]; b.extremo = RUMBOS[(k + 2) % 4]; const [n, ...z] = accesos[base.estaciones[e][3]] || []; guiar(r, n === r.length ? z : []); }
    return r;
  }
  /** {nombre, numero}: el nombre sin el punto de parada, y el número del vagón o '' si no es seguro. null si la parada no es de este tipo. */
  const vagon = i => { const m = partir(i); return m && { nombre: m.nombre, numero: seguraEn(base.paradas[i][4]) ? m.numero : '' }; };
  vagon.deEstacion = deEstacion; return vagon;
}
if (typeof module === 'object') module.exports = crearVagones;
