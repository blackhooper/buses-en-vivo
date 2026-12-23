// Qué transbordo queda según los últimos movimientos de la tarjeta.
// Reglas de TransMilenio y TuLlave (datos.tarifa en servicios.json): hasta 2 transbordos a $0 en la ventana que abre el pasaje pagado, solo con tarjeta personalizada.
// No hay transbordo de TransMilenio a TransMilenio, ni de TransMilenio a SITP y otra vez a TransMilenio, ni en la misma ruta o el mismo paradero.
const Transbordo = (() => {
  const MINUTO = 60000, PASAJE = 1000; // por debajo de esto no es un pasaje completo sino un transbordo
  const ms = f => Date.parse(f + ':00-05:00');
  /** movimientos: del más nuevo al más viejo. Devuelve {estado, paga, vence, usados}: 'hay', 'dudoso', 'vencido', 'usados', 'hora' (el reloj no cuadra) o 'nada'. */
  function buscar(movimientos, ahora, ventana, maximo) {
    const v = movimientos.filter(m => m.tipo === 'Viaje' && m.fecha).map(m => ({ t: ms(m.fecha), valor: m.valor })).sort((a, b) => b.t - a.t), i = v.findIndex(m => m.valor >= PASAJE);
    if (i < 0) return { estado: 'nada' };
    const paga = v[i].t, vence = paga + ventana * MINUTO, usados = i, r = { paga, vence, usados };
    if (v[0].t - ahora > 2 * MINUTO) return { ...r, estado: 'hora' };
    if (ahora >= vence) return { ...r, estado: 'vencido' };
    if (usados >= maximo) return { ...r, estado: 'usados' };
    // Otro pasaje completo dentro de la misma ventana: o la tarjeta no está personalizada, o esa combinación no era gratis. No se sabe si la ventana nueva cuenta.
    const otro = v.slice(i + 1).find(m => m.valor >= PASAJE); if (otro && paga - otro.t < ventana * MINUTO) return { ...r, estado: 'dudoso', antes: otro.t };
    return { ...r, estado: 'hay' };
  }
  /** Los servicios que ya se usaron en la ventana, 'tm' o 'sitp', del primero al último. Dice cuáles son gratis ahora. */
  function gratis(usados) {
    const u = usados[usados.length - 1]; return { sitp: true, tm: u === 'sitp' && !usados.includes('tm') };
  }
  /** Hay un viaje gratis en los movimientos: la tarjeta sí está personalizada. */
  const personalizada = movimientos => movimientos.some(m => m.tipo === 'Viaje' && m.fecha && m.valor < PASAJE);
  return { buscar, gratis, personalizada };
})();
if (typeof module === 'object') module.exports = Transbordo;
