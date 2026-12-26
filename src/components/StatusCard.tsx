import type { SourceSnapshot } from '../types'
import { useNow } from '../hooks/useNow'
import { formatAgo, formatClock, formatShortAgo, formatUtc } from './format'

function statusText(snapshot: SourceSnapshot | null, online: boolean): string {
  if (!online) return 'Offline'
  switch (snapshot?.sourceStatus) {
    case 'live': return 'Live'
    case 'stale': return 'Stale'
    case 'unavailable': return 'Unavailable'
    default: return 'Checking'
  }
}

function statusClass(snapshot: SourceSnapshot | null, online: boolean): string {
  return online ? snapshot?.sourceStatus ?? 'checking' : 'unavailable'
}

interface Props {
  air: SourceSnapshot | null
  regions: SourceSnapshot | null
  online: boolean
  /** Compact one-line variant for small screens. */
  compact?: boolean
}

/** Source status, time of the last data, and the deploy time/commit (bottom-right of the map). */
export function StatusCard({ air, regions, online, compact = false }: Props) {
  const now = useNow(1000)
  const deployed = formatUtc(__BUILD_TIME__)

  if (compact) {
    // One short line that fits a 360 px phone; the full wording is in the title and in the drawer's deploy note.
    const airText = `${statusText(air, online)} ${formatShortAgo(air?.receivedAt ?? null, now)}`
    const regionsText = `${statusText(regions, online)} ${formatShortAgo(regions?.receivedAt ?? null, now)}`
    return (
      <div className="status-line" role="status"
        title={`Air objects: ${airText} · Regional alerts: ${regionsText} · Deployed ${deployed}`}>
        <span className={`status-dot ${statusClass(air, online)}`} />
        <span>Air: {airText}</span>
        {' · '}<span className={`status-dot ${statusClass(regions, online)}`} /><span>Regions: {regionsText}</span>
        <span className="status-deploy"> · Deployed {deployed.slice(5, 16)}</span>
      </div>
    )
  }

  return (
    <div className="status-card" role="status" aria-label="Data status">
      <div>
        <span className={`status-dot ${statusClass(air, online)}`} /><strong>Air objects: {statusText(air, online)}</strong>
        {air?.receivedAt && <> · updated {formatAgo(air.receivedAt, now)} ({formatClock(air.receivedAt)})</>}
      </div>
      {air?.sourceError && <div className="status-error">mapa.ua: {air.sourceError}</div>}
      <div>
        <span className={`status-dot ${statusClass(regions, online)}`} /><strong>Regional alerts: {statusText(regions, online)}</strong>
        {regions?.receivedAt && <> · fetched {formatClock(regions.receivedAt)} ({formatAgo(regions.receivedAt, now)})</>}
      </div>
      {regions?.sourceError && <div className="status-error">Siren: {regions.sourceError}</div>}
      <div className="muted">Deployed {deployed} · code {__COMMIT_SHA__}</div>
    </div>
  )
}
