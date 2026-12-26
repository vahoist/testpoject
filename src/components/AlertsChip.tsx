import { useState } from 'react'
import type { OblastAlert } from '../lib/regionAlerts'
import { formatTime } from './format'

interface Props {
  oblastAlerts: OblastAlert[]
  available: boolean
  stale: boolean
}

/** Header chip with the number of alerted oblasts; opens an accessible list (replaces the old regions table). */
export function AlertsChip({ oblastAlerts, available, stale }: Props) {
  const [open, setOpen] = useState(false)
  const label = !available
    ? 'Alerts: unavailable'
    : `Alerts: ${oblastAlerts.length} oblast${oblastAlerts.length === 1 ? '' : 's'}${stale ? ' (stale)' : ''}`
  // Phones show the short form so the header stays on one line; the full label stays the accessible name.
  const short = !available ? 'n/a' : `${oblastAlerts.length} obl.${stale ? ' stale' : ''}`
  return (
    <div className="alerts-chip">
      <button type="button" aria-expanded={open} aria-controls="alerts-list" aria-label={label} title={label}
        onClick={() => setOpen(value => !value)}>
        <span aria-hidden="true">⚠ <span className="chip-long">{label}</span><span className="chip-short">{short}</span> ▾</span>
      </button>
      {open && (
        <div className="alerts-list" id="alerts-list">
          <strong>Oblasts with active alerts</strong>
          {oblastAlerts.length === 0
            ? <p>{available ? 'No active regional alerts reported.' : 'No current regional alert data is available from the source.'}</p>
            : (
              <ul>
                {oblastAlerts.map(alert => (
                  <li key={alert.stateId}>
                    <strong>{alert.name}</strong> — {alert.level === 'whole' ? 'whole oblast' : 'part of oblast'}
                    <ul>
                      {alert.alerts.map(entry => (
                        <li key={entry.id}>{entry.displayName}: {entry.type ?? 'Unclassified alert'}</li>
                      ))}
                    </ul>
                    <span className="muted">Last status change: {formatTime(alert.lastChange)}</span>
                  </li>
                ))}
              </ul>
            )}
        </div>
      )}
    </div>
  )
}
