export interface Point { latitude: number; longitude: number }

const EARTH_RADIUS_KM = 6371.0088
const toRadians = (degrees: number) => degrees * Math.PI / 180
const toDegrees = (radians: number) => radians * 180 / Math.PI

/** Point reached by travelling `distanceKm` from `origin` on initial `bearingDegrees` (great circle). */
export function destinationPoint(origin: Point, bearingDegrees: number, distanceKm: number): Point {
  const angular = distanceKm / EARTH_RADIUS_KM
  const bearing = toRadians(bearingDegrees)
  const lat1 = toRadians(origin.latitude)
  const lon1 = toRadians(origin.longitude)
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing))
  const lon2 = lon1 + Math.atan2(
    Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
    Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2)
  )
  return { latitude: toDegrees(lat2), longitude: ((toDegrees(lon2) + 540) % 360) - 180 }
}

/** Initial great-circle bearing from `origin` to `destination`, degrees from north (0–360). */
export function initialBearing(origin: Point, destination: Point): number {
  const lat1 = toRadians(origin.latitude)
  const lat2 = toRadians(destination.latitude)
  const dLon = toRadians(destination.longitude - origin.longitude)
  const y = Math.sin(dLon) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon)
  return (toDegrees(Math.atan2(y, x)) + 360) % 360
}

/** Polygon vertices approximating a geodesic circle (all vertices exactly `radiusKm` away). */
export function geodesicCircle(center: Point, radiusKm: number, segments = 96): [number, number][] {
  const points: [number, number][] = []
  for (let i = 0; i < segments; i++) {
    const vertex = destinationPoint(center, (360 / segments) * i, radiusKm)
    points.push([vertex.latitude, vertex.longitude])
  }
  return points
}
