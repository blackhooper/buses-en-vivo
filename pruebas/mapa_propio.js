// El mapa propio: que los datos abran, que cada cuadro se dibuje y que los nombres salgan en el mismo sitio en pedazos vecinos.
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/', { crearMapaPropio, ESTILOS_MAPA } = require(W + 'mapa-propio.js'), datos = JSON.parse(fs.readFileSync(W + 'calles.json')), m = crearMapaPropio(datos);
/** Un lienzo de mentira que anota dónde quedan los textos y si alguna coordenada no es un número. */
function lienzo() { const t = []; let x = 0, y = 0, n = 0; const ver = (...v) => { n++; assert(v.every(Number.isFinite)); }; return { t, pasos: () => n, moveTo: ver, lineTo: ver, closePath() {}, beginPath() {}, fill() {}, stroke() {}, fillRect: ver, save() {}, restore() {}, rotate: ver, translate(a, b) { ver(a, b); x = a; y = b; }, measureText: s => ({ width: s.length * 6 }), strokeText() {}, fillText(s) { t.push([s, x, y]); } }; }
const px = (lat, lon, z) => { const s = Math.sin(lat * Math.PI / 180), e = 256 * 2 ** z; return [(lon + 180) / 360 * e, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * e]; };
for (const c of Object.values(datos.cerca)) for (const s of (c.v || '').split('\n').filter(Boolean)) { const [k, n, p] = s.split(' '); assert(+k >= 0 && +k <= 5 && +n < datos.nombres.length && p.length > 3); }
let nombres = 0;
for (const z of [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]) for (const [la, lo] of [[4.6577, -74.0775], [4.58, -74.21], [4.75, -74.04]]) {
  const [x, y] = px(la, lo, z).map(v => Math.floor(v / 256) * 256), a = lienzo(), b = lienzo(); m.dibujar(a, z, x, y, 256, ESTILOS_MAPA.claro, 'x'); m.dibujar(b, z, x + 256, y, 256, ESTILOS_MAPA.claro, 'x'); assert(a.pasos() > 1); nombres += a.t.length;
  for (const [s, i, j] of a.t) if (i > 256 && i < 400) for (const [r, u, v] of b.t) if (r === s && Math.hypot(u + 256 - i, v - j) < 60) assert(Math.abs(u + 256 - i) < .01 && Math.abs(v - j) < .01, `${s} no coincide`);
}
assert(nombres > 60); for (const n of ['Av. Carrera 30', 'Av. Calle 26', 'Calle 72']) assert(datos.nombres.includes(n), n);
const fuera = px(4.0, -75.5, 14); assert(!m.dentro(14, ...fuera, 256)); assert(m.dentro(14, ...px(4.65, -74.08, 14), 256)); console.log('mapa propio bien,', nombres, 'nombres');
