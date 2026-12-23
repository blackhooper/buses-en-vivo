// Lector mínimo de GTFS Realtime (protobuf): solo las posiciones de vehículos.
function leerFeed(buffer) {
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
  const feed = { hora: 0, buses: [] };
  campos(0, b.length, (n, a, z) => {
    if (n === 1) campos(a, z, (n, x) => { if (n === 3) feed.hora = x; });
    if (n === 2) {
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
