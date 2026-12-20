import type { SourceSnapshot } from '../types'
import { formatTime } from './format'
import { AIR_REFRESH_LIMITS, RADIUS_LIMITS, REFRESH_LIMITS, TRAJECTORY_LIMITS } from '../config'

interface SourceInfo {
  title: string
  snapshot: SourceSnapshot | null
  note: string
}

interface Props {
  airRefreshSeconds: number
  setAirRefreshSeconds: (value: number) => void
  refreshSeconds: number
  setRefreshSeconds: (value: number) => void
  radiusKm: number
  setRadiusKm: (value: number) => void
  trajectoryKm: number
  setTrajectoryKm: (value: number) => void
  radiusEnabled: boolean
  setRadiusEnabled: (value: boolean) => void
  scaleEnabled: boolean
  setScaleEnabled: (value: boolean) => void
  showInactive: boolean
  setShowInactive: (value: boolean) => void
  sources: SourceInfo[]
  loading: boolean
  onRefresh: () => void
}

function formatSeconds(seconds: number): string {
  return seconds < 60 ? `${seconds} seconds` : `${(seconds / 60).toFixed(seconds % 60 ? 1 : 0)} min (${seconds} seconds)`
}

export function ControlsPanel(props: Props) {
  return (
    <aside className="controls" aria-label="Map and refresh settings">
      <details open>
        <summary>Controls</summary>
        <div className="control-grid">
          <label>
            Air-object refresh
            <input type="range" min={AIR_REFRESH_LIMITS.min} max={AIR_REFRESH_LIMITS.max} step={5}
              value={props.airRefreshSeconds}
              onChange={event => props.setAirRefreshSeconds(Number(event.target.value))} />
            <span>{formatSeconds(props.airRefreshSeconds)} ({AIR_REFRESH_LIMITS.min}–{AIR_REFRESH_LIMITS.max} s; mapa.ua caches for 5 s)</span>
          </label>
          <label>
            Regional-alert refresh
            <input type="range" min={REFRESH_LIMITS.min} max={REFRESH_LIMITS.max} step={30}
              value={props.refreshSeconds}
              onChange={event => props.setRefreshSeconds(Number(event.target.value))} />
            <span>{formatSeconds(props.refreshSeconds)}</span>
          </label>
          <label>
            Radius circle
            <input type="range" min={RADIUS_LIMITS.min} max={RADIUS_LIMITS.max} step={10}
              value={props.radiusKm}
              disabled={!props.radiusEnabled}
              onChange={event => props.setRadiusKm(Number(event.target.value))} />
            <span>{props.radiusKm} km ({RADIUS_LIMITS.min}–{RADIUS_LIMITS.max} km)</span>
          </label>
          <label>
            Trajectory length
            <input type="range" min={TRAJECTORY_LIMITS.min} max={TRAJECTORY_LIMITS.max} step={5}
              value={props.trajectoryKm}
              onChange={event => props.setTrajectoryKm(Number(event.target.value))} />
            <span>{props.trajectoryKm} km ({TRAJECTORY_LIMITS.min}–{TRAJECTORY_LIMITS.max} km), drawn only along a source-provided heading</span>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={props.showInactive}
              onChange={event => props.setShowInactive(event.target.checked)} />
            Show shot down / lost / hit air objects (grey)
          </label>
          <label className="check-row">
            <input type="checkbox" checked={props.radiusEnabled}
              onChange={event => props.setRadiusEnabled(event.target.checked)} />
            Show radius circle
          </label>
          <label className="check-row">
            <input type="checkbox" checked={props.scaleEnabled}
              onChange={event => props.setScaleEnabled(event.target.checked)} />
            Show map scale in kilometers
          </label>
        </div>
      </details>
      {props.sources.map(source => (
        <div className="source-info" key={source.title}>
          <strong>{source.title}</strong>
          <p>{source.snapshot?.sourceError ?? (source.snapshot ? 'No source error' : 'Connecting')}</p>
          <dl>
            <dt>Data updated by source</dt>
            <dd>{formatTime(source.snapshot?.receivedAt ?? null)}</dd>
            <dt>Last fetch attempt</dt>
            <dd>{formatTime(source.snapshot?.lastAttemptAt ?? null)}</dd>
            <dt>Newest observation</dt>
            <dd>{formatTime(source.snapshot?.sourceObservedAt ?? null)}</dd>
          </dl>
          <p className="source-rate-note">{source.note}</p>
        </div>
      ))}
      <div className="source-info">
        <button type="button" onClick={props.onRefresh} disabled={props.loading}>
          {props.loading ? 'Refreshing…' : 'Refresh now'}
        </button>
      </div>
    </aside>
  )
}
