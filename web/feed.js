// Lector mínimo de GTFS Realtime (protobuf): posiciones de vehículos y avisos.
function lectorPb(buffer) {
  const b = new Uint8Array(buffer), v = new DataView(buffer), txt = new TextDecoder();
  function campos(ini, fin, fn) {
    let p = ini;
    const varint = () => { let r = 0, m = 1, x; do { if (p >= fin) throw Error('TransMilenio envió datos incompletos'); x = b[p++]; r += (x & 127) * m; m *= 128; } while (x & 128); return r; };
    while (p < fin) {
      const k = varint(), n = Math.floor(k / 8), t = k & 7;
      if (t === 0) fn(n, varint());
      else if (t === 2) { const l = varint(), a = p; p += l; if (p > fin) throw Error('TransMilenio envió datos incompletos'); fn(n, a, p); }
      else if (t === 5) { if (p + 4 > fin) throw Error('TransMilenio envió datos incompletos'); fn(n, v.getFloat32(p, true)); p += 4; }
      else if (t === 1) p += 8;
      else throw Error('TransMilenio envió algo que no son posiciones');
    }
  }
  const s = (a, z) => txt.decode(b.subarray(a, z));
  return { campos, s, fin: b.length };
}

function leerFeed(buffer) {
  const { campos, s, fin } = lectorPb(buffer);
  const feed = { hora: 0, buses: [], bytes: fin, entidades: 0 };
  campos(0, fin, (n, a, z) => {
    if (n === 1) campos(a, z, (n, x) => { if (n === 3) feed.hora = x; });
    if (n === 2) {
      feed.entidades++;
      const bus = { id: '', ruta: '', placa: '', lat: NaN, lon: NaN, hora: 0 }; let hay = false;
      campos(a, z, (n, a, z) => {
        if (n === 1) bus.id = s(a, z);
        if (n === 4) { hay = true; campos(a, z, (n, a, z) => {
          if (n === 1) campos(a, z, (n, a, z) => { if (n === 5) bus.ruta = s(a, z); });
          if (n === 2) campos(a, z, (n, x) => { if (n === 1) bus.lat = x; if (n === 2) bus.lon = x; });
          if (n === 5) bus.hora = a;
          if (n === 8) campos(a, z, (n, a, z) => { if (n === 1) bus.id = s(a, z); if (n === 2) bus.etiqueta = s(a, z); if (n === 3) bus.placa = s(a, z); });
        }); }
      });
      if (hay) feed.buses.push(bus);
    }
  });
  if (!feed.hora) throw Error('los datos no traen hora');
  return feed;
}

function leerAvisos(buffer) {
  const { campos, s, fin } = lectorPb(buffer), feed = { hora: 0, avisos: [] };
  const texto = (a, z) => { // prefiere español si hay varias traducciones
    const t = []; campos(a, z, (n, a, z) => { if (n === 1) { const x = { texto: '', idioma: '' }; campos(a, z, (n, a, z) => { if (n === 1) x.texto = s(a, z); if (n === 2) x.idioma = s(a, z); }); t.push(x); } });
    return (t.find(x => x.idioma.startsWith('es')) || t[0] || { texto: '' }).texto;
  };
  campos(0, fin, (n, a, z) => {
    if (n === 1) campos(a, z, (n, x) => { if (n === 3) feed.hora = x; });
    if (n === 2) campos(a, z, (n, a, z) => {
      if (n !== 5) return;
      const v = { causa: 1, efecto: 8, titulo: '', detalle: '', periodos: [], rutas: [], paradas: [] };
      campos(a, z, (n, a, z) => {
        if (n === 1) { const p = { desde: 0, hasta: 0 }; campos(a, z, (n, x) => { if (n === 1) p.desde = x; if (n === 2) p.hasta = x; }); v.periodos.push(p); }
        if (n === 5) campos(a, z, (n, a, z) => { if (n === 2) v.rutas.push(s(a, z)); if (n === 5) v.paradas.push(s(a, z)); if (n === 4) campos(a, z, (n, a, z) => { if (n === 5) v.rutas.push(s(a, z)); }); });
        if (n === 6) v.causa = a;
        if (n === 7) v.efecto = a;
        if (n === 10) v.titulo = texto(a, z);
        if (n === 11) v.detalle = texto(a, z);
      });
      feed.avisos.push(v);
    });
  });
  if (!feed.hora) throw Error('los datos no traen hora');
  return feed;
}
