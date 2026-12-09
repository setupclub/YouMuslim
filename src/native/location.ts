import { Geolocation } from '@capacitor/geolocation';

export interface ExactLocation {
  latitude: number;
  longitude: number;
  /** Metres, as reported by the OS. Lower is better. */
  accuracy: number | null;
  timestamp: number;
}

/**
 * (a) Exact GPS location for the user.
 *
 * Requests permission, then takes a high-accuracy fix. This is the single
 * source of position for prayer times, the Ramadan calendar and Qibla:
 * nothing in the app should use a typed-in / default city when a GPS fix
 * is available.
 */
export async function getExactGpsLocation(): Promise<ExactLocation> {
  const perm = await Geolocation.requestPermissions({ permissions: ['location'] });
  if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
    throw new Error('LOCATION_PERMISSION_DENIED');
  }
  const pos = await Geolocation.getCurrentPosition({
    enableHighAccuracy: true,
    timeout: 20_000,
    maximumAge: 0, // never silently reuse a stale fix for prayer times
  });
  return {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
    accuracy: pos.coords.accuracy ?? null,
    timestamp: pos.timestamp,
  };
}

/** Watch position while the Qibla screen is open (compass needs fresh GPS). */
export async function watchLocation(
  onFix: (loc: ExactLocation) => void,
): Promise<string> {
  return Geolocation.watchPosition(
    { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    (pos, err) => {
      if (err || !pos) return;
      onFix({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? null,
        timestamp: pos.timestamp,
      });
    },
  );
}

export async function stopWatch(id: string): Promise<void> {
  await Geolocation.clearWatch({ id });
}
