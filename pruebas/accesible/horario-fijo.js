// Una copia de la app con los datos de un día fijo, sacados del historial: el horario oficial cambia a diario y los viajes que se recorren palabra por palabra dejarían de salir. El código que se prueba es el de ahora.
const { execFileSync: git } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const DIA = 'd58017c', DATOS = ['rutas.json', 'viajes.json'];
module.exports = web => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'horario-')); fs.cpSync(web, d, { recursive: true }); process.on('exit', () => fs.rmSync(d, { recursive: true, force: true }));
  for (const f of DATOS) fs.writeFileSync(path.join(d, f), git('git', ['show', `${DIA}:web/${f}`], { cwd: __dirname, maxBuffer: 1 << 28 }));
  process.env.BASE = d + '/'; return d;
};
