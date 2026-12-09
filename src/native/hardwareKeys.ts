import { stopAdhan, isAdhanPlaying } from './adhanPlayer';

/**
 * (d) Stop the Adhan with ONE press of a hardware key while it is playing.
 *
 * This cannot be done from JavaScript alone — web code never sees the
 * power button, and volume keys belong to the OS. It is implemented
 * natively and bridged to stopAdhan() here:
 *
 * ANDROID (full support) — native/android/MainActivity.kt overrides
 * onKeyDown(): KEYCODE_VOLUME_UP, KEYCODE_VOLUME_DOWN and KEYCODE_POWER
 * each call AdhanService.stop() (and evaluateJavascript /
 * a Capacitor bridge call that lands on stopAdhanOnHardwareKey() below)
 * when Adhan is playing, and consume the event so the volume does not
 * also change. Power-key caveat: onKeyDown for POWER is delivered on many
 * devices while the app is in the foreground; when the screen is off the
 * foreground service handles the same stop via its own key/interruption
 * handling — see AdhanService.kt.
 *
 * iOS (partial, platform limit — stated honestly): iOS gives apps NO
 * access to the power/side button, and no public API reports it. The
 * supported approximation in native/ios/AdhanVolumeObserver.swift is:
 *   - observe system output-volume changes (MPVolumeView / KVO on
 *     AVAudioSession.outputVolume): pressing Volume Up/Down while the
 *     Adhan plays in the foreground stops playback (and the volume is
 *     restored), and
 *   - honour audio-session interruptions (calls, Siri, lock) by stopping.
 * Pressing the side button locks the phone, which interrupts audio on
 * most configurations, but it cannot be guaranteed or detected directly.
 */

declare global {
  interface Window {
    __youMuslimStopAdhan?: () => boolean;
  }
}

/** Called by the native layers (evaluateJavascript / bridge). Returns true if something was stopped. */
export function stopAdhanOnHardwareKey(): boolean {
  if (!isAdhanPlaying()) return false;
  stopAdhan();
  return true;
}

/** Register the bridge the Android MainActivity snippet calls. Call once at app start. */
export function registerHardwareKeyBridge(): void {
  window.__youMuslimStopAdhan = stopAdhanOnHardwareKey;
}
