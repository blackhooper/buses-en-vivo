// Lo que dice Copito: aparece al abrir la app en un lugar libre al azar, pregunta el nombre y acompaña los avisos del viaje.
// La frase es solo compañía: lo que pasa y qué hacer se dice aparte y no cambia. Nunca opina de una protesta ni regaña. El nombre se queda en el celular.
const CopitoHabla = (() => {
  const FRASES = {
    protesta: '{n}, hay una protesta en el camino.', bus: '{n}, ya viene tu bus.', cambio: '{n}, alístate. En la próxima cambiamos de bus.',
    abrir: ['Hola, {n}. ¿Para dónde vamos hoy?', 'Aquí estoy por si me necesitas.', '{n}, mira tu saldo antes de salir.', 'Con calma, {n}. Yo voy pendiente.']
  };
  const DURA = 14000, OTRA_VEZ = 600, LARGO = 18, PREGUNTAS = 3; // milisegundos a la vista; segundos sin usar la app para saludar otra vez; letras del nombre; veces que lo pregunta si no le contestan
  const el = id => document.getElementById(id), g = () => leer('copitoHabla', {}), poner = x => guardar('copitoHabla', { ...g(), ...x });
  const boton = (t, al, c = '') => { const b = nodo('button', c, t); b.type = 'button'; b.onclick = al; return b; };
  const habla = () => !g().callado && Copito.etapa() !== null;
  const limpio = t => t.replace(/\s+/g, ' ').trim().slice(0, LARGO).trim();
  /** Pone el nombre en la frase o, si no lo ha dicho, la dice sin él. */
  function di(t, n = g().nombre) { return n ? t.replaceAll('{n}', n) : t.replace(/^\{n\}, (.)/, (_, c) => c.toUpperCase()).replace(/,? ?\{n\}/g, ''); }

  /** Copito pequeño con la frase de un aviso, para ponerlo junto al dato. null si está callado o no lo tiene. */
  function frase(caso) { if (!habla()) return null; const d = nodo('div', 'copito-dice'); d.dataset.k = `copito|${caso}`; d.append(Copito.dibujo(Copito.etapa(), 44), nodo('b', '', di(FRASES[caso]))); return d; }
  /** Lo que dice de un viaje en curso, según lo que cuenta el celular. cerca: el bus que espera está por llegar, en vivo. */
  function enViaje(v, cerca) { const caso = cerca ? 'bus' : /^Te bajas en .*, transbordo al /.test(v.titulo) && /^Es la próxima parada/.test(v.texto) ? 'cambio' : ''; return caso && frase(caso); }
  /** En el inicio: una protesta que toca los favoritos, con el aviso oficial. */
  function enInicio() {
    const v = Avisos.protesta(), d = v && frase('protesta'); if (d) { d.append(Avisos.corto(v)); irse(); }
    Lector.refrescar(el('copitoAvisa'), d ? [d] : []);
  }

  // Aparecer al abrir la app
  let caja = null, reloj = 0, ronda = 0, oculta = 0;
  const toca = (a, b, m = 6) => a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m;
  /** Lo que no puede tapar: todo lo que hay en el inicio. */
  const ocupado = () => [...el('inicio').children].filter(e => e !== caja).flatMap(e => e.id === 'preferidos' ? [...e.children].filter(x => x.childNodes.length) : [e]).map(e => e.getBoundingClientRect()).filter(r => r.height > 0);
  /** Un sitio libre al azar, lejos del de la última vez si se puede. Devuelve false si no cabe. */
  function acomodar() {
    const i = el('inicio'), m = i.getBoundingClientRect(), no = ocupado(), antes = g().sitio;
    for (let k = 0; k < 90; k++) {
      caja.className = ['derecha', 'izquierda', 'arriba'][Math.floor(Math.random() * 3)]; const w = caja.offsetWidth, h = caja.offsetHeight, dx = i.clientWidth - w - 20, dy = m.height - h - 16; if (dx < 0 || dy < 0) continue;
      const x = 10 + Math.random() * dx, y = Math.random() * dy, r = { left: m.left + x, right: m.left + x + w, top: m.top + y, bottom: m.top + y + h };
      if (no.some(o => toca(r, o)) || k < 45 && antes && Math.hypot(x - antes[0], y - antes[1]) < 70) continue;
      caja.style.left = `${x}px`; caja.style.top = `${y + i.scrollTop}px`; poner({ sitio: [Math.round(x), Math.round(y)] }); return true;
    }
    return false;
  }
  /** Al lado de su puesto de siempre, sobre el nombre de la app. */
  function enElTitulo() {
    const i = el('inicio').getBoundingClientRect(), a = el('verCopito').getBoundingClientRect(); caja.className = 'titular'; caja.style.left = '10px'; caja.style.width = `${a.left - i.left - 18}px`;
    if (a.left - i.left < 200 || caja.offsetHeight > a.height + 14) { caja.style.width = ''; return false; }
    caja.style.top = `${a.top - i.top + el('inicio').scrollTop + (a.height - caja.offsetHeight) / 2}px`; return true;
  }
  const libre = () => modo === 'inicio' && !document.hidden && !document.querySelector('.panel:not([hidden]),#inicio .desplega.abierto,.globito') && !Acompanar.actual() && !el('copitoAvisa').childNodes.length;
  function irse() {
    clearInterval(reloj); if (!caja) return; const c = caja; caja = null; el('inicio').classList.remove('copito-fuera'); c.inert = true; c.classList.add('se-va'); setTimeout(() => c.remove(), 220);
  }
  function callar() { poner({ callado: true }); irse(); Inicio.pintar(); }
  const otraFrase = () => { const n = FRASES.abrir.length, u = g().frase; let k; do k = Math.floor(Math.random() * n); while (k === u); poner({ frase: k }); return di(FRASES.abrir[k]); };
  function preguntar() {
    const f = nodo('form'), l = nodo('label', '', 'Hola, soy Copito. ¿Cómo te llamas?'), i = nodo('input'), b = nodo('div', 'par'); i.maxLength = LARGO; i.autocomplete = 'off'; i.setAttribute('autocapitalize', 'words'); i.enterKeyHint = 'done'; l.append(i);
    b.append(nodo('button', 'si', 'Listo'), boton('Ahora no', () => { poner({ nombre: '' }); irse(); })); f.append(l, nodo('small', '', 'Tu nombre no sale de este celular.'), b);
    f.onsubmit = e => { e.preventDefault(); const n = limpio(i.value); if (!n) return i.focus(); i.blur(); poner({ nombre: n, frase: 0 }); saludar(di(FRASES.abrir[0])); }; return f;
  }
  /** Cambia lo que dice el globo sin mover a Copito de su sitio. */
  function saludar(t) {
    const p = nodo('p', '', t), c = boton('Callar a Copito', callar, 'callar'); caja.querySelector('.dice').replaceChildren(p, c); const a = caja.querySelector('.copito'); if (a) Copito.saltar(a); vigilar(ahora() * 1000 + DURA);
  }
  /** Se va solo al rato, si la persona sale del inicio o si algo se abre donde él está. */
  function vigilar(hasta) {
    clearInterval(reloj); reloj = setInterval(() => { if (!caja) return; const r = caja.getBoundingClientRect(), titular = caja.classList.contains('titular'); if (hasta && ahora() * 1000 > hasta || !libre() || !titular && ocupado().some(o => toca(r, o, -2))) irse(); }, 150);
  }
  function aparecer() {
    if (caja || !habla() || !libre() || Nativo.estado.lector) return; // a quien oye la pantalla no se le atraviesa
    const e = g(); let pregunta = e.nombre === undefined && (e.veces || 0) < PREGUNTAS; const ave = boton('', () => { if (!caja.querySelector('form')) saludar(otraFrase()); else Copito.saltar(ave.firstChild); }, 'ave');
    ave.setAttribute('aria-label', 'Copito'); ave.append(Copito.dibujo(Copito.etapa(), 116)); const dice = nodo('div', 'dice'); caja = nodo('div'); caja.id = 'copitoHabla'; caja.append(ave, dice);
    el('inicio').append(caja); if (pregunta) { dice.append(preguntar()); pregunta = acomodar(); } // si la pregunta no cabe, saluda, y el nombre se escribe en su panel
    if (!pregunta) { dice.replaceChildren(nodo('p', '', otraFrase()), boton('Callar a Copito', callar, 'callar')); if (!(Math.random() < .75 ? acomodar() || enElTitulo() : enElTitulo() || acomodar())) { caja.remove(); caja = null; return; } }
    if (pregunta) poner({ veces: (e.veces || 0) + 1 });
    if (caja.classList.contains('titular')) { ave.remove(); const c = dice.querySelector('.callar'); c.setAttribute('aria-label', 'Callar a Copito'); c.textContent = 'Callar'; Copito.saltar(el('verCopito').firstChild); } else { el('inicio').classList.add('copito-fuera'); Copito.saltar(ave.firstChild); }
    vigilar(pregunta ? 0 : ahora() * 1000 + DURA);
  }
  /** Se abrió la app: espera a que el inicio termine de pintarse. */
  function abrir() { const mio = ++ronda; setTimeout(() => { if (mio === ronda) aparecer(); }, 1500); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { oculta = ahora(); return; } if (oculta && ahora() - oculta > OTRA_VEZ) { irse(); abrir(); } });

  /** En su panel: el nombre y si habla. */
  function ajustes() {
    const l = nodo('label', 'campo', '¿Cómo te llamas?'), i = nodo('input'); i.maxLength = LARGO; i.autocomplete = 'off'; i.setAttribute('autocapitalize', 'words'); i.enterKeyHint = 'done'; i.value = g().nombre || ''; i.oninput = () => poner({ nombre: limpio(i.value) }); i.onkeydown = e => { if (e.key === 'Enter') i.blur(); }; l.append(i, nodo('small', '', 'Tu nombre no sale de este celular.'));
    return [l, Avisos.interruptor('Que Copito me hable', !g().callado, si => { poner({ callado: !si }); Copito.pintar(); })];
  }
  return { abrir, irse, frase, enViaje, enInicio, ajustes };
})();
