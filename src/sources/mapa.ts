import type { AirObjectStatus, AirShape, SourceSnapshot, TargetObservation, TrailPoint } from '../types'
import { AIR_OBJECT_WINDOW_MS, isObservationStale } from '../lib/freshness'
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

/** More specific `subkind` codes listed in https://mapa.ua/docs/. Unknown subkinds fall back to the kind label. */
const SUBKIND_LABELS: Record<string, string> = {
  banderol: 'Banderol (S8000)',
  decoy: 'Decoy drone',
  kalibr: 'Kalibr cruise missile',
  x101: 'Kh-101 cruise missile',
  x59: 'Kh-59/69 missile',
  ballistic: 'Ballistic missile'
}

/** `from_zone` codes listed in https://mapa.ua/docs/ (checked 2026-12-27). */
const LAUNCH_ZONES = new Map(Object.entries({
  chauda: 'Cape Chauda, Crimea',
  crimea: 'Crimea',
  sevastopol: 'Sevastopol, Crimea',
  gvardiiske: 'Hvardiiske, Crimea',
  black_sea_w: 'Black Sea (west)',
  black_sea_e: 'Black Sea (east)',
  novorossiysk: 'Novorossiysk, Russia',
  primorsk: 'Primorsko-Akhtarsk, Russia',
  eysk: 'Yeysk, Russia',
  rostov: 'Rostov-on-Don, Russia',
  millerovo: 'Millerovo, Russia',
  morozovsk: 'Morozovsk, Russia',
  kursk: 'Kursk, Russia',
  belgorod: 'Belgorod, Russia',
  bryansk: 'Bryansk, Russia',
  orel: 'Orel, Russia',
  shaykivka: 'Shaykivka, Russia',
  baltimor: 'Baltimor (Voronezh), Russia',
  buturlinovka: 'Buturlinovka, Russia',
  engels: 'Engels, Russia',
  caspian: 'Caspian Sea',
  mozyr: 'From Belarus (Mozyr area)',
  tot_donbas: 'Occupied Donbas',
  tot_zap: 'Occupied Zaporizhzhia region',
  unknown: 'Unknown'
}))

const STATUSES: ReadonlySet<string> = new Set<AirObjectStatus>(['active', 'eliminated', 'lost', 'hit_target'])
const MAX_TRAIL_POINTS = 300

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

const SHAPE_BY_SUBKIND: Record<string, AirShape> = { decoy: 'decoy', x101: 'cruise', kalibr: 'cruise', x59: 'cruise', ballistic: 'ballistic' }
const SHAPE_BY_KIND: Record<string, AirShape> = {
  drone_piston: 'shahed', drone: 'shahed', drone_jet: 'jet', drone_fpv: 'fpv',
  missile_cruise: 'cruise', missile: 'cruise', missile_ballistic: 'ballistic', bomb: 'kab'
}

/** Icon shape from source codes only; unknown codes get the "unknown" shape, never a guess. */
export function shapeOf(kind: string | null, subkind: string | null): AirShape {
  return (subkind && SHAPE_BY_SUBKIND[subkind]) || (kind && SHAPE_BY_KIND[kind]) || (subkind && SHAPE_BY_KIND[subkind]) || 'unknown'
}

/** The specific subkind label wins (e.g. Banderol reported with kind drone_jet); otherwise the kind label. */
export function objectLabel(kind: string | null, subkind: string | null): string | null {
  if (subkind && SUBKIND_LABELS[subkind]) return SUBKIND_LABELS[subkind]
  if (kind) return kindLabel(kind)
  if (subkind) return KIND_LABELS[subkind] ?? `Unclassified (source code "${subkind}")`
  return null
}

/** Null when the source names no zone; a code missing from the docs is shown as it is, never guessed. */
export function launchZoneLabel(code: string | null): string | null {
  if (!code) return null
  return LAUNCH_ZONES.get(code) ?? `Other (source code "${code}")`
}

/** Either code is enough: treating a ballistic missile as anything slower would be the dangerous mistake. */
export function isBallistic(kind: string | null, subkind: string | null): boolean {
  return [kind, subkind].some(code => code === 'missile_ballistic' || code === 'ballistic')
}

/** Parses source `trail` points `[lon, lat, unix_ts]`, keeps valid points inside the window, oldest first. */
export function parseTrail(value: unknown, now = Date.now()): TrailPoint[] {
  if (!Array.isArray(value)) return []
  const cutoffSeconds = (now - AIR_OBJECT_WINDOW_MS) / 1000
  const points: { latitude: number; longitude: number; seconds: number }[] = []
  for (const point of value) {
    if (!Array.isArray(point) || point.length < 3) continue
    const [lon, lat, seconds] = point as unknown[]
    if (!finite(lon) || !finite(lat) || !finite(seconds) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue
    if (seconds < cutoffSeconds) continue
    points.push({ latitude: lat, longitude: lon, seconds })
  }
  points.sort((a, b) => a.seconds - b.seconds)
  return points.slice(-MAX_TRAIL_POINTS).map(({ latitude, longitude, seconds }) => ({
    latitude, longitude, at: new Date(seconds * 1000).toISOString()
  }))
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

/**
 * Normalizes `/current` objects reported within the last hour (by `last_seen`), in every known status:
 * active, eliminated (shot down), lost and hit_target. Older reports, reports without a valid time and
 * unknown statuses are excluded and counted.
 */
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
    const observedAt = unixToIso(object.last_seen)
    if (typeof object.status !== 'string' || !STATUSES.has(object.status) ||
      !observedAt || isObservationStale(observedAt, now, AIR_OBJECT_WINDOW_MS)) {
      excludedCount++
      continue
    }
    const status = object.status as AirObjectStatus

    const validPosition = finite(object.lat) && finite(object.lon) &&
      Math.abs(object.lat) <= 90 && Math.abs(object.lon) <= 180
    const kind = text(object.kind)
    const subkind = text(object.subkind)
    const label = objectLabel(kind, subkind)
    const heading = finite(object.heading) && object.heading >= 0 && object.heading <= 360 ? object.heading % 360 : null

    targets.push({
      id,
      type: label,
      latitude: validPosition ? object.lat as number : null,
      longitude: validPosition ? object.lon as number : null,
      observedAt,
      receivedAt,
      source: MAPA_SOURCE_NAME,
      sourceUrl: MAPA_DOCS_URL,
      confidence: null,
      isStale: isObservationStale(observedAt, now),
      displayName: text(object.title) ?? label ?? 'Unclassified air object',
      referenceName: null,
      locationKind: validPosition ? 'target' : 'unknown',
      headingDegrees: validPosition ? heading : null,
      speedKmh: finite(object.speed_kmh) && object.speed_kmh >= 0 ? object.speed_kmh : null,
      destination: text(object.to_city),
      launchZone: launchZoneLabel(text(object.from_zone)),
      ballistic: isBallistic(kind, subkind),
      amount: finite(object.amount) && object.amount > 0 ? object.amount : null,
      category: categoryOf(kind ?? subkind),
      shape: shapeOf(kind, subkind),
      status,
      trail: parseTrail(object.trail, now)
    })
  }
  return { targets, excludedCount }
}

export type StatusCounts = Record<AirObjectStatus, number>

/** Sums the source-reported `amount` (1 when missing) per status. */
export function statusCounts(targets: TargetObservation[]): StatusCounts {
  const counts: StatusCounts = { active: 0, eliminated: 0, lost: 0, hit_target: 0 }
  for (const target of targets) {
    if (target.status) counts[target.status] += target.amount ?? 1
  }
  return counts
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
