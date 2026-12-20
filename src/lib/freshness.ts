/** Data older than this (measured from when it was fetched from the source) is stale. */
export const DEFAULT_FRESHNESS_MS = 15 * 60 * 1000
/** Air objects whose last report is older than this are not shown at all (mapa.ua also shows the last hour). */
export const AIR_OBJECT_WINDOW_MS = 60 * 60 * 1000
/** Below this age an air-object report is "fresh"; up to DEFAULT_FRESHNESS_MS it is "recent", then "old". */
export const FRESH_REPORT_MS = 5 * 60 * 1000

export function isObservationStale(observedAt: string | null, now = Date.now(), threshold = DEFAULT_FRESHNESS_MS): boolean {
  if (!observedAt) return true
  const timestamp = Date.parse(observedAt)
  return Number.isNaN(timestamp) || now - timestamp > threshold
}

export type AgeClass = 'fresh' | 'recent' | 'old'

/** Colour class for an air-object report by the age of its last report (unknown time counts as old). */
export function ageClass(observedAt: string | null, now = Date.now()): AgeClass {
  const timestamp = observedAt ? Date.parse(observedAt) : Number.NaN
  if (Number.isNaN(timestamp)) return 'old'
  const age = now - timestamp
  return age < FRESH_REPORT_MS ? 'fresh' : age <= DEFAULT_FRESHNESS_MS ? 'recent' : 'old'
}

/** "just now" / "N min ago" / "time unknown". */
export function minutesAgo(iso: string | null, now = Date.now()): string {
  const timestamp = iso ? Date.parse(iso) : Number.NaN
  if (Number.isNaN(timestamp)) return 'time unknown'
  const minutes = Math.round((now - timestamp) / 60_000)
  return minutes < 1 ? 'just now' : `${minutes} min ago`
}
