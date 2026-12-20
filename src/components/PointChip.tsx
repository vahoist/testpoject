import { useState } from 'react'
import type { Point } from '../lib/geodesic'
import { RADIUS_LIMITS } from '../config'

interface Props {
  point: Point
  radiusEnabled: boolean
  setRadiusEnabled: (value: boolean) => void
  radiusKm: number
  setRadiusKm: (value: number) => void
  onClear: () => void
}

const clamp = (value: number) => Math.min(RADIUS_LIMITS.max, Math.max(RADIUS_LIMITS.min, Math.round(value)))

/** Selected point with its radius controls, shown on the map while a point is selected. */
export function PointChip({ point, radiusEnabled, setRadiusEnabled, radiusKm, setRadiusKm, onClear }: Props) {
  // Draft text lets the user clear the field while typing; only valid values are stored.
  const [draft, setDraft] = useState<string | null>(null)

  function change(text: string) {
    setDraft(text)
    const value = Number(text)
    if (text !== '' && Number.isFinite(value) && value >= RADIUS_LIMITS.min && value <= RADIUS_LIMITS.max) {
      setRadiusKm(Math.round(value))
      setRadiusEnabled(true)
    }
  }

  function commit() {
    if (draft === null) return
    const value = Number(draft)
    if (draft !== '' && Number.isFinite(value)) setRadiusKm(clamp(value))
    setDraft(null)
  }

  return (
    <div className="overlay point-chip">
      <span className="point-coords">Point {point.latitude.toFixed(3)}, {point.longitude.toFixed(3)}</span>
      <label className="point-radius-toggle">
        <input type="checkbox" checked={radiusEnabled} onChange={event => setRadiusEnabled(event.target.checked)} />
        Radius
      </label>
      <label className="point-radius-value">
        <span className="sr-only">Radius in km ({RADIUS_LIMITS.min}–{RADIUS_LIMITS.max})</span>
        <input type="number" inputMode="numeric" min={RADIUS_LIMITS.min} max={RADIUS_LIMITS.max} step={10}
          value={draft ?? String(radiusKm)} disabled={!radiusEnabled}
          onChange={event => change(event.target.value)} onBlur={commit}
          onKeyDown={event => { if (event.key === 'Enter') commit() }} />
        km
      </label>
      <button type="button" className="icon-button" onClick={onClear} aria-label="Clear selected point">✕</button>
    </div>
  )
}
