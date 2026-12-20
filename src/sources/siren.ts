import type { SourceSnapshot, TargetObservation } from '../types'
import { isObservationStale } from '../lib/freshness'
import { RetryableError, withRetry } from '../lib/retry'
import { anySignal, timeoutSignal } from '../lib/signals'
import { unavailableSnapshot, type SourceAdapter } from './adapter'
import { IGNORED_REGION_IDS, STATE_REFERENCES } from './regions'

const SNAPSHOT_URL = `${import.meta.env.BASE_URL}alert-snapshot.json`
export const UPSTREAM_URL = 'https://siren.pp.ua/api/v3/alerts'
export const SOURCE_NAME = 'Siren public Ukraine alarm wrapper'
const REQUEST_TIMEOUT_MS = 12_000

const ALERT_TYPE_LABELS: Record<string, string> = {
  AIR: 'Air raid alert',
  ARTILLERY: 'Artillery shelling threat',
  URBAN_FIGHTS: 'Urban combat threat',
  CHEMICAL: 'Chemical threat',
  NUCLEAR: 'Nuclear threat'
}

export interface NormalizeOptions {
  receivedAt: string
  /** Maps any region ID (district/community) to its State-level (oblast) region ID. */
  stateByRegionId?: Record<string, string>
  now?: number
}

function validTimestamp(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const time = Date.parse(value)
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/**
 * Siren lists these city communities as "State" regions, but they lie inside an oblast; an alert there
 * colours the oblast as "part of the oblast", never the whole oblast.
 */
const CITY_PARENT_STATE: Record<string, string> = { '564': '12', '926': '17', '1293': '22' }

/** Which oblast shape an alert belongs to, and whether it covers the whole oblast or only part of it. */
export function regionArea(regionId: string, stateByRegionId?: Record<string, string>):
  Pick<TargetObservation, 'regionStateId' | 'regionLevel'> {
  const parent = CITY_PARENT_STATE[regionId]
  if (parent) return { regionStateId: parent, regionLevel: 'part' }
  if (STATE_REFERENCES[regionId]) return { regionStateId: regionId, regionLevel: 'whole' }
  return { regionStateId: stateByRegionId?.[regionId] ?? null, regionLevel: 'part' }
}

/** Normalizes Siren `/api/v3/alerts` records (one per region with active alerts). */
export function normalizeSirenRecords(records: unknown[], options: NormalizeOptions): TargetObservation[] {
  const now = options.now ?? Date.now()
  const isStale = isObservationStale(options.receivedAt, now)
  const targets: TargetObservation[] = []
  const seen = new Set<string>()

  for (const item of records) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const regionId = text(record.regionId) ?? (typeof record.regionId === 'number' ? String(record.regionId) : null)
    if (!regionId || IGNORED_REGION_IDS.has(regionId) || seen.has(regionId)) continue

    const alerts = Array.isArray(record.activeAlerts)
      ? record.activeAlerts.filter((alert): alert is Record<string, unknown> => !!alert && typeof alert === 'object')
      : []
    if (alerts.length === 0) continue
    seen.add(regionId)

    const typeLabels = [...new Set(alerts.map(alert => {
      const code = text(alert.type)
      return code ? ALERT_TYPE_LABELS[code] ?? null : null
    }))]
    const knownLabels = typeLabels.filter((label): label is string => label !== null)
    const type = knownLabels.length ? knownLabels.join(', ') : null

    let observedAt: string | null = null
    for (const value of [record.lastUpdate, ...alerts.map(alert => alert.lastUpdate)]) {
      const timestamp = validTimestamp(value)
      if (timestamp && (!observedAt || timestamp > observedAt)) observedAt = timestamp
    }

    const stateId = STATE_REFERENCES[regionId] ? regionId : options.stateByRegionId?.[regionId]
    const reference = stateId ? STATE_REFERENCES[stateId] : undefined
    const displayName = text(record.regionEngName)
      ?? (STATE_REFERENCES[regionId]?.name)
      ?? text(record.regionName)
      ?? `Region ${regionId}`

    targets.push({
      id: `siren:${regionId}`,
      type,
      latitude: reference?.latitude ?? null,
      longitude: reference?.longitude ?? null,
      observedAt,
      receivedAt: options.receivedAt,
      source: SOURCE_NAME,
      sourceUrl: UPSTREAM_URL,
      confidence: null,
      isStale,
      displayName,
      referenceName: reference ? `${reference.center} (${reference.name} centre)` : null,
      locationKind: reference ? 'alert-region-reference' : 'unknown',
      ...regionArea(regionId, options.stateByRegionId),
      alertCodes: [...new Set(alerts.map(alert => text(alert.type)).filter((code): code is string => code !== null))]
    })
  }
  return targets
}

/** Validates the same-origin snapshot written by scripts/fetch-alert-snapshot.mjs. */
export function parseSnapshot(json: unknown, now = Date.now()): SourceSnapshot {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return unavailableSnapshot('Unexpected alert snapshot format')
  }
  const snapshot = json as Record<string, unknown>
  const error = text(snapshot.error)
  const fetchedAt = validTimestamp(snapshot.fetchedAt)
  const lastAttemptAt = validTimestamp(snapshot.lastAttemptAt) ?? fetchedAt
  const stateByRegionId = snapshot.stateByRegionId && typeof snapshot.stateByRegionId === 'object'
    ? snapshot.stateByRegionId as Record<string, string>
    : undefined

  if (!fetchedAt || !Array.isArray(snapshot.records)) {
    return {
      ...unavailableSnapshot(error ? `Upstream source unavailable: ${error}` : 'Snapshot has no valid source data'),
      lastAttemptAt
    }
  }

  const targets = normalizeSirenRecords(snapshot.records, { receivedAt: fetchedAt, stateByRegionId, now })
  let sourceObservedAt: string | null = null
  for (const target of targets) {
    if (target.observedAt && (!sourceObservedAt || target.observedAt > sourceObservedAt)) {
      sourceObservedAt = target.observedAt
    }
  }

  return {
    targets,
    sourceStatus: isObservationStale(fetchedAt, now) ? 'stale' : 'live',
    sourceError: error ? `Latest upstream fetch failed: ${error}` : null,
    sourceObservedAt,
    receivedAt: fetchedAt,
    lastAttemptAt
  }
}

async function fetchSnapshotJson(signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`${SNAPSHOT_URL}?_=${Date.now()}`, {
    signal,
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  })
  if (response.status >= 500) throw new RetryableError(`Alert snapshot returned HTTP ${response.status}`)
  if (!response.ok) throw new Error(`Alert snapshot returned HTTP ${response.status}`)
  return response.json()
}

export const sirenAdapter: SourceAdapter = {
  id: 'siren',
  name: SOURCE_NAME,
  url: UPSTREAM_URL,
  minRefreshSeconds: 60,
  async fetchSnapshot(signal) {
    const timeout = timeoutSignal(REQUEST_TIMEOUT_MS)
    const combined = anySignal([signal, timeout])
    try {
      const json = await withRetry(() => fetchSnapshotJson(combined), { retries: 2, baseDelayMs: 1_000, signal: combined })
      return parseSnapshot(json)
    } catch (error) {
      if (signal.aborted) throw error
      const message = timeout.aborted
        ? 'The alert snapshot request timed out.'
        : error instanceof TypeError
          ? 'Network request for the alert snapshot failed. You may be offline.'
          : error instanceof SyntaxError
            ? 'The alert snapshot is not valid JSON.'
            : error instanceof Error ? error.message : 'Source request failed'
      return unavailableSnapshot(message)
    }
  }
}
