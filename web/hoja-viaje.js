// El panel de las rutas: se agarra desde el borde de arriba, se minimiza al tocar o mover el mapa, y el mapa se va acomodando con él sin saltos.
const Hoja = (() => {
  const el = id => document.getElementById(id), h = el('viaje'), quieta = matchMedia('(prefers-reduced-motion:reduce)');
  const MARGEN = 26, grande = () => document.documentElement.hasAttribute('data-grande'), escala = () => parseFloat(getComputedStyle(h).zoom) || 1;
  const alto = () => h.hidden ? 0 : Math.max(0, innerHeight - h.getBoundingClientRect().top), poner = px => { h.style.maxHeight = `${px / escala()}px`; };
  const cabecera = () => h.querySelector('.cabviaje'), arriba = () => el('planear').getBoundingClientRect().bottom;
  let meta = null, cuadro = 0, moviendo = false, antes = 0, paso = null, dedo = null, bajada = false, va = null, alBajar = () => {};
  /** Lo que mide sin que nadie la haya movido. */
  function normal() { const m = h.style.maxHeight; h.style.maxHeight = ''; const v = alto(); h.style.maxHeight = m; return v; }
  const minimo = () => cabecera() ? cabecera().getBoundingClientRect().height + 2 : 0, maximo = () => Math.max(normal(), innerHeight - arriba() - 8);

  // El mapa. Todo se calcula en puntos del nivel 0, para poder usar cualquier acercamiento y no solo los enteros
  const P = x => mapa.project(x, 0), libre = () => { const W = mapa.getSize(), a = arriba(), b = W.y - alto(); return { W, a, b: Math.max(b, a + 60) }; };
  /** Dónde debe quedar el mapa: con toda la ruta a la vista entre los dos paneles, o con un sitio en la mitad. */
  function destino() {
    const { W, a, b } = libre();
    if (meta.sitio) { const z = meta.z, e = 2 ** z; return { z, c: L.point(meta.sitio.x, meta.sitio.y + (W.y / 2 - (a + (b - a) * .68)) / e) }; }
    const { caja, extremos } = meta, probar = (izq, der, sube, baja) => {
      const w = Math.max(60, W.x - izq - der), t = Math.max(40, b - a - sube - baja), m = caja.getSize(), z = Math.max(9, Math.min(16, Math.log2(Math.min(w / Math.max(m.x, 1e-6), t / Math.max(m.y, 1e-6))))), e = 2 ** z, q = caja.getCenter();
      return { z, c: L.point(q.x + (W.x / 2 - izq - w / 2) / e, q.y + (W.y / 2 - a - sube - t / 2) / e) };
    };
    // El inicio y el fin no pueden quedar debajo del botón de ubicación ni del de los buses en vivo
    const tapa = (o, id) => { const r = el(id).getBoundingClientRect(), e = 2 ** o.z; return r.width > 0 && extremos.some(p => { const x = (p.x - o.c.x) * e + W.x / 2, y = (p.y - o.c.y) * e + W.y / 2; return x > r.left - 12 && x < r.right + 12 && y > r.top - 12 && y < r.bottom + 12; }); };
    let o = probar(MARGEN, MARGEN, MARGEN, MARGEN), der = MARGEN; if (tapa(o, 'miLugar')) o = probar(MARGEN, der = 74, MARGEN, MARGEN);
    if (tapa(o, 'estado')) { const r = el('estado').getBoundingClientRect(); o = probar(MARGEN, der, r.bottom - a + 14, MARGEN); } return o;
  }
  const vista = () => ({ c: P(mapa.getCenter()), z: mapa.getZoom() }), aqui = o => mapa.unproject(o.c, 0);
  function parar() { cancelAnimationFrame(cuadro); cuadro = 0; if (paso) { poner(paso.a); if (paso.libre) h.style.maxHeight = ''; paso = null; } if (moviendo) { moviendo = false; mapa._moveEnd(true); } }
  function seguir() { if (!cuadro) { antes = performance.now(); cuadro = requestAnimationFrame(tic); } }
  /** Un cuadro de la animación: el panel avanza hacia su altura y el mapa va detrás, cada vez más cerca de donde debe quedar. */
  function tic(ahora) {
    cuadro = 0; const dt = Math.min(50, Math.max(1, ahora - antes)); antes = ahora;
    if (paso) { paso.t += dt; const k = Math.min(1, paso.t / 280), s = 1 - (1 - k) ** 3; poner(paso.de + (paso.a - paso.de) * s); if (k === 1) { if (paso.libre) h.style.maxHeight = ''; paso = null; } }
    let falta = false;
    if (meta && !h.hidden && !mapa._animatingZoom) {
      const o = destino(), v = moviendo && va || vista(), e = 2 ** v.z, lejos = Math.hypot(o.c.x - v.c.x, o.c.y - v.c.y) * e; falta = Math.abs(o.z - v.z) > .003 || lejos > .4;
      if (falta) {
        if (!moviendo) { mapa._stop(); moviendo = true; mapa._moveStart(true, false); }
        const k = 1 - Math.exp(-dt / 85), z = Math.abs(o.z - v.z) > .003 ? v.z + (o.z - v.z) * k : o.z, f = Math.abs(o.z - v.z) > .003 ? (2 ** -v.z - 2 ** -z) / (2 ** -v.z - 2 ** -o.z) : k;
        va = { c: v.c.add(o.c.subtract(v.c).multiplyBy(f)), z }; mapa._move(aqui(va), z, { pinch: true, round: false }); // se recuerda aquí, porque el mapa redondea su centro
      }
    } else if (mapa._animatingZoom) falta = true;
    if (falta || paso || dedo && dedo.va) seguir(); else if (moviendo) { moviendo = false; mapa._moveEnd(true); }
  }
  const luego = () => setTimeout(ir);
  function ir() {
    if (!meta || h.hidden) return; if (mapa._animatingZoom) { mapa.off('zoomend', luego); mapa.once('zoomend', luego); return; } // Leaflet no hace caso a mitad de un acercamiento
    const o = destino(), v = vista(), W = mapa.getSize(), e = 2 ** Math.min(o.z, v.z);
    // Desde muy lejos, o si la persona pidió menos movimiento, llega de una vez
    if (quieta.matches || grande() || Math.abs(o.z - v.z) > 3.5 || Math.abs(o.c.x - v.c.x) * e > W.x || Math.abs(o.c.y - v.c.y) * e > W.y) { parar(); mapa.setView(aqui(destino()), destino().z, { animate: false }); } else seguir();
  }
  /** Lleva el panel a una altura. libre: al llegar vuelve a medir lo que pida su contenido. */
  function llevar(a, libre) {
    if (grande()) return; if (quieta.matches) { poner(a); if (libre) h.style.maxHeight = ''; if (meta) ir(); return; }
    paso = { de: alto(), a, t: 0, libre }; seguir();
  }
  function marcar(si) {
    bajada = si; h.classList.toggle('bajada', si); const a = h.querySelector('.asa'); if (a) { a.setAttribute('aria-expanded', !si); a.setAttribute('aria-label', si ? 'Subir las rutas' : 'Bajar las rutas'); }
  }
  function minimizar(conMapa) { if (bajada || h.hidden || grande() || !cabecera() || !h.querySelector('.opcion,.linea-viaje')) return; alBajar(); if (!conMapa) { if (moviendo) parar(); meta_ = meta; meta = null; } marcar(true); llevar(minimo()); }
  let meta_ = null; // lo que se estaba viendo cuando la persona empezó a mover el mapa por su cuenta
  const volver = () => { if (!meta) meta = meta_; };
  function subir() { if (!bajada) return false; volver(); marcar(false); llevar(normal(), true); return true; }

  h.addEventListener('pointerdown', e => { if (e.button || grande() || !e.target.closest('.cabviaje')) return; dedo = { id: e.pointerId, y: e.clientY, alto: alto(), va: false, v: 0, t: e.timeStamp, u: e.clientY }; });
  addEventListener('pointermove', e => {
    if (!dedo || e.pointerId !== dedo.id) return; const d = dedo.y - e.clientY;
    if (!dedo.va) { if (Math.abs(d) < 7) return; dedo.va = true; dedo.y = e.clientY; paso = null; dedo.alto = alto(); dedo.min = minimo(); dedo.max = maximo(); volver(); if (bajada) marcar(false); h.classList.add('agarrada'); seguir(); return; }
    const t = Math.max(1, e.timeStamp - dedo.t); dedo.v = dedo.v * .6 + (e.clientY - dedo.u) / t * .4; dedo.t = e.timeStamp; dedo.u = e.clientY;
    poner(Math.min(dedo.max, Math.max(dedo.min, dedo.alto + dedo.y - e.clientY))); seguir();
  });
  const soltar = e => {
    if (!dedo || e.pointerId !== dedo.id) return; const g = dedo; dedo = null; if (!g.va) return; h.classList.remove('agarrada');
    h.addEventListener('click', no, true); setTimeout(() => h.removeEventListener('click', no, true), 60);
    const a = alto(), n = normal(), v = e.timeStamp - g.t > 90 ? 0 : g.v;
    if (v > .55 && a <= n + 4 || a < g.min + (n - g.min) * .35) { alBajar(); marcar(true); llevar(minimo()); } else if (v > .55 || Math.abs(a - n) < 26 || v < -.55 && a < n) llevar(n, true); else if (v < -.55) llevar(g.max); else seguir();
  };
  const no = e => { e.stopPropagation(); e.preventDefault(); };
  addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
  // Minimizado, cualquier toque lo vuelve a subir
  h.addEventListener('click', e => { if (bajada) { no(e); subir(); } }, true);

  /** Solo cuentan los gestos de la persona: lo que el mapa se mueve solo no pasa por aquí. */
  function iniciar(fn) {
    alBajar = fn; const m = mapa.getContainer(), enGlobo = e => e.target.closest('.leaflet-popup');
    document.addEventListener('pointerdown', e => { if (cuadro && !h.contains(e.target)) { const p = paso; paso = null; parar(); if (p) { poner(p.a); if (p.libre) h.style.maxHeight = ''; } } }, true);
    mapa.on('dragstart', () => minimizar()); m.addEventListener('click', e => { if (!enGlobo(e)) minimizar(); }, true); m.addEventListener('wheel', () => minimizar(), { passive: true }); m.addEventListener('touchstart', e => { if (e.touches.length > 1) minimizar(); }, { passive: true });
  }
  function asa() { const b = nodo('button', 'asa'); b.setAttribute('aria-expanded', !bajada); b.setAttribute('aria-label', bajada ? 'Subir las rutas' : 'Bajar las rutas'); b.onclick = () => minimizar(true); return b; }

  return {
    iniciar, asa, minimizar, subir, parar,
    /** Deja a la vista un recorrido. extremos: el inicio y el fin. */
    encuadrar(puntos, extremos) { meta = { caja: L.bounds(puntos.map(P)), extremos: extremos.map(P) }; meta_ = null; ir(); },
    /** Lleva el mapa a un sitio, en la mitad de lo que se ve. */
    mostrar(lat, lon) { meta = { sitio: P([lat, lon]), z: Math.max(16, Math.min(17, mapa.getZoom())) }; ir(); },
    /** Hace un cambio en el contenido y acompaña la nueva altura. */
    cambio(fn) { const a = alto(); fn(); if (h.style.maxHeight && !paso) return; paso = null; const b = normal(); if (Math.abs(a - b) > 2 && !quieta.matches && !grande()) { poner(a); llevar(b, true); } },
    /** Con un viaje nuevo, el panel vuelve a su altura. */
    nueva() { paso = null; dedo = null; h.style.maxHeight = ''; marcar(false); }
  };
})();
/** Cuadro pequeño con una explicación, junto a lo que se tocó. Se cierra al tocar en cualquier parte. */
const Globito = (() => {
  let g = null, de = null; const cerrar = () => { if (!g) return false; g.remove(); g = null; removeEventListener('scroll', cerrar, true); if (de && de.isConnected && de.tabIndex >= 0) de.focus({ preventScroll: true }); return true; };
  addEventListener('pointerdown', e => { if (g && !g.contains(e.target)) { const x = de; cerrar(); if (x && x.contains(e.target)) ya = x; } }, true); let ya = null;
  return {
    cerrar,
    abrir(junto, titulo, ...cuerpo) {
      if (ya === junto) { ya = null; return; } ya = null; cerrar(); de = junto; g = nodo('div', 'globito'); g.setAttribute('role', 'dialog'); g.setAttribute('aria-label', titulo); g.tabIndex = -1; g.append(nodo('b', '', titulo));
      if (cuerpo.length > 1) { const l = nodo('ul'); l.append(...cuerpo.map(t => nodo('li', '', t))); g.append(l); } else g.append(nodo('p', '', cuerpo[0]));
      document.body.append(g); const r = junto.getBoundingClientRect(), t = g.getBoundingClientRect(), z = parseFloat(getComputedStyle(g).zoom) || 1, sube = r.top - t.height - 10;
      g.style.top = `${(sube > 8 ? sube : Math.min(innerHeight - t.height - 8, r.bottom + 10)) / z}px`; g.style.left = `${Math.max(12, Math.min(innerWidth - t.width - 12, r.left + r.width / 2 - t.width / 2)) / z}px`; g.focus({ preventScroll: true }); setTimeout(() => addEventListener('scroll', cerrar, true), 50);
    }
  };
})();
