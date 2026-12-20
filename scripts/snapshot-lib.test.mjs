import { describe, expect, it } from 'vitest'
import { buildSnapshot, buildStateIndex, extractAlertRecords } from './snapshot-lib.mjs'

const regions = {
  states: [{
    regionId: '22', regionName: 'Харківська область', regionType: 'State',
    regionChildIds: [{ regionId: '122', regionType: 'District', regionChildIds: [{ regionId: '1313', regionType: 'Community' }] }]
  }, { regionId: '31', regionName: 'м. Київ', regionType: 'State', regionChildIds: [] }]
}
const record = { regionId: '1313', activeAlerts: [{ regionId: '122', type: 'AIR' }] }
const now = new Date('2026-12-20T13:00:00Z')

describe('snapshot builder', () => {
  it('indexes every descendant region to its State', () => {
    expect(buildStateIndex(regions)).toEqual({ 22: '22', 122: '22', 1313: '22', 31: '31' })
    expect(buildStateIndex(null)).toEqual({})
  })

  it('validates the upstream alert list', () => {
    expect(extractAlertRecords([record])).toEqual([record])
    expect(extractAlertRecords({ alerts: [record] })).toEqual([record])
    expect(() => extractAlertRecords({ nope: true })).toThrow('expected an alert list')
  })

  it('publishes records with a minimal region mapping', () => {
    const snapshot = buildSnapshot({ records: [record], stateIndex: buildStateIndex(regions), previous: null, error: null, now })
    expect(snapshot.fetchedAt).toBe('2026-12-20T13:00:00.000Z')
    expect(snapshot.error).toBeNull()
    expect(snapshot.stateByRegionId).toEqual({ 1313: '22', 122: '22' })
  })

  it('keeps the previous valid records and original fetch time on failure', () => {
    const previous = { version: 2, fetchedAt: '2026-12-20T12:55:00.000Z', records: [record], stateByRegionId: { 1313: '22' }, error: null }
    const snapshot = buildSnapshot({ records: null, stateIndex: {}, previous, error: 'HTTP 502', now })
    expect(snapshot.records).toEqual([record])
    expect(snapshot.fetchedAt).toBe('2026-12-20T12:55:00.000Z')
    expect(snapshot.lastAttemptAt).toBe('2026-12-20T13:00:00.000Z')
    expect(snapshot.error).toBe('HTTP 502')
  })

  it('publishes an explicit unavailable snapshot when there is nothing valid to keep', () => {
    const snapshot = buildSnapshot({ records: null, stateIndex: {}, previous: '<html>404</html>', error: 'timeout', now })
    expect(snapshot.fetchedAt).toBeNull()
    expect(snapshot.records).toBeNull()
    expect(snapshot.error).toBe('timeout')
  })

  it('reuses the previous region mapping when the region tree is unavailable', () => {
    const previous = { fetchedAt: '2026-12-20T12:55:00.000Z', records: [], stateByRegionId: { 1313: '22' } }
    const snapshot = buildSnapshot({ records: [record], stateIndex: {}, previous, error: null, now })
    expect(snapshot.stateByRegionId).toEqual({ 1313: '22' })
  })
})
