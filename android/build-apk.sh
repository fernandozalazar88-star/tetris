#!/bin/zsh
# Empaqueta el juego Tetris (WebView) como APK firmado de depuración.
# Requisitos: JDK 17, Android SDK platform 35 y build-tools 35.0.0.
set -euo pipefail

SCRIPT_DIR=${0:A:h}
PROJECT_DIR=${SCRIPT_DIR:h}
ANDROID_HOME=${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}
JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"

BUILD_TOOLS="$ANDROID_HOME/build-tools/35.0.0"
ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
BUILD_DIR="$SCRIPT_DIR/build"
KEYSTORE="$SCRIPT_DIR/tetris-debug.keystore"
OUTPUT="$PROJECT_DIR/tetris.apk"

SRC_MAIN="$SCRIPT_DIR/src/main"
ASSETS_DIR="$SRC_MAIN/assets"
RES_DIR="$SRC_MAIN/res"
JAVA_SRC="$SRC_MAIN/java/com/tetris/app/MainActivity.java"

VERSION_CODE=3
VERSION_NAME="1.2"

mkdir -p "$ASSETS_DIR" "$BUILD_DIR/classes" "$BUILD_DIR/dex"

echo "==> Copiando el juego a assets"
cp "$PROJECT_DIR/index.html" "$ASSETS_DIR/index.html"
cp "$PROJECT_DIR/style.css"   "$ASSETS_DIR/style.css"
cp "$PROJECT_DIR/tetris.js"   "$ASSETS_DIR/tetris.js"

echo "==> Compilando recursos"
"$BUILD_TOOLS/aapt2" compile --dir "$RES_DIR" -o "$BUILD_DIR/res.zip"

echo "==> Enlazando APK"
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/tetris-unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$SRC_MAIN/AndroidManifest.xml" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  -A "$ASSETS_DIR" \
  "$BUILD_DIR/res.zip"

echo "==> Compilando Java"
javac --release 8 -classpath "$ANDROID_JAR" -d "$BUILD_DIR/classes" "$JAVA_SRC"

echo "==> Convirtiendo a DEX"
(cd "$BUILD_DIR/classes" && jar cf "$BUILD_DIR/classes.jar" .)
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 24 \
  --output "$BUILD_DIR/dex" "$BUILD_DIR/classes.jar"

echo "==> Añadiendo classes.dex"
(cd "$BUILD_DIR/dex" && zip -q "$BUILD_DIR/tetris-unsigned.apk" classes.dex)

echo "==> Alineando APK"
"$BUILD_TOOLS/zipalign" -f -v -p 4 \
  "$BUILD_DIR/tetris-unsigned.apk" \
  "$BUILD_DIR/tetris-aligned.apk" >/dev/null

if [[ ! -f "$KEYSTORE" ]]; then
  echo "==> Generando clave de depuración"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias tetris \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass android -keypass android \
    -dname "CN=Tetris Debug,O=Tetris,C=US" >/dev/null
fi

echo "==> Firmando APK"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --ks-key-alias tetris \
  --out "$OUTPUT" \
  "$BUILD_DIR/tetris-aligned.apk"

echo "==> Verificando APK"
"$BUILD_TOOLS/apksigner" verify --verbose "$OUTPUT"
echo ""
echo "Creado: $OUTPUT"
ls -lh "$OUTPUT"
