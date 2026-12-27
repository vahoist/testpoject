import { describe, expect, it } from 'vitest'
import { followPoint, formatAccuracy, isRoughFix, locationErrorText, type LocationFix } from './liveLocation'

const fix = (overrides: Partial<LocationFix> = {}): LocationFix =>
  ({ latitude: 50.45, longitude: 30.52, accuracyM: 20, at: 0, ...overrides })

describe('followPoint', () => {
  it('starts at the first fix', () => {
    expect(followPoint(null, fix())).toEqual({ latitude: 50.45, longitude: 30.52 })
  })
  it('keeps the same point object for GPS noise and moves for real movement', () => {
    const point = { latitude: 50.45, longitude: 30.52 }
    expect(followPoint(point, fix({ latitude: 50.45003 }))).toBe(point) // ~3 m
    expect(followPoint(point, fix({ latitude: 50.4502 }))).toEqual({ latitude: 50.4502, longitude: 30.52 }) // ~22 m
  })
  it('does not lose slow movement made of small steps', () => {
    let point = followPoint(null, fix())
    for (let step = 1; step <= 10; step++) point = followPoint(point, fix({ latitude: 50.45 + step * 0.00003 }))
    expect(point.latitude).toBeGreaterThan(50.4501)
  })
})

describe('accuracy and errors', () => {
  it('formats metres and kilometres', () => {
    expect([0, 29.6, 1000, 2540, 25_300].map(formatAccuracy)).toEqual(['±1 m', '±30 m', '±1 km', '±2.5 km', '±25 km'])
  })
  it('flags only fixes worse than 5 km', () => {
    expect(isRoughFix(fix({ accuracyM: 5000 }))).toBe(false)
    expect(isRoughFix(fix({ accuracyM: 5001 }))).toBe(true)
  })
  it('explains each error code', () => {
    expect(locationErrorText(1)).toContain('blocked')
    expect(locationErrorText(2)).toContain('could not determine')
    expect(locationErrorText(3)).toContain('in time')
  })
})
