import type { SourceSnapshot } from '../types'
import type { DistanceRow, SortMode } from '../hooks/useDistanceRows'
import { formatArrival, needsShelterNow } from '../lib/arrival'
import { minutesAgo } from '../lib/freshness'
import { formatTime } from './format'
import { airAppearance, countsText } from './symbols'
import { AirIcon } from './AirIcon'
import { MAPA_DOCS_URL, type StatusCounts } from '../sources/mapa'

interface Props {
  open: boolean
  setOpen: (open: boolean) => void
  rows: DistanceRow[]
  /** Estimated minutes to the selected point by object id. */
  arrivals: ReadonlyMap<string, number>
  snapshot: SourceSnapshot | null
  hasPoint: boolean
  sortMode: SortMode
  setSortMode: (mode: SortMode) => void
  counts: StatusCounts
  showInactive: boolean
  inactiveHiddenCount: number
  highlightId: string | null
  onHighlight: (id: string | null) => void
  onFocus: (id: string) => void
}

function trendText(row: DistanceRow): string {
  switch (row.trend) {
    case 'decreased': return '↓ Decreased (closer)'
    case 'increased': return '↑ Increased (farther)'
    case 'unchanged': return '— Unchanged'
    default: return row.distance === null ? '—' : '— No previous observation'
  }
}

export function AirObjectTable({ open, setOpen, rows, arrivals, snapshot, hasPoint, sortMode, setSortMode, counts, showInactive, inactiveHiddenCount, highlightId, onHighlight, onFocus }: Props) {
  const status = snapshot?.sourceStatus
  const hasData = !!snapshot?.receivedAt
  const effectiveSort = hasPoint ? sortMode : 'type'
  const now = Date.now()

  return (
    <section className="distance-section" aria-labelledby="air-heading">
      <div className="table-heading">
        <div>
          <h2 id="air-heading">
            <button type="button" className="section-toggle" aria-expanded={open} aria-controls="air-details" onClick={() => setOpen(!open)}>
              <span className="section-arrow" aria-hidden="true">{open ? '▾' : '▸'}</span>Air objects (approximate)
            </button>
          </h2>
          <p className="alert-count">
            {hasData
              ? `Last hour: ${countsText(counts)}` +
                (!showInactive && inactiveHiddenCount > 0 ? ` · ${inactiveHiddenCount} shot down/lost/hit hidden` : '') +
                (snapshot?.excludedCount ? ` · ${snapshot.excludedCount} older reports not shown` : '')
              : 'Object count unavailable'}
          </p>
          {open && <p>
            Positions are approximate, derived by <a href={MAPA_DOCS_URL} target="_blank" rel="noreferrer">mapa.ua</a> from
            open-source monitoring reports — not official or radar data. Only objects reported in the last hour are shown;
            colour shows the age of the last report, grey marks shot-down, lost or hit objects. Red/green trend compares the
            distance with the previous update. "Time to point" is a rough estimate from the reported speed and heading, only
            for active objects reported in the last 5 minutes that head toward the selected point. It ignores air defence and
            turns. Ballistic missiles get no estimate: go to shelter at once.
          </p>}
        </div>
        {open && <label>
          <span>Sort by</span>
          <select value={effectiveSort} onChange={event => setSortMode(event.target.value as SortMode)} aria-controls="air-table">
            {hasPoint && <option value="distance-asc">Distance to source (ascending)</option>}
            {hasPoint && <option value="distance-desc">Distance to source (descending)</option>}
            <option value="type">Target type</option>
          </select>
        </label>}
      </div>

      {status === 'stale' && (
        <p className="stale-warning" role="alert">Stale data: the mapa.ua feed was last updated at {formatTime(snapshot?.receivedAt ?? null)}.</p>
      )}
      {status === 'unavailable' && (
        <p className="source-warning" role="alert">
          mapa.ua unavailable: {snapshot?.sourceError ?? 'unknown error'}. {hasData ? 'The last valid data remains visible.' : ''} No
          substitute data is shown.
        </p>
      )}

      <div id="air-details">
        {open && (rows.length === 0 ? (
          <p className="empty-state">
            {!snapshot
              ? 'Waiting for air-object data from mapa.ua.'
              : !hasData
                ? 'No air-object data is available from mapa.ua.'
                : inactiveHiddenCount > 0 && !showInactive
                  ? `No active air objects in the last hour. ${inactiveHiddenCount} shot-down/lost/hit report${inactiveHiddenCount === 1 ? ' is' : 's are'} hidden; enable "Show shot down / lost / hit" to see ${inactiveHiddenCount === 1 ? 'it' : 'them'}.`
                  : 'mapa.ua reports no air objects in the last hour.'}
          </p>
        ) : (
          <div className="table-scroll">
            <table role="table" id="air-table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Type</th>
                  <th role="columnheader" scope="col">Report (source text)</th>
                  <th role="columnheader" scope="col">Launch zone</th>
                  <th role="columnheader" scope="col">Heading / speed</th>
                  <th role="columnheader" scope="col">Last report</th>
                  <th role="columnheader" scope="col">Status</th>
                  <th role="columnheader" scope="col">Distance</th>
                  <th role="columnheader" scope="col">Time to point (estimate)</th>
                  <th role="columnheader" scope="col">Trend</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rows.map(row => {
                  const object = row.target
                  const appearance = airAppearance(object, now)
                  const arrival = arrivals.get(object.id)
                  const inactive = appearance.status !== 'active'
                  return (
                    <tr key={object.id} role="row"
                      className={`${row.trend}${inactive ? ' inactive-row' : ''}${highlightId === object.id ? ' hl' : ''}`}
                      onMouseEnter={() => onHighlight(object.id)} onMouseLeave={() => onHighlight(null)}>
                      <td role="cell" data-label="Type">
                        <button type="button" className="row-link" onClick={() => onFocus(object.id)}
                          onFocus={() => onHighlight(object.id)} onBlur={() => onHighlight(null)}
                          title="Show on the map">
                          <AirIcon appearance={appearance} size={22} />{' '}
                          {object.type ?? 'Unclassified'}{object.amount && object.amount > 1 ? ` × ${object.amount}` : ''}
                        </button>
                      </td>
                      <td role="cell" data-label="Report">{object.displayName}</td>
                      <td role="cell" data-label="Launch zone">{object.launchZone ?? 'Not provided'}</td>
                      <td role="cell" data-label="Heading / speed" className="nowrap">
                        {object.headingDegrees !== null && object.headingDegrees !== undefined ? `${Math.round(object.headingDegrees)}°` : 'Not provided'}
                        {object.speedKmh ? ` · ${Math.round(object.speedKmh)} km/h` : ''}
                      </td>
                      <td role="cell" data-label="Last report" className="nowrap">
                        {formatTime(object.observedAt)} <span className={`age-chip tone-${appearance.tone}`}>{minutesAgo(object.observedAt, now)}</span>
                      </td>
                      <td role="cell" data-label="Status">{appearance.statusLabel}</td>
                      <td role="cell" data-label="Distance" className="nowrap">
                        {row.distance !== null ? `${row.distance.toFixed(1)} km` : object.latitude === null ? 'Location unknown' : row.overRussia ? 'Over Russia (not counted)' : 'Select a point'}
                      </td>
                      <td role="cell" data-label="Time (estimate)">
                        {needsShelterNow(object, now)
                          ? <strong className="shelter-now">Go to shelter now</strong>
                          : arrival !== undefined ? formatArrival(arrival) : '—'}
                      </td>
                      <td role="cell" data-label="Trend">{trendText(row)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  )
}
