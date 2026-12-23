# Buses en vivo (prototipo)

App independiente para ver en el mapa los buses de TransMilenio y SITP. No es una app oficial.

- `web/`: la interfaz. La app instalada la descarga de la rama `main` de este repositorio, así que lo que se publica aquí llega a los celulares sin reinstalar.
- `app/`: la parte Android. Solo cambia cuando hace falta algo nativo, como un widget.
- `herramientas/versionar.py 0.3`: se corre después de cada cambio en `web/`. Calcula las huellas y sube el número de versión.
- `herramientas/preparar_datos.py`: genera `web/rutas.json` desde el archivo oficial diario, `https://storage.googleapis.com/gtfs-estaticos/GTFS_AAAAMMDD.zip`.
- `app/construir.sh`: compila el APK con paquetes de Ubuntu. La llave de firma no está en el repositorio.
- `pruebas/Prueba.java`: prueba las actualizaciones por aire.

Datos: TRANSMILENIO S.A. Mapa: © colaboradores de OpenStreetMap. Mapa interactivo: Leaflet.
