import { useMemo, useState } from 'react'
import type { TargetObservation } from '../types'
import { haversineKm } from '../lib/distance'
import { isOverRussia } from '../lib/territory'
import { getTrend, type Trend } from '../lib/trends'
import type { Point } from '../lib/geodesic'

export type SortMode = 'distance-asc' | 'distance-desc' | 'type'

export interface DistanceRow {
  target: TargetObservation
  distance: number | null
  trend: Trend
  /** The source position is over Russia: shown on the map, but never given a distance (owner decision, #35). */
  overRussia: boolean
}

interface History {
  key: string
  previous: Map<string, Point>
  current: Map<string, Point>
}

/** Whether a target has a source position over Russia (such objects are shown but never get a distance). */
export function isTargetOverRussia(target: TargetObservation): boolean {
  return target.latitude !== null && target.longitude !== null && isOverRussia(target.latitude, target.longitude)
}

export function sortRows(rows: DistanceRow[], sortMode: SortMode, hasPoint: boolean): DistanceRow[] {
  const mode = hasPoint ? sortMode : 'type'
  return [...rows].sort((a, b) => {
    if (mode === 'type') {
      return (a.target.type ?? '\uffff').localeCompare(b.target.type ?? '\uffff')
        || a.target.displayName.localeCompare(b.target.displayName)
    }
    if (a.distance === null && b.distance === null) return a.target.displayName.localeCompare(b.target.displayName)
    if (a.distance === null) return 1
    if (b.distance === null) return -1
    return mode === 'distance-asc' ? a.distance - b.distance : b.distance - a.distance
  })
}

/**
 * Computes distances from the selected point. The trend compares a target's position in this snapshot with its
 * position in the previous one, both measured from the point as it is now, so it shows the target's own movement
 * even while the point follows the user. Trends are only produced for
 * real target positions; region references never get a trend. Objects over Russia get no distance.
 */
export function useDistanceRows(
  targets: TargetObservation[],
  snapshotKey: string,
  point: Point | null,
  sortMode: SortMode
): DistanceRow[] {
  const overRussia = useMemo(() => new Set(targets.filter(isTargetOverRussia).map(target => target.id)), [targets])
  const distances = useMemo(() => {
    const map = new Map<string, number>()
    if (!point) return map
    for (const target of targets) {
      if (target.latitude === null || target.longitude === null || overRussia.has(target.id)) continue
      map.set(target.id, haversineKm(point.latitude, point.longitude, target.latitude, target.longitude))
    }
    return map
  }, [targets, point, overRussia])

  const [history, setHistory] = useState<History>({ key: '', previous: new Map(), current: new Map() })
  if (history.key !== snapshotKey) {
    // Derive from the previous render (React's documented pattern) instead of mutating a ref during render.
    setHistory({
      key: snapshotKey,
      previous: history.current,
      current: new Map(targets.flatMap(target => target.latitude === null || target.longitude === null
        ? [] : [[target.id, { latitude: target.latitude, longitude: target.longitude }]]))
    })
  }

  return useMemo(() => sortRows(targets.map(target => {
    const distance = distances.get(target.id) ?? null
    const before = history.previous.get(target.id)
    const trend: Trend = point && before && distance !== null && target.locationKind === 'target'
      ? getTrend(distance, haversineKm(point.latitude, point.longitude, before.latitude, before.longitude))
      : 'none'
    return { target, distance, trend, overRussia: overRussia.has(target.id) }
  }), sortMode, point !== null), [targets, distances, history.previous, sortMode, point, overRussia])
}
