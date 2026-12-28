// Para quien oye la app con TalkBack: nada se mueve de sitio al actualizarse, lo de atrás no se lee y los cambios se dicen solos.
const Lector = (() => {
  /** Pasa a un botón que ya está en pantalla lo que dice y lo que hace el nuevo. */
  function poner(v, n) {
    for (const a of [...v.attributes]) if (!n.hasAttribute(a.name)) v.removeAttribute(a.name);
    for (const a of n.attributes) if (v.getAttribute(a.name) !== a.value) v.setAttribute(a.name, a.value);
    if (n.nodeName === 'BUTTON') { v.replaceChildren(...n.childNodes); v.onclick = n.onclick; }
  }
  /** El que queda en pantalla: el viejo si es la misma fila o si no cambió nada, el nuevo si no. De los encabezados y los selectores se mira pieza por pieza. */
  function queda(v, n, mia) {
    if (!v || v === n || v.nodeName !== n.nodeName) return n;
    if (n.nodeName === 'BUTTON' && mia) { poner(v, n); return v; }
    if (v.isEqualNode(n)) return v;
    if (!n.matches('.cabviaje,.partes') || v.children.length !== n.children.length) return n;
    const partes = n.matches('.partes'); poner(v, n); [...n.children].forEach((h, i) => { const a = v.children[i], q = queda(a, h, partes); if (q !== a) a.replaceWith(q); }); return v;
  }
  // El borde del foco solo se dibuja a quien usa teclado: el lector de pantalla pone el suyo, y a los demás no les dice nada.
  addEventListener('keydown', e => { if (/^(Tab|Arrow)/.test(e.key)) document.documentElement.dataset.teclado = ''; }, true); addEventListener('pointerdown', () => { delete document.documentElement.dataset.teclado; }, true);
  const nombre = e => e.getAttribute('aria-label') || e.textContent.trim() || e.id, elFoco = () => { const e = document.activeElement; return e && e !== document.body ? e : null; };
  /** Se acuerda de un elemento para encontrarlo cuando su caja se vuelva a dibujar: el que se llame igual o, si cambió de nombre, el que quedó en su puesto. */
  function recordar(e) {
    if (!e) return () => null; const caja = e.parentElement.closest('[id]') || document.body, quien = nombre(e), todos = () => [...caja.querySelectorAll(e.nodeName)], i = todos().indexOf(e);
    return () => { if (e.isConnected) return e; const l = todos(), a = l.find(x => nombre(x) === quien); return a && a.disabled ? a.parentElement.querySelector('button:not(:disabled)') : a || l[Math.min(i, l.length - 1)] || null; };
  }
  const seVe = e => !!e && e.getClientRects().length > 0 && !e.closest('[inert]');
  /** Si lo que se busca quedó dentro de un bloque cerrado, el botón que lo abre. */
  const aMano = e => { const c = e && !e.hasAttribute('aria-expanded') && e.closest('.desplega:not(.abierto)'); return c ? c.querySelector('[aria-expanded]') || document.getElementById('verAjustes') : e; };
  const enfocar = x => { const e = aMano(x); if (seVe(e) && e !== document.activeElement) e.focus({ preventScroll: true }); };
  /** Hace un cambio en una caja sin que pierda el foco el botón que lo tenía. */
  function sinPerder(caja, hacer) { const a = elFoco(), vuelve = a && a !== caja && caja.contains(a) ? recordar(a) : null; hacer(); if (vuelve) enfocar(vuelve()); }
  /** Como replaceChildren, para lo que cambia porque la persona tocó algo: quien oye sigue en el mismo botón. */
  const cambiar = (caja, nuevos) => sinPerder(caja, () => caja.replaceChildren(...nuevos));
  /** Como replaceChildren, para lo que se actualiza solo: la fila con la misma data-k, o con el mismo texto, sigue siendo la misma. Cambian lo que dice y su orden, no el lugar de quien la está oyendo. */
  function refrescar(caja, nuevos) {
    const clave = e => e.dataset.k || `${e.nodeName}|${e.className}|${e.textContent}`, viejos = new Map(); for (const e of caja.children) { const k = clave(e); viejos.has(k) ? viejos.get(k).push(e) : viejos.set(k, [e]); }
    sinPerder(caja, () => {
      const quedan = nuevos.map(n => queda((viejos.get(clave(n)) || []).shift(), n, true)), set = new Set(quedan); for (const h of [...caja.childNodes]) if (!set.has(h)) h.remove();
      quedan.forEach((n, i) => { const aqui = caja.childNodes[i] || null; if (aqui !== n) n.isConnected && caja.moveBefore ? caja.moveBefore(n, aqui) : caja.insertBefore(n, aqui); });
    });
  }
  /** "1 h 5 min" se dice "1 hora 5 minutos". */
  const largo = t => t.replace(/\u00a0/g, ' ').replace(/ · /g, ', ').replace(/\b(\d+) h\b/g, (m, n) => `${n} ${n === '1' ? 'hora' : 'horas'}`).replace(/\b(\d+) min\b/g, (m, n) => `${n} ${n === '1' ? 'minuto' : 'minutos'}`);
  /** Un paso se oye como una sola frase; lo que se ve en pedazos queda para los ojos. Lo que se despliega se sigue pudiendo abrir. */
  function frase(d, texto) {
    for (const h of d.children) if (h.nodeName !== 'DETAILS') h.setAttribute('aria-hidden', 'true');
    const p = document.createElement('p'); p.className = 'voz'; d.classList.add('con-voz'); p.textContent = largo(`${texto}.`).replace(/\.\.+/g, '.'); d.prepend(p); return d;
  }
  /** Lo dice el lector de pantalla, sin mover el foco. urgente: corta lo que esté diciendo. Si en vez de él habla la app, lo dice ella: ver sin-mirar.js. */
  let caja, otraVoz = null; function decir(texto, urgente) {
    if (otraVoz && otraVoz(texto, urgente)) return;
    if (document.ariaNotify) return document.ariaNotify(texto, { priority: urgente ? 'high' : 'normal' });
    if (!caja) { caja = document.createElement('div'); caja.className = 'solo-voz'; caja.setAttribute('role', 'status'); document.body.append(caja); }
    caja.textContent = ''; setTimeout(() => { caja.textContent = texto; }, 60);
  }
  /** Con un panel abierto, lo de atrás no existe para el lector. Al abrir, el foco va al panel; al cerrar, vuelve al botón que lo abrió. */
  const abrio = new Map();
  function paneles() {
    const abiertos = [...document.querySelectorAll('.panel')].filter(p => !p.hidden), p = abiertos[abiertos.length - 1];
    for (const e of [document.getElementById('inicio'), document.querySelector('header'), document.getElementById('viaje'), document.getElementById('ficha'), ...document.querySelectorAll('.panel')]) e.inert = !!p && e !== p;
    for (const [x, vuelve] of [...abrio]) if (x.hidden) { abrio.delete(x); if (!seVe(elFoco())) enfocar(vuelve()); }
    if (p && !abrio.has(p)) { const a = elFoco(); abrio.set(p, recordar(a && !p.contains(a) ? a : null)); if (!p.contains(a)) ponerEn(p.querySelector('h2') || p); } // nunca en la casilla de buscar: abriría el teclado
  }
  const ponerEn = e => { if (!e.hasAttribute('tabindex') && !e.matches('button,a,input,select')) e.tabIndex = -1; enfocar(e); };
  /** Al abrir una hoja, el lector empieza por su título y no por la barra de arriba. */
  function ir(e) { if (!e) return; if (!e.closest('.panel')) abrio.clear(); paneles(); ponerEn(e); }
  /** Cuando llega algo que la persona esperaba. Si se quedó sin sitio, porque se borró lo que estaba oyendo, sigue en e. Si está en otra cosa, solo se le cuenta. */
  function seguir(e, texto) { if (e && !seVe(elFoco())) ir(e); else decir(texto); }
  // El mapa es una sola cosa con nombre: lo que tiene adentro se oye en listas, en "Cerca de mí" y en el buscador.
  const mapa_ = document.getElementById('mapa'), nombrar = () => mapa_.setAttribute('aria-label', document.body.dataset.modo === 'mapa' ? 'Mapa. Con Cerca de mí se oyen las paradas' : 'Mapa'); mapa_.setAttribute('role', 'img'); nombrar();
  /** Al volver al inicio, el foco regresa a lo último que se tocó ahí. En el mapa y en una ruta empieza por lo que los nombra. */
  let deInicio = recordar(null); document.getElementById('inicio').addEventListener('focusin', e => { deInicio = recordar(e.target); });
  new MutationObserver(() => {
    nombrar(); paneles(); const e = { inicio: deInicio(), mapa: mapa_, rutas: document.getElementById('elegir') }[document.body.dataset.modo]; if (!seVe(elFoco())) enfocar(e);
  }).observe(document.body, { attributes: true, attributeFilter: ['data-modo'] });
  const NOMBRES = { lista: 'Rutas y paradas' }; // los que no tienen título a la vista
  for (const p of document.querySelectorAll('.panel')) { p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); const h = p.querySelector('h2'); if (h) { h.id = h.id || p.id + 'Titulo'; p.setAttribute('aria-labelledby', h.id); } else if (NOMBRES[p.id]) p.setAttribute('aria-label', NOMBRES[p.id]); new MutationObserver(paneles).observe(p, { attributes: true, attributeFilter: ['hidden'] }); }
  return { cambiar, refrescar, decir, ir, seguir, frase, largo, conVoz: fn => { otraVoz = fn; } };
})();
