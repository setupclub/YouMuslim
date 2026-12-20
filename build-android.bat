@echo off
setlocal enabledelayedexpansion
echo ==================================================
echo   YouMuslim - Local Android APK Builder (Windows)
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed. Download Node.js 20+ from https://nodejs.org
    pause
    exit /b 1
)

echo [1/6] Installing npm dependencies...
call npm install
if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
)

if not exist "android" (
    echo [2/6] Adding Android platform...
    call npx cap add android
    if errorlevel 1 (
        echo [ERROR] npx cap add android failed.
        pause
        exit /b 1
    )
) else (
    echo [2/6] Android platform already exists.
)

echo [3/6] Downloading full offline Quran (114 Surahs, 30 Paras and 7 translations)...
node scripts/download-offline-quran.mjs
if errorlevel 1 (
    echo [WARN] Offline Quran download failed - continuing with in-app offline downloader.
)

echo [4/6] Merging YouMuslim native Kotlin code, 2-color icon, and 15s Adhan audio...
node scripts/setup-native.mjs android
if errorlevel 1 (
    echo [ERROR] Native setup script failed.
    pause
    exit /b 1
)

echo [5/6] Syncing web build to Android...
call npx cap sync android
if errorlevel 1 (
    echo [ERROR] npx cap sync android failed.
    pause
    exit /b 1
)

if "%~1"=="open" (
    echo Opening Android Studio...
    call npx cap open android
    exit /b 0
)

echo [6/6] Compiling Debug APK with Gradle...
pushd android
call gradlew.bat assembleDebug
set BUILD_ERR=%errorlevel%
popd

if not "%BUILD_ERR%"=="0" (
    echo.
    echo [NOTE] Gradle CLI build failed. Make sure Android Studio ^(Android SDK + JDK 21^) is installed,
    echo        or run:  npx cap open android   and click Build ^> Build APK^(s^) in Android Studio.
    pause
    exit /b 1
)

if not exist "output" mkdir output
set FOUND_APK=
for /r "android\app\build\outputs\apk" %%F in (*.apk) do (
    if not defined FOUND_APK set "FOUND_APK=%%F"
)

if defined FOUND_APK (
    copy /Y "!FOUND_APK!" "output\YouMuslim-Android.apk" >nul
    echo.
    echo ==================================================
    echo   SUCCESS! Your APK is ready:
    echo   output\YouMuslim-Android.apk
    echo ==================================================
) else (
    echo [WARN] Build finished, check android\app\build\outputs\apk\ for the APK.
)
pause
