/** Data older than this (measured from when it was fetched from the source) is stale. */
export const DEFAULT_FRESHNESS_MS = 15 * 60 * 1000

export function isObservationStale(observedAt: string | null, now = Date.now(), threshold = DEFAULT_FRESHNESS_MS): boolean {
  if (!observedAt) return true
  const timestamp = Date.parse(observedAt)
  return Number.isNaN(timestamp) || now - timestamp > threshold
}
