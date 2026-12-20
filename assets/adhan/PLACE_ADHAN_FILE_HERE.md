# Adhan audio — pre-trimmed to exactly 15 seconds

Both files are already included in this folder:

- `adhan.mp3` — cleanly trimmed to **15.0 seconds** (~240 KB, 128 kbps, 44.1 kHz,
  leading silence removed, smooth fade-out at 15s). Copied automatically to
  `android/app/src/main/res/raw/adhan.mp3` by `scripts/setup-native.mjs` and
  referenced via the `ym_adhan_15s` notification channel so all 5 daily
  Android prayer notifications play for exactly 15 seconds and stop automatically.
- `adhan.caf` — trimmed to **15.0 seconds** (mono, 22,050 Hz, 16-bit LPCM) for iOS.
  On macOS builds (GitHub Actions and local Xcode), `scripts/setup-native.mjs`
  also converts the trimmed `adhan.mp3` directly into `ios/App/App/adhan.caf` via
  `afconvert` so Android and iOS play the exact same 15-second Adhan clip.

## Web / foreground
The foreground web player uses the same trimmed 15-second file bundled at
`dist/assets/adhan-zkm6qdsz.mp3` along with a 15-second timer (`Qn = 15`).
