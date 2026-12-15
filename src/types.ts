export interface TargetObservation {
  id: string
  type: string | null
  latitude: number | null
  longitude: number | null
  observedAt: string | null
  receivedAt: string
  source: string
  sourceUrl: string
  confidence: number | null
  isStale: boolean
  displayName: string
  locationKind: 'target' | 'alert-region-reference' | 'unknown'
}

export interface SourceSnapshot {
  targets: TargetObservation[]
  sourceStatus: 'live' | 'stale' | 'unavailable'
  sourceError: string | null
  sourceObservedAt: string | null
  receivedAt: string | null
}
