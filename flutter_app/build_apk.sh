#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "[1/4] Generating Android runner files (minSdk 23)..."
flutter create --platforms=android --org com.smartbyte.college --project-name smart_byte .

if [ -f android/app/build.gradle.kts ]; then
  sed -i.bak 's/minSdk = flutter.minSdkVersion/minSdk = 23/g' android/app/build.gradle.kts && rm -f android/app/build.gradle.kts.bak
elif [ -f android/app/build.gradle ]; then
  sed -i.bak 's/minSdkVersion flutter.minSdkVersion/minSdkVersion 23/g' android/app/build.gradle
  sed -i.bak 's/minSdk = flutter.minSdkVersion/minSdk = 23/g' android/app/build.gradle
  rm -f android/app/build.gradle.bak
fi

echo "[2/4] Fetching Flutter dependencies..."
flutter pub get

echo "[3/4] Running Smart Byte tests..."
flutter test

echo "[4/4] Building Android Release APK..."
flutter build apk --release
cp build/app/outputs/flutter-apk/app-release.apk ./smart-byte-release.apk

echo ""
echo "Done! Your Android APK is ready at:"
echo "  $(pwd)/smart-byte-release.apk"
