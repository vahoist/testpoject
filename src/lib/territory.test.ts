import { describe, expect, it } from 'vitest'
import { isOverRussia } from './territory'
import { isTargetOverRussia } from '../hooks/useDistanceRows'
import type { TargetObservation } from '../types'

describe('isOverRussia', () => {
  it.each([
    ['Moscow', 55.756, 37.617],
    ['Kursk', 51.73, 36.19],
    ['Belgorod', 50.6, 36.59],
    ['Bryansk', 53.24, 34.37],
    ['Primorsko-Akhtarsk', 46.05, 38.17],
    ['Engels', 51.48, 46.2],
    ['Kaliningrad', 54.71, 20.51],
    ['Sudzha (near the border)', 51.19, 35.27]
  ])('%s is over Russia', (_name, lat, lon) => {
    expect(isOverRussia(lat, lon)).toBe(true)
  })

  it.each([
    ['Kyiv', 50.45, 30.52],
    ['Kharkiv', 49.99, 36.23],
    ['Sevastopol (occupied Crimea)', 44.6, 33.52],
    ['Donetsk (occupied)', 48.0, 37.8],
    ['Black Sea', 43.5, 33.0],
    ['Sea of Azov', 46.2, 36.5],
    ['Minsk', 53.9, 27.56],
    ['Chisinau', 47.01, 28.86],
    ['Krasnopillia (near the border)', 50.77, 35.27],
    ['Vovchansk (near the border)', 50.29, 36.94]
  ])('%s is not over Russia', (_name, lat, lon) => {
    expect(isOverRussia(lat, lon)).toBe(false)
  })
})

describe('isTargetOverRussia', () => {
  const at = (latitude: number | null, longitude: number | null) => ({ latitude, longitude }) as TargetObservation
  it('flags only known positions over Russia', () => {
    expect(isTargetOverRussia(at(51.73, 36.19))).toBe(true)
    expect(isTargetOverRussia(at(50.45, 30.52))).toBe(false)
    expect(isTargetOverRussia(at(null, null))).toBe(false)
  })
})
