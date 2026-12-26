/**
 * Offline place suggestions from the bundled settlements list (src/data/places.json, built by
 * scripts/build-places.mjs). Nothing typed here leaves the browser: the public Nominatim server forbids
 * autocomplete, so suggestions are computed locally and Nominatim is used only when the user presses Find.
 */

/** Category codes in places.json: M = city, X = selyshche (urban-type settlement), C = village. */
export type PlaceCategory = 'M' | 'X' | 'C'

export interface PlaceData {
  oblasts: string[]
  raions: string[]
  /** Hromadas, listed only for settlements that share their name with another one in the same raion. */
  hromadas?: string[]
  /** [name, category, oblastIndex, raionIndex (-1 = none), latitude, longitude, hromadaIndex?] */
  places: Array<[string, string, number, number, number, number, number?]>
}

export interface Place {
  name: string
  /** Latin form by the official Ukrainian transliteration (KMU resolution No. 55, 2010). */
  latin: string
  category: PlaceCategory
  oblast: string
  raion: string | null
  /** Set only where the name repeats inside the raion. */
  hromada: string | null
  latitude: number
  longitude: number
}

export const CATEGORY_LABEL: Record<PlaceCategory, string> = { M: 'city', X: 'settlement', C: 'village' }

/** Shown under the name; Kyiv and Sevastopol are their own regions and have no raion. */
export function placeContext(place: Place): string {
  const region = place.oblast === place.name ? 'city with special status' : `${place.oblast} обл.`
  return [place.hromada ? `${place.hromada} громада` : null, place.raion ? `${place.raion} р-н` : null, region]
    .filter(Boolean).join(', ')
}

/** Full label used for the selected point and screen-reader announcements. */
export function placeLabel(place: Place): string {
  return `${place.name}, ${placeContext(place)}`
}

/** "47.326° N, 33.237° E": tells apart settlements whose name, category and context are all the same. */
export function formatCoordinates(place: Pick<Place, 'latitude' | 'longitude'>): string {
  return `${place.latitude.toFixed(3)}° N, ${place.longitude.toFixed(3)}° E`
}

/**
 * For each place, the coordinates when another place in the same list would otherwise look identical
 * (e.g. two villages Білоусове in one hromada, #41), or null. KATOTTG gives nothing finer than the hromada.
 */
export function disambiguators(places: Place[]): Array<string | null> {
  const key = (place: Place) => `${place.name}|${place.category}|${placeContext(place)}`
  const counts = new Map<string, number>()
  for (const place of places) counts.set(key(place), (counts.get(key(place)) ?? 0) + 1)
  return places.map(place => (counts.get(key(place))! > 1 ? formatCoordinates(place) : null))
}

const LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch',
  ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia'
}
/** At the start of a word these letters are written differently. */
const LATIN_INITIAL: Record<string, string> = { є: 'ye', ї: 'yi', й: 'y', ю: 'yu', я: 'ya' }
const APOSTROPHES = /['’ʼ`´]/g

/** Ukrainian → Latin by the 2010 official rules (зг → zgh; apostrophes dropped). */
export function transliterate(text: string): string {
  const source = text.replace(APOSTROPHES, '')
  let out = ''
  let wordStart = true
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    const lower = char.toLowerCase()
    if (!(lower in LATIN)) {
      out += char
      wordStart = !/\p{L}/u.test(char)
      continue
    }
    let latin = wordStart && lower in LATIN_INITIAL ? LATIN_INITIAL[lower] : LATIN[lower]
    if (lower === 'г' && i > 0 && source[i - 1].toLowerCase() === 'з') latin = 'gh'
    out += char !== lower && latin ? latin[0].toUpperCase() + latin.slice(1) : latin
    wordStart = false
  }
  return out
}

/**
 * Normalises for matching: lower case, no apostrophes, ґ = г, common Russian letters mapped to Ukrainian ones,
 * and every run of spaces/hyphens/dots as one space.
 */
export function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(APOSTROPHES, '')
    .replace(/ґ/g, 'г').replace(/ё/g, 'е').replace(/ы/g, 'и').replace(/э/g, 'е').replace(/ъ/g, '')
    .replace(/[\s\-–.]+/g, ' ').trim()
}

const CYRILLIC = /[\u0400-\u04ff]/

interface Entry {
  place: Place
  /** Normalised Ukrainian and Latin names. */
  keys: [string, string]
  /** Normalised raion and oblast, in both scripts, for "name, region" queries. */
  context: string[]
}

export interface PlaceMatches {
  /** The best matches, at most `limit`. */
  places: Place[]
  /** How many places match in total. */
  total: number
}

export interface PlaceIndex {
  size: number
  search: (query: string, limit?: number) => Place[]
  /** Like search, plus the total number of matches. */
  match: (query: string, limit?: number) => PlaceMatches
}

const CATEGORY_RANK: Record<PlaceCategory, number> = { M: 0, X: 1, C: 2 }

/** Builds the search index once (~30k entries; a scan per keystroke takes a few milliseconds). */
export function buildPlaceIndex(data: PlaceData): PlaceIndex {
  const entries: Entry[] = data.places.map(([name, category, oblastIndex, raionIndex, latitude, longitude, hromadaIndex]) => {
    const oblast = data.oblasts[oblastIndex] ?? ''
    const raion = raionIndex >= 0 ? data.raions[raionIndex] ?? null : null
    const hromada = hromadaIndex !== undefined && hromadaIndex >= 0 ? data.hromadas?.[hromadaIndex] ?? null : null
    const place: Place = {
      name, latin: transliterate(name), category: (category in CATEGORY_RANK ? category : 'C') as PlaceCategory,
      oblast, raion, hromada, latitude, longitude
    }
    const context = [oblast, raion ?? ''].filter(Boolean).flatMap(part => [normalize(part), normalize(transliterate(part))])
    return { place, keys: [normalize(name), normalize(place.latin)], context }
  })

  /** 0 = exact, 1 = name starts with the query, 2 = a later word starts with it, -1 = no match. */
  const matchRank = (key: string, query: string): number => {
    if (key === query) return 0
    if (key.startsWith(query)) return 1
    return key.includes(` ${query}`) ? 2 : -1
  }

  const match = (query: string, limit = 8): PlaceMatches => {
    // "Іванівка, Одеська" narrows by raion or oblast; every part after the first must prefix a context word.
    const [namePart, ...contextParts] = query.split(',').map(normalize)
    if (!namePart || namePart.length < 2) return { places: [], total: 0 }
    const keyIndex = CYRILLIC.test(namePart) ? 0 : 1
    const filters = contextParts.filter(Boolean)
    const hits: Array<{ entry: Entry, rank: number }> = []
    for (const entry of entries) {
      const rank = matchRank(entry.keys[keyIndex], namePart)
      if (rank < 0) continue
      if (filters.length && !filters.every(filter => entry.context.some(part => matchRank(part, filter) >= 0))) continue
      hits.push({ entry, rank })
    }
    hits.sort((a, b) => a.rank - b.rank
      || CATEGORY_RANK[a.entry.place.category] - CATEGORY_RANK[b.entry.place.category]
      || a.entry.place.name.length - b.entry.place.name.length
      || a.entry.place.name.localeCompare(b.entry.place.name, 'uk')
      || a.entry.place.oblast.localeCompare(b.entry.place.oblast, 'uk'))
    return { places: hits.slice(0, limit).map(hit => hit.entry.place), total: hits.length }
  }

  return { size: entries.length, search: (query, limit) => match(query, limit).places, match }
}

let loading: Promise<PlaceIndex> | null = null

/** Loads places.json as a separate chunk on first use; a failed load can be retried. */
export function loadPlaceIndex(): Promise<PlaceIndex> {
  loading ??= import('../data/places.json')
    .then(module => buildPlaceIndex(module.default as unknown as PlaceData))
    .catch(error => { loading = null; throw error })
  return loading
}
