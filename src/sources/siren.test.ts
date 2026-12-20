import { describe, expect, it } from 'vitest'
import { normalizeSirenRecords, parseSnapshot, regionArea } from './siren'

// Shapes copied from the live https://siren.pp.ua/api/v3/alerts response (2026-12-20).
const lviv = {
  regionId: '27', regionType: 'State', regionName: 'Львівська область', regionEngName: '',
  lastUpdate: '2026-12-20T10:00:00Z',
  activeAlerts: [{ regionId: '27', regionType: 'State', type: 'AIR', lastUpdate: '2026-12-20T10:00:00Z', activeAlertLevels: [] }]
}
const community = {
  regionId: '1313', regionType: 'Community', regionName: 'Вовчанська територіальна громада',
  regionEngName: 'Vovchanska community', lastUpdate: '2025-08-01T22:52:43Z',
  activeAlerts: [
    { regionId: '1313', type: 'ARTILLERY', lastUpdate: '2024-05-20T09:31:37Z' },
    { regionId: '122', type: 'AIR', lastUpdate: '2026-12-20T12:41:58.221913Z' }
  ]
}
const crimea = {
  regionId: '9999', regionType: 'State', regionName: 'Автономна Республіка Крим', regionEngName: '',
  lastUpdate: '2022-12-10T22:22:00Z', activeAlerts: [{ regionId: '9999', type: 'AIR', lastUpdate: '2022-12-10T22:22:00Z' }]
}
const kyivCity = {
  regionId: '31', regionType: 'State', regionName: 'м. Київ', regionEngName: '', lastUpdate: '2026-12-20T12:00:00Z',
  activeAlerts: [{ regionId: '31', type: 'AIR', lastUpdate: '2026-12-20T12:00:00Z' }]
}

const receivedAt = '2026-12-20T13:00:00.000Z'
const now = Date.parse('2026-12-20T13:05:00Z')

describe('Siren normalization (real v3 schema)', () => {
  it('places State-level alerts at the oblast reference and labels the source type', () => {
    const [target] = normalizeSirenRecords([lviv], { receivedAt, now })
    expect(target.id).toBe('siren:27')
    expect(target.displayName).toBe('Lviv oblast')
    expect(target.type).toBe('Air raid alert')
    expect(target.locationKind).toBe('alert-region-reference')
    expect(target.latitude).toBeCloseTo(49.8397)
    expect(target.referenceName).toContain('Lviv')
  })

  it('resolves districts/communities to their oblast via the region tree', () => {
    const [target] = normalizeSirenRecords([community], { receivedAt, now, stateByRegionId: { '1313': '22' } })
    expect(target.displayName).toBe('Vovchanska community')
    expect(target.referenceName).toContain('Kharkiv oblast')
    expect(target.type).toBe('Artillery shelling threat, Air raid alert')
    expect(target.observedAt).toBe('2026-12-20T12:41:58.221Z')
  })

  it('does not invent coordinates when the region cannot be resolved', () => {
    const [target] = normalizeSirenRecords([community], { receivedAt, now })
    expect(target.latitude).toBeNull()
    expect(target.longitude).toBeNull()
    expect(target.locationKind).toBe('unknown')
  })

  it('does not mark a long-running alert stale when the snapshot is fresh', () => {
    const [target] = normalizeSirenRecords([crimea], { receivedAt, now })
    expect(target.observedAt).toBe('2022-12-10T22:22:00.000Z')
    expect(target.isStale).toBe(false)
  })

  it('marks every observation stale when the snapshot itself is old', () => {
    const [target] = normalizeSirenRecords([lviv], { receivedAt, now: Date.parse('2026-12-20T13:16:00Z') })
    expect(target.isStale).toBe(true)
  })

  it('skips the test region, regions without active alerts, duplicates, and junk', () => {
    const targets = normalizeSirenRecords([
      { regionId: '0', regionName: 'Тестовий регіон', activeAlerts: [{ type: 'AIR' }] },
      { regionId: '5', regionName: 'Рівненська область', activeAlerts: [] },
      lviv, lviv, null, 'x'
    ], { receivedAt, now })
    expect(targets.map(target => target.id)).toEqual(['siren:27'])
  })

  it('reports unknown alert types as unclassified instead of guessing', () => {
    const [target] = normalizeSirenRecords([{ ...lviv, activeAlerts: [{ type: 'SOMETHING_NEW' }] }], { receivedAt, now })
    expect(target.type).toBeNull()
  })

  it('keeps Kyiv city distinct from Kyiv oblast', () => {
    const [target] = normalizeSirenRecords([kyivCity], { receivedAt, now })
    expect(target.displayName).toBe('Kyiv city')
  })
})

describe('snapshot parsing', () => {
  it('returns live data for a fresh snapshot', () => {
    const result = parseSnapshot({ version: 2, fetchedAt: receivedAt, lastAttemptAt: receivedAt, error: null, records: [lviv, crimea], stateByRegionId: {} }, now)
    expect(result.sourceStatus).toBe('live')
    expect(result.targets).toHaveLength(2)
    expect(result.sourceError).toBeNull()
    expect(result.sourceObservedAt).toBe('2026-12-20T10:00:00.000Z')
  })

  it('returns stale status when the snapshot was fetched more than 15 minutes ago', () => {
    const result = parseSnapshot({ fetchedAt: receivedAt, records: [lviv] }, Date.parse('2026-12-20T13:20:00Z'))
    expect(result.sourceStatus).toBe('stale')
  })

  it('keeps previous valid records but reports the latest upstream error', () => {
    const result = parseSnapshot({ fetchedAt: receivedAt, lastAttemptAt: '2026-12-20T13:04:00Z', error: 'HTTP 502', records: [lviv] }, now)
    expect(result.targets).toHaveLength(1)
    expect(result.sourceError).toContain('HTTP 502')
    expect(result.lastAttemptAt).toBe('2026-12-20T13:04:00.000Z')
  })

  it('returns unavailable without data when the snapshot has no valid records', () => {
    const result = parseSnapshot({ fetchedAt: null, error: 'timeout', records: null }, now)
    expect(result.sourceStatus).toBe('unavailable')
    expect(result.targets).toHaveLength(0)
    expect(result.sourceError).toContain('timeout')
  })

  it('rejects malformed snapshots', () => {
    expect(parseSnapshot([lviv], now).sourceStatus).toBe('unavailable')
    expect(parseSnapshot({ fetchedAt: 'not a date', records: [] }, now).sourceStatus).toBe('unavailable')
  })
})

describe('regional alert area (oblast shape colouring)', () => {
  it('colours the whole oblast for oblast-level alerts and part of it otherwise', () => {
    expect(regionArea('22')).toEqual({ regionStateId: '22', regionLevel: 'whole' })
    expect(regionArea('31')).toEqual({ regionStateId: '31', regionLevel: 'whole' })
    expect(regionArea('1313', { 1313: '22' })).toEqual({ regionStateId: '22', regionLevel: 'part' })
    // Siren lists city communities as "State"; they are inside an oblast.
    expect(regionArea('1293')).toEqual({ regionStateId: '22', regionLevel: 'part' })
    expect(regionArea('424242')).toEqual({ regionStateId: null, regionLevel: 'part' })
  })
})
