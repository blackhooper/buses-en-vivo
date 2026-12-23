// Busca direcciones de Bogotá y Soacha, barrios y lugares dentro del celular. Lo que se escribe no sale del teléfono.
function crearDirecciones(datos) {
  const llano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const VIAS = [['C', 'avenida calle|av\\.? (?:calle|cll?|cl)|calle|cll|cl|ac'], ['K', 'avenida (?:carrera|cra)|av\\.? (?:carrera|cra|kra?|cr)|carrera|cra|kra|kr|cr|ak'], ['D', 'diagonal|diag|dg'], ['T', 'transversal|transv|trans|tv|tr']];
  const LETRA = { C: 'Calle', K: 'Carrera', D: 'Diagonal', T: 'Transversal' };
  const NOMBRES = [['(?:av(?:enida|\\.)? )?caracas', 'carrera 14'], ['(?:av(?:enida|\\.)?) boyaca', 'carrera 72'], ['(?:av(?:enida|\\.)?) 68', 'carrera 68'], ['(?:av(?:enida|\\.)?) (?:ciudad de )?cali', 'carrera 86'], ['(?:av(?:enida|\\.)?) (?:el ?dorado)', 'calle 26'], ['(?:carrera )?septima', 'carrera 7'], ['(?:carrera )?decima', 'carrera 10'], ['nqs', 'carrera 30'], ['(?:autopista|auto) ?norte|autonorte', 'carrera 45']];
  const NUM = '(\\d{1,3})(?: ?([a-z])(?=bis|[^a-z]|$))?(?: ?bis(?: ?([a-z])(?![a-z]))?)?', bis = s => /bis/.test(s);

  /** "Cra 7 No. 32-16 sur" → {via: 'K7', cruce: '32', placa: 16, sur: true}. null si no parece una dirección. */
  function interpretar(texto) {
    let s = ' ' + llano(texto).replace(/[.,;°º]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    for (const [n, v] of NOMBRES) s = s.replace(new RegExp(` (?:${n.replace(/\\\./g, '')}) `), ` ${v} `);
    const sur = / sur /.test(s) || /\dsur /.test(s), este = / este /.test(s) || /\deste /.test(s);
    s = s.replace(/(\d) ?(sur|este)(?= )/g, '$1 ').replace(/ (sur|este|bogota|soacha)(?= )/g, ' ').replace(/ (y|con|x|esquina|numero|num|nro|no|n) | ?# ?/g, ' # ').replace(/\s+/g, ' ');
    let tipo, resto;
    for (const [t, r] of VIAS) { const m = s.match(new RegExp(`^ (?:${r.replace(/\\\.\?/g, '')}) ?(?=\\d)`)); if (m) { tipo = t; resto = s.slice(m[0].length); break; } }
    if (!tipo) return null;
    const a = resto.match(new RegExp(`^${NUM}`)); if (!a) return null;
    const via = tipo + clave(a); resto = resto.slice(a[0].length).replace(/^[ #-]+/, '');
    for (const [t, r] of VIAS) { const m = resto.match(new RegExp(`^(?:${r.replace(/\\\.\?/g, '')}) ?(?=\\d)`)); if (m) { resto = resto.slice(m[0].length); break; } }
    const b = resto.match(new RegExp(`^${NUM}`)); if (!b) return { via, sur, este };
    const p = resto.slice(b[0].length).match(/^[ -]+(\d{1,3})(?!\d)/);
    return { via, cruce: clave(b), placa: p ? +p[1] : null, sur, este };
  }
  const clave = m => +m[1] + (m[2] || '').toUpperCase() + (bis(m[0]) ? 'b' + (m[3] || '').toUpperCase() : '');
  const bonito = c => c.replace(/b([A-Z]?)$/, (_, l) => ' Bis' + (l ? ' ' + l : ''));
  function numeros(s) { const r = []; let i = 0; while (i < s.length) { let v = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << d; d += 5; } while (c >= 32); r.push(v & 1 ? ~(v >> 1) : v >> 1); } return r; }

  function puntos(texto, q, cerca) {
    const n = numeros(texto), lista = [];
    for (let i = 0; i < n.length; i += 7) {
      const [la, lo, dla, dlo, baja, alta, marca] = n.slice(i, i + 7), t = q.placa === null || alta <= baja ? 0 : Math.min(1, Math.max(0, (q.placa - baja) / (alta - baja))), este = marca & 1, zona = datos.zonas[marca >> 2], sur = marca >> 1 & 1 || +(/[KT]/.test(q.via[0]) && zona !== 'Soacha' && la + 46000 < 45830); // ahí todo Bogotá es sur
      // Las calles sur y las carreras este son otras vías. En las carreras el "sur" a veces falta en los datos.
      if (/[CD]/.test(q.via[0]) ? q.sur && !sur : q.este && !este) continue;
      const lado = (sur || q.sur ? ' Sur' : '') + (este || q.este ? ' Este' : '');
      lista.push({ nombre: `${LETRA[q.via[0]]} ${bonito(q.via.slice(1))}${q.placa === null ? ` con ${/[CD]/.test(q.via[0]) ? 'Carrera' : 'Calle'} ${bonito(q.cruce)}` : ` # ${bonito(q.cruce)}-${String(q.placa).padStart(2, '0')}`}${lado}`, lat: (la + 46000 + dla * t) / 1e4, lon: (lo - 741000 + dlo * t) / 1e4, tipo: `${cerca ? 'Cerca de esa dirección' : q.placa === null ? 'Esquina' : 'Dirección'} · ${zona}`, orden: (sur != q.sur) * 2 + (este != q.este) });
    }
    return lista;
  }
  function direccion(texto) {
    const q = interpretar(texto); if (!q || !q.cruce) return { entendida: !!q, lista: [] };
    const cruces = via => (datos.calles[via] || '').split(',').filter(Boolean).map(x => { const k = x.indexOf(';'); return [x.slice(0, k), x.slice(k + 1)]; });
    const todos = cruces(q.via), exacta = todos.find(c => c[0] === q.cruce);
    let lista = exacta ? puntos(exacta[1], q, false) : [];
    if (!lista.length) { // esa cuadra no está: la más parecida, si es vecina
      const n = parseInt(q.cruce);
      for (const [, c] of todos.map(c => [Math.abs(parseInt(c[0]) - n), c]).filter(v => v[0] <= 1).sort((a, b) => a[0] - b[0])) { lista = puntos(c[1], q, true); if (lista.length) break; }
    }
    return { entendida: true, lista: lista.sort((a, b) => a.orden - b.orden).slice(0, 4).map(({ orden, ...x }) => x) };
  }

  let indice; const PRINCIPAL = /^(Barrio|Centro com|Hospital|Universidad|Museo|Parque$|Plaza|Biblioteca|Estadio|Aeropuerto)/;
  function lugares(texto) {
    const q = llano(texto).trim(), palabras = q.split(/\s+/); if (q.length < 3) return [];
    indice = indice || datos.lugares.map(l => ' ' + llano(l[0]).replace(/[^a-z0-9ñ]+/g, ' '));
    const r = [];
    indice.forEach((s, i) => { if (palabras.every(p => s.includes(' ' + p))) r.push([(s.trim() === q ? 0 : s.startsWith(' ' + q) ? 60 : 90) + (PRINCIPAL.test(datos.clases[datos.lugares[i][1]]) ? 0 : 60) + s.length, i]); });
    return r.sort((a, b) => a[0] - b[0]).slice(0, 25).map(([, i]) => { const l = datos.lugares[i]; return { nombre: l[0], lat: l[2], lon: l[3], tipo: datos.clases[l[1]] }; });
  }
  return { interpretar, direccion, lugares };
}
if (typeof module === 'object') module.exports = crearDirecciones;
