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
  /** Source-provided direction of travel in degrees (0 = north). Never derived from a single point. */
  headingDegrees?: number | null
  speedKmh?: number | null
  /** Source-provided destination name, if any. */
  destination?: string | null
  /** Launch zone named by the source (air objects); null when the source gives none. */
  launchZone?: string | null
  /** The source calls it a ballistic missile (by kind or subkind): no trajectory and no time estimate. */
  ballistic?: boolean
  /** Number of objects in this group, as reported by the source. */
  amount?: number | null
  /** Icon category derived only from the source-provided kind code. */
  category?: 'drone' | 'missile' | 'bomb' | 'unknown'
  /** Source-provided object status (air objects only). */
  status?: AirObjectStatus
  /** Source-provided track points, oldest first. Never interpolated. */
  trail?: TrailPoint[]
  /** Icon shape derived only from source kind/subkind codes (air objects). */
  shape?: AirShape
  /** Oblast (Siren State ID) whose shape this regional alert colours; null when unknown. */
  regionStateId?: string | null
  /** Whether the alert covers the whole oblast or only a district/community/city inside it. */
  regionLevel?: 'whole' | 'part'
  /** Source alert type codes (AIR, ARTILLERY, …) for regional alerts. */
  alertCodes?: string[]
}

export type AirShape = 'shahed' | 'jet' | 'fpv' | 'decoy' | 'cruise' | 'ballistic' | 'kab' | 'unknown'

export type AirObjectStatus = 'active' | 'eliminated' | 'lost' | 'hit_target'

export interface TrailPoint {
  latitude: number
  longitude: number
  /** Source timestamp of this point (ISO). */
  at: string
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
  /** Objects the source reported but this app deliberately does not show (e.g. last report too old). */
  excludedCount?: number
}
