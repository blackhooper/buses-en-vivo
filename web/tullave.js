// Interpreta lo que contesta una tarjeta TuLlave por NFC. La app solo le manda órdenes de lectura.
// El formato de la tarjeta se conoce por el proyecto Paradero (licencia MIT, ver licencias.txt).
const TuLlave = (() => {
  // Elegir la aplicación, saldo, monedero, archivo con el número y los últimos 10 movimientos.
  const ORDENES = ['00A4040007D4100000030001', '904C000004', '00B0860042', '00A40000024200', ...Array.from({ length: 10 }, (_, i) => `00B2${(i + 1).toString(16).padStart(2, '0').toUpperCase()}242E`)];
  const TIPOS = { 1: 'Viaje', 2: 'Recarga', 4: 'Recarga anulada' };
  /** Bytes de una respuesta que terminó bien (9000), sin ese final. null si la tarjeta no la dio. */
  function cuerpo(h) { return /^([0-9A-F]{2})*9000$/i.test(h || '') ? (h.slice(0, -4).match(/../g) || []).map(x => parseInt(x, 16)) : null; }
  const numero = (b, a, z) => b.slice(a, z).reduce((n, x) => n * 256 + x, 0);
  const dec = x => (x >> 4) < 10 && (x & 15) < 10 ? (x >> 4) * 10 + (x & 15) : NaN; // dos cifras por byte
  function fecha(b) {
    const [siglo, ano, mes, dia, h, m, s] = b.slice(26, 33).map(dec);
    if (!(siglo >= 20 && siglo <= 21 && ano >= 0 && mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 && h < 24 && m < 60 && s < 60)) return '';
    const d = n => String(n).padStart(2, '0'); return `${d(siglo)}${d(ano)}-${d(mes)}-${d(dia)}T${d(h)}:${d(m)}`;
  }
  /** Devuelve {saldo, numero, movimientos} o {error, codigo}. El código sirve para reportar una falla y no lleva datos de la tarjeta. */
  function leer(r) {
    const codigo = r.slice(0, 5).map(h => (h || '').slice(-4) || '----').join(' '), falla = error => ({ error, codigo });
    if (!cuerpo(r[0])) return falla('no-tullave');
    const s = cuerpo(r[1]), m = cuerpo(r[2]), t = cuerpo(r[3]); if (!s || s.length < 4) return falla('sin-saldo');
    let saldo = numero(s, 0, 4); if (s.length >= 8) saldo += numero(s, 5, 8);
    if (m && m.length >= 8 && m[0] === 1) saldo -= numero(m, 4, 8);
    if (Math.abs(saldo) > 2e6) return falla('saldo-raro'); // muy por encima de lo que admite una tarjeta: mejor no mostrarlo
    const n = t && t.length >= 16 ? t.slice(8, 16).map(x => x.toString(16).padStart(2, '0')).join('') : '';
    const movimientos = r.slice(4, 14).map(cuerpo).filter(b => b && b.length >= 33).map(b => ({ tipo: TIPOS[b[0]] || 'Otro movimiento', suma: b[0] === 2, fecha: fecha(b), valor: numero(b, 11, 14), queda: numero(b, 3, 6) })).filter(x => x.fecha || x.valor || x.queda);
    return { saldo, numero: /^\d{16}$/.test(n) && +n ? n : '', movimientos };
  }
  const grupos = n => n.replace(/(\d{4})(?=\d)/g, '$1 ');
  return { ORDENES, leer, grupos };
})();
if (typeof module === 'object') module.exports = TuLlave;
