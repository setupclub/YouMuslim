# Adhan audio — already included (2026-12-08)

Both files are already in this folder — no conversion needed:

- `adhan.mp3` — the full Adhan recording from the web preview (3.4 MB,
  ~3 min 34 s). Copy it to `android/app/src/main/res/raw/adhan.mp3`
  (create the `res/raw/` folder). Any length works — `AdhanService`
  stops it at exactly 20 seconds — but a clean ~20–30 s edit is best.
  The Capacitor LocalNotifications `sound: 'adhan'` name refers to this
  raw resource.
- `adhan.caf` — the same recording trimmed to exactly 20 seconds
  (mono, 22 050 Hz, PCM) for iOS. Add it to the App target in Xcode
  (Copy Bundle Resources) and reference it by name in the notification.
  A 20 s file keeps the exact 20-second contract even when the system,
  not the app, plays it. iOS notification sounds must be at most
  ~30 seconds, in `.caf` (or `.aiff` / `.wav`) format.

## Web / foreground
The TypeScript player (`src/native/adhanPlayer.ts`) uses the recording
bundled in the web build at `dist/assets/adhan-zkm6qdsz.mp3`.
