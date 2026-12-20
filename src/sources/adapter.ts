import type { SourceSnapshot } from '../types'

/**
 * A data source the UI can poll. Implementations must validate every response,
 * normalize into the shared schema, and report failures as an `unavailable`
 * snapshot instead of throwing or substituting data.
 */
export interface SourceAdapter {
  id: string
  name: string
  /** Attribution / documentation URL shown in the UI. */
  url: string
  /** Lower bound the UI should respect for polling, in seconds. */
  minRefreshSeconds: number
  fetchSnapshot(signal: AbortSignal): Promise<SourceSnapshot>
}

export function unavailableSnapshot(message: string): SourceSnapshot {
  return {
    targets: [],
    sourceStatus: 'unavailable',
    sourceError: message,
    sourceObservedAt: null,
    receivedAt: null,
    lastAttemptAt: null
  }
}
