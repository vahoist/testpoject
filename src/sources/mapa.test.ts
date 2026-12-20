import { describe, expect, it } from 'vitest'
import { categoryOf, kindLabel, normalizeMapaObjects, parseMapaCurrent } from './mapa'
import { trajectoryLine } from '../lib/trajectory'
import { haversineKm } from '../lib/distance'

// Shape copied from a live https://mapa.ua/api/v1/current response (2026-12-20).
const now = Date.parse('2026-12-20T14:00:00Z')
const nowSec = now / 1000
const base = {
  attack_id: 2376, ai_id: 'Sd1', amount: 1, channel: null, first_seen: nowSec - 3600, from_zone: 'tot_zap',
  group_id: null, original_id: null, predicted_lat: 47.84, predicted_lon: 35.14, subkind: 'drone_jet', trail: [], unit_index: 0
}
const active = { ...base, id: 1, kind: 'drone_piston', title: 'Шахед на Київ', status: 'active', lat: 50.1, lon: 30.9, heading: 340, speed_kmh: 165, to_city: 'kyiv', last_seen: nowSec - 60 }
const oldActive = { ...active, id: 2, last_seen: nowSec - 3 * 3600 }
const lost = { ...active, id: 3, status: 'lost' }
const eliminated = { ...active, id: 4, status: 'eliminated' }
const hit = { ...active, id: 5, status: 'hit_target' }
const iso = new Date(now).toISOString()

describe('mapa.ua normalization', () => {
  it('keeps active objects with source-provided position, heading, speed and type', () => {
    const { targets } = normalizeMapaObjects([active], iso, now)
    expect(targets).toHaveLength(1)
    const [target] = targets
    expect(target.id).toBe('mapa:1')
    expect(target.locationKind).toBe('target')
    expect(target.latitude).toBe(50.1)
    expect(target.headingDegrees).toBe(340)
    expect(target.speedKmh).toBe(165)
    expect(target.type).toBe('Attack drone (piston)')
    expect(target.category).toBe('drone')
    expect(target.displayName).toBe('Шахед на Київ')
    expect(target.destination).toBe('kyiv')
    expect(target.isStale).toBe(false)
  })

  it('derives staleness per object from last_seen, not from the feed timestamp', () => {
    const { targets } = normalizeMapaObjects([active, oldActive], iso, now)
    expect(targets.map(t => t.isStale)).toEqual([false, true])
  })

  it('excludes lost, eliminated and hit_target objects and counts them', () => {
    const result = normalizeMapaObjects([active, lost, eliminated, hit], iso, now)
    expect(result.targets.map(t => t.id)).toEqual(['mapa:1'])
    expect(result.excludedCount).toBe(3)
  })

  it('does not invent a position or heading from invalid values', () => {
    const { targets } = normalizeMapaObjects([
      { ...active, id: 10, lat: 'x', lon: 30 },
      { ...active, id: 11, lat: 95, lon: 30 },
      { ...active, id: 12, heading: null },
      { ...active, id: 13, heading: 400 }
    ], iso, now)
    expect(targets[0].latitude).toBeNull()
    expect(targets[0].locationKind).toBe('unknown')
    expect(targets[0].headingDegrees).toBeNull()
    expect(targets[1].latitude).toBeNull()
    expect(targets[2].headingDegrees).toBeNull()
    expect(targets[3].headingDegrees).toBeNull()
  })

  it('treats a missing last_seen as stale and skips objects without an id or duplicates', () => {
    const { targets } = normalizeMapaObjects([{ ...active, id: 20, last_seen: null }, { ...active, id: undefined }, active, active, null], iso, now)
    expect(targets.map(t => t.id)).toEqual(['mapa:20', 'mapa:1'])
    expect(targets[0].isStale).toBe(true)
    expect(targets[0].observedAt).toBeNull()
  })

  it('labels unknown kinds without guessing a type', () => {
    expect(kindLabel('glide_thing')).toBe('Unclassified (source code "glide_thing")')
    expect(categoryOf('glide_thing')).toBe('unknown')
    expect(categoryOf('missile_cruise')).toBe('missile')
    expect(categoryOf('bomb')).toBe('bomb')
    expect(kindLabel(null)).toBeNull()
  })
})

describe('mapa.ua response parsing', () => {
  it('returns live status for a fresh feed', () => {
    const result = parseMapaCurrent({ attack: null, objects: [active, lost], raw_count: 2, ts: nowSec - 10 }, now)
    expect(result.sourceStatus).toBe('live')
    expect(result.targets).toHaveLength(1)
    expect(result.excludedCount).toBe(1)
    expect(result.receivedAt).toBe(new Date((nowSec - 10) * 1000).toISOString())
    expect(result.sourceObservedAt).toBe(new Date((nowSec - 60) * 1000).toISOString())
  })

  it('marks the feed stale when its timestamp is old', () => {
    expect(parseMapaCurrent({ objects: [], ts: nowSec - 600 }, now).sourceStatus).toBe('stale')
  })

  it('accepts an empty object list (no attack in progress)', () => {
    const result = parseMapaCurrent({ attack: null, objects: [], ts: nowSec }, now)
    expect(result.sourceStatus).toBe('live')
    expect(result.targets).toEqual([])
  })

  it('rejects malformed responses (e.g. a Cloudflare page parsed elsewhere)', () => {
    expect(parseMapaCurrent(null, now).sourceStatus).toBe('unavailable')
    expect(parseMapaCurrent([], now).sourceStatus).toBe('unavailable')
    expect(parseMapaCurrent({ objects: [] }, now).sourceStatus).toBe('unavailable')
    expect(parseMapaCurrent({ objects: 'x', ts: nowSec }, now).sourceStatus).toBe('unavailable')
  })
})

describe('trajectory', () => {
  it('extends geodesically along the heading for the configured length', () => {
    const line = trajectoryLine({ latitude: 50, longitude: 30 }, 90, 100)!
    expect(line).toHaveLength(17)
    const [lat, lon] = line[line.length - 1]
    expect(haversineKm(50, 30, lat, lon)).toBeCloseTo(100, 3)
    expect(lon).toBeGreaterThan(30)
  })

  it('is not drawn without a valid heading or length', () => {
    expect(trajectoryLine({ latitude: 50, longitude: 30 }, null, 100)).toBeNull()
    expect(trajectoryLine({ latitude: 50, longitude: 30 }, undefined, 100)).toBeNull()
    expect(trajectoryLine({ latitude: 50, longitude: 30 }, 90, 0)).toBeNull()
  })
})
