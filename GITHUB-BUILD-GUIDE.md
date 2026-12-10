# YouMuslim — GitHub Cloud Build Guide (Android APK & iOS IPA)

This package builds both **Android APK** and **iOS Unsigned IPA** automatically on GitHub Actions without installing Android Studio or owning a Mac.

## What Is Included
- **Two-color YouMuslim logo & app icons** (automatically applied to Android & iOS during build)
- **Fixed 7-language switcher** (English, Bangla, Arabic RTL, Hindi, Urdu RTL, Indonesian, Malay)
- **Automatic client location detection** (native GPS + IP fallback + real city name)
- **15-second automatic Adhan** at all 5 daily prayer times + **Sound / Silent** toggle pills right beside each prayer time on Home
- **Password-protected Admin Access** (More -> Manage Content) where only Admin can manually edit/paste banners, custom verses, prayer-time minute offsets, footer notes, and posts
- **Smooth absolute-North Qibla compass**, **114-Surah & 30-Para Quran with audio recitation**, and **redesigned Prayer Guide**

## How to Build on GitHub
1. Extract this ZIP file.
2. Upload ALL extracted files to your GitHub repository (`setupclub/YouMuslim`) — make sure `.github/workflows/build.yml` is included (turn on **Show hidden items** in Windows/Mac, or push with `git push`).
3. Open the **Actions** tab on GitHub and wait for **Build YouMuslim (Android APK & iOS IPA)** to complete (~5–8 minutes).
4. Scroll down to **Artifacts** and download:
   - **`YouMuslim-Android-APK`** -> unzip to get `YouMuslim-Android.apk` (install directly on Android)
   - **`YouMuslim-iOS-Unsigned-IPA`** -> unzip to get `YouMuslim-iOS-Unsigned.ipa` (install on iPhone via Sideloadly/AltStore, or sign with an Apple Developer account for TestFlight/App Store)
