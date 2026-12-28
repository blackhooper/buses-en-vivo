// El mapa propio: calles, parques, agua y barrios de Bogotá y Soacha dibujados en el celular desde calles.json, sin pedirle nada a nadie.
/** Datos de calles.json a figuras. Las coordenadas quedan en el plano de Leaflet con acercamiento 0. */
function crearMapaPropio(d) {
  const X = lon => (lon + 180) / 360 * 256, Y = lat => { const s = Math.sin(lat * Math.PI / 180); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256; };
  function puntos(s) {
    const v = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < s.length) { a += n(); b += n(); v.push(X(b / 1e5), Y(a / 1e5)); } return Float64Array.from(v);
  }
  const marco = (p, c = [1e9, 1e9, -1e9, -1e9]) => { for (let i = 0; i < p.length; i += 2) { c[0] = Math.min(c[0], p[i]); c[1] = Math.min(c[1], p[i + 1]); c[2] = Math.max(c[2], p[i]); c[3] = Math.max(c[3], p[i + 1]); } return c; };
  const zonas = t => (t ? t.split('\n') : []).map(s => { const a = s.split(' ').map(puntos); return { a, c: marco(a[0]) }; }), lineas = t => (t ? t.split('\n') : []).map(s => { const p = puntos(s); return { p, c: marco(p) }; });
  function abrir(c) { return { vias: (c.v ? c.v.split('\n') : []).map(s => { const i = s.indexOf(' '), j = s.indexOf(' ', i + 1), p = puntos(s.slice(j + 1)), n = +s.slice(i + 1, j); return { k: +s.slice(0, i), n: n < 0 ? '' : d.nombres[n], p, c: marco(p) }; }), verde: zonas(c.p), agua: zonas(c.a), rios: lineas(c.r), lugares: (c.l || []).map(([t, n, la, lo]) => ({ t, n, x: X(lo), y: Y(la) })), textos: new Map() }; }
  const listos = new Map(), [x0, y0, x1, y1] = d.zona, W = X(x0), E = X(x1), N = Y(y1), S = Y(y0);
  /** Los cuadros que tocan un rectángulo. De lejos hay uno solo, simplificado. */
  function cuadros(z, a, b, c, e) {
    const saca = (k, x) => { if (!x) return null; let q = listos.get(k); if (q) listos.delete(k); else q = abrir(x); listos.set(k, q); if (listos.size > 60) listos.delete(listos.keys().next().value); return q; };
    if (z < 14) return [saca('lejos', d.lejos)];
    const v = [], lon = x => x / 256 * 360 - 180, lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 256))) * 180 / Math.PI;
    for (let i = Math.floor((lon(a) - x0) / d.celda); i <= Math.floor((lon(c) - x0) / d.celda); i++) for (let j = Math.floor((lat(e) - y0) / d.celda); j <= Math.floor((lat(b) - y0) / d.celda); j++) v.push(saca(`${i},${j}`, d.cerca[`${i},${j}`]));
    return v.filter(Boolean);
  }
  // Ancho en píxeles de cada clase de vía con acercamiento 11 a 18, y desde cuál lleva nombre.
  const ANCHO = [[2, 2.5, 3.5, 5, 7, 10, 15, 24], [1.4, 2, 3, 4.5, 6, 9, 14, 22], [1, 1.5, 2.4, 3.5, 5, 8, 12, 20], [0, .8, 1.5, 2.6, 4, 6.5, 10, 17], [0, 0, 0, 1.1, 2.2, 4.5, 8, 14], [0, 0, 0, .8, 1.4, 3, 6, 10]], NOMBRE = [13, 14, 14, 15, 16, 17];
  const ancho = (k, z) => ANCHO[k][Math.max(0, Math.min(7, z - 11))] * (z > 18 ? 1.6 : z < 11 ? .7 : 1);
  const LUGAR = [{ z: [16, 20], t: 11, tono: 'letra' }, { z: [16, 20], t: 11, tono: 'letraVerde' }, { z: [14, 17], t: 12, tono: 'barrio' }, { z: [12, 14], t: 13, tono: 'barrio' }, { z: [9, 13], t: 13, tono: 'letra' }];
  /** Dónde va cada nombre en un cuadro: siempre en el mismo sitio, para que no se corte entre un pedazo del mapa y el siguiente. */
  function textos(c, z, mide, escala) {
    const llave = z + '|' + escala; if (c.textos.has(llave)) return c.textos.get(llave); const e = 2 ** z, v = [], cajas = [], usados = new Map();
    const cabe = (x, y, w, h) => !cajas.some(b => Math.abs(b[0] - x) < b[2] + w && Math.abs(b[1] - y) < b[3] + h);
    for (const l of [...c.lugares].sort((a, b) => b.t - a.t)) {
      const g = LUGAR[l.t]; if (z < g.z[0] || z > g.z[1]) continue; const t = g.t * escala, renglones = []; for (const w of l.n.split(' ')) { const u = renglones[renglones.length - 1]; if (u && (u + ' ' + w).length <= 16) renglones[renglones.length - 1] = u + ' ' + w; else renglones.push(w); }
      const w = Math.max(...renglones.map(r => mide(r, t))) / 2 + 6, h = renglones.length * t * .6 + 4, x = l.x * e, y = l.y * e; if (!cabe(x, y, w, h)) continue; cajas.push([x, y, w, h]); v.push({ x, y, r: 0, t, renglones, tono: g.tono, w, h });
    }
    for (const l of [...c.vias].sort((a, b) => a.k - b.k)) {
      if (!l.n || z < NOMBRE[l.k]) continue; const t = (l.k < 3 ? 12 : 11) * escala, w = mide(l.n, t) + 10, p = l.p, sitios = usados.get(l.n) || []; let i = 0;
      while (i < p.length - 2) { // un tramo casi recto donde quepa el nombre
        const g0 = Math.atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]); let j = i, largo = 0;
        while (j < p.length - 2) { const g = Math.atan2(p[j + 3] - p[j + 1], p[j + 2] - p[j]); let q = Math.abs(g - g0); if (q > Math.PI) q = 2 * Math.PI - q; if (q > .16) break; largo += Math.hypot(p[j + 2] - p[j], p[j + 3] - p[j + 1]) * e; j += 2; }
        if (largo >= w) {
          for (let n = Math.max(1, Math.floor(largo / 420)), q = 0; q < n; q++) {
            const f = (q + .5) / n, x = (p[i] + (p[j] - p[i]) * f) * e, y = (p[i + 1] + (p[j + 1] - p[i + 1]) * f) * e; let r = Math.atan2(p[j + 1] - p[i + 1], p[j] - p[i]); if (r > Math.PI / 2) r -= Math.PI; if (r <= -Math.PI / 2) r += Math.PI;
            const a = Math.abs(Math.cos(r)) * w / 2 + 7, b = Math.abs(Math.sin(r)) * w / 2 + 7; if (sitios.some(s => Math.hypot(s[0] - x, s[1] - y) < 260) || !cabe(x, y, a, b)) continue;
            sitios.push([x, y]); cajas.push([x, y, a, b]); v.push({ x, y, r, t, renglones: [l.n], tono: 'letra', w: a, h: b });
          }
        }
        i = Math.max(j, i + 2);
      }
      usados.set(l.n, sitios);
    }
    if (c.textos.size > 3) c.textos.clear(); c.textos.set(llave, v); return v;
  }
  /** Dibuja un pedazo de lado píxeles, con la esquina en (ox, oy) del plano con acercamiento z. */
  function dibujar(g, z, ox, oy, lado, C, letra, escala = 1) {
    const e = 2 ** z, a = ox / e, b = oy / e, c = (ox + lado) / e, f = (oy + lado) / e, m = 14 / e, toca = q => q[0] < c + m && q[2] > a - m && q[1] < f + m && q[3] > b - m, v = cuadros(z, a - m, b - m, c + m, f + m);
    const traza = p => { let ux = 1e9, uy = 1e9; const n = p.length - 2; for (let i = 0; i <= n; i += 2) { const x = p[i] * e - ox, y = p[i + 1] * e - oy; if (!i) g.moveTo(x, y); else if (i === n || Math.abs(x - ux) + Math.abs(y - uy) > 1) g.lineTo(x, y); else continue; ux = x; uy = y; } };
    g.fillStyle = C.fondo; g.fillRect(0, 0, lado, lado); g.lineJoin = g.lineCap = 'round';
    for (const [k, tono] of [['verde', C.verde], ['agua', C.agua]]) { g.fillStyle = tono; g.beginPath(); for (const q of v) for (const s of q[k]) if (toca(s.c)) for (const r of s.a) { traza(r); g.closePath(); } g.fill('evenodd'); }
    g.strokeStyle = C.agua; g.lineWidth = z > 15 ? 3 : z > 13 ? 1.6 : 1; g.beginPath(); for (const q of v) for (const s of q.rios) if (toca(s.c)) traza(s.p); g.stroke();
    const clases = [[], [], [], [], [], []]; for (const q of v) for (const s of q.vias) if (toca(s.c)) clases[s.k].push(s);
    for (const borde of [true, false]) for (let k = 5; k >= 0; k--) {
      const w = ancho(k, z); if (!w || !clases[k].length || borde && (z < 14 || w < 2)) continue;
      g.strokeStyle = borde ? C.borde[k] : C.via[k]; g.lineWidth = borde ? w + 1.6 : w; g.beginPath(); for (const s of clases[k]) traza(s.p); g.stroke();
    }
    const mide = (t, n) => { g.font = `600 ${n}px ${letra}`; return g.measureText(t).width; }; g.textAlign = 'center'; g.textBaseline = 'middle';
    // Los nombres de los cuadros vecinos también, porque pueden asomarse.
    const lejos = 90 / e; for (const q of cuadros(z, a - lejos, b - lejos, c + lejos, f + lejos)) for (const t of textos(q, z, mide, escala)) {
      if (t.x + t.w < ox || t.x - t.w > ox + lado || t.y + t.h < oy || t.y - t.h > oy + lado) continue;
      g.save(); g.translate(t.x - ox, t.y - oy); g.rotate(t.r); g.font = `600 ${t.t}px ${letra}`; g.strokeStyle = C.halo; g.lineWidth = 3; g.fillStyle = C[t.tono];
      t.renglones.forEach((r, i) => { const y = (i - (t.renglones.length - 1) / 2) * t.t * 1.15; g.strokeText(r, 0, y); g.fillText(r, 0, y); }); g.restore();
    }
  }
  return { dibujar, zona: [[y0, x0], [y1, x1]], dentro: (z, ox, oy, lado) => { const e = 2 ** z; return ox < E * e && ox + lado > W * e && oy < S * e && oy + lado > N * e; } };
}

/** Los colores del mapa. Cada estilo es una fila más. */
const ESTILOS_MAPA = {
  claro: { fondo: '#f1f0eb', verde: '#cfe5c0', agua: '#a6cfe9', via: ['#ffd27a', '#ffecb3', '#ffffff', '#ffffff', '#ffffff', '#f7e9e4'], borde: ['#cf9c3a', '#d3bd7a', '#c3c1ba', '#cbc9c2', '#d5d3cd', '#dccbc4'], letra: '#3c4552', letraVerde: '#2f6a2a', barrio: '#6b5b7b', halo: '#ffffffe0' },
  'contraste-claro': { fondo: '#ffffff', verde: '#e3f2da', agua: '#c4e4f6', via: ['#9d9d9d', '#b4b4b4', '#cacaca', '#d6d6d6', '#e0e0e0', '#eaeaea'], borde: ['#3a3a3a', '#4a4a4a', '#5e5e5e', '#767676', '#8a8a8a', '#8a8a8a'], letra: '#000000', letraVerde: '#0b3d12', barrio: '#3b1d52', halo: '#ffffff' },
  'contraste-oscuro': { fondo: '#000000', verde: '#0f2a15', agua: '#0a2f47', via: ['#8c8c8c', '#707070', '#5c5c5c', '#4c4c4c', '#404040', '#363636'], borde: ['#000000', '#000000', '#000000', '#000000', '#000000', '#000000'], letra: '#ffffff', letraVerde: '#b6f2bd', barrio: '#e3d3f7', halo: '#000000' },
  oscuro: { fondo: '#1b2027', verde: '#1f3327', agua: '#1a3a52', via: ['#7a6330', '#575038', '#464d57', '#3c434d', '#353c45', '#38343a'], borde: ['#15191e', '#15191e', '#15191e', '#15191e', '#15191e', '#15191e'], letra: '#c3ccd7', letraVerde: '#8fcf9a', barrio: '#b3a6c9', halo: '#14181ee0' }
};
/** La capa para Leaflet. Dibuja un pedazo por cuadro de pantalla, para no trabar el movimiento. */
function capaPropia(mapa, estilo, escala) {
  if (!mapa.getPane('propio')) mapa.createPane('propio').style.zIndex = 200;
  let propio = null; const cola = []; let andando = false;
  const sigue = () => { let x; while ((x = cola.shift()) && x.t._fuera); if (!x) { andando = false; return; } x.hacer(); requestAnimationFrame(sigue); };
  const Capa = L.GridLayer.extend({
    createTile({ x, y, z }, listo) {
      const t = document.createElement('canvas'), n = Math.min(2, window.devicePixelRatio || 1); t.width = t.height = 256 * n;
      cola.push({ t, hacer: () => { const g = t.getContext('2d', { alpha: false }), C = ESTILOS_MAPA[estilo()]; g.scale(n, n); if (propio.dentro(z, x * 256, y * 256, 256)) propio.dibujar(g, z, x * 256, y * 256, 256, C, getComputedStyle(document.body).fontFamily, escala()); else { g.fillStyle = C.fondo; g.fillRect(0, 0, 256, 256); } listo(null, t); } });
      if (!andando) { andando = true; requestAnimationFrame(sigue); } return t;
    }
  });
  const capa = new Capa({ pane: 'propio', maxZoom: 19, attribution: '© OpenStreetMap, Overture Maps', updateWhenZooming: false, updateWhenIdle: true, keepBuffer: 1 });
  capa.on('tileunload', e => { e.tile._fuera = true; });
  /** Baja o lee los datos la primera vez que hacen falta. */
  capa.cargar = async () => { if (!propio) propio = crearMapaPropio(await (await fetch('calles.json')).json()); return capa; };
  return capa;
}
if (typeof module === 'object') module.exports = { crearMapaPropio, ESTILOS_MAPA };
