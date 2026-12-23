# Buses en vivo (prototipo)

App independiente para ver en el mapa los buses de TransMilenio y SITP. No es una app oficial.

- `web/`: la interfaz. La app instalada la descarga de la rama `main` de este repositorio, así que lo que se publica aquí llega a los celulares sin reinstalar.
- `app/`: la parte Android. Solo cambia cuando hace falta algo nativo, como un widget.
- `herramientas/versionar.py 0.3`: se corre después de cada cambio en `web/`. Calcula las huellas y sube el número de versión.
- `herramientas/preparar_datos.py`: genera `web/rutas.json` desde el archivo oficial diario, `https://storage.googleapis.com/gtfs-estaticos/GTFS_AAAAMMDD.zip`.
- `web/viajes.js` y `web/viajes.json`: cálculo de viajes con los horarios oficiales, dentro del celular.
- `web/colores.js`: colores oficiales por letra de ruta, con sus fuentes.
- `web/servicios.json`: tarifa, recarga, baños y cicloparqueaderos, copiados a mano de las páginas oficiales que ahí se citan. Hay que revisarlos cada tanto, sobre todo en enero, cuando suele cambiar la tarifa.
- `pruebas/conocidos.js`: comprueba el cálculo con viajes conocidos entre portales.
- `app/construir.sh`: compila el APK con paquetes de Ubuntu. La llave de firma no está en el repositorio.
- `pruebas/Prueba.java`: prueba las actualizaciones por aire.

Datos: TRANSMILENIO S.A. Mapa: © colaboradores de OpenStreetMap. Mapa interactivo: Leaflet.
