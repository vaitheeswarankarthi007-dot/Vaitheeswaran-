@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo [1/4] Generating Android runner files...
call flutter create --platforms=android --org com.smartbyte.college --project-name smart_byte .
if errorlevel 1 exit /b 1

if exist android\app\build.gradle.kts (
  powershell -Command "(Get-Content android\app\build.gradle.kts) -replace 'minSdk = flutter.minSdkVersion', 'minSdk = 23' | Set-Content android\app\build.gradle.kts"
) else if exist android\app\build.gradle (
  powershell -Command "(Get-Content android\app\build.gradle) -replace 'minSdkVersion flutter.minSdkVersion', 'minSdkVersion 23' -replace 'minSdk = flutter.minSdkVersion', 'minSdk = 23' | Set-Content android\app\build.gradle"
)

echo [2/4] Fetching Flutter dependencies...
call flutter pub get
if errorlevel 1 exit /b 1

echo [3/4] Running Smart Byte tests...
call flutter test
if errorlevel 1 exit /b 1

echo [4/4] Building Android Release APK...
call flutter build apk --release
if errorlevel 1 exit /b 1

copy /Y build\app\outputs\flutter-apk\app-release.apk smart-byte-release.apk >nul
echo.
echo Done! Your Android APK is ready at: %cd%\smart-byte-release.apk
pause
