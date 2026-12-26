import { describe, expect, it } from 'vitest'
import { buildPlaceIndex, disambiguators, formatCoordinates, normalize, placeContext, placeLabel, transliterate, type PlaceData } from './placeSearch'
import realData from '../data/places.json'

const data: PlaceData = {
  oblasts: ['Одеська', 'Харківська', 'Київ', 'Київська'],
  raions: ['Березівський', 'Харківський', 'Бучанський'],
  hromadas: ['Ірженківська', 'Дмитрівська'],
  places: [
    ['Харків', 'M', 1, 1, 49.99, 36.27],
    ['Київ', 'M', 2, -1, 50.4, 30.6],
    ['Березівка', 'M', 0, 0, 47.2, 30.9],
    ['Іванівка', 'C', 0, 0, 47.1, 30.9],
    ['Іванівка', 'C', 1, 1, 49.9, 36.1],
    ['Нова Іванівка', 'C', 0, 0, 47.3, 30.8],
    ['Іванівське', 'X', 1, 1, 49.8, 36.0],
    ['Мар’янівка', 'C', 3, 2, 50.5, 30.1],
    ['Ґалаґани', 'C', 3, 2, 50.6, 30.2],
    ['Лісове', 'C', 3, 2, 50.7, 30.3, 0],
    ['Лісове', 'C', 3, 2, 50.8, 30.4, 1]
  ]
}
const index = buildPlaceIndex(data)
const names = (query: string) => index.search(query).map(place => `${place.name}/${place.oblast}`)

describe('transliterate (KMU 2010)', () => {
  it('follows the official rules, including word-initial letters and зг', () => {
    expect(transliterate('Київ')).toBe('Kyiv')
    expect(transliterate('Запоріжжя')).toBe('Zaporizhzhia')
    expect(transliterate('Їжакевичі')).toBe('Yizhakevychi')
    expect(transliterate('Згурівка')).toBe('Zghurivka')
    expect(transliterate('Біла Церква')).toBe('Bila Tserkva')
    expect(transliterate('Мар’янівка')).toBe('Marianivka')
    expect(transliterate('Нова Ярославка')).toBe('Nova Yaroslavka')
  })
})

describe('normalize', () => {
  it('ignores case, apostrophes, ґ/г, hyphens and common Russian letters', () => {
    expect(normalize("  Мар'янівка ")).toBe('марянівка')
    expect(normalize('Ґалаґани')).toBe('галагани')
    expect(normalize('Кам’янське-Дніпро')).toBe('камянське дніпро')
    expect(normalize('Сумы')).toBe('суми')
  })
})

describe('place search', () => {
  it('needs at least two characters', () => {
    expect(index.search('х')).toEqual([])
    expect(index.search('  ')).toEqual([])
  })

  it('ranks exact, then prefix, then later-word matches; cities before villages', () => {
    expect(names('іванів')).toEqual(['Іванівське/Харківська', 'Іванівка/Одеська', 'Іванівка/Харківська', 'Нова Іванівка/Одеська'])
    expect(names('Іванівка')[0]).toMatch(/^Іванівка/)
  })

  it('matches Latin input against the transliteration', () => {
    expect(names('kharkiv')).toEqual(['Харків/Харківська'])
    expect(names('Kyi')).toEqual(['Київ/Київ'])
  })

  it('ignores apostrophes and ґ/г differences in the query', () => {
    expect(names('марян')).toEqual(['Мар’янівка/Київська'])
    expect(names("мар'ян")).toEqual(['Мар’янівка/Київська'])
    expect(names('галаг')).toEqual(['Ґалаґани/Київська'])
  })

  it('narrows by raion or oblast after a comma, in either script', () => {
    expect(names('Іванівка, Харків')).toEqual(['Іванівка/Харківська'])
    expect(names('ivanivka, odes')).toEqual(['Іванівка/Одеська', 'Нова Іванівка/Одеська'])
    expect(names('Іванівка, Бучан')).toEqual([])
  })

  it('caps the number of results and reports the total', () => {
    expect(index.search('ів', 2)).toHaveLength(2)
    const { places, total } = index.match('ів', 2)
    expect(places).toHaveLength(2)
    expect(total).toBe(4) // Іванівка ×2, Іванівське, Нова Іванівка
    expect(index.match('х')).toEqual({ places: [], total: 0 })
  })

  it('labels places with raion and oblast, and Kyiv as a special-status city', () => {
    const [ivanivka] = index.search('Іванівка, Одеська')
    expect(placeContext(ivanivka)).toBe('Березівський р-н, Одеська обл.')
    expect(placeLabel(ivanivka)).toBe('Іванівка, Березівський р-н, Одеська обл.')
    expect(placeContext(index.search('Київ')[0])).toBe('city with special status')
    expect(index.search('Лісове').map(placeContext).sort()).toEqual([
      'Ірженківська громада, Бучанський р-н, Київська обл.', 'Дмитрівська громада, Бучанський р-н, Київська обл.'])
  })

  it('finds real cities in the bundled list', () => {
    const real = buildPlaceIndex(realData as unknown as PlaceData)
    expect(real.size).toBeGreaterThan(29000)
    expect(real.search('Харків')[0]).toMatchObject({ name: 'Харків', category: 'M', oblast: 'Харківська' })
    expect(real.search('kyiv')[0]).toMatchObject({ name: 'Київ', category: 'M' })
    expect(real.search('Odesa')[0]).toMatchObject({ name: 'Одеса', category: 'M' })
  })

  it('adds coordinates only to rows that would otherwise look identical (#41)', () => {
    const twins = buildPlaceIndex({
      oblasts: ['Херсонська', 'Харківська'], raions: ['Бериславський', 'Богодухівський'], hromadas: ['Великоолександрівська'],
      places: [
        ['Білоусове', 'C', 0, 0, 47.3263, 33.2372, 0],
        ['Білоусове', 'C', 0, 0, 47.3153, 33.2308, 0],
        ['Білоусове', 'C', 1, 1, 49.8597, 35.2388]
      ]
    }).search('Білоусове')
    expect(disambiguators(twins)).toEqual([null, '47.326° N, 33.237° E', '47.315° N, 33.231° E'])
    expect(formatCoordinates({ latitude: 50.4501, longitude: 30.5234 })).toBe('50.450° N, 30.523° E')
    expect(disambiguators(index.search('Лісове'))).toEqual([null, null]) // different hromadas
  })

  it('every repeated row in the bundled list can be told apart', () => {
    const real = buildPlaceIndex(realData as unknown as PlaceData)
    const twins = real.search('Білоусове', 50)
    const labels = twins.map((place, i) => `${placeLabel(place)} ${disambiguators(twins)[i] ?? ''}`)
    expect(new Set(labels).size).toBe(twins.length)
  })
})
