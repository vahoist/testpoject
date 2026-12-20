import { useCallback, useEffect, useRef, useState } from 'react'
import type { SourceAdapter } from '../sources/adapter'
import type { SourceSnapshot } from '../types'
import { mergeSnapshot } from '../lib/snapshot'
import { backoffDelaySeconds } from '../lib/retry'

const MAX_BACKOFF_SECONDS = 15 * 60

function useDocumentVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return visible
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

/**
 * Polls a source adapter: no overlapping requests, pauses while the page is
 * hidden, backs off after consecutive failures, and keeps the last valid data.
 */
export function useAlertFeed(adapter: SourceAdapter, refreshSeconds: number, label = adapter.name) {
  const [snapshot, setSnapshot] = useState<SourceSnapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [completed, setCompleted] = useState(0)
  const failures = useRef(0)
  const lastOutcome = useRef<'ok' | 'failed' | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const visible = useDocumentVisible()
  const online = useOnline()

  const refresh = useCallback(async () => {
    if (controllerRef.current && !controllerRef.current.signal.aborted) return
    const controller = new AbortController()
    controllerRef.current = controller
    setLoading(true)
    try {
      const result = await adapter.fetchSnapshot(controller.signal)
      if (controller.signal.aborted) return
      failures.current = result.sourceStatus === 'unavailable' ? failures.current + 1 : 0
      setSnapshot(previous => mergeSnapshot(previous, result))
      // Announce only the first result and changes between success and failure, not every poll.
      const outcome = result.sourceStatus === 'unavailable' ? 'failed' : 'ok'
      if (outcome !== lastOutcome.current) {
        setAnnouncement(outcome === 'failed' ? `${label}: refresh failed` : `${label}: data loaded`)
        lastOutcome.current = outcome
      }
    } catch {
      // Aborted (unmount or superseded); nothing to report.
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
        setLoading(false)
        setCompleted(count => count + 1)
      }
    }
  }, [adapter, label])

  // Initial load, plus an immediate refresh when the page becomes visible or the network returns.
  useEffect(() => {
    if (visible) void refresh()
  }, [refresh, visible, online])

  // Schedule the next poll after each completed refresh.
  useEffect(() => {
    if (!visible || completed === 0) return
    const delay = backoffDelaySeconds(refreshSeconds, failures.current, MAX_BACKOFF_SECONDS)
    const timer = window.setTimeout(() => void refresh(), delay * 1000)
    return () => window.clearTimeout(timer)
  }, [refresh, refreshSeconds, visible, completed])

  useEffect(() => () => controllerRef.current?.abort(), [])

  return { snapshot, loading, refresh, announcement, online, setAnnouncement }
}
