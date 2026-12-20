import type { SourceSnapshot } from '../types'
import { formatTime } from './format'
import { RADIUS_LIMITS, REFRESH_LIMITS, TRAJECTORY_LIMITS } from '../config'


interface Props {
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
  snapshot: SourceSnapshot | null
  loading: boolean
  onRefresh: () => void
}

export function ControlsPanel(props: Props) {
  const { snapshot } = props
  return (
    <aside className="controls" aria-label="Map and refresh settings">
      <details open>
        <summary>Controls</summary>
        <div className="control-grid">
          <label>
            Refresh interval
            <input type="range" min={REFRESH_LIMITS.min} max={REFRESH_LIMITS.max} step={30}
              value={props.refreshSeconds}
              onChange={event => props.setRefreshSeconds(Number(event.target.value))} />
            <span>{props.refreshSeconds / 60} min ({props.refreshSeconds} seconds)</span>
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
            <span>{props.trajectoryKm} km — trajectories unavailable: the source provides no target direction</span>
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
      <div className="source-info">
        <strong>Source status</strong>
        <p>{snapshot?.sourceError ?? (snapshot ? 'No source error' : 'Connecting')}</p>
        <dl>
          <dt>Data fetched from source</dt>
          <dd>{formatTime(snapshot?.receivedAt ?? null)}</dd>
          <dt>Last fetch attempt</dt>
          <dd>{formatTime(snapshot?.lastAttemptAt ?? null)}</dd>
          <dt>Newest alert change</dt>
          <dd>{formatTime(snapshot?.sourceObservedAt ?? null)}</dd>
        </dl>
        <p className="source-rate-note">
          GitHub Actions fetches the public feed on a 5-minute schedule (GitHub may delay runs). This setting only controls
          how often this page checks the published snapshot; it cannot make the upstream data fresher. Polling slows down
          automatically after errors.
        </p>
        <button type="button" onClick={props.onRefresh} disabled={props.loading}>
          {props.loading ? 'Refreshing…' : 'Refresh now'}
        </button>
      </div>
    </aside>
  )
}
