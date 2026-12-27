// One-off: builds src/data/russia.geo.json, a simplified outline of Russia used only to keep air objects
// positioned over Russia out of distance calculations (#35).
// Source: Natural Earth 1:10m Admin 0 countries, Ukrainian point of view (ne_10m_admin_0_countries_ukr.geojson,
// https://github.com/nvkelso/natural-earth-vector, public domain). In that view Crimea and all occupied areas belong to
// Ukraine, so they are never "over Russia".
// Polygons are clipped at 60°E (European Russia, the Caspian coast, Kaliningrad, the Kola Peninsula, the Urals), which
// covers every launch zone the app can show; tiny islands are dropped.
// Usage: node scripts/build-russia-outline.mjs <ne_10m_admin_0_countries_ukr.geojson>
// The output is committed; re-run only to refresh the geometry.
import { readFileSync, writeFileSync } from 'node:fs'

const TOLERANCE_DEG = 0.03 // ≈ 3 km
const MAX_LONGITUDE = 60
const MIN_AREA_DEG2 = 0.05
const round = value => Math.round(value * 1e3) / 1e3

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

const area = ring => Math.abs(ring.reduce((sum, [x1, y1], i) => {
  const [x2, y2] = ring[(i + 1) % ring.length]
  return sum + x1 * y2 - x2 * y1
}, 0)) / 2

/** Sutherland–Hodgman against the half-plane lon <= MAX_LONGITUDE; cut edges run along the meridian. */
function clipRing(ring) {
  const out = []
  for (let i = 0; i < ring.length; i++) {
    const current = ring[i], previous = ring[(i + ring.length - 1) % ring.length]
    const inside = point => point[0] <= MAX_LONGITUDE
    const cross = () => {
      const t = (MAX_LONGITUDE - previous[0]) / (current[0] - previous[0])
      return [MAX_LONGITUDE, previous[1] + t * (current[1] - previous[1])]
    }
    if (inside(current)) {
      if (!inside(previous)) out.push(cross())
      out.push(current)
    } else if (inside(previous)) out.push(cross())
  }
  if (out.length && (out[0][0] !== out.at(-1)[0] || out[0][1] !== out.at(-1)[1])) out.push(out[0])
  return out
}

const input = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const russia = input.features.find(feature => feature.properties.ADM0_A3 === 'RUS')
if (!russia) throw new Error('RUS feature not found')
const polygons = russia.geometry.type === 'Polygon' ? [russia.geometry.coordinates] : russia.geometry.coordinates
const kept = polygons
  .map(rings => rings.map(clipRing).filter(ring => ring.length >= 4))
  .filter(rings => rings.length > 0 && area(rings[0]) >= MIN_AREA_DEG2)
  .map(rings => rings
    .map(ring => douglasPeucker(ring, TOLERANCE_DEG).map(([x, y]) => [round(x), round(y)]))
    .filter(ring => ring.length >= 4))
  .filter(rings => rings.length > 0)

const output = {
  type: 'FeatureCollection',
  attribution: 'Natural Earth 1:10m Admin 0 countries (Ukrainian point of view), public domain; simplified, west of 60°E',
  features: [{ type: 'Feature', properties: { name: 'Russia' }, geometry: { type: 'MultiPolygon', coordinates: kept } }]
}
writeFileSync('src/data/russia.geo.json', JSON.stringify(output))
console.log(`Wrote ${kept.length} polygons, ${kept.flat().reduce((n, ring) => n + ring.length, 0)} points, ${JSON.stringify(output).length} bytes`)
