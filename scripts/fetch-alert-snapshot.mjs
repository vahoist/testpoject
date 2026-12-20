// Fetches the public Siren alert feed and writes public/alert-snapshot.json.
// Runs in GitHub Actions (server-side, so no browser CORS) and via `npm run snapshot`.
// PREVIOUS_SNAPSHOT_URL (optional): the currently deployed snapshot, kept if the upstream fails.
import { mkdir, writeFile } from 'node:fs/promises'
import { buildSnapshot, buildStateIndex, extractAlertRecords } from './snapshot-lib.mjs'

const ALERTS_URL = 'https://siren.pp.ua/api/v3/alerts'
const REGIONS_URL = 'https://siren.pp.ua/api/v3/regions'
const output = new URL('../public/alert-snapshot.json', import.meta.url)

async function getJson(url, timeoutMs = 15_000) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'ukraine-air-alert-map-snapshot (GitHub Actions)' },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`)
  return response.json()
}

async function withRetry(task, retries = 2) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await task()
    } catch (error) {
      if (attempt >= retries) throw error
      await new Promise(resolve => setTimeout(resolve, 2_000 * 2 ** attempt))
    }
  }
}

const message = error => error instanceof Error ? error.message : String(error)

let previous = null
if (process.env.PREVIOUS_SNAPSHOT_URL) {
  try {
    previous = await getJson(`${process.env.PREVIOUS_SNAPSHOT_URL}?_=${Date.now()}`, 10_000)
  } catch (error) {
    console.warn(`No previous snapshot available: ${message(error)}`)
  }
}

let records = null
let error = null
try {
  records = extractAlertRecords(await withRetry(() => getJson(ALERTS_URL)))
} catch (caught) {
  error = message(caught)
  console.error(`Alert source unavailable: ${error}`)
}

let stateIndex = {}
if (records) {
  try {
    stateIndex = buildStateIndex(await withRetry(() => getJson(REGIONS_URL)))
  } catch (caught) {
    console.warn(`Region tree unavailable, reusing previous mapping: ${message(caught)}`)
  }
}

const snapshot = buildSnapshot({ records, stateIndex, previous, error, now: new Date() })
await mkdir(new URL('../public/', import.meta.url), { recursive: true })
await writeFile(output, `${JSON.stringify(snapshot)}\n`)
console.log(`Snapshot written: fetchedAt=${snapshot.fetchedAt} records=${snapshot.records?.length ?? 'none'} error=${snapshot.error}`)
