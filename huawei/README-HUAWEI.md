# You Muslim — Huawei / AppGallery variant

How the **Huawei** build of You Muslim differs from the Google Android
build, and how to produce it. The Huawei variant is the **same app, same
package name (`com.youmuslim.app`), same web build (`dist/`)** — only the
store target and store services differ.

- **App name:** You Muslim
- **Package name:** `com.youmuslim.app` (identical on Google, Huawei, iOS)
- **Store:** Huawei **AppGallery** (via AppGallery Connect), *not* Google Play

---

## 1. Why Huawei is different

- **No Google Play Services (GMS) on newer Huawei phones.** Devices sold
  since ~2019 (Mate 30 and later, most P40+ models) ship with Huawei
  Mobile Services (HMS) instead of GMS. Any code path that requires GMS
  will fail or silently do nothing on those phones.
- **The store is AppGallery Connect**, with its own developer account,
  app record, review process and signing/upload flow.

## 2. Does You Muslim depend on Google services? — checked feature by feature

| Feature | How it works in this app | Needs GMS? |
|---|---|---|
| GPS / prayer times / Ramadan | Capacitor **Geolocation** plugin → standard Android `LocationManager` (GPS / network providers), then plain HTTPS calls to the Aladhan API | **No** |
| Qibla compass | Device magnetometer / orientation sensors via the webview + motion permission | **No** |
| Adhan (5×/day, 20 s, speaker) | Local notifications + exact alarms + a foreground service playing a local audio file (`AdhanService.kt`) | **No** |
| Hardware-key Adhan stop | Android key events in `MainActivity.kt` | **No** |
| Push notifications | **Not used by the app today** | — |
| Accounts / login | Users are account-free; the admin login lock is app-local (server-checked inside the app backend) | **No** |

**Dependency check step (do this once, on the build machine):** after
`npx cap add android`, inspect `android/app/build.gradle` and
`android/build.gradle` for any `play-services` / `firebase` dependencies
pulled in transitively by plugins, and run
`./gradlew :app:dependencies --configuration huaweiReleaseRuntimeClasspath`
to confirm nothing in the Huawei variant requires
`com.google.android.gms`. Capacitor core and the Geolocation /
LocalNotifications plugins used here are built on AndroidX and the
standard Android location APIs, not on the GMS location provider — but
verify on your machine, because plugin versions change.

**If push is ever added later:** do **not** use Firebase Cloud Messaging
(FCM) for the Huawei build — FCM needs GMS. Use **Huawei Push Kit (HMS)**
for the `huawei` flavor (and keep FCM, if wanted, only in the `google`
flavor). The app needs no push today; the Adhan is fully local.

## 3. Steps — build and publish the Huawei variant

1. **Create the app in AppGallery Connect.**
   - Sign in at AppGallery Connect (Huawei developer account required),
     create a new Android app, choose package name **`com.youmuslim.app`**
     — it must match the Google build exactly.
2. **Download `agconnect-services.json`.**
   - In AppGallery Connect → your app → Project settings → download
     **agconnect-services.json** and place the **real** file at
     **`android/app/agconnect-services.json`**.
   - This package ships only a **template**,
     `huawei/agconnect-services.json.placeholder`, so you can see the
     expected shape. It contains placeholder values and **must not** be
     shipped or renamed into place as-is — the real file comes from
     **your own** AppGallery Connect account.
3. **Add the AGConnect Gradle plugin + Huawei Maven repo.**
   - Merge `huawei/build-flavors.gradle` (in this folder) into the
     generated project: it adds the Huawei Maven repo
     (`https://developer.huawei.com/repo/`), the AGConnect classpath,
     and the `google` / `huawei` product flavors (dimension `"store"`),
     applying the AGConnect plugin only for the `huawei` flavor.
4. **Copy the web build and native snippets** exactly as for the Google
   build (main README, steps 2–3): `dist/` is already in this package,
   merge the AndroidManifest additions, copy the Kotlin classes, and put
   `assets/adhan/adhan.mp3` at `android/app/src/main/res/raw/adhan.mp3`.
5. **Build the Huawei flavor.**
   ```
   cd android
   ./gradlew assembleHuaweiRelease   # APK
   ./gradlew bundleHuaweiRelease     # AAB for AppGallery
   ```
   (For comparison, the Google debug APK is `./gradlew assembleGoogleDebug`.)
6. **Sign with the same keystore** you use for the Google build. Same
   package name + same signing key keeps the two store builds the same
   app identity. Keep the keystore safe — losing it blocks updates.
7. **Upload to AppGallery Connect.** Upload the Huawei AAB (or APK) from
   `android/app/build/outputs/`, complete the store listing, and submit
   for AppGallery review.

## 4. AppGallery review notes — permissions justification

Include text like this in the AppGallery Connect review notes /
permission declarations, matching what the app actually requests:

- **Location (fine/coarse):** used only to calculate prayer times, the
  Ramadan fasting calendar and the Qibla direction for the user's exact
  location. Times are fetched for the device's own coordinates; the app
  has no user accounts and does not sell location data.
- **Notifications + exact alarms:** used only for the Adhan — a
  20-second call-to-prayer sound at the five daily prayer times the
  user enables in Settings. No marketing notifications.
- **Foreground service (media playback):** used only so the 20-second
  Adhan can play on the speaker at the scheduled time and stop on a
  hardware-key press.
- **Boot completed:** used only to reschedule the user's Adhan alarms
  after a device restart.

## 5. Honest limits for the Huawei variant

- **The Huawei flavor was NOT compiled or tested in the environment
  where this package was assembled** — there is no Android SDK, Java or
  Gradle there, so no APK/AAB (Google, Huawei, or otherwise) and no IPA
  was built. Everything above is a documented, ready-to-merge setup.
- **HMS-specific behaviour must be tested on a real Huawei device
  without Google services** (e.g. a Mate/P-series phone with only HMS):
  GPS fix quality, exact-alarm reliability under Huawei's battery
  manager (AppGallery builds often need the user to allow the app in
  *Settings → Battery → App launch*), and Adhan playback are the three
  things to check first on-device.
- **The `agconnect-services.json` file cannot be supplied in this
  package** — it is generated per developer account in AppGallery
  Connect and contains that account's app/client identifiers. Download
  your own (step 2); the `.placeholder` template is only a shape guide.
- Huawei's review and HMS rules change over time — re-check the current
  AppGallery Connect documentation when you submit.
