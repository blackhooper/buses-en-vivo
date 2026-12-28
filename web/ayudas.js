// Las ayudas para ver que el celular ya tenga prendidas. Al abrir, si hay alguna, la app pregunta una sola vez si quiere el modo que le corresponde. Lo que se conteste queda en el celular y se cambia en Ajustes.
const Ayudas = (() => {
  const el = id => document.getElementById(id), CLAVE = 'ayudasPreguntadas', media = q => matchMedia(q).matches;
  /** De la que más cambia la app a la que menos: { clave, hay(e), falta(), titulo, texto, pone() }. e: lo que dice la parte Android; desde el nativo 10 trae "ayudas", y antes solo si TalkBack está prendido. */
  const faltaContraste = () => !Contraste.si() && !SinMirar.activo(), PREGUNTAS = [
    { clave: 'lector', hay: e => e.lector || (e.ayudas || {}).lector, falta: () => !SinMirar.activo() && SinMirar.puede(), titulo: '¿Usar la app sin mirar?', texto: 'Todo se oye y se maneja desde menús cortos: ir a un lugar, qué buses vienen, el saldo y los avisos. Funciona con TalkBack prendido o apagado.', pone: () => SinMirar.empezar() },
    { clave: 'contraste', hay: e => media('(prefers-contrast: more)') || media('(forced-colors: active)') || media('(inverted-colors: inverted)') || (e.ayudas || {}).contraste, falta: () => faltaContraste(), titulo: '¿Poner alto contraste?', texto: 'Colores fuertes y bordes marcados en todas las pantallas y en el mapa.', pone: () => Mas.ponerContraste(true) },
    { clave: 'ampliacion', hay: e => (e.ayudas || {}).ampliacion, falta: () => faltaContraste(), titulo: '¿Poner letra grande y alto contraste?', texto: 'Así hay que ampliar menos la pantalla para leer.', pone: () => { Tamano.poner(Math.max(1.5, Tamano.elegido())); Mas.ponerContraste(true); } },
    { clave: 'letra', hay: () => Tamano.delCelular() >= 1.5, falta: () => faltaContraste(), titulo: '¿Poner alto contraste?', texto: 'Colores fuertes y bordes marcados en todas las pantallas y en el mapa. La letra ya sigue el tamaño de tu celular.', pone: () => Mas.ponerContraste(true) }
  ];
  let actual = null, luego = null;
  function mostrar(p, al) {
    actual = p; luego = al; el('tituloAyudas').textContent = p.titulo; el('queAyuda').textContent = p.texto; el('ayudas').hidden = false;
  }
  function contestar(si) { const p = actual, al = luego; if (!p) return false; actual = luego = null; el('ayudas').hidden = true; if (si) p.pone(); if (al) al(si); return true; }
  /** Las que terminan en lo mismo se dan por contestadas a la vez: nadie quiere que le pregunten dos veces por el contraste. */
  const anotar = p => guardar(CLAVE, { ...leer(CLAVE, {}), ...(p.clave === 'lector' ? { lector: true } : { contraste: true, ampliacion: true, letra: true }) });
  /** Pregunta si hace falta. Devuelve si preguntó. */
  function preguntar() {
    const e = Nativo.estado || {}, ya = leer(CLAVE, {}), p = PREGUNTAS.find(p => !ya[p.clave] && p.hay(e) && p.falta()); if (!p || actual) return false; mostrar(p, () => anotar(p)); return true;
  }
  el('siAyuda').onclick = () => contestar(true); el('noAyuda').onclick = () => contestar(false);
  return {
    preguntar, cerrar: () => contestar(false),
    /** La misma pregunta, como si el celular tuviera esa ayuda: 'lector', 'contraste' o 'letra'. No queda anotada. */
    probar(clave) { mostrar(PREGUNTAS.find(p => p.clave === clave)); }
  };
})();
