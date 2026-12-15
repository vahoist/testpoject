export const DEFAULT_FRESHNESS_MS = 15 * 60 * 1000

export function isObservationStale(observedAt: string, now = Date.now(), threshold = DEFAULT_FRESHNESS_MS): boolean {
  const timestamp = Date.parse(observedAt)
  return Number.isNaN(timestamp) || now - timestamp > threshold
}
