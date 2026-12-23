// Qué buses del horario son de horas normales, cuáles de cierre y cuáles no se dibujan. Uso: node simulados.js
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/', base = JSON.parse(fs.readFileSync(W + 'rutas.json')), plan = require(W + 'viajes.js')(base, JSON.parse(fs.readFileSync(W + 'viajes.json')));
const todas = new Set(base.rutas.map((r, i) => i)), con = l => new Set(base.rutas.flatMap((r, i) => r[6].includes(l) ? [i] : [])), n = (rs, h, f = "2026-12-22") => { const v = plan.enLaCalle(rs, f, h * 360, 0); return [v.length, v.filter(x => x.momento === "normal").length, v.filter(x => x.momento === "cierre").length]; };
const ver = (h, f) => { const [a, b, c] = n(todas, h, f); console.log(String(h).padStart(5), 'h  en el horario', a, ' normales', b, ' de cierre', c, ' sin dibujar', a - b - c); return [a, b, c]; };
for (const h of [3, 4, 5, 7, 9, 12, 18, 20, 21, 22, 23, 23.5]) { const [a, b, c] = ver(h); if (h < 20) assert(c === 0 && b > a * .9); }
for (const h of [0.27, 0.47, 1]) { const [a, b, c] = ver(h, '2026-12-23'); assert(c > 0 && b === 0); }
const u = con('12-1'), f = '2026-12-23'; console.log('12-1:', { '9 p. m.': n(u, 21), '11:45 p. m.': n(u, 23.75), '12:16': n(u, .27, f), '12:28': n(u, .47, f), '12:45': n(u, .75, f), '3 a. m.': n(u, 3, f) });
assert(n(u, 21)[2] === 0 && n(u, 23.75)[1] === 0 && n(u, .27, f)[1] === 0 && n(u, .27, f)[2] > 0 && n(u, .75, f)[0] === 0);
const t = Date.now(); plan.enLaCalle(todas, '2026-12-24', 4320, 0); console.log('ms', Date.now() - t, 'bien');
