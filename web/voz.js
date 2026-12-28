// La voz de la app: la del celular, una sola para todo. Lo nuevo corta lo anterior. Con TalkBack prendido no suena: lo que haya que decir se le entrega a él.
const Voz = (() => {
  const LARGO = 480; // el celular recibe hasta 500 letras por frase
  let turno = 0, cuenta = 0, ultima = 0, dicho = '', fin = null, reloj = 0, cola = Promise.resolve(), detras = null; // detras: lo que sigue a una frase que todavía no ha empezado
  const hay = () => !!Nativo.estado && 'voz' in Nativo.estado && Nativo.estado.voz !== 'no', lector = () => !!Nativo.estado && !!Nativo.estado.lector;
  /** En pedazos que quepan: corta donde termina una frase y, si no hay dónde, en una coma o entre dos palabras. */
  function partir(t) {
    const v = []; for (t = t.trim(); t.length > LARGO;) { const s = t.slice(0, LARGO), k = Math.max(s.lastIndexOf('. '), s.lastIndexOf('? ')) + 1 || s.lastIndexOf(', ') + 1 || s.lastIndexOf(' ') + 1 || LARGO; v.push(t.slice(0, k).trim()); t = t.slice(k).trim(); }
    return t ? [...v, t] : v;
  }
  /** Uno detrás de otro: si dos pedazos llegaran a la vez, el que corta podría borrar al que sigue. */
  const mandar = (d, mio) => { cola = cola.then(() => mio !== turno ? 0 : Promise.race([Nativo.pedir('voz/decir', d).catch(() => {}), new Promise(r => setTimeout(r, 600))])); };
  const termino = id => { if (!fin || fin.id !== id) return; const { luego } = fin; clearTimeout(fin.reloj); fin = null; if (luego) luego(); };
  Nativo.al('voz', o => { if (o.termino) termino(o.termino); });
  /** Dice un texto. espera: milisegundos antes de empezar. sigue: después de lo que esté sonando, sin cortarlo. luego: qué hacer al terminar, si nada lo cortó. */
  function decir(t, { espera = 0, sigue = false, luego } = {}) {
    if (!t) return; const mio = sigue ? turno : ++turno, n = ++cuenta, id = `v${n}`; ultima = Date.now() + espera; dicho = sigue && fin ? `${dicho} ${t}` : t; if (!sigue) clearTimeout(reloj);
    if (fin) clearTimeout(fin.reloj); fin = { id, luego, reloj: setTimeout(() => termino(id), espera + 2500 + t.length * 130) }; // por si el celular no avisa que terminó
    const ya = () => { if (mio !== turno) return; if (!hay() || lector()) return Lector.decir(t, !sigue); partir(t).forEach((p, i, v) => mandar({ t: p, id: i === v.length - 1 ? id : '', ...(i || sigue ? {} : { urgente: 1 }) }, mio)); };
    if (sigue) return void (detras ? detras.push(ya) : ya()); const v = detras = [ya]; reloj = setTimeout(() => { detras = null; v.forEach(f => f()); }, espera);
  }
  function callar() { turno++; clearTimeout(reloj); detras = null; if (fin) clearTimeout(fin.reloj); fin = null; if (hay()) cola = cola.then(() => Nativo.pedir('voz/callar')).catch(() => {}); }
  return {
    hay, decir, callar, /** Qué hacer cuando el celular no trae voz en español. */ FALTA: 'instala una voz en español en los ajustes del celular, en Salida de texto a voz.',
    /** La enciende sin decir nada, para que la primera frase no se demore. */
    preparar() { if (hay() && !lector()) Nativo.pedir('voz/decir', { t: '' }).catch(() => {}); },
    suena: () => !!fin, dicho: () => dicho,
    /** Cuántas cosas ha dicho: sirve para saber si algo ya habló. */
    cuenta: () => cuenta, reciente: () => Date.now() - ultima < 350
  };
})();
