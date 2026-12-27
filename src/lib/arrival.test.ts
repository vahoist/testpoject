import { describe, expect, it } from 'vitest'
import type { TargetObservation } from '../types'
import { angleBetween, arrivalMinutes, formatArrival, needsShelterNow } from './arrival'
import { haversineKm } from './distance'
import { destinationPoint, initialBearing } from './geodesic'

const now = Date.parse('2026-12-27T20:00:00Z')
const point = { latitude: 50, longitude: 30 }
// 100 km south of the point, flying north at 200 km/h, reported right now: 30 minutes.
const start = destinationPoint(point, 180, 100)
const target: TargetObservation = {
  id: 'mapa:1', type: 'Attack drone (piston)', ...start, observedAt: new Date(now).toISOString(),
  receivedAt: new Date(now).toISOString(), source: 's', sourceUrl: 'u', confidence: null, isStale: false,
  displayName: 'A', referenceName: null, locationKind: 'target', status: 'active', headingDegrees: 0, speedKmh: 200, ballistic: false
}
const estimate = (overrides: Partial<TargetObservation> = {}, to = point) => {
  const object = { ...target, ...overrides }
  const distance = object.latitude === null || object.longitude === null
    ? null : haversineKm(to.latitude, to.longitude, object.latitude, object.longitude)
  return arrivalMinutes(object, distance, to, now)
}
const reported = (minutesBefore: number) => ({ observedAt: new Date(now - minutesBefore * 60_000).toISOString() })

describe('time to the selected point', () => {
  it('uses the distance, the speed and the age of the report', () => {
    expect(estimate()).toBeCloseTo(30, 1)
    expect(estimate(reported(4))).toBeCloseTo(26, 1)
    expect(estimate({ speedKmh: 6000, ...reported(4) })).toBe(0)
  })

  it('follows a moving selected point', () => {
    expect(estimate({}, destinationPoint(point, 180, 50))).toBeCloseTo(15, 1)
    expect(estimate({}, destinationPoint(start, 90, 100))).toBeNull()
  })

  it('needs a heading toward the point, also across north', () => {
    expect(estimate({ headingDegrees: 345 })).not.toBeNull()
    expect(estimate({ headingDegrees: 15 })).not.toBeNull()
    expect(estimate({ headingDegrees: 25 })).toBeNull()
    expect(estimate({ headingDegrees: 180 })).toBeNull()
  })

  it('is skipped when data is missing, old, inactive or ballistic', () => {
    expect(estimate({ headingDegrees: null })).toBeNull()
    expect(estimate({ speedKmh: null })).toBeNull()
    expect(estimate({ speedKmh: 0 })).toBeNull()
    expect(estimate({ latitude: null, longitude: null })).toBeNull()
    expect(estimate(reported(6))).toBeNull()
    expect(estimate({ observedAt: null })).toBeNull()
    expect(estimate({ status: 'lost' })).toBeNull()
    expect(estimate({ ballistic: true })).toBeNull()
    expect(arrivalMinutes(target, null, null, now)).toBeNull()
  })

  it('is shown rounded', () => {
    expect([0, 4.9, 5, 18, 57, 58, 64, 92, 180].map(formatArrival)).toEqual([
      'less than 5 min', 'less than 5 min', 'about 5 min', 'about 20 min', 'about 55 min', 'about 1 h', 'about 1 h',
      'about 1 h 30 min', 'about 3 h'
    ])
  })
})

describe('directions', () => {
  it('computes bearings and the smallest angle between them', () => {
    expect(initialBearing(point, destinationPoint(point, 250, 300))).toBeCloseTo(250, 6)
    expect(angleBetween(350, 10)).toBe(20)
    expect(angleBetween(90, 270)).toBe(180)
  })
})

describe('ballistic missiles', () => {
  it('call for shelter while active and recently reported', () => {
    const missile = { ...target, ballistic: true }
    expect(needsShelterNow(missile, now)).toBe(true)
    expect(needsShelterNow({ ...missile, ...reported(20) }, now)).toBe(false)
    expect(needsShelterNow({ ...missile, status: 'eliminated' }, now)).toBe(false)
    expect(needsShelterNow(target, now)).toBe(false)
  })
})
