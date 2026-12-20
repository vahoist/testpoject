// One-off: builds src/data/oblasts.geo.json from geoBoundaries UKR ADM1 (simplified).
// Source: https://www.geoboundaries.org/api/current/gbOpen/UKR/ADM1/ — derived from OpenStreetMap, ODbL 1.0.
// Usage: node scripts/build-oblast-geojson.mjs <geoBoundaries-UKR-ADM1_simplified.geojson>
// The output is committed; re-run only to refresh the geometry.
import { readFileSync, writeFileSync } from 'node:fs'

/** geoBoundaries shapeName → UkraineAlarm/Siren State region ID (null: no matching Siren region). */
const STATE_ID_BY_NAME = {
  'Cherkasy Oblast': '24', 'Chernihiv Oblast': '25', 'Chernivtsi Oblast': '26', 'Autonomous Republic of Crimea': '9999',
  'Dnipropetrovsk Oblast': '9', 'Donetsk Oblast': '28', 'Ivano-Frankivsk Oblast': '13', 'Kharkiv Oblast': '22',
  'Kherson Oblast': '23', 'Khmelnytskyi Oblast': '3', 'Kirovohrad Oblast': '15', 'Kyiv': '31', 'Kyiv Oblast': '14',
  'Luhansk Oblast': '16', 'Lviv Oblast': '27', 'Mykolaiv Oblast': '17', 'Odessa Oblast': '18', 'Poltava Oblast': '19',
  'Rivne Oblast': '5', 'Sumy Oblast': '20', 'Ternopil Oblast': '21', 'Vinnytsia Oblast': '4', 'Volyn Oblast': '8',
  'Zakarpattia Oblast': '11', 'Zaporizhia Oblast': '12', 'Zhytomyr Oblast': '10',
  // Siren has no separate Sevastopol region, so this shape is never coloured.
  'Sevastopol': null
}
const TOLERANCE_DEG = 0.01 // ≈ 1 km: enough for oblast fills at zoom 5–9
const round = value => Math.round(value * 1e4) / 1e4

function perpendicularDistance([x, y], [x1, y1], [x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1
  const length = Math.hypot(dx, dy)
  return length === 0 ? Math.hypot(x - x1, y - y1) : Math.abs(dy * x - dx * y + x2 * y1 - y2 * x1) / length
}

function douglasPeucker(points, tolerance) {
  if (points.length < 3) return points
  let maxDistance = 0, index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const distance = perpendicularDistance(points[i], points[0], points[points.length - 1])
    if (distance > maxDistance) { maxDistance = distance; index = i }
  }
  if (maxDistance <= tolerance) return [points[0], points[points.length - 1]]
  return [...douglasPeucker(points.slice(0, index + 1), tolerance).slice(0, -1), ...douglasPeucker(points.slice(index), tolerance)]
}

function simplifyRing(ring) {
  const simplified = douglasPeucker(ring, TOLERANCE_DEG).map(([x, y]) => [round(x), round(y)])
  return simplified.length >= 4 ? simplified : null
}

function simplifyPolygon(rings) {
  const out = rings.map(simplifyRing).filter(Boolean)
  return out.length ? out : null
}

const input = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const seen = new Set()
const features = input.features.map(feature => {
  const name = feature.properties.shapeName
  if (!(name in STATE_ID_BY_NAME)) throw new Error(`Unmapped shape: ${name}`)
  seen.add(name)
  const { type, coordinates } = feature.geometry
  const geometry = type === 'Polygon'
    ? { type, coordinates: simplifyPolygon(coordinates) }
    : { type, coordinates: coordinates.map(simplifyPolygon).filter(Boolean) }
  return { type: 'Feature', properties: { stateId: STATE_ID_BY_NAME[name], name }, geometry }
})
const missing = Object.keys(STATE_ID_BY_NAME).filter(name => !seen.has(name))
if (missing.length) throw new Error(`Missing shapes: ${missing.join(', ')}`)

const output = {
  type: 'FeatureCollection',
  attribution: 'geoBoundaries UKR ADM1 (gbOpen), derived from © OpenStreetMap contributors, ODbL 1.0',
  features
}
writeFileSync('src/data/oblasts.geo.json', JSON.stringify(output))
console.log(`Wrote ${features.length} shapes, ${JSON.stringify(output).length} bytes`)
