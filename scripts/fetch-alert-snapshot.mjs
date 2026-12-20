import { mkdir, writeFile } from 'node:fs/promises'

const endpoint = 'https://siren.pp.ua/api/v3/alerts'
const output = new URL('../public/alert-snapshot.json', import.meta.url)
const controller = new AbortController()
const timeout = setTimeout(() => controller.abort(), 15_000)
let snapshot

try {
  const response = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    signal: controller.signal
  })
  if (!response.ok) throw new Error(`Source returned HTTP ${response.status}`)
  const body = await response.json()
  const records = Array.isArray(body) ? body : body?.alerts
  if (!Array.isArray(records)) throw new Error('Unexpected source response: expected an alert list')
  snapshot = { fetchedAt: new Date().toISOString(), records, error: null }
} catch (error) {
  snapshot = {
    fetchedAt: null,
    records: null,
    error: error instanceof Error ? error.message : 'Source request failed'
  }
  console.error(`Alert snapshot unavailable: ${snapshot.error}`)
} finally {
  clearTimeout(timeout)
}

await mkdir(new URL('../public/', import.meta.url), { recursive: true })
await writeFile(output, `${JSON.stringify(snapshot)}\n`)
