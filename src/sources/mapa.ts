import type { SourceSnapshot, TargetObservation } from '../types'
import { isObservationStale } from '../lib/freshness'
import { RetryableError, withRetry } from '../lib/retry'
import { anySignal, timeoutSignal } from '../lib/signals'
import { unavailableSnapshot, type SourceAdapter } from './adapter'

/**
 * mapa.ua public API (https://mapa.ua/docs/): approximate positions of air objects
 * derived from open-source monitoring messages. No key; CORS allows any origin.
 * Only /current is used: /nearby would send the user's selected point to a third party.
 */
export const MAPA_CURRENT_URL = 'https://mapa.ua/api/v1/current'
export const MAPA_DOCS_URL = 'https://mapa.ua/docs/'
export const MAPA_SOURCE_NAME = 'mapa.ua (approximate, open-source analysis)'
/** The feed itself is stale when its `ts` is older than this; objects use `last_seen` (15 min rule). */
export const MAPA_FEED_STALE_MS = 5 * 60 * 1000
const REQUEST_TIMEOUT_MS = 10_000

type Category = NonNullable<TargetObservation['category']>

const KIND_LABELS: Record<string, string> = {
  drone_piston: 'Attack drone (piston)',
  drone_jet: 'Attack drone (jet)',
  drone_fpv: 'FPV drone',
  drone: 'Drone',
  bomb: 'Aerial bomb',
  missile: 'Missile',
  missile_cruise: 'Cruise missile',
  missile_ballistic: 'Ballistic missile'
}

/** Category comes only from the source's kind code; unknown codes are never guessed. */
export function categoryOf(kind: string | null): Category {
  if (!kind) return 'unknown'
  if (kind.startsWith('drone')) return 'drone'
  if (kind.startsWith('missile')) return 'missile'
  if (kind.startsWith('bomb')) return 'bomb'
  return 'unknown'
}

export function kindLabel(kind: string | null): string | null {
  if (!kind) return null
  return KIND_LABELS[kind] ?? `Unclassified (source code "${kind}")`
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const text = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : null

function unixToIso(value: unknown): string | null {
  return finite(value) && value > 0 ? new Date(value * 1000).toISOString() : null
}

export interface MapaParseResult {
  targets: TargetObservation[]
  excludedCount: number
}

/** Normalizes `/current` objects. Only `active` objects are kept; interceptions/impacts are excluded. */
export function normalizeMapaObjects(objects: unknown[], receivedAt: string, now = Date.now()): MapaParseResult {
  const targets: TargetObservation[] = []
  const seen = new Set<string>()
  let excludedCount = 0

  for (const item of objects) {
    if (!item || typeof item !== 'object') continue
    const object = item as Record<string, unknown>
    if (!finite(object.id) && !text(object.id)) continue
    const id = `mapa:${String(object.id)}`
    if (seen.has(id)) continue
    seen.add(id)
    if (object.status !== 'active') {
      excludedCount++
      continue
    }

    const validPosition = finite(object.lat) && finite(object.lon) &&
      Math.abs(object.lat) <= 90 && Math.abs(object.lon) <= 180
    const kind = text(object.kind) ?? text(object.subkind)
    const observedAt = unixToIso(object.last_seen)
    const heading = finite(object.heading) && object.heading >= 0 && object.heading <= 360 ? object.heading % 360 : null

    targets.push({
      id,
      type: kindLabel(kind),
      latitude: validPosition ? object.lat as number : null,
      longitude: validPosition ? object.lon as number : null,
      observedAt,
      receivedAt,
      source: MAPA_SOURCE_NAME,
      sourceUrl: MAPA_DOCS_URL,
      confidence: null,
      isStale: isObservationStale(observedAt, now),
      displayName: text(object.title) ?? kindLabel(kind) ?? 'Unclassified air object',
      referenceName: null,
      locationKind: validPosition ? 'target' : 'unknown',
      headingDegrees: validPosition ? heading : null,
      speedKmh: finite(object.speed_kmh) && object.speed_kmh >= 0 ? object.speed_kmh : null,
      destination: text(object.to_city),
      amount: finite(object.amount) && object.amount > 0 ? object.amount : null,
      category: categoryOf(kind)
    })
  }
  return { targets, excludedCount }
}

/** Validates a `/current` response into the shared snapshot schema. */
export function parseMapaCurrent(json: unknown, now = Date.now()): SourceSnapshot {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return unavailableSnapshot('Unexpected mapa.ua response format')
  const body = json as Record<string, unknown>
  const receivedAt = unixToIso(body.ts)
  if (!receivedAt) return unavailableSnapshot('mapa.ua response has no valid timestamp')
  const objects = body.objects ?? []
  if (!Array.isArray(objects)) return unavailableSnapshot('mapa.ua response has no object list')

  const { targets, excludedCount } = normalizeMapaObjects(objects, receivedAt, now)
  let sourceObservedAt: string | null = null
  for (const target of targets) {
    if (target.observedAt && (!sourceObservedAt || target.observedAt > sourceObservedAt)) sourceObservedAt = target.observedAt
  }
  return {
    targets,
    sourceStatus: isObservationStale(receivedAt, now, MAPA_FEED_STALE_MS) ? 'stale' : 'live',
    sourceError: null,
    sourceObservedAt,
    receivedAt,
    lastAttemptAt: new Date(now).toISOString(),
    excludedCount
  }
}

async function fetchCurrent(signal: AbortSignal): Promise<unknown> {
  // No custom headers: keeps this a CORS "simple request" (no preflight). The server caches for 5 s.
  const response = await fetch(MAPA_CURRENT_URL, { signal, cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (response.status === 429 || response.status >= 500) throw new RetryableError(`mapa.ua returned HTTP ${response.status}`)
  if (!response.ok) throw new Error(`mapa.ua returned HTTP ${response.status}`)
  return response.json()
}

export const mapaAdapter: SourceAdapter = {
  id: 'mapa',
  name: MAPA_SOURCE_NAME,
  url: MAPA_DOCS_URL,
  minRefreshSeconds: 10,
  async fetchSnapshot(signal) {
    const timeout = timeoutSignal(REQUEST_TIMEOUT_MS)
    const combined = anySignal([signal, timeout])
    try {
      const json = await withRetry(() => fetchCurrent(combined), { retries: 1, baseDelayMs: 1_500, signal: combined })
      return parseMapaCurrent(json)
    } catch (error) {
      if (signal.aborted) throw error
      const message = timeout.aborted
        ? 'The mapa.ua request timed out.'
        : error instanceof TypeError
          ? 'Network request to mapa.ua failed (offline, blocked, or rate-limited by Cloudflare).'
          : error instanceof SyntaxError
            ? 'mapa.ua returned invalid JSON (possibly a Cloudflare challenge page).'
            : error instanceof Error ? error.message : 'mapa.ua request failed'
      return unavailableSnapshot(message)
    }
  }
}
