import { describe, expect, it, vi } from 'vitest'
import { backoffDelaySeconds, RetryableError, withRetry } from './retry'
import { mergeSnapshot } from './snapshot'
import { destinationPoint, geodesicCircle } from './geodesic'
import { haversineKm } from './distance'
import { aggregateOblastAlerts } from './regionAlerts'
import { sortRows, type DistanceRow } from '../hooks/useDistanceRows'
import { readStoredNumber } from '../hooks/usePersistentState'
import { fallbackAnySignal, fallbackTimeoutSignal } from './signals'
import type { SourceSnapshot, TargetObservation } from '../types'

function target(overrides: Partial<TargetObservation>): TargetObservation {
  return {
    id: 'a', type: 'Air raid alert', latitude: 50, longitude: 30, observedAt: null,
    receivedAt: '2026-12-20T13:00:00Z', source: 's', sourceUrl: 'u', confidence: null, isStale: false,
    displayName: 'A', referenceName: null, locationKind: 'alert-region-reference', ...overrides
  }
}

describe('retry', () => {
  const noSleep = () => Promise.resolve()

  it('retries retryable errors a bounded number of times', async () => {
    const task = vi.fn().mockRejectedValue(new RetryableError('503'))
    await expect(withRetry(task, { retries: 2, baseDelayMs: 1, sleep: noSleep })).rejects.toThrow('503')
    expect(task).toHaveBeenCalledTimes(3)
  })

  it('does not retry non-retryable errors', async () => {
    const task = vi.fn().mockRejectedValue(new Error('404'))
    await expect(withRetry(task, { retries: 2, baseDelayMs: 1, sleep: noSleep })).rejects.toThrow('404')
    expect(task).toHaveBeenCalledTimes(1)
  })

  it('returns the first success', async () => {
    const task = vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValue('ok')
    await expect(withRetry(task, { retries: 2, baseDelayMs: 1, sleep: noSleep })).resolves.toBe('ok')
  })

  it('backs off polling after failures, capped', () => {
    expect(backoffDelaySeconds(60, 0, 900)).toBe(60)
    expect(backoffDelaySeconds(60, 1, 900)).toBe(120)
    expect(backoffDelaySeconds(60, 3, 900)).toBe(480)
    expect(backoffDelaySeconds(60, 20, 900)).toBe(900)
  })
})

describe('snapshot merge (fallback behaviour)', () => {
  const valid: SourceSnapshot = {
    targets: [target({})], sourceStatus: 'live', sourceError: null, sourceObservedAt: null,
    receivedAt: '2026-12-20T13:00:00Z', lastAttemptAt: '2026-12-20T13:00:00Z'
  }
  const failed: SourceSnapshot = {
    targets: [], sourceStatus: 'unavailable', sourceError: 'down', sourceObservedAt: null, receivedAt: null, lastAttemptAt: null
  }

  it('keeps the last valid data on failure and marks the source unavailable', () => {
    const merged = mergeSnapshot(valid, failed, Date.parse('2026-12-20T13:01:00Z'))
    expect(merged.targets).toHaveLength(1)
    expect(merged.sourceStatus).toBe('unavailable')
    expect(merged.sourceError).toBe('down')
    expect(merged.targets[0].isStale).toBe(false)
  })

  it('re-derives staleness for retained data', () => {
    const merged = mergeSnapshot(valid, failed, Date.parse('2026-12-20T14:00:00Z'))
    expect(merged.targets[0].isStale).toBe(true)
  })

  it('never fabricates data when nothing valid was received yet', () => {
    expect(mergeSnapshot(null, failed)).toBe(failed)
  })
})

describe('geodesic circle', () => {
  it('places every vertex at the radius from the centre', () => {
    const centre = { latitude: 50.45, longitude: 30.52 }
    for (const [latitude, longitude] of geodesicCircle(centre, 500, 16)) {
      expect(haversineKm(centre.latitude, centre.longitude, latitude, longitude)).toBeCloseTo(500, 3)
    }
  })

  it('moves north along a meridian', () => {
    const point = destinationPoint({ latitude: 50, longitude: 30 }, 0, 111.195)
    expect(point.latitude).toBeCloseTo(51, 2)
    expect(point.longitude).toBeCloseTo(30, 6)
  })
})

describe('oblast alert aggregation', () => {
  it('groups alerts by oblast; whole wins over part; air flag and latest change are kept', () => {
    const oblasts = aggregateOblastAlerts([
      target({ id: 'community', regionStateId: '22', regionLevel: 'part', alertCodes: ['ARTILLERY'], observedAt: '2026-12-20T10:00:00Z' }),
      target({ id: 'kharkiv', regionStateId: '22', regionLevel: 'whole', alertCodes: ['AIR'], observedAt: '2026-12-20T11:00:00Z' }),
      target({ id: 'lviv-district', regionStateId: '27', regionLevel: 'part', alertCodes: ['ARTILLERY'] }),
      target({ id: 'unknown', regionStateId: null, regionLevel: 'part' })
    ])
    expect(oblasts.map(o => [o.stateId, o.name, o.level, o.air, o.alerts.length])).toEqual([
      ['22', 'Kharkiv oblast', 'whole', true, 2],
      ['27', 'Lviv oblast', 'part', false, 1]
    ])
    expect(oblasts[0].lastChange).toBe('2026-12-20T11:00:00Z')
  })
})

describe('sorting', () => {
  const rows: DistanceRow[] = [
    { target: target({ id: 'far', type: 'Air raid alert', displayName: 'Far' }), distance: 300, trend: 'none', overRussia: false },
    { target: target({ id: 'none', type: null, displayName: 'None' }), distance: null, trend: 'none', overRussia: false },
    { target: target({ id: 'near', type: 'Artillery shelling threat', displayName: 'Near' }), distance: 10, trend: 'none', overRussia: false }
  ]
  const ids = (sorted: DistanceRow[]) => sorted.map(row => row.target.id)

  it('sorts by distance ascending and descending with unknown distances last', () => {
    expect(ids(sortRows(rows, 'distance-asc', true))).toEqual(['near', 'far', 'none'])
    expect(ids(sortRows(rows, 'distance-desc', true))).toEqual(['far', 'near', 'none'])
  })

  it('sorts by type, unclassified last, and ignores distance sorting without a point', () => {
    expect(ids(sortRows(rows, 'type', true))).toEqual(['far', 'near', 'none'])
    expect(ids(sortRows(rows, 'distance-desc', false))).toEqual(['far', 'near', 'none'])
  })
})

describe('persisted settings', () => {
  it('falls back for missing, empty, invalid, or out-of-range values', () => {
    expect(readStoredNumber(null, 300, 60, 900)).toBe(300)
    expect(readStoredNumber('', 300, 60, 900)).toBe(300)
    expect(readStoredNumber('abc', 300, 60, 900)).toBe(300)
    expect(readStoredNumber('5', 300, 60, 900)).toBe(300)
    expect(readStoredNumber('120', 300, 60, 900)).toBe(120)
  })
})

describe('abort signal fallbacks (older browsers)', () => {
  it('fallbackAnySignal aborts when any input aborts, keeping the reason', () => {
    const a = new AbortController()
    const b = new AbortController()
    const combined = fallbackAnySignal([a.signal, b.signal])
    expect(combined.aborted).toBe(false)
    b.abort('stop')
    expect(combined.aborted).toBe(true)
    expect(combined.reason).toBe('stop')
  })

  it('fallbackAnySignal is aborted immediately if an input already is', () => {
    const a = new AbortController()
    a.abort('early')
    expect(fallbackAnySignal([a.signal]).reason).toBe('early')
  })

  it('fallbackTimeoutSignal aborts with a TimeoutError', () => {
    vi.useFakeTimers()
    try {
      const signal = fallbackTimeoutSignal(1000)
      vi.advanceTimersByTime(999)
      expect(signal.aborted).toBe(false)
      vi.advanceTimersByTime(1)
      expect(signal.aborted).toBe(true)
      expect((signal.reason as DOMException).name).toBe('TimeoutError')
    } finally {
      vi.useRealTimers()
    }
  })
})
