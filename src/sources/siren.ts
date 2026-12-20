import type { SourceSnapshot, TargetObservation } from '../types'

const SOURCE_URL = `${import.meta.env.BASE_URL}alert-snapshot.json`
const UPSTREAM_URL = 'https://siren.pp.ua/api/v3/alerts'
const SOURCE_NAME = 'Siren public Ukraine alarm wrapper'
const FRESHNESS_MS = 15 * 60 * 1000

// Regional reference locations support alert-region display only. They are
// administrative centres, not the locations of targets.
const regionReferences: Record<string, [number, number]> = {
  'Vinnytsia oblast': [49.2331, 28.4682],
  'Volyn oblast': [50.7472, 25.3258],
  'Dnipropetrovsk oblast': [48.4647, 35.0462],
  'Donetsk oblast': [48.0159, 37.8028],
  'Zhytomyr oblast': [50.2547, 28.6587],
  'Zakarpattia oblast': [48.6208, 22.2879],
  'Zaporizhzhia oblast': [47.8397, 35.1390],
  'Ivano-Frankivsk oblast': [48.9226, 24.7111],
  'Kyiv oblast': [50.4501, 30.5234],
  'Kirovohrad oblast': [48.5079, 32.2623],
  'Luhansk oblast': [48.5740, 39.3078],
  'Lviv oblast': [49.8397, 24.0297],
  'Mykolaiv oblast': [46.9750, 31.9946],
  'Odesa oblast': [46.4825, 30.7233],
  'Poltava oblast': [49.5883, 34.5514],
  'Rivne oblast': [50.6199, 26.2517],
  'Sumy oblast': [50.9077, 34.7981],
  'Ternopil oblast': [49.5535, 25.5948],
  'Kharkiv oblast': [49.9935, 36.2304],
  'Kherson oblast': [46.6354, 32.6169],
  'Khmelnytskyi oblast': [49.4229, 26.9871],
  'Cherkasy oblast': [49.4444, 32.0598],
  'Chernivtsi oblast': [48.2911, 25.9357],
  'Chernihiv oblast': [51.4982, 31.2893],
  'Kyiv': [50.4501, 30.5234],
  'Crimea': [44.9521, 34.1024]
}

export function normalizeSirenRecords(records: unknown[], receivedAt: string): TargetObservation[] {
  const targets: TargetObservation[] = []
  for (const item of records) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const active = record.active ?? record.alert ?? record.isAlert
    if (active === false || active === 0) continue
    const name = pickString(record, ['regionName', 'region_name', 'name', 'name_en', 'title'])
      ?? 'Unclassified region'
    const englishName = pickString(record, ['name_en', 'regionNameEn', 'region_name_en']) ?? name
    const id = pickString(record, ['regionId', 'region_id', 'id']) ?? `region:${englishName}`
    const observedText = pickString(record, ['changed', 'startedAt', 'startDate', 'lastUpdate', 'createdAt'])
    const observed = observedText ? new Date(observedText) : null
    const observedAt = observed && !Number.isNaN(observed.getTime()) ? observed.toISOString() : null
    const latitude = regionReferences[englishName]?.[0] ?? null
    const longitude = regionReferences[englishName]?.[1] ?? null
    targets.push({
      id,
      type: 'Air alert region',
      latitude,
      longitude,
      observedAt,
      receivedAt,
      source: SOURCE_NAME,
      sourceUrl: UPSTREAM_URL,
      confidence: null,
      isStale: observedAt !== null && Date.now() - new Date(observedAt).getTime() > FRESHNESS_MS,
      displayName: name,
      locationKind: latitude !== null ? 'alert-region-reference' : 'unknown'
    })
  }
  return targets
}

function pickString(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

export async function fetchSirenSnapshot(signal: AbortSignal): Promise<SourceSnapshot> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 12_000)
  const combined = AbortSignal.any([signal, controller.signal])
  try {
    const response = await fetch(`${SOURCE_URL}?_=${Date.now()}`, {
      signal: combined,
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    })
    if (!response.ok) throw new Error(`Alert snapshot returned HTTP ${response.status}`)
    const json: unknown = await response.json()
    if (!json || typeof json !== 'object') throw new Error('Unexpected alert snapshot')
    const snapshot = json as { fetchedAt?: unknown; records?: unknown; error?: unknown }
    if (typeof snapshot.error === 'string' && snapshot.error) throw new Error(`Upstream source unavailable: ${snapshot.error}`)
    const records = snapshot.records
    const receivedAt = typeof snapshot.fetchedAt === 'string' ? snapshot.fetchedAt : ''
    if (!receivedAt || Number.isNaN(new Date(receivedAt).getTime())) throw new Error('Snapshot has no valid fetch timestamp')
    if (!Array.isArray(records)) throw new Error('Unexpected source response: expected an alert list')

    const targets = normalizeSirenRecords(records, receivedAt)
    let newest: Date | null = null
    for (const target of targets) {
      if (!target.observedAt) continue
      const observed = new Date(target.observedAt)
      if (!Number.isNaN(observed.getTime()) && (!newest || observed > newest)) newest = observed
    }

    const sourceObservedAt = newest?.toISOString() ?? null
    const sourceStatus = Date.now() - new Date(receivedAt).getTime() > FRESHNESS_MS ||
      (targets.length > 0 && targets.every(target => target.isStale))
      ? 'stale'
      : 'live'
    return { targets, sourceStatus, sourceError: null, sourceObservedAt, receivedAt }
  } catch (error) {
    const message = error instanceof TypeError
      ? 'Browser access to the public alert API failed. This may be a network or cross-origin (CORS) restriction.'
      : error instanceof DOMException && error.name === 'AbortError'
        ? 'The public alert API request timed out.'
        : error instanceof Error ? error.message : 'Source request failed'
    return {
      targets: [],
      sourceStatus: 'unavailable',
      sourceError: message,
      receivedAt: null,
      sourceObservedAt: null
    }
  } finally {
    window.clearTimeout(timeout)
  }
}
