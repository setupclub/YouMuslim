/**
 * Foreground Adhan playback: play on the speaker for EXACTLY 20 seconds,
 * then stop. Used while the app is in the foreground, and as the same
 * 20-second contract the native layers implement (see native/android and
 * native/ios): Android's AdhanService uses MediaPlayer + a 20 s stop timer;
 * iOS plays the bundled sound as a notification sound / foreground audio
 * with the same stop logic.
 *
 * Hardware-key stop (power / volume) is native-only — see
 * hardwareKeys.ts and the MainActivity.kt / Swift snippets.
 */

export const ADHAN_DURATION_MS = 20_000;
export const ADHAN_SRC = 'assets/adhan.mp3'; // web asset; native copies live in res/raw + the iOS bundle

let audio: HTMLAudioElement | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;
let playing = false;
const listeners = new Set<(isPlaying: boolean) => void>();

export function isAdhanPlaying(): boolean {
  return playing;
}

export function onAdhanStateChange(fn: (isPlaying: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(playing);
}

/** Start the Adhan. It stops itself after exactly 20 seconds. */
export function playAdhan20s(src: string = ADHAN_SRC): void {
  stopAdhan(); // reset any previous playback / timer
  audio = new Audio(src);
  audio.loop = false;
  // Do not let a longer recording run past the contract: the timer is authoritative.
  void audio.play().catch(() => {
    // Browsers / WebViews may block a first automatic play; the in-app
    // banner then offers a one-tap "Tap to hear the Adhan".
  });
  playing = true;
  emit();
  stopTimer = setTimeout(() => stopAdhan(), ADHAN_DURATION_MS);
}

/** Stop immediately — called by the 20 s timer AND by the hardware-key bridge. */
export function stopAdhan(): void {
  if (stopTimer) {
    clearTimeout(stopTimer);
    stopTimer = null;
  }
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
    audio = null;
  }
  if (playing) {
    playing = false;
    emit();
  }
}
