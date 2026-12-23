// node pruebas/direcciones.js [direcciones.tsv] : cómo se entienden las direcciones y, con una muestra real (vía, número, lat, lon), a cuántos metros quedan.
const fs = require('fs'), assert = require('assert'), d = require('../web/direcciones.js')(JSON.parse(fs.readFileSync(__dirname + '/../web/direcciones.json')));
const casos = { 'Calle 72 # 10-34': 'C72 10 34', 'cra 7 no. 32 - 16': 'K7 32 16', 'Cl 72 10 34': 'C72 10 34', 'CARRERA 68D #13-20 Sur': 'K68D 13 20 s', 'Av. Calle 26 # 59-51': 'C26 59 51', 'av calle 26 59 51': 'C26 59 51', 'calle 72 con carrera 10': 'C72 10 null', 'Kr 10 y Cl 72': 'K10 72 null', 'Calle 134 bis a # 9-51': 'C134bA 9 51', 'cll 6 sur #14a-55': 'C6 14A 55 s', 'dg 81d 72c 53': 'D81D 72C 53', 'Tv. 18 bis # 38-41': 'T18b 38 41', 'Avenida Caracas # 53-80': 'K14 53 80', 'av boyaca con calle 80': 'K72 80 null', 'Calle 5a sur este # 3-20': 'C5A 3 20 s e', 'autopista norte # 127-20': 'K45 127 20', 'Carrera 7 # 40b-61, Bogotá': 'K7 40B 61', 'ak 68 #13-51': 'K68 13 51', 'calle 80': 'C80 undefined undefined' };
for (const [t, r] of Object.entries(casos)) { const x = d.interpretar(t); assert.equal(x && `${x.via} ${x.cruce} ${x.placa}${x.sur ? ' s' : ''}${x.este ? ' e' : ''}`, r, t); }
for (const t of ['portal norte', 'unicentro', 'calles', '126A05', 'calle real']) assert.equal(d.interpretar(t), null, t);
console.log(Object.keys(casos).length, 'formas de escribir una dirección, bien');
if (process.argv[2]) {
  const e = []; let sin = 0, m = 0;
  for (const l of fs.readFileSync(process.argv[2], 'utf8').trim().split('\n')) {
    const [v, n, la, lo] = l.split('\t'), k = n.lastIndexOf(' '), r = d.direccion(`${v} # ${n.slice(0, k)}-${n.slice(k + 1)}`.replace(/ S\b/g, ' sur').replace(/ E\b/g, ' este')).lista; m++;
    if (!r.length) { sin++; continue; }
    e.push(Math.min(...r.map(x => Math.hypot((x.lat - la) * 110574, (x.lon - lo) * 110950))));
  }
  e.sort((a, b) => a - b); console.log(m, 'direcciones reales; sin resultado', sin, '; error en metros (50/90/95/99 %):', [.5, .9, .95, .99].map(q => Math.round(e[Math.floor(e.length * q)])));
}
