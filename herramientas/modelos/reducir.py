"""Reduce cada hoja a una paleta de 128 colores con transparencia. Uso: python3 reducir.py CRUDO SALIDA"""
import pathlib, sys
from PIL import Image
o = pathlib.Path(sys.argv[2]); o.mkdir(exist_ok=True)
for f in sorted(pathlib.Path(sys.argv[1]).glob("*.png")):
    i = Image.open(f).convert("RGBA"); i.quantize(128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(o / f"bus-{f.stem}.png")
