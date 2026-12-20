import type { SourceSnapshot } from '../types'
import { isObservationStale } from './freshness'

/**
 * Combines the latest fetch result with the previously displayed snapshot.
 * A failed fetch keeps the last valid observations visible but marks the
 * source unavailable and re-derives staleness, so old data never looks live.
 */
export function mergeSnapshot(previous: SourceSnapshot | null, next: SourceSnapshot, now = Date.now()): SourceSnapshot {
  if (next.sourceStatus !== 'unavailable' || !previous?.receivedAt) return next
  return {
    ...previous,
    targets: previous.targets.map(target => ({ ...target, isStale: isObservationStale(target.receivedAt, now) })),
    sourceStatus: 'unavailable',
    sourceError: next.sourceError,
    lastAttemptAt: next.lastAttemptAt ?? previous.lastAttemptAt
  }
}
