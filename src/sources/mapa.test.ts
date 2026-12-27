import { describe, expect, it } from 'vitest'
import { categoryOf, isBallistic, kindLabel, launchZoneLabel, normalizeMapaObjects, objectLabel, parseMapaCurrent, parseTrail, shapeOf, statusCounts } from './mapa'
import { airIconSvg } from '../components/symbols'
import { ageClass } from '../lib/freshness'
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
const oldActive = { ...active, id: 2, last_seen: nowSec - 30 * 60 }
const tooOld = { ...active, id: 6, last_seen: nowSec - 2 * 3600 }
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

  it('names the launch zone from from_zone and never guesses it', () => {
    const zones = (from_zone: unknown) => normalizeMapaObjects([{ ...active, from_zone }], iso, now).targets[0].launchZone
    expect(zones('tot_zap')).toBe('Occupied Zaporizhzhia region')
    expect(zones('engels')).toBe('Engels, Russia')
    expect(zones('unknown')).toBe('Unknown')
    expect([zones(null), zones(undefined), zones(''), zones(7)]).toEqual([null, null, null, null])
    expect(launchZoneLabel('new_zone')).toBe('Other (source code "new_zone")')
    expect(launchZoneLabel('constructor')).toBe('Other (source code "constructor")')
  })

  it('recognises ballistic missiles by kind or subkind', () => {
    expect(isBallistic('missile_ballistic', 'missile_ballistic')).toBe(true)
    expect(isBallistic('missile', 'ballistic')).toBe(true)
    expect(isBallistic('missile_cruise', 'x101')).toBe(false)
    expect(isBallistic(null, null)).toBe(false)
  })

  it('derives staleness per object from last_seen, not from the feed timestamp', () => {
    const { targets } = normalizeMapaObjects([active, oldActive], iso, now)
    expect(targets.map(t => t.isStale)).toEqual([false, true])
  })

  it('shows only the last hour: older reports are excluded and counted', () => {
    const result = normalizeMapaObjects([active, oldActive, tooOld], iso, now)
    expect(result.targets.map(t => t.id)).toEqual(['mapa:1', 'mapa:2'])
    expect(result.excludedCount).toBe(1)
  })

  it('keeps eliminated, lost and hit_target objects with their source status', () => {
    const result = normalizeMapaObjects([active, lost, eliminated, hit], iso, now)
    expect(result.targets.map(t => t.status)).toEqual(['active', 'lost', 'eliminated', 'hit_target'])
    expect(result.excludedCount).toBe(0)
  })

  it('excludes unknown statuses instead of guessing', () => {
    const result = normalizeMapaObjects([{ ...active, id: 30, status: 'landed' }, { ...active, id: 31, status: null }], iso, now)
    expect(result.targets).toEqual([])
    expect(result.excludedCount).toBe(2)
  })

  it('sums reported amounts per status', () => {
    const { targets } = normalizeMapaObjects([{ ...active, amount: 3 }, { ...lost, amount: 2 }, eliminated, { ...hit, amount: null }], iso, now)
    expect(statusCounts(targets)).toEqual({ active: 3, eliminated: 1, lost: 2, hit_target: 1 })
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

  it('excludes a missing last_seen and skips objects without an id or duplicates', () => {
    const result = normalizeMapaObjects([{ ...active, id: 20, last_seen: null }, { ...active, id: undefined }, active, active, null], iso, now)
    expect(result.targets.map(t => t.id)).toEqual(['mapa:1'])
    expect(result.excludedCount).toBe(1)
  })

  it('labels from the specific subkind but keeps the category from kind', () => {
    const { targets } = normalizeMapaObjects([{ ...active, id: 40, kind: 'drone_jet', subkind: 'banderol' }], iso, now)
    expect(targets[0].type).toBe('Banderol (S8000)')
    expect(targets[0].category).toBe('drone')
    expect(objectLabel('missile_cruise', 'x101')).toBe('Kh-101 cruise missile')
    expect(objectLabel('drone_piston', 'drone_piston')).toBe('Attack drone (piston)')
    expect(objectLabel('drone_piston', 'new_code')).toBe('Attack drone (piston)')
    expect(objectLabel(null, 'kalibr')).toBe('Kalibr cruise missile')
    expect(objectLabel(null, null)).toBeNull()
  })

  it('parses source trail points [lon, lat, ts] oldest first and drops invalid or out-of-window points', () => {
    const trail = parseTrail([
      [30.5, 50.4, nowSec - 60], [30.1, 50.0, nowSec - 600], ['x', 50, nowSec], [30, 95, nowSec],
      [29.0, 49.0, nowSec - 2 * 3600], [30.2], 'bad'
    ], now)
    expect(trail.map(p => [p.longitude, p.latitude])).toEqual([[30.1, 50.0], [30.5, 50.4]])
    expect(trail[1].at).toBe(new Date((nowSec - 60) * 1000).toISOString())
    expect(parseTrail(null, now)).toEqual([])
    const { targets } = normalizeMapaObjects([{ ...active, trail: [[30.1, 50.0, nowSec - 120], [30.9, 50.1, nowSec - 60]] }], iso, now)
    expect(targets[0].trail).toHaveLength(2)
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
    const result = parseMapaCurrent({ attack: null, objects: [active, lost, tooOld], raw_count: 3, ts: nowSec - 10 }, now)
    expect(result.sourceStatus).toBe('live')
    expect(result.targets).toHaveLength(2)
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

describe('report age class', () => {
  it('is fresh under 5 min, recent up to 15 min, old after that or when unknown', () => {
    const at = (minutes: number) => new Date(now - minutes * 60_000).toISOString()
    expect(ageClass(at(4), now)).toBe('fresh')
    expect(ageClass(at(10), now)).toBe('recent')
    expect(ageClass(at(15), now)).toBe('recent')
    expect(ageClass(at(16), now)).toBe('old')
    expect(ageClass(null, now)).toBe('old')
  })
})

describe('air-object icon shapes', () => {
  it('maps source codes to shapes without guessing', () => {
    expect(shapeOf('drone_piston', 'drone_piston')).toBe('shahed')
    expect(shapeOf('drone_jet', 'banderol')).toBe('jet')
    expect(shapeOf('drone_piston', 'decoy')).toBe('decoy')
    expect(shapeOf('missile_cruise', 'x101')).toBe('cruise')
    expect(shapeOf('missile_ballistic', null)).toBe('ballistic')
    expect(shapeOf('bomb', 'bomb')).toBe('kab')
    expect(shapeOf('drone_fpv', null)).toBe('fpv')
    expect(shapeOf('glider', 'new_thing')).toBe('unknown')
  })

  it('builds icon SVG from fixed strings, rotated only when a heading is given', () => {
    const rotated = airIconSvg({ tone: 'fresh', shape: 'shahed', status: 'active', rotation: 340 })
    expect(rotated).toContain('rotate(340)')
    expect(rotated).toContain('#d92d20')
    expect(airIconSvg({ tone: 'eliminated', shape: 'jet', status: 'eliminated', rotation: null })).not.toContain('rotate(')
  })
})
