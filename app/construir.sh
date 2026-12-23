#!/bin/bash
# Compila el APK con paquetes de Ubuntu: android-sdk-platform-23 aapt apksigner dalvik-exchange zipalign
# Uso: ./construir.sh LLAVE.p12 SALIDA.apk   (contraseña de la llave en KS_PASS)
set -euo pipefail
llave=$(realpath "$1"); salida=$(realpath -m "$2"); cd "$(dirname "$0")"
jar=/usr/lib/android-sdk/platforms/android-23/android.jar; t=$(mktemp -d)
mkdir "$t/clases"
javac -source 8 -target 8 -Xlint:-options -bootclasspath $jar -d "$t/clases" $(find src -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$t/classes.dex" "$t/clases"
aapt package -f -M AndroidManifest.xml -S res -A ../web -I $jar -F "$t/a.apk"
(cd "$t" && aapt add a.apk classes.dex >/dev/null)
zipalign -f -p 4 "$t/a.apk" "$t/b.apk"
apksigner sign --ks "$llave" --ks-pass env:KS_PASS --out "$t/c.apk" "$t/b.apk"
cp "$t/c.apk" "$salida"
