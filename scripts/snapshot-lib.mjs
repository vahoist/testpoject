// Pure helpers for building the published alert snapshot (unit-tested; no I/O).

export const SNAPSHOT_VERSION = 2

/** Maps every region ID in the Siren /regions tree to its top-level ("State") region ID. */
export function buildStateIndex(regionsBody) {
  const index = {}
  const states = Array.isArray(regionsBody?.states) ? regionsBody.states : []
  const visit = (node, stateId) => {
    if (!node || typeof node !== 'object' || node.regionId === undefined) return
    index[String(node.regionId)] = stateId
    for (const child of Array.isArray(node.regionChildIds) ? node.regionChildIds : []) visit(child, stateId)
  }
  for (const state of states) {
    if (state?.regionId !== undefined) visit(state, String(state.regionId))
  }
  return index
}

export function extractAlertRecords(body) {
  const records = Array.isArray(body) ? body : body?.alerts
  if (!Array.isArray(records)) throw new Error('Unexpected source response: expected an alert list')
  return records
}

function isValidPrevious(previous) {
  return previous && typeof previous === 'object' && Array.isArray(previous.records) &&
    typeof previous.fetchedAt === 'string' && !Number.isNaN(Date.parse(previous.fetchedAt))
}

/**
 * Builds the snapshot to publish. On upstream failure the previous valid
 * records and their original fetchedAt are kept (so clients mark them stale
 * over time) and the error is reported alongside them.
 */
export function buildSnapshot({ records, stateIndex, previous, error, now }) {
  const attemptedAt = now.toISOString()
  if (error || !records) {
    const message = error ?? 'Source request failed'
    if (isValidPrevious(previous)) {
      return { ...previous, version: SNAPSHOT_VERSION, lastAttemptAt: attemptedAt, error: message }
    }
    return { version: SNAPSHOT_VERSION, fetchedAt: null, lastAttemptAt: attemptedAt, error: message, records: null, stateByRegionId: {} }
  }
  const fullIndex = Object.keys(stateIndex ?? {}).length ? stateIndex : previous?.stateByRegionId ?? {}
  const stateByRegionId = {}
  for (const record of records) {
    const ids = [record?.regionId, ...(Array.isArray(record?.activeAlerts) ? record.activeAlerts.map(a => a?.regionId) : [])]
    for (const id of ids) {
      if (id !== undefined && fullIndex[String(id)]) stateByRegionId[String(id)] = fullIndex[String(id)]
    }
  }
  return { version: SNAPSHOT_VERSION, fetchedAt: attemptedAt, lastAttemptAt: attemptedAt, error: null, records, stateByRegionId }
}
