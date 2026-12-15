import { describe, expect, it } from 'vitest'
import { normalizeSirenRecords } from './siren'

describe('Siren source normalization', () => {
  it('normalizes active regional alerts and omits inactive records', () => {
    const receivedAt = '2026-12-15T18:00:00Z'
    const targets = normalizeSirenRecords([
      { id: '12', name_en: 'Lviv oblast', name: 'Львівська область', active: true, changed: '2026-12-15T17:59:00Z' },
      { id: '13', name_en: 'Rivne oblast', name: 'Рівненська область', active: false }
    ], receivedAt)
    expect(targets).toHaveLength(1)
    expect(targets[0].id).toBe('12')
    expect(targets[0].locationKind).toBe('alert-region-reference')
    expect(targets[0].latitude).not.toBeNull()
  })

  it('does not invent coordinates for unknown regions', () => {
    const targets = normalizeSirenRecords([
      { id: '999', name_en: 'Unknown area', active: true }
    ], '2026-12-15T18:00:00Z')
    expect(targets[0].latitude).toBeNull()
    expect(targets[0].longitude).toBeNull()
  })

  it('does not substitute a receipt time when the source has no observation timestamp', () => {
    const targets = normalizeSirenRecords([
      { id: '12', name_en: 'Lviv oblast', active: true }
    ], '2026-12-15T18:00:00Z')
    expect(targets[0].observedAt).toBeNull()
  })
})
