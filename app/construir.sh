#!/bin/bash
# Compila el APK con paquetes de Ubuntu: android-sdk-platform-23 aapt apksigner dalvik-exchange zipalign
# ANDROID_JAR: clases de Android 14, para notificaciones. Es org.robolectric:android-all:14-robolectric-10818077 de Maven Central.
# Uso: ANDROID_JAR=android-all.jar ./construir.sh LLAVE.p12 SALIDA.apk   (contraseña de la llave en KS_PASS)
set -euo pipefail
llave=$(realpath "$1"); salida=$(realpath -m "$2"); cd "$(dirname "$0")"
jar=/usr/lib/android-sdk/platforms/android-23/android.jar; t=$(mktemp -d)
mkdir "$t/clases"
aapt package -f -m -J "$t" -M AndroidManifest.xml -S res -I "$ANDROID_JAR"
javac -source 8 -target 8 -Xlint:-options -bootclasspath "${ANDROID_JAR:?}:$jar" -d "$t/clases" $(find src "$t" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$t/classes.dex" "$t/clases"
aapt package -f -M AndroidManifest.xml -S res -A ../web -I "$ANDROID_JAR" -F "$t/a.apk"
(cd "$t" && aapt add a.apk classes.dex >/dev/null)
zipalign -f -p 4 "$t/a.apk" "$t/b.apk"
apksigner sign --ks "$llave" --ks-pass env:KS_PASS --out "$t/c.apk" "$t/b.apk"
cp "$t/c.apk" "$salida"
