// One-off: builds src/data/places.json, the list of Ukrainian settlements used for search suggestions (#29, #36).
// Source: ua-geo (https://github.com/alexbabintsev/ua-geo) data/out/katottg.csv at commit UA_GEO_COMMIT below:
// the official KATOTTG register (Ministry for Communities and Territories Development) joined with centre points
// from OpenStreetMap. The coordinates are therefore ODbL 1.0 (© OpenStreetMap contributors).
// Usage: node scripts/build-places.mjs <katottg.csv>
// The output is committed; re-run only to refresh the list (about once a year, settlements get renamed).
import { readFileSync, writeFileSync } from 'node:fs'

export const UA_GEO_COMMIT = 'd37d5e967e3bb45255d180ea740e5a6ca90e00cc'

/** KATOTTG categories kept: K = city with special status (Kyiv, Sevastopol), M = city, X = selyshche, C = village. */
const KEPT = { K: 'M', M: 'M', X: 'X', C: 'C' }
const round = value => Math.round(value * 1e4) / 1e4 // ≈ 11 m

/** Parses ua-geo's CSV, which uses no quoting; fails loudly if that ever changes. */
export function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(Boolean)
  const header = lines[0].split(',')
  return lines.slice(1).map((line, index) => {
    if (line.includes('"')) throw new Error(`Quoted CSV is not supported (line ${index + 2})`)
    const cells = line.split(',')
    if (cells.length !== header.length) throw new Error(`Line ${index + 2} has ${cells.length} cells, expected ${header.length}`)
    return Object.fromEntries(header.map((key, i) => [key, cells[i]]))
  })
}

/**
 * Builds the compact list: oblast and raion names once, then one array per settlement:
 * [name, category, oblastIndex, raionIndex (-1 = none), latitude, longitude, hromadaIndex?].
 * The hromada (territorial community) is added only where it tells apart same-named settlements in one raion.
 */
export function buildPlaces(rows) {
  const byCode = new Map(rows.map(row => [row.code, row]))
  const oblasts = [], raions = [], hromadas = []
  const oblastIndex = new Map(), raionIndex = new Map(), hromadaIndex = new Map()
  const indexOf = (code, list, map) => {
    if (!code) return -1
    if (!map.has(code)) {
      const row = byCode.get(code)
      if (!row) throw new Error(`Unknown parent code ${code}`)
      map.set(code, list.length)
      list.push(row.name)
    }
    return map.get(code)
  }
  const places = []
  let skippedNoCoordinates = 0
  const sameNameInRaion = new Map()
  for (const row of rows) {
    if (row.level !== '4') continue
    const key = `${row.raion_code}|${row.name}`
    sameNameInRaion.set(key, (sameNameInRaion.get(key) ?? 0) + 1)
  }
  for (const row of rows) {
    const isSettlement = row.level === '4' || (row.level === '1' && row.category === 'K')
    if (!isSettlement || !(row.category in KEPT)) continue
    const latitude = Number(row.lat), longitude = Number(row.lon)
    if (!row.lat || !row.lon || !Number.isFinite(latitude) || !Number.isFinite(longitude)) { skippedNoCoordinates++; continue }
    if (latitude < 44 || latitude > 53 || longitude < 22 || longitude > 41) throw new Error(`${row.code} is outside Ukraine`)
    const place = [row.name, KEPT[row.category], indexOf(row.region_code, oblasts, oblastIndex),
      indexOf(row.raion_code, raions, raionIndex), round(latitude), round(longitude)]
    if (sameNameInRaion.get(`${row.raion_code}|${row.name}`) > 1) place.push(indexOf(row.hromada_code, hromadas, hromadaIndex))
    places.push(place)
  }
  // Cities first, then selyshche, then villages; alphabetical inside each group.
  const order = { M: 0, X: 1, C: 2 }
  places.sort((a, b) => order[a[1]] - order[b[1]] || a[0].localeCompare(b[0], 'uk'))
  return { oblasts, raions, hromadas, places, skippedNoCoordinates }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { oblasts, raions, hromadas, places, skippedNoCoordinates } = buildPlaces(parseCsv(readFileSync(process.argv[2], 'utf8')))
  const output = {
    attribution: 'KATOTTG register (Ministry for Communities and Territories Development of Ukraine); ' +
      'centre points © OpenStreetMap contributors, ODbL 1.0, via ua-geo',
    source: `https://github.com/alexbabintsev/ua-geo/blob/${UA_GEO_COMMIT}/data/out/katottg.csv`,
    columns: ['name', 'category', 'oblast', 'raion', 'lat', 'lon', 'hromada'],
    oblasts, raions, hromadas, places
  }
  const json = JSON.stringify(output)
  writeFileSync('src/data/places.json', json)
  console.log(`Wrote ${places.length} places (${skippedNoCoordinates} skipped without coordinates), ${json.length} bytes`)
}
