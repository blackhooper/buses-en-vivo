"""Pone al día rutas.json y viajes.json con el archivo diario de TransMilenio. Uso: python actualizar.py [AAAAMMDD]     (necesita duckdb, numpy y node)
Baja el archivo de hoy (o el de ayer, si aún no sale), genera los datos aparte, los revisa contra los publicados y solo entonces los reemplaza.
Cada archivo describe bien su propio día; de los otros tipos de día repite el último que hubo. Después de un festivo especial (25 de diciembre, 1 de enero)
sigue trayendo ese horario como si fuera el de cualquier domingo. Por eso fuentes.json recuerda, para cada tipo de día, el último archivo con horario normal.
Si algo falla termina con error y web/ queda igual."""
import collections, csv, datetime as dt, io, json, pathlib, shutil, subprocess, sys, tempfile, urllib.error, urllib.request, zipfile

raiz = pathlib.Path(__file__).resolve().parent.parent; web = raiz / "web"; FUENTES = raiz / "herramientas/fuentes.json"; NOMBRE = {"1": "hábil", "2": "sábado", "4": "domingo o festivo"}
NECESARIOS = ["agency.txt", "calendar_dates.txt", "frequencies.txt", "routes.txt", "shapes.txt", "stop_times.txt", "stops.txt", "trips.txt"]
hoy = dt.datetime.now(dt.timezone(dt.timedelta(hours=-5))).date()
dias = sys.argv[1:] or [f"{hoy - dt.timedelta(d):%Y%m%d}" for d in (0, 1)]

def bajar(dia, a):
    zipf = a.with_suffix(".zip")
    with urllib.request.urlopen(f"https://storage.googleapis.com/gtfs-estaticos/GTFS_{dia}.zip", timeout=60) as r, open(zipf, "wb") as f: shutil.copyfileobj(r, f)
    with zipfile.ZipFile(zipf) as z:
        for n in NECESARIOS: z.extract(n, a) # la extracción comprueba el CRC de cada archivo
    zipf.unlink()

def elegir(gtfs, fecha, normales):
    """De qué archivo sale cada tipo de día. Devuelve ({tipo: fecha}, normales nuevos). Termina con error si el horario del propio día trae demasiado poco."""
    rutas, viajes = collections.defaultdict(set), collections.Counter()
    with open(gtfs / "trips.txt", encoding="utf-8-sig") as f:
        for v in csv.DictReader(f): rutas[v["service_id"]].add(v["route_id"]); viajes[v["service_id"]] += 1
    with open(gtfs / "calendar_dates.txt", encoding="utf-8-sig") as f: festivo = any(c["date"] == fecha.replace("-", "") and c["service_id"] == "4" and c["exception_type"] == "1" for c in csv.DictReader(f))
    semana = dt.date.fromisoformat(fecha).weekday(); propio = "4" if festivo or semana == 6 else "2" if semana == 5 else "1"
    usar, nuevos = {}, dict(normales)
    for s in "124":
        n = normales[s]; queda = min(len(rutas[s]) / n["rutas"], viajes[s] / n["viajes"]); este = {"fecha": fecha, "rutas": len(rutas[s]), "viajes": viajes[s]}
        if s == propio and queda < .75: sys.exit(f"NO se publica: el horario de {NOMBRE[s]} trae {este}, y lo normal es {n}")
        usar[s] = fecha if s == propio or queda > .9 else n["fecha"]
        if queda > .9 or s == propio and not festivo: nuevos[s] = este
        print(NOMBRE[s], f"{queda:.0%} de lo normal, sale del archivo del", usar[s])
    return usar, nuevos

with tempfile.TemporaryDirectory() as t:
    t = pathlib.Path(t)
    for dia in dias:
        try: bajar(dia, t / "gtfs"); break
        except urllib.error.HTTPError as e:
            if e.code != 404: raise
    else: sys.exit("No hay archivo de " + " ni de ".join(dias))
    fecha = f"{dia[:4]}-{dia[4:6]}-{dia[6:]}"
    if json.loads((web / "rutas.json").read_text())["fecha"] >= fecha and not sys.argv[1:]: print("Ya está al día:", fecha); sys.exit()
    usar, normales = elegir(t / "gtfs", fecha, json.loads(FUENTES.read_text())); viejas = {f: t / f for f in usar.values() if f != fecha}
    for f, carpeta in viejas.items(): bajar(f.replace("-", ""), carpeta)
    nueva = t / "web"; shutil.copytree(web, nueva)
    subprocess.run([sys.executable, raiz / "herramientas/preparar_datos.py", t / "gtfs", nueva, fecha, *[f"{s}={viejas[f]}" for s, f in usar.items() if f in viejas]], check=True)
    subprocess.run(["node", raiz / "herramientas/revisar_datos.js", web, nueva], check=True)
    FUENTES.write_text(json.dumps(normales, indent=1) + "\n")
    sin_fecha = lambda d: [{k: v for k, v in json.loads((d / n).read_text()).items() if k != "fecha"} for n in ("rutas.json", "viajes.json")]
    if sin_fecha(web) == sin_fecha(nueva): print("Sin cambios frente a lo publicado"); sys.exit()
    for n in ("rutas.json", "viajes.json"): shutil.copyfile(nueva / n, web / n)
version = json.loads((web / "version.json").read_text())["version"]
subprocess.run([sys.executable, raiz / "herramientas/versionar.py", version], check=True)
print("Datos del", fecha)
