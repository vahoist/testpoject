export function formatTime(value: string | null): string {
  if (!value) return 'Unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleString()
}

/** Local clock time "14:52:10", or "—" when unknown. */
export function formatClock(value: string | null): string {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'
}

/** "12 s ago" / "4 min ago" / "2 h ago" relative to now, or "unknown". */
export function formatAgo(value: string | null, now = Date.now()): string {
  const time = value ? Date.parse(value) : Number.NaN
  if (Number.isNaN(time)) return 'unknown'
  const seconds = Math.max(0, Math.round((now - time) / 1000))
  if (seconds < 60) return `${seconds} s ago`
  const minutes = Math.round(seconds / 60)
  return minutes < 120 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`
}

/** formatAgo without "ago" ("12 s", "4 min", "2 h"), or "—" when unknown; for the one-line mobile status. */
export function formatShortAgo(value: string | null, now = Date.now()): string {
  const text = formatAgo(value, now)
  return text === 'unknown' ? '—' : text.replace(/ ago$/, '')
}

/** "2026-12-20 14:50 UTC" for build/deploy times. */
export function formatUtc(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'unknown' : `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`
}
