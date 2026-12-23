// En qué vagón para cada ruta. Los datos oficiales nombran cada punto de parada de una estación como "Calle 72 A - 4 ó 6".
// La letra es el vagón: A es el vagón 1 de los boletines de TransMilenio, B el 2 y así. Se comprobó con boletines de varias estaciones (pruebas/vagones.js).
// No se halló qué significan los números, así que no se muestran.
function crearVagones(base) {
  const LARGO = 66, KY = 110574, KX = 110950, seguras = new Map(); // un vagón mide menos de 66 m entre sus puntos de parada
  const partir = i => { const p = base.paradas[i], m = p[4] >= 0 && p[0].match(/^(.*?)\s+([A-H])\s*-?\s*\d/); return m ? { nombre: m[1], letra: m[2] } : null; };
  /** En unas pocas estaciones la misma letra aparece en dos plataformas alejadas: ahí no basta para saber a dónde ir. */
  function seguraEn(e) {
    if (!seguras.size) {
      const grupos = new Map();
      base.paradas.forEach((p, i) => { const m = partir(i); if (!m) return; const k = p[4] + m.letra; grupos.has(k) ? grupos.get(k).push(p) : grupos.set(k, [p]); seguras.set(p[4], true); });
      for (const v of grupos.values()) for (const a of v) for (const b of v) if (Math.hypot((a[1] - b[1]) * KY, (a[2] - b[2]) * KX) > LARGO) seguras.set(a[4], false);
    }
    return !!seguras.get(e);
  }
  /** {nombre, letra}: el nombre sin el punto de parada, y la letra del vagón o '' si no es seguro. null si la parada no es de este tipo. */
  return i => { const m = partir(i); return m && { nombre: m.nombre, letra: seguraEn(base.paradas[i][4]) ? m.letra : '' }; };
}
if (typeof module === 'object') module.exports = crearVagones;
