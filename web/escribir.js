// Escribir en "Usar sin mirar". El teclado del celular solo habla con TalkBack, así que sin él van letras propias, grandes y siempre en el mismo orden: se buscan con el dedo y se escriben con dos toques, como todo lo demás.
const Escribir = (() => {
  const el = id => document.getElementById(id), LETRAS = [...'abcdefghijklmnñopqrstuvwxyz'], CIFRAS = [...'1234567890'];
  const PALABRAS = [['Calle', 'Calle '], ['Carrera', 'Carrera '], ['Avenida', 'Avenida '], ['Diagonal', 'Diagonal '], ['Transversal', 'Transversal '], ['con', 'con '], ['número', '# '], ['guion', '-'], ['Sur', 'Sur '], ['Este', 'Este '], ['Bis', 'Bis ']];
  let pide = null, texto = '', antes = [], cifras = false, cuantos = null;
  const boton = (t, al, voz, c = '') => { const b = nodo('button', c, t); if (voz) { b.dataset.voz = voz; b.setAttribute('aria-label', voz); } b.onclick = al; return b; };

  /** Suma una letra o una palabra. Las palabras se separan solas. */
  function sumar(voz, t) {
    antes.push(texto); if (t.length > 1 && texto && !/\s$/.test(texto)) texto += ' '; if (t === '-') texto = texto.trimEnd(); texto += t; contar(voz);
  }
  function espacio() { if (!texto || /\s$/.test(texto)) return SinMirar.sonar('no'); const w = texto.split(/\s+/).pop(); antes.push(texto); texto += ' '; contar(w); }
  function borrar() { if (!texto) return SinMirar.sonar('no'); texto = antes.length ? antes.pop() : texto.slice(0, -1); contar(texto ? `Queda ${texto}` : 'Quedó vacío'); }
  /** Dice lo que se acaba de escribir y, cuando ya quedan pocos, cuántos resultados hay. */
  function contar(voz) {
    const n = pide.cuenta && texto.trim().length > 1 ? pide.cuenta(texto) : null, dice = n !== null && n !== cuantos && n < 10 ? `. ${n ? n === 1 ? '1 resultado' : `${n} resultados` : 'Sin resultados'}` : ''; cuantos = n; poner(); Voz.decir(voz + dice);
  }
  function poner() {
    const d = el('teclas').querySelector('.escrito'), b = el('teclas').querySelector('.principal'); if (d) { d.textContent = texto || ' '; d.dataset.voz = texto.trim() ? `Dice ${texto.trim()}` : 'Está vacío'; }
    b.textContent = pide.cuenta && cuantos !== null ? `${pide.boton} (${cuantos})` : pide.boton; b.dataset.voz = pide.cuenta && cuantos !== null ? `${pide.boton}, ${cuantos}` : pide.boton;
  }
  function listo() { const t = texto.trim(); if (!t) return SinMirar.sonar('no'); const { al } = pide; cerrar(); al(t); }
  function pintar() {
    const ok = boton('', listo, '', 'principal');
    if (!SinMirar.propia()) { // con TalkBack, el teclado de siempre: él lo lee
      const i = nodo('input'); i.value = texto; i.autocomplete = 'off'; i.setAttribute('aria-label', pide.titulo); if (pide.numeros) i.inputMode = 'numeric'; i.oninput = () => { texto = i.value; cuantos = pide.cuenta && texto.trim().length > 1 ? pide.cuenta(texto) : null; poner(); }; i.onkeydown = e => { if (e.key === 'Enter') listo(); };
      el('teclas').replaceChildren(i, ok, boton('Volver', cerrar)); poner(); return;
    }
    const g = nodo('div', cifras ? 'cifras' : 'letras'), palabras = nodo('div', 'palabras'), fijas = nodo('div', 'fijas');
    g.append(...(cifras ? CIFRAS : LETRAS).map(c => boton(c, () => sumar(c, c)))); palabras.append(...PALABRAS.map(([t, v]) => boton(t, () => sumar(t, v))));
    fijas.append(...(pide.numeros ? [] : [boton('espacio', espacio)]), boton('borrar', borrar), ...(pide.numeros ? [] : [boton(cifras ? 'letras' : 'números', () => { cifras = !cifras; pintar(); SinMirar.marcar(el('teclas').querySelector('button')); Voz.decir(cifras ? 'Números y palabras de las direcciones.' : 'Letras.'); })]));
    el('teclas').replaceChildren(nodo('p', 'escrito'), g, ...(cifras && !pide.numeros ? [palabras] : []), fijas, ok); poner();
  }
  function cerrar() { if (el('escribir').hidden) return false; pide = null; el('escribir').hidden = true; return true; }
  /** Pide un texto. titulo; valor: lo que ya estaba; numeros: solo cifras; cuenta(texto): cuántos resultados hay, para irlo diciendo; boton: cómo se llama el de terminar; al(texto). */
  function abrir(p) {
    pide = { boton: 'Listo', ...p }; texto = p.valor || ''; antes = []; cifras = !!p.numeros; cuantos = null; el('tituloEscribir').textContent = p.titulo; pintar(); el('escribir').hidden = false; el('escribir').scrollTop = 0;
    if (!SinMirar.propia()) return; const nuevo = !leer('yaEscribio', false); guardar('yaEscribio', true); Voz.decir(`${p.titulo} ${nuevo ? `Desliza el dedo despacio para buscar ${cifras ? 'los números' : 'las letras, que van en orden'}. Dos toques escriben la que oíste.` : 'Busca con el dedo y escribe con dos toques.'}`);
  }
  return {
    abrir, cerrar,
    /** La casilla de cualquier otra pantalla, como el número de la tarjeta. */
    casilla(i) { const l = i.getAttribute('aria-label') || i.labels && i.labels[0] && i.labels[0].firstChild.textContent || 'Escribe'; abrir({ titulo: `${l}.`, valor: i.value, numeros: i.inputMode === 'numeric', al: t => { i.value = t; i.dispatchEvent(new Event('input', { bubbles: true })); } }); }
  };
})();
