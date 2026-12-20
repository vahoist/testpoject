export type LocationKind = 'target' | 'alert-region-reference' | 'unknown'

export interface TargetObservation {
  id: string
  /** Human-readable, source-provided type (e.g. "Air raid alert"). Null when unknown. */
  type: string | null
  latitude: number | null
  longitude: number | null
  /** Source timestamp of the last status change, if provided. Not a freshness indicator. */
  observedAt: string | null
  /** When the snapshot containing this observation was fetched from the source. */
  receivedAt: string
  source: string
  sourceUrl: string
  confidence: number | null
  isStale: boolean
  displayName: string
  /** Name of the reference location used for the marker, when locationKind is a reference. */
  referenceName: string | null
  locationKind: LocationKind
}

export type SourceStatus = 'live' | 'stale' | 'unavailable'

export interface SourceSnapshot {
  targets: TargetObservation[]
  sourceStatus: SourceStatus
  /** Error from the latest attempt; may be set while older valid data is still shown. */
  sourceError: string | null
  sourceObservedAt: string | null
  receivedAt: string | null
  /** When the source was last attempted (successfully or not), if known. */
  lastAttemptAt: string | null
}
