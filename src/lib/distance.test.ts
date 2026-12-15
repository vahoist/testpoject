import { describe, expect, it } from 'vitest'
import { haversineKm } from './distance'
import { getTrend } from './trends'
import { isObservationStale } from './freshness'

describe('haversine distance', () => {
  it('returns a geodesic distance in kilometers', () => {
    const distance = haversineKm(50.4501, 30.5234, 49.8397, 24.0297)
    expect(distance).toBeGreaterThan(430)
    expect(distance).toBeLessThan(470)
  })

  it('returns zero for the same point', () => {
    expect(haversineKm(50, 30, 50, 30)).toBe(0)
  })
})

describe('distance trends', () => {
  it('marks decreased and increased distances with exact meanings', () => {
    expect(getTrend(10, 12)).toBe('decreased')
    expect(getTrend(12, 10)).toBe('increased')
  })

  it('treats tiny floating-point changes as unchanged', () => {
    expect(getTrend(10.01, 10)).toBe('unchanged')
  })

  it('uses neutral for no previous observation', () => {
    expect(getTrend(10, undefined)).toBe('none')
  })
})

describe('freshness', () => {
  it('rejects stale observations', () => {
    expect(isObservationStale('2026-01-01T00:00:00Z', Date.parse('2026-01-01T00:16:00Z'))).toBe(true)
  })

  it('accepts observations within the threshold', () => {
    expect(isObservationStale('2026-01-01T00:00:00Z', Date.parse('2026-01-01T00:14:59Z'))).toBe(false)
  })
})
