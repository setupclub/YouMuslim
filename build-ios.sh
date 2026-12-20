#!/usr/bin/env bash
set -euo pipefail

echo "=================================================="
echo "  YouMuslim - Local iOS Builder (macOS + Xcode)"
echo "=================================================="

if [ "$(uname -s)" != "Darwin" ]; then
  echo "[ERROR] iOS apps can only be built on a Mac with Xcode."
  echo "        Use YouMuslim-GitHub-Build.zip to build iOS in the cloud from Windows/Linux."
  exit 1
fi

command -v node >/dev/null 2>&1 || { echo "[ERROR] Node.js 20+ is required (https://nodejs.org)"; exit 1; }
command -v xcodebuild >/dev/null 2>&1 || { echo "[ERROR] Xcode Command Line Tools are required."; exit 1; }

echo "[1/5] Installing npm dependencies..."
npm install

if [ ! -d "ios" ]; then
  echo "[2/5] Adding iOS platform..."
  npx cap add ios
else
  echo "[2/5] iOS platform already exists."
fi

echo "[3/5] Downloading full offline Quran (114 Surahs, 30 Paras & 7 translations)..."
node scripts/download-offline-quran.mjs || echo "[WARN] Offline Quran download failed - continuing with in-app downloader."

echo "[4/5] Merging YouMuslim Swift files, Info.plist, 2-color AppIcon & 15s adhan.caf..."
node scripts/setup-native.mjs ios

echo "[5/5] Syncing Capacitor iOS project..."
npx cap sync ios

if [ "${1:-}" = "--ipa" ]; then
  echo "Building unsigned iOS IPA..."
  if [ -d "ios/App/App.xcworkspace" ]; then
    TARGET_FLAG="-workspace ios/App/App.xcworkspace"
  else
    TARGET_FLAG="-project ios/App/App.xcodeproj"
  fi
  xcodebuild $TARGET_FLAG \
    -scheme App \
    -configuration Release \
    -sdk iphoneos \
    -destination "generic/platform=iOS" \
    -derivedDataPath ios/build \
    CODE_SIGN_IDENTITY="" \
    CODE_SIGNING_REQUIRED=NO \
    CODE_SIGNING_ALLOWED=NO \
    build
  mkdir -p ios/ipa_build/Payload output
  APP_PATH=$(find ios/build/Build/Products -name "*.app" -maxdepth 3 | head -n 1)
  cp -R "$APP_PATH" ios/ipa_build/Payload/
  (cd ios/ipa_build && zip -r ../../output/YouMuslim-iOS-Unsigned.ipa Payload)
  echo ""
  echo "=================================================="
  echo "  SUCCESS! Unsigned IPA ready at: output/YouMuslim-iOS-Unsigned.ipa"
  echo "=================================================="
else
  echo "Opening project in Xcode..."
  npx cap open ios
fi
