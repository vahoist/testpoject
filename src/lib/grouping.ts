import type { TargetObservation } from '../types'

export interface LocationGroup {
  key: string
  latitude: number
  longitude: number
  targets: TargetObservation[]
}

/** Groups targets sharing one reference point (e.g. Kyiv city and Kyiv oblast) into a single marker. */
export function groupByLocation(targets: TargetObservation[]): LocationGroup[] {
  const groups = new Map<string, LocationGroup>()
  for (const target of targets) {
    if (target.latitude === null || target.longitude === null) continue
    const key = `${target.latitude.toFixed(4)},${target.longitude.toFixed(4)}`
    const group = groups.get(key) ?? { key, latitude: target.latitude, longitude: target.longitude, targets: [] }
    group.targets.push(target)
    groups.set(key, group)
  }
  return [...groups.values()]
}
