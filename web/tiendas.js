// Tiendas y cajeros que recargan TuLlave. El celular lee la lista pública de TuLlave y ubica cada dirección aquí mismo.
// La lista no trae coordenadas: solo se muestra un punto si la dirección cae en la localidad que TuLlave dice.
const Tiendas = (() => {
  const URL_LISTA = 'vivo/recarga.html', DIAS = 7, VERSION = 1;
  const llano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Muchos puntos están a nombre de una persona. El nombre solo se muestra si parece de un negocio.
  const NEGOCIO = /\b(papeler|drog|farma|mis?celan|micelan|cajero|cafe|variedades|tienda|cigarrer|cabina|comunicacion|telecom|centro|multiserv|internet|supermerc|super|distribuid|punto|solucion|baloto|corresponsal|mini|interrapid|comercializ|accesorio|panal|ferreter|exito|olimpica|autoserv|pagos|mensajer|servi|lavaseco|donde|kiosco|almacen|detalles|masivos|hiper|gls|don |cacharr|panader|fruver|licor|plaza|comidas|copias|cyber|ciber|viveres|salsament|servibanca|sipaga|tecno|cel|market|store|local)/;
  let datos = null, pidiendo = null, armados = [], armadosDe = null;

  /** Filas de la página: localidad, nombre, dirección y tres horarios. */
  function leerPagina(html) {
    const td = '<td>([^<]*)</td>\\s*', r = new RegExp(`<tr>\\s*${td.repeat(6)}`, 'g'), filas = []; let m;
    while (m = r.exec(html)) filas.push(m.slice(1, 7).map(s => s.replace(/&amp;/g, '&').replace(/&quot;|\\"/g, '"').replace(/&#0?39;|\\'/g, "'").replace(/\s+/g, ' ').trim()));
    return filas;
  }
  /** Dónde queda, o null si no se puede ubicar con confianza. */
  function ubicar(direcciones, zona, direccion) {
    const z = llano(zona);
    return direcciones.direccion(direccion).lista.find(p => { const x = llano(p.tipo.split('· ')[1] || ''); return x === z || z === 'ciudad bolivar' && x === 'bogota' && / sur$/i.test(p.nombre); }) || null;
  }
  const respiro = () => new Promise(r => setTimeout(r)), reloj = () => typeof performance === 'object' ? performance.now() : Date.now();
  /** Ubica las direcciones por pedazos cortos, para que el mapa siga respondiendo. */
  async function preparar(filas, direcciones) {
    const lista = []; let desde = reloj();
    for (const [zona, nombre, direccion, ...horas] of filas) {
      if (reloj() - desde > 12) { await respiro(); desde = reloj(); }
      const p = ubicar(direcciones, zona, direccion); if (!p) continue;
      lista.push([+p.lat.toFixed(5), +p.lon.toFixed(5), NEGOCIO.test(llano(nombre)) ? nombre : '', direccion, horas.map(h => /^\d\d:\d\d-\d\d:\d\d$/.test(h) ? h : ''), /\b(cajero|servibanca)\b/i.test(nombre) ? 1 : 0]);
    }
    return lista;
  }
  const bonito = s => s.toLowerCase().replace(/(^|[\s.(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

  async function pedir() {
    const viejo = datos || leer('tiendas', null); if (viejo && viejo.v === VERSION) datos = viejo;
    if (datos && Date.now() - datos.leida < DIAS * 864e5) return datos;
    try {
      const r = await fetch(URL_LISTA); if (r.status === 404) throw Error('instalador'); if (!r.ok) throw Error('red');
      const filas = leerPagina(await r.text()); if (filas.length < 500) throw Error('lista');
      const d = await fetch('direcciones.json').then(r => r.json()), lista = await preparar(filas, crearDirecciones(d));
      datos = { v: VERSION, leida: Date.now(), total: filas.length, lista }; guardar('tiendas', datos);
    } catch (e) { if (!datos) throw e; } // si falla, sirve la anterior, con su fecha
    return datos;
  }
  return {
    leerPagina, preparar, ubicar,
    cargar: () => pidiendo = pidiendo || pedir().finally(() => { pidiendo = null; }),
    /** Puntos listos para mostrar; vacío mientras no se haya leído la lista. */
    puntos() {
      if (armadosDe === datos) return armados; armadosDe = datos;
      // Los textos se arman solo cuando se van a mostrar: son miles de puntos.
      return armados = (datos ? datos.lista : []).map(([lat, lon, nombre, direccion, horas, cajero]) => ({ lat, lon, horas, tienda: true, cajero: !!cajero, get nombre() { return nombre ? bonito(nombre) : 'Punto de recarga'; }, get direccion() { return bonito(direccion).replace(/\d+[a-z]+/g, x => x.toUpperCase()); } }));
    },
    resumen: () => datos && { leida: datos.leida, total: datos.total, ubicadas: datos.lista.length },
    porque: e => ({ instalador: 'Para ver las tiendas necesitas el instalador 1.2.', lista: 'La página de TuLlave cambió y no pude leer las tiendas.' })[e.message] || 'No pude leer la lista de tiendas de TuLlave. Revisa tu internet e intenta otra vez.'
  };
})();
if (typeof module === 'object') module.exports = Tiendas;
