import type { ReactNode } from 'react'
import { AIR_REFRESH_LIMITS, RADIUS_LIMITS, REFRESH_LIMITS, TRAJECTORY_LIMITS } from '../config'

export interface Toggle {
  value: boolean
  set: (value: boolean) => void
}

interface Props {
  air: Toggle
  inactive: Toggle
  trails: Toggle
  trajectories: Toggle
  regions: Toggle
  radius: Toggle
  scale: Toggle
  airRefreshSeconds: number
  setAirRefreshSeconds: (value: number) => void
  refreshSeconds: number
  setRefreshSeconds: (value: number) => void
  radiusKm: number
  setRadiusKm: (value: number) => void
  trajectoryKm: number
  setTrajectoryKm: (value: number) => void
  /** Extra content (the legend on small screens). */
  children?: ReactNode
}

function formatSeconds(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${(seconds / 60).toFixed(seconds % 60 ? 1 : 0)} min`
}

function Check({ toggle, children }: { toggle: Toggle; children: ReactNode }) {
  return (
    <label className="check-row">
      <input type="checkbox" checked={toggle.value} onChange={event => toggle.set(event.target.checked)} />
      {children}
    </label>
  )
}

/** Layers and Settings, shown on the map (desktop) or in a slide-over drawer (small screens). */
export function MapControls(props: Props) {
  return (
    <div className="map-controls">
      <details open>
        <summary>☰ Layers</summary>
        <div className="control-body">
          <Check toggle={props.air}>Air objects</Check>
          <Check toggle={props.inactive}>Show shot down / lost / hit air objects (grey)</Check>
          <Check toggle={props.trails}>Trails</Check>
          <Check toggle={props.trajectories}>Trajectories</Check>
          <Check toggle={props.regions}>Alert regions</Check>
          <Check toggle={props.radius}>Radius around point</Check>
          <Check toggle={props.scale}>Map scale (km)</Check>
        </div>
      </details>
      <details>
        <summary>⚙ Settings</summary>
        <div className="control-body">
          <label className="range">
            Air-object refresh <span>{formatSeconds(props.airRefreshSeconds)}</span>
            <input type="range" min={AIR_REFRESH_LIMITS.min} max={AIR_REFRESH_LIMITS.max} step={5}
              value={props.airRefreshSeconds} onChange={event => props.setAirRefreshSeconds(Number(event.target.value))} />
          </label>
          <label className="range">
            Regional-alert refresh <span>{formatSeconds(props.refreshSeconds)}</span>
            <input type="range" min={REFRESH_LIMITS.min} max={REFRESH_LIMITS.max} step={30}
              value={props.refreshSeconds} onChange={event => props.setRefreshSeconds(Number(event.target.value))} />
          </label>
          <label className="range">
            Radius <span>{props.radiusKm} km</span>
            <input type="range" min={RADIUS_LIMITS.min} max={RADIUS_LIMITS.max} step={10}
              value={props.radiusKm} onChange={event => props.setRadiusKm(Number(event.target.value))} />
          </label>
          <label className="range">
            Trajectory length <span>{props.trajectoryKm} km</span>
            <input type="range" min={TRAJECTORY_LIMITS.min} max={TRAJECTORY_LIMITS.max} step={5}
              value={props.trajectoryKm} onChange={event => props.setTrajectoryKm(Number(event.target.value))} />
          </label>
          <p className="control-note">Trajectories are drawn only along a source-provided heading. mapa.ua caches for 5 s.</p>
        </div>
      </details>
      {props.children}
    </div>
  )
}
