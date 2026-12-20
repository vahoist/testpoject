import type { SourceSnapshot } from '../types'
import type { DistanceRow, SortMode } from '../hooks/useDistanceRows'
import { formatTime } from './format'
import { CATEGORY_SYMBOLS } from './symbols'
import { MAPA_DOCS_URL } from '../sources/mapa'

interface Props {
  rows: DistanceRow[]
  snapshot: SourceSnapshot | null
  hasPoint: boolean
  sortMode: SortMode
  setSortMode: (mode: SortMode) => void
  showStale: boolean
  staleHiddenCount: number
}

function trendText(row: DistanceRow): string {
  switch (row.trend) {
    case 'decreased': return '↓ Decreased (closer)'
    case 'increased': return '↑ Increased (farther)'
    case 'unchanged': return '— Unchanged'
    default: return row.distance === null ? '—' : '— No previous observation'
  }
}

function minutesAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return 'time unknown'
  const minutes = Math.round((now - Date.parse(iso)) / 60_000)
  return minutes < 1 ? 'just now' : `${minutes} min ago`
}

export function AirObjectTable({ rows, snapshot, hasPoint, sortMode, setSortMode, showStale, staleHiddenCount }: Props) {
  const status = snapshot?.sourceStatus
  const hasData = !!snapshot?.receivedAt
  const effectiveSort = hasPoint ? sortMode : 'type'

  return (
    <section className="distance-section" aria-labelledby="air-heading">
      <div className="table-heading">
        <div>
          <h2 id="air-heading">Air objects (approximate)</h2>
          <p className="alert-count">
            {hasData
              ? `${rows.length} active object${rows.length === 1 ? '' : 's'} shown` +
                (!showStale && staleHiddenCount > 0 ? ` · ${staleHiddenCount} stale hidden` : '') +
                (snapshot?.excludedCount ? ` · ${snapshot.excludedCount} lost/eliminated not shown` : '')
              : 'Object count unavailable'}
          </p>
          <p>
            Positions are approximate, derived by <a href={MAPA_DOCS_URL} target="_blank" rel="noreferrer">mapa.ua</a> from
            open-source monitoring reports — not official or radar data. An object is stale when its last report is older than
            15 minutes. Red/green trend compares the distance with the previous update.
          </p>
        </div>
        <label>
          <span>Sort by</span>
          <select value={effectiveSort} onChange={event => setSortMode(event.target.value as SortMode)} aria-controls="air-table">
            {hasPoint && <option value="distance-asc">Distance to source (ascending)</option>}
            {hasPoint && <option value="distance-desc">Distance to source (descending)</option>}
            <option value="type">Target type</option>
          </select>
        </label>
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

      {rows.length === 0 ? (
        <p className="empty-state">
          {!snapshot
            ? 'Waiting for air-object data from mapa.ua.'
            : !hasData
              ? 'No air-object data is available from mapa.ua.'
              : staleHiddenCount > 0 && !showStale
                ? `No recently reported air objects. ${staleHiddenCount} active object${staleHiddenCount === 1 ? '' : 's'} with older reports ${staleHiddenCount === 1 ? 'is' : 'are'} hidden; enable "Show stale air objects" to see them.`
                : 'mapa.ua currently reports no active air objects.'}
        </p>
      ) : (
        <div className="table-scroll">
          <table role="table" id="air-table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Type</th>
                <th role="columnheader" scope="col">Report (source text)</th>
                <th role="columnheader" scope="col">Heading / speed</th>
                <th role="columnheader" scope="col">Last report</th>
                <th role="columnheader" scope="col">Freshness</th>
                <th role="columnheader" scope="col">Distance</th>
                <th role="columnheader" scope="col">Trend</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.map(row => {
                const object = row.target
                const symbol = CATEGORY_SYMBOLS[object.category ?? 'unknown']
                return (
                  <tr key={object.id} className={`${row.trend}${object.isStale ? ' stale-row' : ''}`} role="row">
                    <td role="cell" data-label="Type">
                      <span><span className={`type-badge air-${object.category ?? 'unknown'}`} aria-hidden="true">{symbol.letter}</span>{' '}
                        {object.type ?? 'Unclassified'}{object.amount && object.amount > 1 ? ` × ${object.amount}` : ''}</span>
                    </td>
                    <td role="cell" data-label="Report">{object.displayName}</td>
                    <td role="cell" data-label="Heading / speed" className="nowrap">
                      {object.headingDegrees !== null && object.headingDegrees !== undefined ? `${Math.round(object.headingDegrees)}°` : 'Not provided'}
                      {object.speedKmh ? ` · ${Math.round(object.speedKmh)} km/h` : ''}
                    </td>
                    <td role="cell" data-label="Last report" className="nowrap">{formatTime(object.observedAt)}</td>
                    <td role="cell" data-label="Freshness">{object.isStale ? `Stale (${minutesAgo(object.observedAt)})` : `Current (${minutesAgo(object.observedAt)})`}</td>
                    <td role="cell" data-label="Distance" className="nowrap">
                      {row.distance !== null ? `${row.distance.toFixed(1)} km` : object.latitude === null ? 'Location unknown' : 'Select a point'}
                    </td>
                    <td role="cell" data-label="Trend">{trendText(row)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
