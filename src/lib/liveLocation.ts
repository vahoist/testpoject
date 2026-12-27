import { haversineKm } from './distance'
import type { Point } from './geodesic'
import { LIVE_LOCATION } from '../config'

/** One reading from the browser's Geolocation API. Kept in memory only, never stored or sent anywhere. */
export interface LocationFix extends Point {
  /** Radius in metres that holds the real position with 68% confidence (W3C Geolocation). */
  accuracyM: number
  /** Time of the reading, ms since the epoch. */
  at: number
}

/** The selected point follows the device, but GPS noise while standing still must not redraw everything each second. */
export function followPoint(previous: Point | null, fix: LocationFix): Point {
  if (previous) {
    const movedM = haversineKm(previous.latitude, previous.longitude, fix.latitude, fix.longitude) * 1000
    if (movedM < LIVE_LOCATION.minMoveM) return previous
  }
  return { latitude: fix.latitude, longitude: fix.longitude }
}

/** "±30 m", "±2.5 km" */
export function formatAccuracy(metres: number): string {
  if (metres < 1000) return `±${Math.max(1, Math.round(metres))} m`
  const km = metres / 1000
  return `±${km < 10 ? Number(km.toFixed(1)) : Math.round(km)} km`
}

export const isRoughFix = (fix: LocationFix) => fix.accuracyM > LIVE_LOCATION.roughAccuracyM

/** Text for GeolocationPositionError.code: 1 = permission denied, 2 = position unavailable, 3 = timeout. */
export function locationErrorText(code: number): string {
  if (code === 1) return 'Location is blocked. Allow it for this site in the browser or device settings, then press the button again.'
  if (code === 3) return 'No location received in time. Press the button to try again.'
  return 'This device could not determine its location. Press the button to try again.'
}
