// Copito, el copetón que crece con los viajes: 10 puntos por pasaje pagado y 5 por transbordo, según los movimientos que trae la tarjeta al leerla.
// Solo cuenta si la persona dijo que sí. Todo queda en el celular. Nunca pierde puntos ni etapas.
const cuentaCopito = (() => {
  const PASAJE = 10, TRANSBORDO = 5, COMPLETO = 1000; // por debajo de COMPLETO pesos no es un pasaje sino un transbordo
  /** Las etapas y desde cuántos puntos empieza cada una. */
  const ETAPAS = [['huevo', 'Huevo', 0], ['pichon', 'Pichón', 50], ['volanton', 'Volantón', 300], ['copeton', 'Copetón', 1000], ['dorado', 'Copetón dorado', 4000]];
  const etapa = puntos => ETAPAS.reduce((r, e, i) => puntos >= e[2] ? i : r, 0);
  /** Cuál se ve: la que la persona escogió entre las que ya desbloqueó o, si no ha escogido, la de ahora. */
  const luce = g => { const i = etapa(g.puntos), k = ETAPAS.findIndex(e => e[0] === g.luce); return k >= 0 && k <= i ? k : i; };
  /** Las personalidades. Ni se escogen ni se compran: una sale al azar al romperse el huevo y se queda para siempre. */
  const PERSONALIDADES = { tranquilo: 'tranquilo', feliz: 'feliz', enojon: 'enojón', distraido: 'distraído' };
  /** El estado con su personalidad. Solo la sortea si ya salió del huevo y no la tenía. */
  function sortear(g, azar = Math.random) { const l = Object.keys(PERSONALIDADES); return g.personalidad || !etapa(g.puntos) ? g : { ...g, personalidad: l[Math.floor(azar() * l.length)] }; }
  const corta = t => { let h = 5381; for (const c of t) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
  const nuevo = () => ({ puntos: 0, tarjetas: {} });
  /** 'propia', 'ajena' o undefined si no se ha preguntado. La primera que se lee es la de la persona. */
  function deQuien(g, numero) { const t = g.tarjetas[corta(numero || 'sin')]; return t ? t.ajena ? 'ajena' : 'propia' : Object.values(g.tarjetas).some(x => !x.ajena) ? undefined : 'propia'; }
  /** Suma lo que no se había contado de una tarjeta. Devuelve el estado nuevo y lo que ganó. Del movimiento solo se guarda una huella, para no contarlo dos veces. */
  function sumar(g, numero, movimientos) {
    const k = corta(numero || 'sin'), vistos = (g.tarjetas[k] || {}).vistos || [], ya = new Set(vistos), nuevos = []; let pasajes = 0, transbordos = 0;
    for (const m of movimientos) {
      if (m.tipo !== 'Viaje' || !m.fecha) continue; const h = corta([m.fecha, m.valor, m.queda].join('|')); if (ya.has(h)) continue; ya.add(h); nuevos.push(h);
      if (g.corte && m.fecha <= g.corte) continue; m.valor >= COMPLETO ? pasajes++ : transbordos++;
    }
    const gana = pasajes * PASAJE + transbordos * TRANSBORDO, puntos = g.puntos + gana;
    const { luce: escogida, ...resto } = g, crece = etapa(puntos) > etapa(g.puntos); // al crecer se estrena la nueva
    return { estado: { ...(crece ? resto : g), puntos, tarjetas: { ...g.tarjetas, [k]: { vistos: [...nuevos, ...vistos].slice(0, 40) } } }, gana, pasajes, transbordos, antes: etapa(g.puntos), ahora: etapa(puntos) };
  }
  /** La persona dice si otra tarjeta es suya. */
  const anotar = (g, numero, suya) => ({ ...g, tarjetas: { ...g.tarjetas, [corta(numero || 'sin')]: suya ? { vistos: [] } : { ajena: true } } });
  /** Al borrar los datos de las tarjetas: los puntos siguen, y lo que se hizo antes de fecha no se vuelve a contar. */
  const olvidar = (g, fecha) => ({ ...g, tarjetas: {}, corte: fecha });
  return { PASAJE, TRANSBORDO, ETAPAS, PERSONALIDADES, sortear, etapa, luce, nuevo, deQuien, sumar, anotar, olvidar };
})();
if (typeof module === 'object') module.exports = cuentaCopito;
