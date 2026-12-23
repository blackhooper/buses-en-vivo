// Comprueba la lectura de la lista de puntos de recarga. Filas inventadas con direcciones reales. Uso: node pruebas/tiendas.js
const fs = require('fs'), assert = require('assert'), W = __dirname + '/../web/'; global.leer = () => null; global.guardar = () => {};
const T = require('../web/tiendas.js'), d = require('../web/direcciones.js')(JSON.parse(fs.readFileSync(W + 'direcciones.json')));
const html = '<script>x.innerHTML = "<tr><td>Kennedy</td><td>PAPELERIA A &amp; B</td><td>CL 26 SUR 73 68</td><td>09:24-18:02</td><td>08:00-13:54</td><td>Sin Servicio</td><tr><td>Usme</td><td>NOMBRE APELLIDO PRUEBA</td><td>CL 102 SUR 6 33</td><td>x</td><td>08:00-13:54</td><td>Sin Servicio</td><tr><td>Chapinero</td><td>CAJERO SERVIBANCA</td><td>CL 26 SUR 73 68</td><td></td><td></td><td></td>";</script>';
const filas = T.leerPagina(html); assert.equal(filas.length, 3); assert.equal(filas[0][1], 'PAPELERIA A & B');
T.preparar(filas, d).then(l => {
  assert.equal(l.length, 2, 'la dirección que no cae en su localidad no se muestra');
  assert.equal(l[0][2], 'PAPELERIA A & B'); assert.equal(l[1][2], '', 'el nombre de una persona no se guarda'); assert.deepEqual(l[1][4], ['', '08:00-13:54', '']);
  console.log('bien');
});
