import russiaGeo from '../data/russia.geo.json'

type Ring = number[][]
interface IndexedPolygon {
  rings: Ring[]
  minLon: number
  maxLon: number
  minLat: number
  maxLat: number
}

/** Ray casting on [lon, lat] rings; points exactly on an edge may fall either way. */
function inRing(ring: Ring, lon: number, lat: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

const RUSSIA: IndexedPolygon[] = (russiaGeo as { features: { geometry: { coordinates: Ring[][] } }[] }).features
  .flatMap(feature => feature.geometry.coordinates)
  .map(rings => {
    const outer = rings[0]
    return {
      rings,
      minLon: Math.min(...outer.map(point => point[0])),
      maxLon: Math.max(...outer.map(point => point[0])),
      minLat: Math.min(...outer.map(point => point[1])),
      maxLat: Math.max(...outer.map(point => point[1]))
    }
  })

/**
 * Whether a source position lies over Russia (simplified Natural Earth outline, Ukrainian point of view, ≈3 km
 * tolerance, west of 60°E). Crimea and other occupied areas count as Ukraine; the seas and other countries are not
 * Russia. Used only to keep such objects out of distance calculations, never to move or hide them.
 */
export function isOverRussia(latitude: number, longitude: number): boolean {
  return RUSSIA.some(polygon =>
    longitude >= polygon.minLon && longitude <= polygon.maxLon && latitude >= polygon.minLat && latitude <= polygon.maxLat
    && inRing(polygon.rings[0], longitude, latitude)
    && !polygon.rings.slice(1).some(hole => inRing(hole, longitude, latitude)))
}
