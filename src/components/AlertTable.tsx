import type { SourceSnapshot } from '../types'
import type { DistanceRow, SortMode } from '../hooks/useDistanceRows'
import { formatTime } from './format'

interface Props {
  rows: DistanceRow[]
  snapshot: SourceSnapshot | null
  loading: boolean
  hasPoint: boolean
  sortMode: SortMode
  setSortMode: (mode: SortMode) => void
}

function trendText(row: DistanceRow): string {
  if (row.target.locationKind !== 'target') return '— Not provided by source'
  switch (row.trend) {
    case 'decreased': return '↓ Decreased'
    case 'increased': return '↑ Increased'
    case 'unchanged': return '— Unchanged'
    default: return '— No previous observation'
  }
}

export function AlertTable({ rows, snapshot, loading, hasPoint, sortMode, setSortMode }: Props) {
  const status = snapshot?.sourceStatus
  const hasData = !!snapshot?.receivedAt
  const effectiveSort = hasPoint ? sortMode : 'type'

  return (
    <section className="distance-section" aria-labelledby="distance-heading">
      <div className="table-heading">
        <div>
          <h2 id="distance-heading">Active alert regions</h2>
          <p className="alert-count">
            {hasData ? `${rows.length} region${rows.length === 1 ? '' : 's'} with active alerts reported` : 'Alert count unavailable'}
          </p>
          <p>
            This source reports regional alert status only, not individual air targets. Distances are measured to the
            oblast administrative-centre reference, never to aircraft positions.
          </p>
        </div>
        <label>
          <span>Sort by</span>
          <select value={effectiveSort} onChange={event => setSortMode(event.target.value as SortMode)}>
            {hasPoint && <option value="distance-asc">Distance to source (ascending)</option>}
            {hasPoint && <option value="distance-desc">Distance to source (descending)</option>}
            <option value="type">Target type</option>
          </select>
        </label>
      </div>

      {loading && <p className="loading" role="status">Refreshing source…</p>}
      {status === 'stale' && (
        <p className="stale-warning" role="alert">
          Stale data: the snapshot was fetched from the source more than 15 minutes ago ({formatTime(snapshot?.receivedAt ?? null)}).
        </p>
      )}
      {status === 'unavailable' && (
        <p className="source-warning" role="alert">
          Source unavailable. {hasData ? 'The last valid data remains visible and is marked with its fetch time.' : ''} No
          substitute data is shown.
        </p>
      )}
      {status !== 'unavailable' && snapshot?.sourceError && (
        <p className="source-warning" role="alert">
          {snapshot.sourceError}. Showing the last valid data fetched at {formatTime(snapshot.receivedAt)}.
        </p>
      )}

      {rows.length === 0 ? (
        <p className="empty-state">
          {!snapshot
            ? 'Waiting for regional alert data from the source.'
            : !hasData
              ? 'No current regional alert data is available from the source. This source does not provide individual target positions.'
              : 'The source currently lists no active regional alerts. It does not provide individual target positions.'}
        </p>
      ) : (
        <div className="table-scroll">
          <table role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Type</th>
                <th role="columnheader" scope="col">Region / name</th>
                <th role="columnheader" scope="col">Map reference</th>
                <th role="columnheader" scope="col">Last alert change</th>
                <th role="columnheader" scope="col">Freshness</th>
                <th role="columnheader" scope="col">Distance</th>
                <th role="columnheader" scope="col">Trend</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.map(row => (
                <tr key={row.target.id} className={row.trend} role="row">
                  <td role="cell" data-label="Type"><span><span aria-hidden="true">⚠</span> {row.target.type ?? 'Unclassified'}</span></td>
                  <td role="cell" data-label="Region">{row.target.displayName}</td>
                  <td role="cell" data-label="Map reference">{row.target.referenceName ?? 'Location unknown (no marker)'}</td>
                  <td role="cell" data-label="Last alert change" className="nowrap">{formatTime(row.target.observedAt)}</td>
                  <td role="cell" data-label="Freshness">{row.target.isStale ? 'Stale' : 'Current'}</td>
                  <td role="cell" data-label="Distance" className="nowrap">{row.distance !== null ? `${row.distance.toFixed(1)} km` : hasPoint ? 'Unavailable' : 'Select a point'}</td>
                  <td role="cell" data-label="Trend">{trendText(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="table-source">
        Source: <a href="https://siren.pp.ua/api/v3/alerts" target="_blank" rel="noreferrer">Siren wrapper</a> of the
        UkraineAlarm API.
      </p>
    </section>
  )
}
