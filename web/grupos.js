// TransMilenio publica una misma ruta con varios códigos: mañana y tarde, últimos buses, ciclovía. Aquí se juntan para mostrarla una sola vez.
/** Son la misma si comparten servicio, letrero y destino. En alimentadores y SITP, que van y vuelven, también la que solo hace uno de los sentidos.
 *  partesDe(ruta): los destinos ya limpios. Devuelve, para cada posición de la lista, las posiciones de su grupo con la principal de primera. */
function crearGrupos(rutas, partesDe) {
  const clase = r => r[3] === 6 ? 1 : r[3], raro = r => /ciclov[ií]a|festivo|extensi[oó]n/i.test(r[2]) ? 1 : 0;
  const igual = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(ciclovia|festivo|extension|am|pm|estacion|est|portal|br)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const sinLetrero = (r, s) => { const l = r[6].find(x => s.startsWith(x + ' ')); return l ? s.slice(l.length + 1) : s; };
  const partes = rutas.map(r => new Set(partesDe(r).map(s => igual(sinLetrero(r, s))).filter(Boolean))), paradas = rutas.map(r => new Set(r[5])), cajas = new Map(), de = [];
  const dentro = (a, b) => [...a].every(x => b.has(x)), parecidas = (a, b) => [...a].filter(x => b.has(x)).length >= Math.min(a.size, b.size) / 2;
  rutas.forEach((r, i) => { const k = clase(r) + '|' + [...r[6]].sort().join(); if (!cajas.has(k)) cajas.set(k, []); cajas.get(k).push(i); });
  for (const caja of cajas.values()) {
    const grupos = []; caja.sort((a, b) => raro(rutas[a]) - raro(rutas[b]) || partes[b].size - partes[a].size || paradas[b].size - paradas[a].size || a - b);
    for (const i of caja) {
      const g = grupos.find(([m]) => partes[i].size === partes[m].size && dentro(partes[i], partes[m]) || clase(rutas[i]) !== 1 && partes[i].size < partes[m].size && dentro(partes[i], partes[m]) && parecidas(paradas[i], paradas[m]));
      g ? g.push(i) : grupos.push([i]);
    }
    for (const g of grupos) for (const i of g) de[i] = i === g[0] ? g : [g[0], ...g.slice(1)];
  }
  return de;
}
if (typeof module === 'object') module.exports = crearGrupos;
