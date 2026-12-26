"""Genera web/version.json. Uso: python3 versionar.py VERSION [NATIVO_MINIMO]
El número interno sube solo; las apps instaladas toman la versión con número mayor."""
import hashlib, json, pathlib, sys
web = pathlib.Path(__file__).resolve().parent.parent / "web"; v = web / "version.json"
ant = json.loads(v.read_text()) if v.exists() else {"numero": 1, "nativo": 2}
nuevo = {"version": sys.argv[1], "numero": ant["numero"] + 1, "nativo": int(sys.argv[2]) if len(sys.argv) > 2 else ant["nativo"],
         "archivos": {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(web.iterdir()) if f.name != "version.json"}}
v.write_text(json.dumps(nuevo, indent=1) + "\n"); print(nuevo["version"], nuevo["numero"])
