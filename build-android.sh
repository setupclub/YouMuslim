#!/usr/bin/env bash
set -euo pipefail

echo "=================================================="
echo "  YouMuslim - Local Android APK Builder"
echo "=================================================="

command -v node >/dev/null 2>&1 || { echo "[ERROR] Node.js 20+ is required (https://nodejs.org)"; exit 1; }

echo "[1/6] Installing npm dependencies..."
npm install

if [ ! -d "android" ]; then
  echo "[2/6] Adding Android platform..."
  npx cap add android
else
  echo "[2/6] Android platform already exists."
fi

echo "[3/6] Downloading full offline Quran (114 Surahs, 30 Paras & 7 translations)..."
node scripts/download-offline-quran.mjs || echo "[WARN] Offline Quran download failed - continuing with in-app downloader."

echo "[4/6] Merging YouMuslim native Kotlin code, 2-color icon & 15s Adhan audio..."
node scripts/setup-native.mjs android

echo "[5/6] Syncing Capacitor Android project..."
npx cap sync android

if [ "${1:-}" = "open" ]; then
  echo "Opening Android Studio..."
  npx cap open android
  exit 0
fi

echo "[6/6] Building Debug APK..."
(cd android && chmod +x gradlew && ./gradlew assembleDebug)

mkdir -p output
APK_PATH=$(find android/app/build/outputs/apk -name "*.apk" | head -n 1)
if [ -n "$APK_PATH" ]; then
  cp "$APK_PATH" output/YouMuslim-Android.apk
  echo ""
  echo "=================================================="
  echo "  SUCCESS! APK ready at: output/YouMuslim-Android.apk"
  echo "=================================================="
else
  echo "[WARN] Build completed; inspect android/app/build/outputs/apk/"
fi
