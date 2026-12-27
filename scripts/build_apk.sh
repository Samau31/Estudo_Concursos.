#!/bin/bash
# Build manual do APK (sem Gradle): aapt2 + javac + d8 + zipalign + apksigner.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
TC="$ROOT/toolchain"
export JAVA_HOME="$TC/jdk"
export PATH="$JAVA_HOME/bin:$PATH"
SDK="$TC/android-sdk"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
BUILD="$ROOT/build"
OUT_DIR="$HOME/workspace/your_files/estudo-concursos-apk"
FINAL_APK="$OUT_DIR/EstudoConcursos.apk"

for f in "$ANDROID_JAR" "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$JAVA_HOME/bin/javac" "$JAVA_HOME/bin/keytool"; do
  [ -e "$f" ] || { echo "FALTANDO: $f (rode scripts/setup_toolchain.sh)"; exit 1; }
done

rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex" "$BUILD/gen" "$OUT_DIR"

echo "== aapt2 compile =="
"$BT/aapt2" compile --dir res -o "$BUILD/res.zip"

echo "== aapt2 link =="
"$BT/aapt2" link -o "$BUILD/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest AndroidManifest.xml \
  --java "$BUILD/gen" \
  -A assets \
  "$BUILD/res.zip"

echo "== javac =="
find src "$BUILD/gen" -name '*.java' > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$ANDROID_JAR" \
  -d "$BUILD/classes" @"$BUILD/sources.txt" 

echo "== d8 =="
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

echo "== empacotar classes.dex =="
cp "$BUILD/unsigned.apk" "$BUILD/with-dex.apk"
(cd "$BUILD/dex" && zip -q "$BUILD/with-dex.apk" classes.dex)

echo "== zipalign =="
"$BT/zipalign" -f -p 4 "$BUILD/with-dex.apk" "$BUILD/aligned.apk"
"$BT/zipalign" -c -v 4 "$BUILD/aligned.apk" | tail -2

# Keystore própria (fica no projeto, NÃO é entregue ao usuário).
KS="$ROOT/estudo-concursos.keystore"
PROPS="$ROOT/keystore.properties"
if [ ! -f "$KS" ]; then
  PASS="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"
  keytool -genkeypair -keystore "$KS" -alias estudo-concursos \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$PASS" -keypass "$PASS" \
    -dname "CN=Estudo Concursos, O=Estudo Concursos, C=BR" >/dev/null
  printf 'storePassword=%s\nkeyPassword=%s\nkeyAlias=estudo-concursos\n' "$PASS" "$PASS" > "$PROPS"
  chmod 600 "$KS" "$PROPS"
  echo "Keystore gerada: $KS"
fi
STORE_PASS="$(grep '^storePassword=' "$PROPS" | cut -d= -f2-)"
KEY_PASS="$(grep '^keyPassword=' "$PROPS" | cut -d= -f2-)"

echo "== apksigner sign =="
"$BT/apksigner" sign --ks "$KS" --ks-key-alias estudo-concursos \
  --ks-pass "pass:$STORE_PASS" --key-pass "pass:$KEY_PASS" \
  --out "$FINAL_APK" "$BUILD/aligned.apk"

echo "== apksigner verify =="
"$BT/apksigner" verify --verbose "$FINAL_APK"

echo "== badging =="
"$BT/aapt2" dump badging "$FINAL_APK" | head -8
echo "APK final: $FINAL_APK"
ls -lh "$FINAL_APK"
sha256sum "$FINAL_APK"
