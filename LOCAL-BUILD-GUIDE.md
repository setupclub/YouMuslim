# YouMuslim — Local Computer Build Guide (Android & iOS)

> **v13:** admin login, Donate box and daily verse are explained in **ADMIN-GUIDE.md** (it replaces any older admin-login notes below).

Everything in this package is pre-configured with:
- **Two-color YouMuslim logo & app icons** (Android adaptive + round + legacy, and iOS 1024x1024 AppIcon)
- **Fixed 7-language switcher** (English, Bangla, Arabic RTL, Hindi, Urdu RTL, Indonesian, Malay)
- **Automatic client location detection** (native GPS + IP fallback + real city name)
- **15-second automatic Adhan** at all 5 daily prayer times (with **Sound / Silent** toggles right beside each prayer time on the Home screen)
- **Owner-only Admin Access** (see ADMIN-GUIDE.md); normal users have no login or account
- **100% Offline Quran, Duas, Tasbih, 99 Names & Prayer Guide** (the build scripts automatically download and bundle all 114 Surahs, 30 Paras, and all 7 language translations into `dist/offline-quran/` before syncing into Android/iOS)
- **One-tap Copy & Copy Translation** buttons on every Quran Ayah, Para Ayah, Dua, Verse of the Day, Tasbih, Prayer Guide, and 99 Names
- **Smooth absolute-North Qibla compass**, **Copyright page (Website & Email)**, and **redesigned Prayer Guide**

---

## Prerequisites
- **Node.js 20+** (https://nodejs.org)
- **For Android APK / AAB:** **Android Studio** (includes Android SDK + Java/JDK 21)
- **For iOS:** **Mac with Xcode** (if you are on Windows, use `YouMuslim-GitHub-Build.zip` to build iOS in the cloud)

---

## Option 1: Build Android APK on Windows (One-Click)
1. Extract this ZIP into a short folder path (for example `C:\YouMuslim`).
2. Double-click **`build-android.bat`** (or open Command Prompt inside the folder and run `build-android.bat`).
3. Your installable APK will be saved to:
   `output\YouMuslim-Android.apk`

> **Want to build a Signed Release APK/AAB for Google Play?**
> Run `build-android.bat open` to open the configured project directly in **Android Studio**, then go to **Build -> Generate Signed App Bundle / APK**.

---

## Option 2: Build Android APK on macOS / Linux
Open Terminal in the extracted folder and run:
```bash
chmod +x build-android.sh
./build-android.sh
```
Your installable APK will be saved to `output/YouMuslim-Android.apk`.

---

## Option 3: Build for iOS (Mac + Xcode Required)
Open Terminal in the extracted folder and run:
```bash
chmod +x build-ios.sh
./build-ios.sh
```
This installs dependencies, copies the 15s `adhan.caf`, merges `Info.plist` + `AdhanVolumeObserver.swift`, installs the two-color AppIcon, and opens **Xcode**.
- In Xcode: select your Apple Developer Team under **Signing & Capabilities**, connect your iPhone, and press **Run**, or choose **Product -> Archive** for TestFlight / App Store.
- To generate an **unsigned `.ipa`** via CLI instead of opening Xcode, run: `./build-ios.sh --ipa` (outputs `output/YouMuslim-iOS-Unsigned.ipa`).
