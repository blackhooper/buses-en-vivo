"""Pone al día rutas.json y viajes.json con el archivo diario de TransMilenio. Uso: python actualizar.py [AAAAMMDD]     (necesita duckdb, numpy y node)
Baja el archivo de hoy (o el de ayer, si aún no sale), genera los datos aparte, los revisa contra los publicados y solo entonces los reemplaza.
Si algo falla termina con error y web/ queda igual."""
import datetime as dt, io, json, pathlib, shutil, subprocess, sys, tempfile, urllib.error, urllib.request, zipfile

raiz = pathlib.Path(__file__).resolve().parent.parent; web = raiz / "web"
NECESARIOS = ["agency.txt", "calendar_dates.txt", "frequencies.txt", "routes.txt", "shapes.txt", "stop_times.txt", "stops.txt", "trips.txt"]
hoy = dt.datetime.now(dt.timezone(dt.timedelta(hours=-5))).date()
dias = sys.argv[1:] or [f"{hoy - dt.timedelta(d):%Y%m%d}" for d in (0, 1)]

with tempfile.TemporaryDirectory() as t:
    t = pathlib.Path(t); zipf = t / "gtfs.zip"
    for dia in dias:
        try:
            with urllib.request.urlopen(f"https://storage.googleapis.com/gtfs-estaticos/GTFS_{dia}.zip", timeout=60) as r, open(zipf, "wb") as f: shutil.copyfileobj(r, f)
            break
        except urllib.error.HTTPError as e:
            if e.code != 404: raise
    else: sys.exit("No hay archivo de " + " ni de ".join(dias))
    fecha = f"{dia[:4]}-{dia[4:6]}-{dia[6:]}"
    if json.loads((web / "rutas.json").read_text())["fecha"] >= fecha and not sys.argv[1:]: print("Ya está al día:", fecha); sys.exit()
    with zipfile.ZipFile(zipf) as z:
        for n in NECESARIOS: z.extract(n, t / "gtfs") # la extracción comprueba el CRC de cada archivo
    zipf.unlink(); nueva = t / "web"; shutil.copytree(web, nueva)
    subprocess.run([sys.executable, raiz / "herramientas/preparar_datos.py", t / "gtfs", nueva, fecha], check=True)
    subprocess.run(["node", raiz / "herramientas/revisar_datos.js", web, nueva], check=True)
    sin_fecha = lambda d: [{k: v for k, v in json.loads((d / n).read_text()).items() if k != "fecha"} for n in ("rutas.json", "viajes.json")]
    if sin_fecha(web) == sin_fecha(nueva): print("Sin cambios frente a lo publicado"); sys.exit()
    for n in ("rutas.json", "viajes.json"): shutil.copyfile(nueva / n, web / n)
version = json.loads((web / "version.json").read_text())["version"]
subprocess.run([sys.executable, raiz / "herramientas/versionar.py", version], check=True)
print("Datos del", fecha)
