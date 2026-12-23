# Buses en vivo (prototipo)

App independiente para ver en el mapa los buses de TransMilenio y SITP. No es una app oficial.

- `web/`: la interfaz. La app instalada la descarga de la rama `main` de este repositorio, así que lo que se publica aquí llega a los celulares sin reinstalar.
- `app/`: la parte Android. Solo cambia cuando hace falta algo nativo, como un widget.
- `herramientas/versionar.py 0.3`: se corre después de cada cambio en `web/`. Calcula las huellas y sube el número de versión.
- `herramientas/preparar_datos.py`: genera `web/rutas.json` desde el archivo oficial diario, `https://storage.googleapis.com/gtfs-estaticos/GTFS_AAAAMMDD.zip`.
- `web/viajes.js` y `web/viajes.json`: cálculo de viajes con los horarios oficiales, dentro del celular.
- `web/colores.js`: colores oficiales por letra de ruta, con sus fuentes.
- `web/direcciones.js` y `web/direcciones.json`: buscador de direcciones, barrios y lugares sin internet. Se genera con `herramientas/preparar_direcciones.py` desde Overture Maps y después `herramientas/completar_sur.py`.
- `web/futuras.json`: estaciones por abrir, con fuente y fecha. Se genera con `herramientas/preparar_futuras.py`; el planeador no las usa. Hay que quitar cada una cuando abra.
- `pruebas/movimiento.js`: comprueba los buses simulados con el horario y el avance estimado de los buses en vivo.
- `web/servicios.json`: tarifa, recarga, baños y cicloparqueaderos, copiados a mano de las páginas oficiales que ahí se citan. Hay que revisarlos cada tanto, sobre todo en enero, cuando suele cambiar la tarifa.
- `pruebas/conocidos.js`: comprueba el cálculo con viajes conocidos entre portales.
- `app/construir.sh`: compila el APK con paquetes de Ubuntu. La llave de firma no está en el repositorio.
- `web/tullave.js` y `app/.../Lector.java`: lectura del saldo de TuLlave por NFC. El lector solo acepta órdenes de lectura.
- `app/.../Vigia.java`: revisa los avisos de las rutas favoritas y llena el widget. Las rutas no salen del celular.
- `web/espera.js`: rehace las horas de cada opción de viaje con los buses en vivo (`pruebas/espera.js`).
- `web/tiendas.js`: lee en el celular la lista pública de puntos de recarga de TuLlave, una vez por semana, y ubica cada dirección. La lista no se guarda en este repositorio.
- `web/licencias.txt`: licencias de datos y programas de otros.
- `pruebas/android/NativoTest.java`: prueba la parte Android con Robolectric.
- `pruebas/Prueba.java`: prueba las actualizaciones por aire.
- `web/acompanar.js` y `app/src/.../Seguidor.java`: arman el viaje y deciden cuándo avisar antes de cada bajada. `pruebas/viajes_simulados.js` y `pruebas/Acompanar.java` lo miden con viajes simulados, con cortes de GPS y rutas expresas.
- `herramientas/actualizar.py` y `.github/workflows/datos.yml`: actualizan rutas y horarios cada madrugada, con revisión previa.

Datos: TRANSMILENIO S.A. Mapa: © colaboradores de OpenStreetMap. Mapa interactivo: Leaflet. Direcciones: DANE por OpenAddresses (CC BY 4.0). Lugares: Overture Maps (CDLA Permissive 2.0 y Apache 2.0). Barrios y vías: © colaboradores de OpenStreetMap (ODbL).
