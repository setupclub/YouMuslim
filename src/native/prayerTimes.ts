/**
 * (b) Prayer times + Ramadan calendar from the Aladhan API, by GPS coordinates.
 *
 * Endpoint shapes VERIFIED live on 2026-12-08 (Europe/Paris) with curl
 * against Lisbon (38.7223, -9.1393), method 3 (Muslim World League):
 *
 *   GET https://api.aladhan.com/v1/timings/{DD-MM-YYYY}?latitude=..&longitude=..&method=..
 *       -> 200, data.timings { Fajr "06:07", Dhuhr "12:28", Asr "14:57",
 *          Maghrib "17:15", Isha "18:45", ... }, data.date.hijri, data.meta.timezone
 *
 *   GET https://api.aladhan.com/v1/calendar/{YYYY}/{MM}?latitude=..&longitude=..&method=..
 *       -> 200, data = array of days (Gregorian month), each with timings + hijri date
 *
 *   GET https://api.aladhan.com/v1/hijriCalendar/{hijriYear}/9?latitude=..&longitude=..&method=..
 *       -> 200, data = array of the days of Ramadan (Hijri month 9).
 *          For 1448 / Lisbon, day 1 = 08 Feb 2027, Fajr 06:06, Maghrib 18:06.
 *
 * Note: the similarly-named /v1/calendarByCoordinates/... and
 * /v1/timingsByLatitude/... paths returned 404 in the same live check, so
 * this file deliberately uses the three forms above.
 */

const API = 'https://api.aladhan.com/v1';
export const ADHAN_PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
export type AdhanPrayer = (typeof ADHAN_PRAYERS)[number];

export interface DayTimings {
  /** Gregorian date, YYYY-MM-DD */
  dateISO: string;
  hijriDate: string; // e.g. "28-06-1448"
  hijriMonthEn: string;
  hijriDay: string;
  timezone: string | null;
  /** "HH:MM" 24h local times, timezone suffix stripped */
  timings: Record<string, string>;
}

function clean(t: string): string {
  // Calendar endpoints return "06:01 (WET)" — keep just HH:MM.
  return t.trim().split(' ')[0];
}

function parseDay(raw: any): DayTimings {
  const timings: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.timings ?? {})) timings[k] = clean(String(v));
  const g = raw.date.gregorian;
  const iso = `${g.year}-${String(g.month.number).padStart(2, '0')}-${String(g.day).padStart(2, '0')}`;
  return {
    dateISO: iso,
    hijriDate: raw.date.hijri?.date ?? '',
    hijriMonthEn: raw.date.hijri?.month?.en ?? '',
    hijriDay: String(raw.date.hijri?.day ?? ''),
    timezone: null,
    timings,
  };
}

function ddMmYyyy(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
}

/** Exact prayer times for one day at the user's GPS position. */
export async function fetchPrayerTimes(
  latitude: number,
  longitude: number,
  date: Date = new Date(),
  method = 3,
): Promise<DayTimings> {
  const url = `${API}/timings/${ddMmYyyy(date)}?latitude=${latitude}&longitude=${longitude}&method=${method}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ALADHAN_TIMINGS_HTTP_${res.status}`);
  const json = await res.json();
  const day = parseDay(json.data);
  day.timezone = json.data?.meta?.timezone ?? null;
  return day;
}

/** A Gregorian month of days at the user's GPS position. */
export async function fetchMonthCalendar(
  latitude: number,
  longitude: number,
  year: number,
  month1to12: number,
  method = 3,
): Promise<DayTimings[]> {
  const url = `${API}/calendar/${year}/${month1to12}?latitude=${latitude}&longitude=${longitude}&method=${method}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ALADHAN_CALENDAR_HTTP_${res.status}`);
  const json = await res.json();
  return (json.data as any[]).map(parseDay);
}

/**
 * Ramadan fasting calendar for a Hijri year at the user's GPS position.
 * Each day carries Fajr (= Suhoor/Imsak end) and Maghrib (= Iftar), so the
 * fasting window and its length are derived from the exact local times —
 * never from a printed table for another city.
 */
export interface RamadanDay extends DayTimings {
  suhoorEnd: string; // Fajr
  iftar: string; // Maghrib
  fastMinutes: number;
}

export async function fetchRamadanCalendar(
  latitude: number,
  longitude: number,
  hijriYear: number,
  method = 3,
): Promise<RamadanDay[]> {
  const url = `${API}/hijriCalendar/${hijriYear}/9?latitude=${latitude}&longitude=${longitude}&method=${method}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ALADHAN_RAMADAN_HTTP_${res.status}`);
  const json = await res.json();
  return (json.data as any[]).map((raw) => {
    const day = parseDay(raw);
    const toMin = (hhmm: string) => {
      const [h, m] = hhmm.split(':').map(Number);
      return h * 60 + m;
    };
    return {
      ...day,
      suhoorEnd: day.timings.Fajr,
      iftar: day.timings.Maghrib,
      fastMinutes: toMin(day.timings.Maghrib) - toMin(day.timings.Fajr),
    };
  });
}

/** Combine a DayTimings "HH:MM" with its date into a local Date. */
export function prayerDate(day: DayTimings, prayer: string): Date {
  const [h, m] = day.timings[prayer].split(':').map(Number);
  const d = new Date(`${day.dateISO}T00:00:00`);
  d.setHours(h, m, 0, 0);
  return d;
}
