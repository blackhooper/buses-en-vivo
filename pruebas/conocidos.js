// Viajes sin transbordo conocidos entre portales (Infobae, 2024). El cálculo debe ofrecer la ruta directa un día hábil.
const { pl, base, est } = require('./planear.js');
const casos = [['G11 G12', 'Portal Norte', 'Portal Sur'], ['B11 B12', 'Portal Sur', 'Portal Norte'], ['H75', 'Portal Norte', 'Portal Usme'], ['B75', 'Portal Usme', 'Portal Norte'], ['H27', 'Portal Norte', 'Portal Tunal'], ['F28', 'Portal Norte', 'Portal Américas'], ['H15', 'Portal Suba', 'Portal Tunal'], ['C15', 'Portal Tunal', 'Portal Suba'],
  ['G30', 'Portal Suba', 'Portal Sur'], ['C30', 'Portal Sur', 'Portal Suba'], ['H17', 'Portal Suba', 'Portal Usme'], ['C17', 'Portal Usme', 'Portal Suba'], ['L25', 'Portal Suba', 'Portal 20 de Julio'], ['C25', 'Portal 20 de Julio', 'Portal Suba'], ['G22', 'Portal 80', 'Portal Sur'], ['D22', 'Portal Sur', 'Portal 80'], ['H20', 'Portal 80', 'Portal Usme'], ['D20', 'Portal Usme', 'Portal 80'],
  ['B16', 'Portal El Dorado', 'Terminal'], ['K16', 'Terminal', 'Portal El Dorado'], ['H54', 'Portal El Dorado', 'Portal Usme'], ['K54', 'Portal Usme', 'Portal El Dorado'], ['1', 'Portal El Dorado', 'Universidades']];
let mal = 0;
for (const [r, a, b] of casos) for (const [f, m] of [['2026-12-23', 420], ['2026-12-23', 1050]]) for (const prefiere of ['rapido', 'transbordos']) {
  const x = pl.planear(est(a), est(b), f, m, { prefiere }).opciones, d = x.filter(o => o.buses.length === 1).map(o => base.rutas[pl.P[o.buses[0].p][0]][1]);
  if (!d.some(q => r.split(' ').includes(q))) { mal++; console.log('sin', r, a, '→', b, m / 60 + 'h', prefiere, x.map(o => o.buses.map(z => base.rutas[pl.P[z.p][0]][1]).join('>') + ' ' + Math.round((o.llega - o.sale) / 6)).join(' | ')); }
}
console.log(casos.length * 4 - mal, 'de', casos.length * 4);
