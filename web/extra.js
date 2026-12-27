// Parte de la app que viaja cifrada (extra-*.bin). Se abre en el celular con un código que se escribe una vez; sin él, no hay nada que ver ni que tocar.
const Extra = (() => {
  const VACIO = { copito: () => null, panel: () => [], ajustes: () => [], estilos: () => [], mapa: () => '', dibujo: () => null, activar() {} };
  let g = VACIO, llave = null; const partes = {}, sobre = {};
  const aB64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const abrirla = b => crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['decrypt']);
  const descifra = (k, b) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, k, b.subarray(12));
  /** Un paquete: 16 bytes de sal, 4 con el largo del índice, el índice y los archivos. Se suelta a los 20 s para no ocupar memoria. */
  function paquete(p) {
    if (!sobre[p]) { sobre[p] = fetch(`extra-${p}.bin`).then(r => { if (!r.ok) throw Error('no está'); return r.arrayBuffer(); }).then(b => new Uint8Array(b)); const suelta = () => { delete sobre[p]; }; sobre[p].then(() => setTimeout(suelta, 20000), suelta); }
    return sobre[p];
  }
  async function indice(p, k = llave) { const b = await paquete(p), n = new DataView(b.buffer).getUint32(16); return { ...JSON.parse(new TextDecoder().decode(await descifra(k, b.subarray(20, 20 + n)))), desde: 20 + n }; }
  /** Un archivo del paquete, ya abierto. */
  async function archivo(p, nombre) { const i = await (partes[p] ||= indice(p)), a = i.archivos[nombre]; if (!a) return null; const b = await paquete(p); return descifra(llave, b.subarray(i.desde + a[0], i.desde + a[0] + a[1])); }
  async function arrancar() {
    const s = document.createElement('script'); s.textContent = new TextDecoder().decode(await archivo('a', 'pro.js')); document.head.append(s); s.remove(); await g.listo;
  }
  /** Al abrir la app: si este celular ya tiene la llave, abre el paquete. Si algo falla, la app sigue como siempre. */
  async function iniciar() { try { const l = leer('extra', null); if (l) { llave = await abrirla(deB64(l)); await arrancar(); } } catch (e) { g = VACIO; } if (g === VACIO && leer('vestido', null)) { guardar('vestido', null); ponerVestido(); } }
  /** Prueba el código. true si era. */
  async function codigo(texto) {
    const t = texto.toUpperCase().replace(/[^A-Z0-9]/g, ''), b = await paquete('a'), base = await crypto.subtle.importKey('raw', new TextEncoder().encode(t), 'PBKDF2', false, ['deriveBits']);
    const l = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b.subarray(0, 16), iterations: 600000 }, base, 256), k = await abrirla(l); try { await indice('a', k); } catch (e) { return false; }
    llave = k; guardar('extra', aB64(l)); await arrancar(); g.activar(); return true;
  }
  // Cinco toques seguidos en la versión abren dónde escribirlo
  let toques = [];
  document.querySelector('#inicio>.version').onclick = e => {
    const t = Date.now(); toques = [...toques.filter(x => t - x < 3000), t]; if (toques.length < 5 || leer('extra', null) || document.getElementById('codigoExtra')) return; toques = [];
    const f = nodo('form'), l = nodo('label', 'campo', 'Código'), i = nodo('input'), m = nodo('p', 'aviso'), b = nodo('button', 'principal', 'Listo'); f.id = 'codigoExtra'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'characters'); m.setAttribute('role', 'status'); l.append(i); f.append(l, m, b); e.target.after(f); i.focus(); f.scrollIntoView({ block: 'end' });
    f.onsubmit = async v => { v.preventDefault(); if (!i.value.trim() || b.disabled) return; b.disabled = true; m.textContent = 'Un momento…'; let bien = false, falla = ''; try { bien = await codigo(i.value); } catch (x) { falla = 'No se pudo abrir. Intenta otra vez.'; } b.disabled = false; if (!bien) { m.textContent = falla || 'Ese código no es.'; return; } i.blur(); f.remove(); Inicio.pintar(); if (el('verAjustes').getAttribute('aria-expanded') !== 'true') el('verAjustes').click(); el('inicio').scrollTo({ top: 0, behavior: 'smooth' }); };
  };
  const el = id => document.getElementById(id);
  return { iniciar, archivo, poner(x) { g = { ...VACIO, ...x }; }, copito: () => g.copito(), panel: () => g.panel(), ajustes: l => g.ajustes(l), estilos: () => g.estilos(), mapa: m => g.mapa(m) || m, dibujo: n => g.dibujo(n) };
})();
