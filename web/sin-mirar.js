// "Usar sin mirar": la app completa con una sola voz, la suya, y gestos que se hacen en cualquier parte de la pantalla.
// Lo que hay en la pantalla se recorre como una lista. Sirve para los menús de pantallas-sin-mirar.js y para lo que se abra encima, como Viaje por voz o la tarjeta.
// Con TalkBack prendido, la voz y los gestos son los de él y aquí solo quedan los menús: nunca hablan dos.
const SinMirar = (() => {
  const el = id => document.getElementById(id), html = document.documentElement;
  const QUIETO = 230, LENTO = 600, DOBLE = 420, CORTO = 500, TIEMBLA = 14, DESLIZA = 42, BORDE = 60; // tiempos en milisegundos y distancias en píxeles
  const TOCABLE = 'button,a[href],summary,input:not([type=hidden]),select,textarea';
  let puesto = false, aqui = null, encima = null, vez = 0, maestro = null, oyendo = null, dictando = 0, escucha = false; const pila = [];
  /** La app habla y recibe los gestos. Si no, lo hace TalkBack. */
  const propia = () => puesto && Voz.hay() && !Nativo.estado.lector;
  const raiz = () => { const v = [...document.querySelectorAll('.panel')].filter(p => !p.hidden); return v[v.length - 1] || null; };

  // Qué hay en la pantalla y cómo se dice
  const seVe = e => { if (e.hidden || e.getAttribute('aria-hidden') === 'true') return false; const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden'; };
  function textoDe(e) {
    let t = ''; for (const n of e.childNodes) { if (n.nodeType === 3) t += n.textContent; else if (n.nodeType === 1 && seVe(n)) { const s = n.getAttribute('aria-label') || textoDe(n); if (s.trim()) t += /^(inline|contents)/.test(getComputedStyle(n).display) ? s : `. ${s}. `; } } return t;
  }
  /** En orden, cada botón y cada bloque de texto que no tenga botones adentro. */
  function cosas(r = raiz()) {
    const v = []; if (!r) return v; const propio = e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    (function baja(e) {
      if (!seVe(e) || e.dataset.titulo !== undefined) return; if (e.matches(TOCABLE) || e.matches('[role=img][aria-label]')) { v.push(e); return; }
      if (e === r || e.id === 'cosas') return [...e.children].forEach(baja); const conBotones = !!e.querySelector(TOCABLE), t = textoDe(e).trim(); if (!t && !conBotones) return;
      if (!conBotones && (t.length < 260 || !e.children.length)) { v.push(e); return; }
      if (propio(e) && !e.matches('label')) v.push(e); [...e.children].forEach(baja);
    })(r); return v;
  }
  /** Como se dice: sin flechas ni signos, los minutos y los pesos con todas sus letras. */
  const MESES = { ene: 'enero', feb: 'febrero', mar: 'marzo', abr: 'abril', may: 'mayo', jun: 'junio', jul: 'julio', ago: 'agosto', sep: 'septiembre', sept: 'septiembre', oct: 'octubre', nov: 'noviembre', dic: 'diciembre' };
  const hablar = t => Lector.largo(t).replace(/([-+]?)\$\s?(\d+(?:\.\d{3})*)/g, (m, s, n) => `${s === '-' ? 'menos ' : ''}${n.replace(/\./g, '')} pesos`).replace(/\b(\d{1,2}) (?:de )?(ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)\b\.?/g, (m, d, x) => `${d} de ${MESES[x]}`).replace(/ ?↔ ?/g, ' y ').replace(/ ?→ ?/g, ' a ').replace(/[★☆✎✕↑↓×]/g, '').replace(/\b(lun|mar|mié|jue|vie|sáb|dom)\./gi, (m, d) => ({ lun: 'lunes', mar: 'martes', mié: 'miércoles', jue: 'jueves', vie: 'viernes', sáb: 'sábado', dom: 'domingo' })[d.toLowerCase()]).replace(/\s+/g, ' ').replace(/ ([.,;:?!])/g, '$1').replace(/(\d)-(?=\d)/g, '$1 ').replace(/(?<!\b[ap]\. m)([.:;?!])(?:\s*[.,;])+/g, '$1').replace(/(\b[ap]\. m\.)[.\s]*\.(?=\s|$)/g, '$1').replace(/,(?:\s*,)+/g, ',').replace(/^[\s.,]+|[\s,]+$/g, '');
  function dice(e) {
    if (!e) return ''; if (e.dataset.voz) return e.dataset.voz + estado(e);
    if (e.matches('input,textarea')) { const l = e.getAttribute('aria-label') || e.labels && e.labels[0] && textoDe(e.labels[0]) || e.placeholder || 'Casilla'; return hablar(`${l}. ${e.value ? `Dice ${e.value}` : 'Está vacía'}`); }
    return hablar(e.getAttribute('aria-label') || textoDe(e) || e.title || '') + estado(e);
  }
  function estado(e) {
    if (e.disabled) return '. No disponible'; if (e.matches('[role=switch]')) return e.getAttribute('aria-checked') === 'true' ? '. Prendido' : '. Apagado'; if (e.getAttribute('aria-pressed') === 'true') return '. Escogido';
    if (e.matches('summary')) return e.parentNode.open ? '. Abierto' : '. Cerrado'; return e.hasAttribute('aria-expanded') ? e.getAttribute('aria-expanded') === 'true' ? '. Abierto' : '. Cerrado' : '';
  }

  // Sonidos cortos: se oyen antes que la voz y dicen lo mismo en menos tiempo
  const SONIDOS = { paso: [[1250, 0, .018, .05]], fin: [[520, 0, .05, .09], [390, .07, .07, .09]], abre: [[620, 0, .04, .08], [930, .05, .05, .08]], vuelve: [[930, 0, .04, .08], [620, .05, .05, .08]], no: [[190, 0, .13, .13]], bien: [[660, 0, .07, .09], [880, .08, .07, .09], [1320, .16, .11, .09]], espera: [[440, 0, .06, .05]] };
  let audio = null; function sonar(que, golpe = 0) {
    if (golpe && navigator.vibrate) navigator.vibrate(golpe); if (!leer('sonidosSinMirar', true)) return;
    try {
      audio = audio || new AudioContext(); if (audio.state === 'suspended') audio.resume(); const t = audio.currentTime + .005;
      for (const [hz, en, dura, fuerza] of SONIDOS[que]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0, t + en); g.gain.linearRampToValueAtTime(fuerza, t + en + .005); g.gain.exponentialRampToValueAtTime(.0001, t + en + dura); o.connect(g).connect(audio.destination); o.start(t + en); o.stop(t + en + dura + .02); }
    } catch (e) {}
  }

  // Moverse por la lista
  function marcar(e) { if (aqui) aqui.classList.remove('aqui'); aqui = e; if (!e) return; if (propia()) e.classList.add('aqui'); e.scrollIntoView({ block: 'nearest' }); if (raiz() === el('sinMirar') && pila.length) pila[pila.length - 1].k = e.dataset.k; }
  const leerAqui = (antes = '') => Voz.decir([antes, dice(aqui)].filter(Boolean).join(' '));
  function mover(n) {
    const v = cosas(), i = v.indexOf(aqui); if (!v.length) return; let k = i < 0 ? n > 0 ? 0 : v.length - 1 : i + n; const vuelta = k < 0 || k >= v.length; k = (k + v.length) % v.length;
    sonar(vuelta ? 'fin' : 'paso', vuelta ? 30 : 0); marcar(v[k]); leerAqui();
  }
  /** Lo que hay bajo el dedo, si se puede oír. */
  function bajo(x, y) { const e = document.elementFromPoint(x, y), v = cosas(); return e && v.filter(c => c.contains(e)).pop() || null; }
  /** Una pantalla más abajo o más arriba, para listas largas. */
  function correr(n) { const r = raiz(), v = cosas(), alto = innerHeight, i = Math.max(0, v.indexOf(aqui)); if (!v.length) return; const caben = Math.max(1, v.filter(c => { const q = c.getBoundingClientRect(); return q.top >= 0 && q.bottom <= alto; }).length), k = Math.max(0, Math.min(v.length - 1, i + n * caben)); if (k === i) return sonar('no'); sonar('paso'); marcar(v[k]); if (n > 0) r.scrollTop += v[k].getBoundingClientRect().top - 90; leerAqui(); }
  function abrirAqui() {
    if (!aqui || !aqui.isConnected) colocar(); const e = aqui; if (!e) return; if (e.disabled) { sonar('no'); return leerAqui(); } if (!e.matches(TOCABLE)) return leerAqui(); if (e.matches('input,textarea') && !e.matches('[type=checkbox],[type=radio]')) { sonar('abre'); return Escribir.casilla(e); }
    sonar('abre', 12); const r = raiz(), antes = Voz.cuenta(), era = dice(e); e.click();
    setTimeout(() => { if (Voz.cuenta() !== antes || raiz() !== r || !propia()) return; colocar(); if (aqui !== e || dice(e) !== era) leerAqui(); }, 160); // si la pantalla ya dijo algo, no se repite
  }
  /** Si lo que se estaba oyendo ya no está, sigue en lo que quedó en su lugar. */
  function colocar() { const v = cosas(); if (aqui && aqui.isConnected && v.includes(aqui)) return; const p = raiz() === el('sinMirar') && pila[pila.length - 1]; marcar(p && v.find(e => e.dataset.k === p.k) || v[0] || null); }
  /** Un toque con dos dedos: si está hablando, se calla; si no, repite lo último. */
  const callar = () => { if (Voz.suena()) { Voz.callar(); return true; } return false; }, repetir = () => Voz.decir(Voz.dicho() || dice(aqui));
  /** Lee desde donde se va hasta el final. Va pasando de una en una, así que al callarla la persona queda en lo que estaba oyendo. */
  function seguido() {
    if (!aqui || !aqui.isConnected) colocar(); const r = raiz(); if (!aqui) return;
    Voz.decir(dice(aqui), { luego: () => { if (!propia() || raiz() !== r) return; const v = cosas(), k = v.indexOf(aqui) + 1; if (k > 0 && k < v.length) { marcar(v[k]); seguido(); } else sonar('fin'); } });
  }

  // Las pantallas propias: un título y una lista
  /** Abre una pantalla. hace: la función que la arma, cada vez que haga falta: { titulo, voz, dice, cosas: [{ t, sub, voz, al, si, k }], buses }. voz: cómo se dice el título, si no es igual. buses: muestra minutos en vivo. */
  function abrir(hace, en) { vez++; if (en === 'misma') pila.pop(); pila.push({ hace, k: null }); mostrar(); }
  function mostrar(antes = '') {
    const p = pila[pila.length - 1]; if (!p) return; const iba = p.k; el('sinMirar').hidden = false; pintar(); const v = cosas(), d = p.d; marcar(v.find(e => e.dataset.k === p.k) || v.find(e => !e.matches('.dice')) || v[0] || null);
    if (propia()) { if (raiz() === el('sinMirar')) Voz.decir([antes, d.voz ?? `${d.titulo}.`, d.dice, dice(aqui)].filter(Boolean).join(' ').replace(/([.?!])\.(?= |$)/g, '$1')); } else Lector.ir(iba && aqui || el('tituloSin'));
  }
  function pintar() {
    const p = pila[pila.length - 1], d = p.d = p.hace(), n = (d.cosas || []).filter(Boolean).map((x, i) => {
      const e = nodo(x.al ? 'button' : 'p', 'cosa', x.t); if (x.sub) e.append(nodo('small', '', x.sub)); e.dataset.k = x.k || `${i}|${x.t}`; if (x.voz) { e.dataset.voz = x.voz; if (x.al) e.setAttribute('aria-label', x.voz); }
      if (x.si !== undefined) { e.setAttribute('role', 'switch'); e.setAttribute('aria-checked', !!x.si); e.append(nodo('i', '', x.si ? 'Sí' : 'No')); e.lastChild.setAttribute('aria-hidden', 'true'); } if (x.al) e.onclick = ev => { marcar(ev.currentTarget); x.al(); }; return e;
    });
    el('tituloSin').textContent = d.titulo; if (d.dice) { const q = nodo('p', 'cosa dice', d.dice); q.dataset.k = 'dice'; n.unshift(q); } Lector.refrescar(el('cosas'), n);
  }
  /** Lo que se está mostrando cambió solo, como los minutos de un bus: se pone al día sin decir nada y sin moverse de donde se iba. */
  function alDia() { if (!puesto || !pila.length || el('sinMirar').hidden) return; const k = aqui && aqui.dataset.k; pintar(); if (raiz() !== el('sinMirar')) return; const e = cosas().find(e => e.dataset.k === k); if (e !== aqui) marcar(e || cosas()[0] || null); else if (e && propia()) e.classList.add('aqui'); }
  /** Algo de la pantalla cambió porque la persona lo tocó: se pone al día y se dice solo eso. TalkBack ya dice cómo quedó el botón. */
  function cambio(t) { alDia(); if (propia()) Voz.decir(t); }
  /** "Más": agrega a la lista y sigue en lo primero que llegó, que queda donde estaba el botón. */
  function mas(agrega) { const i = cosas().indexOf(aqui); agrega(); pintar(); marcar(cosas()[i] || null); propia() ? leerAqui() : Lector.ir(aqui); }
  function volver(antes) { vez++; oyendo = null; if (pila.length < 2) return false; pila.pop(); mostrar(antes); return true; }
  /** Quita la pantalla de arriba sin decir nada: lo que sigue ya va a hablar. */
  function quitar() { if (pila.length < 2) return; pila.pop(); pintar(); marcar(null); colocar(); }
  /** Al menú principal, desde donde se esté. */
  function menu(antes) { vez++; pila.length = 0; pila.push({ hace: PantallasSinMirar.menu, k: null }); mostrar(antes); }
  /** Lo mismo, cerrando lo que esté encima y sin decir nada: lo que sigue ya va a hablar. */
  function alInicio() { for (let i = 0; i < 9 && raiz() !== el('sinMirar') && cadenaAtras(); i++); vez++; pila.length = 0; pila.push({ hace: PantallasSinMirar.menu, k: null }); el('sinMirar').hidden = false; encima = el('sinMirar'); pintar(); marcar(null); colocar(); }
  /** Algo que se demora: si pasa de un segundo lo dice, y si la persona se devuelve o abre otra cosa, ya no sigue. */
  async function esperar(promesa, texto = 'Un momento.') {
    const mio = ++vez, nunca = new Promise(() => {}), r = setTimeout(() => { if (mio === vez) { sonar('espera'); Voz.decir(texto); } }, 900);
    try { const x = await promesa; return mio === vez ? x : nunca; } catch (e) { if (mio !== vez) return nunca; throw e; } finally { clearTimeout(r); }
  }
  /** Pregunta y escucha. al: recibe hasta tres versiones de lo que se dijo. */
  function dictar(pregunta, al) {
    if (!Nativo.estado || !Nativo.estado.dictado) return Voz.decir('Este celular no tiene dictado.'); const oye = () => { oyendo = al; escucha = propia() && Nativo.estado.oido === 'si' && leer('oidoPropio', false); dictando = escucha ? 0 : Date.now(); Nativo.pedir('dictar', { t: pregunta, ...(escucha && { aqui: 1 }) }).catch(() => {}); };
    propia() ? Voz.decir(pregunta, { luego: oye }) : oye();
  }
  Nativo.al('dictado', o => { if (!oyendo) return; const al = oyendo; oyendo = null; dictando = 0; escucha = false; if (o.textos) al(o.textos); else { sonar('no'); Voz.decir(o.falla === 'red' ? 'Sin internet no puedo entender lo que dices.' : 'No te entendí.'); } });
  /** Cuando oye la app misma, sin abrir la ventana de dictado, cualquier gesto la detiene: si no, oiría su propia voz. */
  function dejarDeOir() { if (!escucha) return false; escucha = false; oyendo = null; Nativo.pedir('dictar/parar').catch(() => {}); return true; }

  // Los gestos. Mientras la app habla, ningún toque llega a los botones: aquí se decide qué quiso hacer la persona.
  const HACE = { sigue: () => mover(1), antes: () => mover(-1), abre: abrirAqui, vuelve: () => atras(true), calla: repetir, pide: () => PantallasSinMirar.pedir(), todo: seguido, baja: () => correr(1), sube: () => correr(-1), oye: c => { marcar(c); sonar('paso'); leerAqui(); }, toque: c => { if (c) HACE.oye(c); }, suelta() {} };
  const hacer = (g, x) => { const oia = dejarDeOir(); if (maestro) return maestro(g, x); if (oia && g === 'vuelve') return sonar('vuelve'); HACE[g](x); };
  let d = null, toco = null, dedos2 = null, cortado = null; const tapar = e => { if (e.cancelable) e.preventDefault(); e.stopImmediatePropagation(); };
  function explorar() { if (!d || d.dedos > 1) return; clearTimeout(d.reloj); d.explora = true; d.era = aqui; tocando(d.ux, d.uy); }
  /** Qué tan rápido iba el dedo al levantarlo, en píxeles por milisegundo: quien explora termina quieto; quien desliza, no. */
  const alSoltar = g => { const ya = Date.now(), v = g.rastro.filter(r => ya - r[0] < 110); return v.length < 2 ? 0 : Math.hypot(v[v.length - 1][1] - v[0][1], v[v.length - 1][2] - v[0][2]) / Math.max(16, ya - v[0][0]); };
  function tocando(x, y) { const c = bajo(x, y); if (!c || c === d.sobre) return; d.sobre = c; if (navigator.vibrate) navigator.vibrate(10); hacer('oye', c); }
  function empieza(e) {
    if (!propia()) return; tapar(e); const n = e.touches.length, t = e.changedTouches[0];
    if (n === 1 || !d) { if (d) clearTimeout(d.reloj); d = { id: t.identifier, x: t.clientX, y: t.clientY, ux: t.clientX, uy: t.clientY, desde: Date.now(), dedos: n, rastro: [] }; if (n === 1) d.reloj = setTimeout(explorar, QUIETO); } else if (d.explora) d.otro = Date.now(); else { d.dedos = n; clearTimeout(d.reloj); }
  }
  function mueve(e) {
    if (!propia() || !d) return; tapar(e); const t = [...e.touches].find(t => t.identifier === d.id); if (!t) return; d.ux = t.clientX; d.uy = t.clientY; if (d.rastro.push([Date.now(), d.ux, d.uy]) > 24) d.rastro.shift(); if (d.dedos > 1) return;
    if (d.explora) tocando(d.ux, d.uy); else if (Date.now() - d.desde > LENTO) explorar(); else if (Math.hypot(d.ux - d.x, d.uy - d.y) > TIEMBLA) clearTimeout(d.reloj);
  }
  function acaba(e) {
    if (!propia() || !d) return; tapar(e); if (e.touches.length) { if (d.explora && d.otro && Date.now() - d.otro < CORTO) { d.otro = 0; hacer('abre'); } return; }
    const g = d, dx = g.ux - g.x, dy = g.uy - g.y, lejos = Math.hypot(dx, dy), dura = Date.now() - g.desde; d = null; clearTimeout(g.reloj);
    if (g.dedos > 1) { if (lejos > DESLIZA && Math.abs(dy) > Math.abs(dx)) return hacer(dy < 0 ? 'baja' : 'sube'); if (dura < CORTO + 200) dosDedos(); return; }
    const rapido = dura < LENTO + 100 && lejos > DESLIZA; if (g.explora && !(rapido && lejos > 2 * DESLIZA && alSoltar(g) > .45)) return dura < LENTO + 150 && lejos <= DESLIZA ? toqueLento(g) : hacer('suelta'); if (g.explora && g.era) marcar(g.era); // empezó despacio, pero era un deslizar
    if (rapido) return hacer(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'sigue' : 'antes' : dy > 0 ? 'vuelve' : 'todo');
    if (lejos <= DESLIZA) toque(g.x, g.y);
  }
  /** Dos toques seguidos, en cualquier parte, abren lo que se acaba de oír. Uno solo dice lo que hay debajo. */
  let abrio = 0; const abre = () => { clearTimeout(toco.reloj); toco = null; abrio = Date.now(); hacer('abre'); }; // un tercer toque seguido no cuenta
  function toque(x, y) { if (Date.now() - abrio < 300) return; if (toco && (!toco.lento || Math.hypot(toco.x - x, toco.y - y) < 120)) return abre(); if (toco) clearTimeout(toco.reloj); toco = { x, y, reloj: setTimeout(() => { toco = null; hacer('toque', bajo(x, y)); }, DOBLE) }; }
  /** Quien toca despacio también puede dar dos toques: si caen en el mismo sitio, valen. El primero ya dijo lo que había debajo. */
  function toqueLento(g) { if (toco && Math.hypot(toco.x - g.x, toco.y - g.y) < 120) { if (g.era) marcar(g.era); return abre(); } if (toco) clearTimeout(toco.reloj); toco = { x: g.x, y: g.y, lento: true, reloj: setTimeout(() => { toco = null; hacer('suelta'); }, DOBLE) }; }
  function dosDedos() { if (dedos2) { clearTimeout(dedos2); dedos2 = null; return hacer('pide'); } const callo = !maestro && callar(); dedos2 = setTimeout(() => { dedos2 = null; if (!callo) hacer('calla'); }, DOBLE); }
  /** Android se quedó con el toque porque empezó en el borde: su gesto de Atrás. Aquí se toma como lo que la persona quiso hacer, pasar o devolverse en la lista. */
  function cancela(e) { if (!propia()) return; tapar(e); if (d) { clearTimeout(d.reloj); cortado = d.x < BORDE ? { n: 1, hora: Date.now() } : d.x > innerWidth - BORDE ? { n: -1, hora: Date.now() } : null; } d = null; }
  for (const [t, f] of [['touchstart', empieza], ['touchmove', mueve], ['touchend', acaba], ['touchcancel', cancela]]) document.addEventListener(t, f, { capture: true, passive: false });
  document.addEventListener('contextmenu', e => { if (propia()) e.preventDefault(); }, true);
  // Con teclado, para quien conecte uno: las flechas, Enter y Escape
  document.addEventListener('keydown', e => { const g = propia() && { ArrowRight: 'sigue', ArrowDown: 'sigue', ArrowLeft: 'antes', ArrowUp: 'antes', Enter: 'abre', ' ': 'abre', Escape: 'vuelve', Backspace: 'vuelve' }[e.key]; if (g) { e.preventDefault(); e.stopImmediatePropagation(); hacer(g); } }, true);

  Lector.conVoz((t, urgente) => { if (!propia()) return false; Voz.decir(hablar(t), { sigue: !urgente }); return true; });

  let saliendo = 0;
  /** Atrás. suave: con el gesto, que nunca se sale de la app. Devuelve false solo si hay que salir. */
  function atras(suave) {
    if (!suave && cortado && Date.now() - cortado.hora < 900) { const { n } = cortado; cortado = null; hacer(n > 0 ? 'sigue' : 'antes'); return true; } cortado = null;
    if (maestro) { maestro('sale'); return true; } sonar('vuelve'); if (dejarDeOir()) return true; if (raiz() !== el('sinMirar')) return cadenaAtras(); if (volver()) return true;
    if (!suave && Date.now() - saliendo < 4000) { Voz.callar(); return false; } saliendo = Date.now(); Voz.decir(suave ? `Estás en el menú principal. ${dice(aqui)}` : 'Otra vez Atrás para salir de la app.'); return true;
  }

  // Lo que se abre encima. Lo que habla solo, como Viaje por voz, se deja hablar; de lo demás se dice el título.
  const HABLAN = ['porVoz', 'hojaVoz'];
  function cambioArriba() {
    if (!puesto) return; const r = raiz(); if (r === encima) return; const venia = encima; encima = r; if (!r) return; if (r === el('sinMirar')) { if (venia && venia.id === 'porVoz' && PorVoz.volver().length) menu('El viaje sigue.'); else if (venia && pila.length) mostrar(); return; }
    if (!propia()) return; marcar(r.id === 'porVoz' ? el('sigueVoz') : null); if (HABLAN.includes(r.id)) { colocar(); if (venia && venia.id === 'hojaVoz') leerAqui(); return; }
    setTimeout(() => { if (raiz() !== r) return; const v = cosas(), f = document.activeElement, t = r.querySelector('h2'); marcar(v.find(e => e === f) || v.find(e => e === t) || v[0] || null); if (!Voz.reciente() && !Voz.suena()) leerAqui(); }, 60);
  }
  for (const p of document.querySelectorAll('.panel')) new MutationObserver(cambioArriba).observe(p, { attributes: true, attributeFilter: ['hidden'] });
  // Cuando la app lleva el foco a algo para el lector de pantalla, aquí también se va para allá.
  document.addEventListener('focusin', e => { if (!propia() || maestro) return; const r = raiz(); if (!r || r === el('sinMirar') || !r.contains(e.target)) return; const c = cosas().find(x => x === e.target); if (!c || c === aqui) return; marcar(c); if (!Voz.reciente() && !Voz.suena()) leerAqui(); });

  // Prender, apagar y saber si TalkBack cambió
  let hablaba = null, conLector = false; async function mirarLector() {
    if (!puesto || document.hidden) return; await Nativo.revisar(); if (!puesto || !Nativo.estado) return; const habla = propia(), venia = conLector; conLector = !!Nativo.estado.lector; if (hablaba === habla) return; hablaba = habla; html.toggleAttribute('data-gestos', habla); const ensenaba = maestro; maestro = null; marcar(null);
    if (habla) Voz.preparar(); if (raiz() !== el('sinMirar') || ensenaba && volver()) return; if (!habla && !conLector) return PantallasSinMirar.sinVoz(); if (habla && !venia) return empezar();
    const dice = habla ? 'TalkBack está apagado: ahora habla la app.' : ''; habla && !leer('practico', false) ? PantallasSinMirar.practicar(a => volver(a), dice) : mostrar(dice);
  }
  setInterval(mirarLector, 3000);
  setInterval(() => { if (!document.hidden && puesto && pila.length && (pila[pila.length - 1].d || {}).buses) alDia(); }, 15000);
  document.addEventListener('visibilitychange', async () => {
    if (!puesto) return; if (document.hidden) { if (!Acompanar.actual()) Voz.callar(); return; } await mirarLector(); if (!propia() || raiz() !== el('sinMirar')) return;
    const dicta = dictando; dictando = 0; setTimeout(() => { if (dicta ? oyendo : !Voz.suena()) { oyendo = null; mostrar(); } }, dicta ? 1500 : 250); // al volver del dictado habla lo que se haya entendido
  });
  /** Se prende desde Ajustes o al contestar la pregunta del comienzo, y así queda. Falta decirle qué pantalla abrir: menu() o la que haya pedido una notificación. */
  function prender(si) {
    puesto = si; guardar('sinMirar', si); html.toggleAttribute('data-sin-mirar', si); hablaba = propia(); conLector = !!Nativo.estado && !!Nativo.estado.lector; html.toggleAttribute('data-gestos', hablaba);
    if (!si) { vez++; maestro = oyendo = null; pila.length = 0; marcar(null); Voz.callar(); encima = null; el('sinMirar').hidden = true; cambiarModo('inicio'); Inicio.pintar(); return; }
    if (modo !== 'inicio') cambiarModo('inicio'); Inicio.cerrar(); Voz.preparar();
  }
  // Al abrir con el modo ya prendido, la voz se va encendiendo mientras cargan los datos. Si se demoran, lo dice: un celular callado parece dañado.
  if ('sinMirar' in html.dataset) Nativo.revisar().then(() => { if (puesto || !Voz.hay() || Nativo.estado.lector) return; Voz.preparar(); setTimeout(() => { if (!puesto) Voz.decir('Abriendo.'); }, 1500); });
  /** El menú o, la primera vez que la app recibe los gestos, cómo se hacen. */
  function empezar(antes) { prender(true); if (propia() && !leer('practico', false)) { alInicio(); PantallasSinMirar.practicar(menu, antes); } else menu(antes); }
  return {
    empezar, propia, activo: () => puesto, marcar, puede: () => Voz.hay() || !!Nativo.estado && !!Nativo.estado.lector, prender, abrir, mostrar, alDia, cambio, mas, volver, quitar, menu, alInicio, esperar, dictar, sonar, atras, cosas, dice, hablar,
    /** Quien enseña los gestos los recibe todos hasta que termina: fn(gesto, lo que hay bajo el dedo). */
    ensenar(fn) { maestro = fn; },
    /** Lo que se está oyendo, para las pruebas. */
    aqui: () => aqui,
    /** La pantalla abierta muestra buses: hacen falta sus posiciones. */
    esperaBus: () => puesto && (PantallasSinMirar.vigilando() || pila.length > 0 && !!(pila[pila.length - 1].d || {}).buses)
  };
})();
