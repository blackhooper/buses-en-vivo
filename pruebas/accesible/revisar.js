// Revisión de accesibilidad para correr antes de publicar. Falla si algo se dañó. Uso: node revisar.js carpetaWeb [carpetaFotos]
// Necesita playwright con Chromium y gtfs-realtime-bindings. Los buses son simulados con el horario oficial, un miércoles a las 7:10 a. m.
const { spawn } = require('child_process'), path = require('path'), os = require('os');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../../web')), fotos = path.resolve(process.argv[3] || path.join(os.tmpdir(), 'accesible'));
const PRUEBAS = [
  ['Letra del celular al doble, 360 px: nada cortado', 'recorrido.js', web, fotos + '/letra-doble', '360:2'],
  ['Las dos cosas a la vez, 360 px: nada cortado', 'recorrido.js', web, fotos + '/las-dos', '360:2:1.9'],
  ['Tamaño Enorme en la app, 411 px: nada cortado', 'recorrido.js', web, fotos + '/enorme', '411:1:1.9'],
  ['Tamaño normal: sin errores ni botones sin nombre', 'recorrido.js', web, fotos + '/normal', '411:1'],
  ['Al cerrar o volver, el foco regresa a su sitio', 'volver.js', web],
  ['Con toques normales no aparecen bordes ni el teclado', 'anillo.js', web],
  ['El viaje se oye en frases y el bus sale pronto', 'viaje-leido.js', web],
  ['Encabezado a la vista y pasos sin puntos mudos', 'pegado.js', web],
  ['El lugar no se pierde cuando la app se actualiza', 'foco.js', web],
  ['Viaje por voz, de principio a fin', 'por-voz.js', web],
  ['Pasos del viaje: nada repetido y ruta sin tapar', 'detalle.js', web, fotos + '/detalle'],
  ['Comparar viajes sin salir de la lista, con dibujos', 'comparar.js', web, fotos + '/comparar'],
  ['Copito: permiso, puntos, etapas y otra tarjeta', 'copito.js', web, fotos + '/copito'],
  ['Mi ubicación en los mapas y aviso del transbordo', 'mi-lugar.js', web, fotos + '/lugar'],
  ['Volver al viaje en curso, aunque la app se haya cerrado', 'viaje-en-curso.js', web, fotos + '/curso'],
  ['Esperando el bus: minutos, otro que llega antes y cambiar a ese', 'en-el-transbordo.js', web, fotos + '/transbordo'],
  ['Actualizar la app: el botón responde y abre la versión', 'actualizar.js', web],
  ['Tiquete de viaje: preguntar, medir, imagen y compartir', 'tiquete.js', web, fotos + '/tiquete']
];
const correr = ([nombre, guion, ...args]) => new Promise(listo => {
  const t = Date.now(), p = spawn(process.execPath, [path.join(__dirname, guion), ...args], { env: { ...process.env, BASE: web + '/' } }); let salida = '';
  p.stdout.on('data', d => { salida += d; }); p.stderr.on('data', d => { salida += d; });
  p.on('close', codigo => { console.log(`${codigo ? 'FALLA' : 'bien '}  ${nombre} (${Math.round((Date.now() - t) / 1000)} s)`); if (codigo) console.log(salida.split('\n').filter(l => /MAL|FALLA|sin nombre|cortado|suspensivos|perdi|tapad|mudos|toque|rror|===/.test(l)).slice(0, 25).map(l => '         ' + l.slice(0, 220)).join('\n')); listo(codigo); });
});
(async () => {
  const cola = [...PRUEBAS], malas = []; // de a dos: con más, los tiempos de espera se quedan cortos
  await Promise.all([0, 1].map(async () => { while (cola.length) { const x = cola.shift(); if (await correr(x)) malas.push(x[0]); } }));
  console.log(malas.length ? `\n${malas.length} de ${PRUEBAS.length} fallaron. Fotos en ${fotos}` : `\nTodo bien. Fotos en ${fotos}`); process.exit(malas.length ? 1 : 0);
})();
