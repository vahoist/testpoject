import { useState } from 'react'
import type { DistanceRow } from '../hooks/useDistanceRows'
import { formatArrival, needsShelterNow } from '../lib/arrival'
import { minutesAgo } from '../lib/freshness'
import { AirIcon } from './AirIcon'
import { airAppearance } from './symbols'

type SheetState = 'peek' | 'half' | 'full'
const NEXT_SHEET: Record<SheetState, SheetState> = { peek: 'half', half: 'full', full: 'peek' }

interface Props {
  rows: DistanceRow[]
  /** Estimated minutes to the selected point by object id. */
  arrivals: ReadonlyMap<string, number>
  hasPoint: boolean
  highlightId: string | null
  onHighlight: (id: string | null) => void
  onFocus: (id: string) => void
  /** Opens the full table, so that the link below has something to scroll to. */
  onOpenTable: () => void
}

function byPriority(a: DistanceRow, b: DistanceRow, hasPoint: boolean): number {
  const activeA = (a.target.status ?? 'active') === 'active' ? 0 : 1
  const activeB = (b.target.status ?? 'active') === 'active' ? 0 : 1
  if (hasPoint && a.distance !== null && b.distance !== null) return a.distance - b.distance
  if (hasPoint && (a.distance === null) !== (b.distance === null)) return a.distance === null ? 1 : -1
  return activeA - activeB || (b.target.observedAt ?? '').localeCompare(a.target.observedAt ?? '')
}

/** Compact target list on the map: a right-side panel on desktop, a bottom sheet on small screens. */
export function TargetsPanel({ rows, arrivals, hasPoint, highlightId, onHighlight, onFocus, onOpenTable }: Props) {
  const [collapsed, setCollapsed] = useState(false)
  const [sheet, setSheet] = useState<SheetState>('half')
  const sorted = [...rows].sort((a, b) => byPriority(a, b, hasPoint))
  const nearest = hasPoint ? sorted.find(row => row.distance !== null) : undefined
  const now = Date.now()

  return (
    <section className={`targets-panel${collapsed ? ' collapsed' : ''}`} data-sheet={sheet} aria-labelledby="targets-heading">
      <button type="button" className="sheet-handle" aria-label={`Resize target list (now ${sheet})`} onClick={() => setSheet(NEXT_SHEET[sheet])} />
      <header>
        <h2 id="targets-heading">
          Targets ({rows.length}){nearest?.distance != null ? <span className="nearest"> · nearest {Math.round(nearest.distance)} km</span> : null}
        </h2>
        <button type="button" className="icon-button collapse" aria-expanded={!collapsed} aria-controls="targets-list"
          aria-label={collapsed ? 'Show target list' : 'Hide target list'} onClick={() => setCollapsed(value => !value)}>
          {collapsed ? '▸' : '▾'}
        </button>
      </header>
      <p className="targets-sub">
        {hasPoint ? 'Nearest first · hover a row to find it on the map' : 'Newest first · click the map to measure distances'}
      </p>
      {sorted.length === 0
        ? <p className="targets-empty">No air objects to show.</p>
        : (
          <ul id="targets-list">
            {sorted.map(row => {
              const object = row.target
              const appearance = airAppearance(object, now)
              const inactive = appearance.status !== 'active'
              const arrival = arrivals.get(object.id)
              const trend = row.trend === 'decreased' ? 'closer' : row.trend === 'increased' ? 'farther' : 'none'
              return (
                <li key={object.id}>
                  <button type="button" className={`target-row${inactive ? ' inactive' : ''}${highlightId === object.id ? ' hl' : ''}`}
                    onMouseEnter={() => onHighlight(object.id)} onMouseLeave={() => onHighlight(null)}
                    onFocus={() => onHighlight(object.id)} onBlur={() => onHighlight(null)}
                    onClick={() => onFocus(object.id)}>
                    <AirIcon appearance={appearance} size={26} />
                    <span className="target-text">
                      <span className="target-name">
                        {object.type ?? 'Unclassified'}{object.amount && object.amount > 1 ? ` ×${object.amount}` : ''}
                        {inactive ? ` — ${appearance.statusLabel.toLowerCase()}` : ''}
                      </span>
                      <span className="target-meta">
                        {needsShelterNow(object, now) && <><strong className="shelter-now">Go to shelter now</strong> · </>}
                        {arrival !== undefined && <><strong title="Rough estimate: ignores air defence and turns">{formatArrival(arrival)} (estimate)</strong> · </>}
                        {object.destination ? `→ ${object.destination} · ` : ''}{minutesAgo(object.observedAt, now)}
                      </span>
                    </span>
                    <span className={`target-distance ${trend}`}>
                      {row.distance !== null ? `${Math.round(row.distance)} km` : row.overRussia ? 'over RU' : ''}{trend === 'closer' ? ' ↓' : trend === 'farther' ? ' ↑' : ''}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      <a className="targets-more" href="#air-heading" onClick={onOpenTable}>Full table below ↓</a>
    </section>
  )
}
