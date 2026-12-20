import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import { ADHAN_PRAYERS, prayerDate, type DayTimings } from './prayerTimes';
import { playAdhan20s } from './adhanPlayer';

/**
 * (c) Schedule the Adhan for the 5 prayers at their EXACT GPS-based times.
 *
 * Strategy, per platform (details in README):
 * - A local notification is scheduled for each prayer with the bundled
 *   Adhan as its sound. Android: put adhan.mp3 in res/raw (a ~20 s edit, or
 *   any length — AdhanService stops it at 20 s). iOS: notification sounds
 *   are capped by the OS at ~30 s, so ship a trimmed adhan.caf (<= 30 s);
 *   the audible contract is still the first 20 seconds.
 * - While the app is open, a foreground timer fires playAdhan20s() at the
 *   exact minute as a belt-and-braces path (and so the on-screen
 *   "It's time for {prayer}" banner + Stop button show).
 * - Reschedule daily: after scheduling today's remaining prayers, also
 *   schedule tomorrow's, and re-run this on every app open, on location
 *   change, and (Android) on BOOT_COMPLETED via BootReceiver.kt.
 *
 * Notification IDs: stable per prayer+date so re-scheduling replaces, not duplicates.
 */

const ENABLED_KEY = 'youmuslim.adhan.enabled'; // JSON: { master: bool, per: { Fajr: bool, ... } }

export interface AdhanSettings {
  master: boolean;
  per: Record<string, boolean>;
}

export async function getAdhanSettings(): Promise<AdhanSettings> {
  const { value } = await Preferences.get({ key: ENABLED_KEY });
  if (!value) return { master: true, per: Object.fromEntries(ADHAN_PRAYERS.map((p) => [p, true])) };
  try {
    return JSON.parse(value) as AdhanSettings;
  } catch {
    return { master: true, per: Object.fromEntries(ADHAN_PRAYERS.map((p) => [p, true])) };
  }
}

export async function setAdhanSettings(s: AdhanSettings): Promise<void> {
  await Preferences.set({ key: ENABLED_KEY, value: JSON.stringify(s) });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  const perm = await LocalNotifications.requestPermissions();
  return perm.display === 'granted';
}

function notifId(day: DayTimings, prayer: string): number {
  // yyyymmdd * 10 + prayer index — stable and unique per day/prayer.
  const base = Number(day.dateISO.replaceAll('-', '')) * 10;
  return base + ADHAN_PRAYERS.indexOf(prayer as (typeof ADHAN_PRAYERS)[number]);
}

/**
 * Schedule notifications for every enabled prayer that is still ahead
 * today, plus all enabled prayers tomorrow (pass tomorrow's DayTimings).
 */
export async function scheduleAdhan(
  today: DayTimings,
  tomorrow?: DayTimings,
): Promise<number[]> {
  const settings = await getAdhanSettings();
  if (!settings.master) {
    await cancelAllAdhan();
    return [];
  }
  if (!(await ensureNotificationPermission())) return [];

  const now = new Date();
  const days = tomorrow ? [today, tomorrow] : [today];
  const pending = [];
  for (const day of days) {
    for (const prayer of ADHAN_PRAYERS) {
      if (settings.per[prayer] === false) continue;
      const at = prayerDate(day, prayer);
      if (at <= now) continue; // never schedule in the past
      pending.push({
        id: notifId(day, prayer),
        title: `It's time for ${prayer}`,
        body: `${prayer} — ${day.timings[prayer]} · YouMuslim (15s Adhan)`,
        channelId: 'ym_adhan_15s',
        // 'adhan' = res/raw/adhan.mp3 (trimmed 15s) on Android, adhan.caf (15s) on iOS.
        sound: 'adhan',
        schedule: { at, allowWhileIdle: true }, // exact-alarm path on Android
        extra: { prayer, kind: 'adhan' },
      });
    }
  }
  if (pending.length) await LocalNotifications.schedule({ notifications: pending });
  return pending.map((n) => n.id);
}

export async function cancelAllAdhan(): Promise<void> {
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) {
    await LocalNotifications.cancel({ notifications: pending.notifications });
  }
}

/**
 * Foreground watcher: call once when the app opens / prayer times load.
 * Returns a cleanup function. Fires at most once per prayer per day.
 */
export function watchForAdhanTime(
  getToday: () => DayTimings | null,
  onPrayerTime?: (prayer: string) => void,
): () => void {
  const fired = new Set<string>();
  const tick = () => {
    const day = getToday();
    if (!day) return;
    const now = new Date();
    for (const prayer of ADHAN_PRAYERS) {
      const key = `${day.dateISO}:${prayer}`;
      if (fired.has(key)) continue;
      const at = prayerDate(day, prayer);
      if (Math.abs(now.getTime() - at.getTime()) < 30_000 && now >= at) {
        fired.add(key);
        void getAdhanSettings().then((s) => {
          if (s.master && s.per[prayer] !== false) {
            playAdhan20s();
            onPrayerTime?.(prayer);
          }
        });
      }
    }
  };
  const handle = setInterval(tick, 15_000);
  tick();
  return () => clearInterval(handle);
}
