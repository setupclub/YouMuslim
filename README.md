# You Muslim — FINAL package: Android (Google) + Huawei (AppGallery) + iOS

> **v13:** admin login, Donate box and daily verse are explained in **ADMIN-GUIDE.md** (it replaces any older admin-login notes below).

Native packaging for the **You Muslim** app — the Muslim Pro–style app
built and previewed as a web app: prayer times, Qibla, Quran (Surah and
30 Para), Duas, Tasbih, Prayer Guide, Hijri / Ramadan calendars, a Play
voice tab, and an in-app content backend (Manage Content) protected by
an **admin login lock**. This project wraps the web build with Capacitor
so it can be installed as a real phone app, and adds the native pieces a
web preview cannot do: exact GPS, background Adhan alarms, and
hardware-key stop.

- **App name:** You Muslim
- **App ID / package name:** `com.youmuslim.app` (same on Google, Huawei, iOS)
- **Capacitor:** 9.x (versions pinned in `package.json`, checked against npm on 2026-12-08)
- **Web build inside:** the latest live preview build, **v12** (exported 2026-12-08)

---

## Platforms at a glance

| Platform | Build | Output | Publish to | Needs |
|---|---|---|---|---|
| Android (Google) | `./gradlew assembleGoogleDebug` / `bundleGoogleRelease` | Debug APK (installs directly on a phone) + signed release AAB | Google Play Console | Android Studio (SDK + JDK bundled) |
| Huawei | `./gradlew assembleHuaweiRelease` / `bundleHuaweiRelease` (the `huawei` product flavor — see `huawei/`) | Release APK / AAB | **AppGallery Connect** | Android Studio + a Huawei developer account + your real `agconnect-services.json` (see `huawei/README-HUAWEI.md`) |
| iOS | Xcode → Product → Archive | Archive → TestFlight / App Store build | App Store Connect | **A Mac with Xcode** + a **paid Apple Developer account** |

Google and Huawei are two flavors of the *same* Android project
(dimension `"store"`, defined in `huawei/build-flavors.gradle`); iOS is
the Capacitor iOS platform of the same project.

---

## 1. Prerequisites

| Need | For |
|---|---|
| Node.js 20+ and npm | everything |
| Android Studio (with Android SDK + a JDK — both bundled with Studio) | Android (Google) and Huawei builds |
| Huawei developer account | AppGallery Connect (Huawei build) |
| A Mac with Xcode | iOS build — **iOS cannot be built on Windows/Linux** |
| Apple Developer account (paid, for TestFlight / App Store) | iOS distribution |
| Google Play Console account | Play Store distribution (optional for APK testing) |

> **Build-machine status of this package:** it was assembled in a Linux
> VM with Node v24 / npm 10, but **no Java, no Gradle and no Android SDK**
> were present, and there is no Mac/Xcode. So **no APK, AAB or IPA was
> compiled** — that step must be done on a machine with Android Studio
> (and a Mac for iOS), following the steps below. Nothing in this README
> claims otherwise.

## 2. The web build is already in (v12)

The exported You Muslim web build — the same one as the live preview,
**updated to v12 on 2026-12-08** — is **already in `dist/`**. Nothing to
copy. Its JS bundle is `dist/assets/index-tkw8gvsb.js` (577,174 bytes).

**What v12 contains:**
- **Admin login lock on Manage Content (new in v12):** the in-app
  backend (post/edit/delete announcements, verses, duas, articles) is
  gated by an admin login — first-time password setup, server-checked,
  drafts hidden from non-admins, logout and change-password inside.
  **Normal users stay completely account-free** — no signup or login
  anywhere else in the app.
- **Exact-GPS prayer times and Ramadan fasting calendar** (times fetched
  for the device's exact coordinates, with a Refresh GPS control), the
  **top-of-phone Qibla line** ("Qibla this way", turns as the phone
  turns), and the **20-second Adhan** (5×/day, speaker, auto-stop).
- **Quran by Surah and by 30 Para (Juz)** — the Para reader lists all
  30 Paras and reads every ayah in order.
- **Prayer Guide in all 7 languages** — English (default), Bangla,
  Arabic, Hindi, Urdu, Indonesian and Malay, fully translated (rakat
  chart + how-to steps for Fajr, Dhuhr, Asr, Maghrib, Isha, Jumu'ah and
  Witr). Home and the whole app follow the language selected in
  Settings; English is the default.
- **Second language + theme colour** selectable in Settings (Bangla,
  Arabic, Hindi, Urdu, Indonesian, Malay as the second language shown
  under English; four colour palettes).
- **Play voice tab in the bottom bar** — speaks today's prayer times,
  the Verse & Dua of the Day, and the Prayer Guide aloud in the user's
  Settings language using the device text-to-speech voice.
- **Arabic → Bangla pronunciation → meaning format everywhere Arabic
  appears** — every ayah / dua / dhikr / recitation shows: (1) the
  Arabic original, (2) **উচ্চারণ:** the pronunciation written in Bangla
  script, (3) **অর্থ:** the Bangla meaning, (4) the English meaning, and
  (5) the meaning in the selected language when different. This applies
  in the Surah reader, the 30 Para reader, Duas, Tasbih, the Prayer
  Guide, the Verse of the Day and the 99 Names.

`capacitor.config.ts` has `webDir: 'dist'`, so Capacitor will bundle
whatever is in `dist/`. If you later get a newer web export, replace the
contents of `dist/` with it.

## 3. Install + add the platforms

```
npm install
npx cap add android
npx cap add ios        # on a Mac only
npx cap sync
```

Then merge the native snippets in `src/native/`:

- **AndroidManifest:** add the permissions / service / receiver from
  `src/native/android/AndroidManifest.additions.xml` into
  `android/app/src/main/AndroidManifest.xml`.
- **Kotlin classes:** copy `MainActivity.kt`, `AdhanService.kt` and
  `BootReceiver.kt` into `android/app/src/main/java/com/youmuslim/app/`
  (replace the generated `MainActivity.kt` stub).
- **Adhan sound (Android):** copy `assets/adhan/adhan.mp3` (already in
  this package) to `android/app/src/main/res/raw/adhan.mp3` — see
  `assets/adhan/PLACE_ADHAN_FILE_HERE.md`.
- **Store flavors (Google + Huawei):** merge `huawei/build-flavors.gradle`
  into the generated Gradle files (Huawei Maven repo, AGConnect
  classpath, `google` / `huawei` product flavors). Details in
  `huawei/README-HUAWEI.md`.
- **iOS Info.plist:** add the keys from
  `src/native/ios/Info.plist.additions.plist` (location + motion usage
  descriptions) to `ios/App/App/Info.plist`.
- **iOS sound + volume observer:** add the trimmed `adhan.caf`
  (already in this package at `assets/adhan/adhan.caf`, exactly 20 s)
  to the App target in Xcode, and `AdhanVolumeObserver.swift` to the
  App group.

## 4. Build — Android (Google)

Debug APK (install directly on a phone for testing):

```
npx cap sync android
npx cap open android      # in Android Studio: Run ▶, or:
cd android && ./gradlew assembleGoogleDebug
# APK: android/app/build/outputs/apk/debug/ (google flavor folder)
```

(With the flavors merged, plain `./gradlew assembleDebug` also works and
builds every flavor's debug APK.)

Release AAB for the Play Store:

1. In Android Studio: **Build → Generate Signed App Bundle / APK →
   Android App Bundle**, create / select your keystore, choose the
   `google` release variant — or CLI: `cd android && ./gradlew bundleGoogleRelease`
   after configuring signing in `android/app/build.gradle`.
2. Upload the `.aab` from `android/app/build/outputs/bundle/` to Play
   Console. Keep the keystore file safe — losing it blocks updates.

## 5. Build — Huawei (AppGallery)

Full instructions: **`huawei/README-HUAWEI.md`**. In short:

1. Create the app in **AppGallery Connect** with package name
   `com.youmuslim.app`; download the **real** `agconnect-services.json`
   from your own account into `android/app/` (this package ships only a
   template: `huawei/agconnect-services.json.placeholder`).
2. Merge `huawei/build-flavors.gradle` (Huawei Maven repo
   `https://developer.huawei.com/repo/`, AGConnect plugin, flavors).
3. Build and sign with the **same keystore** as the Google build:
   `cd android && ./gradlew assembleHuaweiRelease` (APK) or
   `./gradlew bundleHuaweiRelease` (AAB).
4. Upload to AppGallery Connect and submit for review, with the
   permission justifications listed in `huawei/README-HUAWEI.md`.

The app does **not** depend on Google Play Services: GPS uses the
standard Android location APIs via Capacitor Geolocation, and the Adhan
uses local notifications/alarms + a foreground service. The app uses
**no push notifications today**; if push is added later, the Huawei
flavor must use **Huawei Push Kit (HMS)** instead of FCM.

## 6. Build — iOS (Mac required)

```
npx cap sync ios
npx cap open ios          # opens Xcode
```

In Xcode: select your Apple Developer team under *Signing & Capabilities*,
connect a real iPhone to test GPS / compass / Adhan, then
**Product → Archive** → Distribute App → **TestFlight / App Store**.
Submit for review in App Store Connect. The location and motion usage
strings from step 3 are what the reviewer (and the user prompt) will see.

## 7. How each user requirement is implemented

| Requirement | Where |
|---|---|
| English by default; language + 2nd language (Bangla, Arabic, Hindi, Urdu, Indonesian, Malay…) from Settings; whole app follows the Settings language | Web build (in `dist/`); native shell is language-neutral |
| Theme colour selectable in Settings | Web build (in `dist/`) |
| **Admin login lock** on the backend (Manage Content); **users stay account-free** | Web build (in `dist/`, v12): server-checked admin password (salted hash), session, drafts admin-only; posting actions reject unauthenticated calls server-side |
| App takes the user's GPS automatically and shows **exact** prayer times for that location | `src/native/location.ts` → `getExactGpsLocation()` (high-accuracy, no stale fix), then `src/native/prayerTimes.ts` → Aladhan `timings/{DD-MM-YYYY}?latitude&longitude` (verified live 2026-12-08) |
| Ramadan calendar with exact times for that GPS location | `fetchRamadanCalendar()` → Aladhan `hijriCalendar/{hijriYear}/9?latitude&longitude` (verified live: Ramadan 1448, Lisbon, day 1 = 08 Feb 2027, Fajr 06:06 → Maghrib 18:06); Suhoor end = Fajr, Iftar = Maghrib, fast length derived per day. Gregorian month view: `calendar/{YYYY}/{MM}` (also verified). Note: `calendarByCoordinates` / `timingsByLatitude` paths returned 404 in the live check and are **not** used |
| Qibla: top of phone is the pointer; a gold line shows "Qibla this way" and turns as the phone turns | Web build compass UI + `NSMotionUsageDescription` / location permissions in the native snippets |
| Adhan plays **on the speaker for 20 seconds, 5 times a day** (Fajr, Dhuhr, Asr, Maghrib, Isha) at the exact GPS-based times — same system for prayer times and Ramadan | `src/native/adhanScheduler.ts` (LocalNotifications, exact alarms, daily + boot rescheduling), `src/native/adhanPlayer.ts` (foreground 20 s play/stop), Android `AdhanService.kt` (MediaPlayer, speaker/alarm stream, hard 20 s stop timer) |
| **One press of Power or Volume +/− stops the Adhan** while it is running | Android: `MainActivity.kt` `onKeyDown` for `KEYCODE_VOLUME_UP`, `KEYCODE_VOLUME_DOWN`, `KEYCODE_POWER` → `AdhanService.stop()` + the TS bridge in `src/native/hardwareKeys.ts`. iOS: **partial** — see limits below |
| Backend (Manage Content) + frontend live in one app | Web build (in `dist/`); posts/announcements are managed in-app as in the preview, behind the v12 admin login lock |
| Quran by **30 Para (Juz)** as well as by Surah | Web build (in `dist/`) |
| **Prayer Guide in 7 languages** (English default; Bangla, Arabic, Hindi, Urdu, Indonesian, Malay fully translated) | Web build (in `dist/`); follows the Settings language |
| **Play voice tab** in the bottom bar — reads prayer times, Verse/Dua of the Day and the Prayer Guide aloud in the user's language | Web build (in `dist/`); uses the device text-to-speech engine (Web Speech API in the webview) |
| Arabic text shown as **Arabic → উচ্চারণ (Bangla-script pronunciation) → অর্থ (Bangla meaning) → English / selected-language meaning** in Surah, Para, Duas, Tasbih, Prayer Guide, Verse of the Day, 99 Names | Web build (in `dist/`) |
| **Huawei / AppGallery build** with no Google-services dependency | `huawei/` folder: `README-HUAWEI.md` (AppGallery Connect steps, GMS-dependency check, Push Kit note, review notes), `build-flavors.gradle` (`google`/`huawei` flavors), `agconnect-services.json.placeholder` (template only — real file comes from your AppGallery Connect account) |

## 8. Honest platform limits

- **iOS power button:** iOS exposes **no** power/side-button event to apps.
  The iOS stop is a volume-press approximation (`AdhanVolumeObserver.swift`
  watches `AVAudioSession.outputVolume`) plus stopping on audio
  interruptions. Do not promise iPhone users a power-button stop.
- **iOS Adhan sound length:** notification sounds are capped by iOS at
  ~30 s, and a background notification sound cannot be stopped by app code
  at exactly 20 s. Ship a ~20 s trimmed `adhan.caf` so the file itself is
  the 20-second limit. In the foreground, the TS/native stop logic does
  enforce 20 s exactly.
- **Android exact alarms:** Android 12+ needs the exact-alarm permission
  (declared in the manifest snippet); on Android 14+ `USE_EXACT_ALARM` is
  policy-restricted on Play — prayer/Adhan apps are an accepted use case,
  but declare it in Play Console (and likewise justify permissions to
  AppGallery review — see `huawei/README-HUAWEI.md`).
- **Huawei variant:** the `huawei` flavor was **not compiled or tested**
  in the environment that assembled this package (no Android SDK there).
  HMS-specific behaviour (GPS, exact alarms under Huawei's battery
  manager, Adhan playback) must be tested on a **real Huawei device
  without Google services** before publishing to AppGallery.
- **Compass:** Qibla heading needs a real device with a magnetometer;
  emulators and desktop browsers cannot test the turning line.
- **Not yet done anywhere:** compiling, signing and store submission —
  those need Android Studio, a Mac + Xcode, and the store accounts (step 1).

## 9. Project layout

```
package.json               Capacitor 9.x deps (core, cli, android, ios,
                           geolocation, local-notifications, device, preferences)
capacitor.config.ts        appId com.youmuslim.app, appName "You Muslim", webDir dist
dist/                      the real exported You Muslim web build
                           (latest live build, v12, updated 2026-12-08:
                           admin login lock, 30 Para reader, Prayer Guide
                           in 7 languages, Play voice tab, Arabic → Bangla
                           pronunciation → meaning format) — no placeholder
src/native/
  location.ts              (a) exact GPS
  prayerTimes.ts           (b) Aladhan timings + Ramadan calendar (verified endpoints)
  adhanScheduler.ts        (c) schedule 5x Adhan at exact times, reschedule daily/boot
  adhanPlayer.ts           (c) foreground playback, hard 20 s stop
  hardwareKeys.ts          (d) TS bridge for hardware-key stop
  android/
    AndroidManifest.additions.xml   permissions + service + boot receiver
    MainActivity.kt                 volume/power key stop
    AdhanService.kt                 speaker playback, stops at 20 s
    BootReceiver.kt                 reschedule after reboot
  ios/
    Info.plist.additions.plist      location + motion usage descriptions
    AdhanVolumeObserver.swift       volume-press stop (iOS approximation)
huawei/
  README-HUAWEI.md                  AppGallery guide: no-GMS check, AGConnect
                                    setup, flavor build, signing, review notes
  build-flavors.gradle              google / huawei product flavors + Huawei
                                    Maven repo + AGConnect plugin snippet
  agconnect-services.json.placeholder   TEMPLATE only — download the real file
                                    from your own AppGallery Connect account
assets/adhan/adhan.mp3         full Adhan recording (also in dist/assets/)
assets/adhan/adhan.caf         same recording trimmed to exactly 20 s (iOS)
```
