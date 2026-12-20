import { destinationPoint, type Point } from './geodesic'

/**
 * Geodesic line from `origin` along a source-provided heading for `lengthKm`.
 * Intermediate vertices keep the line on the great circle when drawn on a Mercator map.
 * Returns null when no valid heading exists: a trajectory is never inferred from a single point.
 */
export function trajectoryLine(origin: Point, headingDegrees: number | null | undefined, lengthKm: number, segments = 16): [number, number][] | null {
  if (headingDegrees === null || headingDegrees === undefined || !Number.isFinite(headingDegrees) || !(lengthKm > 0)) return null
  const line: [number, number][] = [[origin.latitude, origin.longitude]]
  for (let i = 1; i <= segments; i++) {
    const point = destinationPoint(origin, headingDegrees, (lengthKm * i) / segments)
    line.push([point.latitude, point.longitude])
  }
  return line
}
