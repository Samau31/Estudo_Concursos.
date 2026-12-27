#!/bin/bash
# Build AAB (Google Play) sem Gradle, reaproveitando a toolchain do Gestão Pro:
# aapt2 proto (API 36) + javac + d8 + bundletool + jarsigner (mesma chave).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
JDK="$ROOT/../controle-financeira-apk/toolchain/jdk"
export JAVA_HOME="$JDK"
export PATH="$JAVA_HOME/bin:$PATH"
PTC="$ROOT/../gestao-pro-apk/play-toolchain"
BT="$PTC/android-sdk/build-tools/36.1.0"
ANDROID_JAR="$PTC/android-sdk/platforms/android-36/android.jar"
BUNDLETOOL="$PTC/dl/bundletool-all-1.18.3.jar"
BUILD="$ROOT/build-play"
OUT_DIR="$HOME/workspace/your_files/estudo-concursos-apk"
FINAL_AAB="$OUT_DIR/EstudoConcursos.aab"

for f in "$ANDROID_JAR" "$BT/aapt2" "$BT/d8" "$BT/apksigner" "$BUNDLETOOL" \
         "$JAVA_HOME/bin/javac" "$JAVA_HOME/bin/jarsigner"; do
  [ -e "$f" ] || { echo "FALTANDO: $f"; exit 1; }
done

rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex" "$BUILD/gen" "$BUILD/module/manifest" \
         "$BUILD/module/dex" "$OUT_DIR"

echo "== aapt2 compile/link (proto, targetSdk 36) =="
"$BT/aapt2" compile --dir res -o "$BUILD/compiled.zip"
"$BT/aapt2" link --proto-format -o "$BUILD/linked.zip" \
  -I "$ANDROID_JAR" \
  --manifest play/AndroidManifest.xml \
  --java "$BUILD/gen" \
  -A assets \
  "$BUILD/compiled.zip"

echo "== javac (compileSdk 36) =="
find src "$BUILD/gen" -name '*.java' > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$ANDROID_JAR" \
  -d "$BUILD/classes" @ "$BUILD/sources.txt" 2>/dev/null || \
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$ANDROID_JAR" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"

echo "== d8 =="
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

echo "== módulo base =="
(cd "$BUILD" && unzip -q -o linked.zip -d module)
mv "$BUILD/module/AndroidManifest.xml" "$BUILD/module/manifest/AndroidManifest.xml"
cp "$BUILD/dex/classes.dex" "$BUILD/module/dex/classes.dex"
(cd "$BUILD/module" && zip -q -r "$BUILD/base.zip" .)

echo "== bundletool build-bundle =="
java -jar "$BUNDLETOOL" build-bundle \
  --modules="$BUILD/base.zip" \
  --output="$BUILD/unsigned.aab"

echo "== assinar AAB (mesma chave do APK) =="
KS="$ROOT/estudo-concursos.keystore"
PROPS="$ROOT/keystore.properties"
STORE_PASS="$(grep '^storePassword=' "$PROPS" | cut -d= -f2-)"
KEY_PASS="$(grep '^keyPassword=' "$PROPS" | cut -d= -f2-)"
KEY_ALIAS="$(grep '^keyAlias=' "$PROPS" | cut -d= -f2-)"
cp "$BUILD/unsigned.aab" "$FINAL_AAB"
jarsigner -keystore "$KS" -storepass "$STORE_PASS" -keypass "$KEY_PASS" \
  -sigalg SHA256withRSA -digestalg SHA-256 \
  "$FINAL_AAB" "$KEY_ALIAS" >/dev/null
jarsigner -verify "$FINAL_AAB" | head -3

echo "== bundletool validate =="
java -jar "$BUNDLETOOL" validate --bundle="$FINAL_AAB"

echo "== APK universal a partir do AAB (conferência) =="
java -jar "$BUNDLETOOL" build-apks \
  --bundle="$FINAL_AAB" \
  --output="$BUILD/apks.apks" \
  --mode=universal \
  --ks="$KS" --ks-pass="pass:$STORE_PASS" \
  --ks-key-alias="$KEY_ALIAS" --key-pass="pass:$KEY_PASS" >/dev/null
(cd "$BUILD" && unzip -q -o apks.apks universal.apk)
"$BT/aapt2" dump badging "$BUILD/universal.apk" | head -6
echo "-- permissões --"
"$BT/aapt2" dump permissions "$BUILD/universal.apk"
"$BT/apksigner" verify --verbose "$BUILD/universal.apk" | head -4
unzip -l "$FINAL_AAB" | grep -E '\.so' || echo "nenhuma .so"

echo "AAB final: $FINAL_AAB"
ls -lh "$FINAL_AAB"
sha256sum "$FINAL_AAB"
