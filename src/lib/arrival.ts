import type { TargetObservation } from '../types'
import { ARRIVAL_ESTIMATE } from '../config'
import { FRESH_REPORT_MS, isObservationStale } from './freshness'
import { initialBearing, type Point } from './geodesic'

/** Smallest angle between two directions, 0–180°. */
export function angleBetween(a: number, b: number): number {
  const difference = Math.abs(a - b) % 360
  return difference > 180 ? 360 - difference : difference
}

/**
 * Rough minutes from now until the target could reach `point`, or null when no estimate may be shown.
 * Only for active, non-ballistic targets with a fresh report, a source-provided speed, and a source heading that
 * points at `point`. It assumes a straight flight at the reported speed since the last report: turns and air
 * defence are ignored.
 */
export function arrivalMinutes(target: TargetObservation, distanceKm: number | null, point: Point | null, now = Date.now()): number | null {
  const { latitude, longitude, headingDegrees, speedKmh, observedAt } = target
  if (!point || distanceKm === null || latitude === null || longitude === null) return null
  if (target.status !== 'active' || target.locationKind !== 'target' || target.ballistic) return null
  if (headingDegrees == null || !speedKmh || isObservationStale(observedAt, now, FRESH_REPORT_MS)) return null
  if (angleBetween(headingDegrees, initialBearing({ latitude, longitude }, point)) > ARRIVAL_ESTIMATE.headingToleranceDeg) return null
  const sinceReport = Math.max(0, now - Date.parse(observedAt!)) / 60_000
  return Math.max(0, distanceKm / speedKmh * 60 - sinceReport)
}

/** Deliberately coarse: "less than 5 min", "about 20 min", "about 1 h 30 min". */
export function formatArrival(minutes: number): string {
  if (minutes < 5) return 'less than 5 min'
  const rounded = minutes < 57.5 ? Math.round(minutes / 5) * 5 : Math.round(minutes / 10) * 10
  if (rounded < 60) return `about ${rounded} min`
  const rest = rounded % 60
  return `about ${Math.floor(rounded / 60)} h${rest ? ` ${rest} min` : ''}`
}

/** An active ballistic missile with a report that is not stale: there is no time to estimate, only to take shelter. */
export function needsShelterNow(target: TargetObservation, now = Date.now()): boolean {
  return target.ballistic === true && target.status === 'active' && !isObservationStale(target.observedAt, now)
}
