import { useState } from 'react'
import { RADIUS_LIMITS } from '../config'

interface Props {
  radiusKm: number
  /** The chosen radius in km, or null for no radius. */
  onAnswer: (radiusKm: number | null) => void
}

/** Asked once, after the first successful location; later the radius is changed in the point chip. */
export function RadiusPrompt({ radiusKm, onAnswer }: Props) {
  const [value, setValue] = useState(String(radiusKm))
  return (
    <form className="radius-prompt" aria-label="Radius around your location"
      onSubmit={event => { event.preventDefault(); onAnswer(Math.round(Number(value))) }}>
      <label>
        Show a radius around your location?
        <span className="radius-prompt-value">
          <input type="number" inputMode="numeric" required min={RADIUS_LIMITS.min} max={RADIUS_LIMITS.max} step="any"
            aria-label={`Radius in km (${RADIUS_LIMITS.min}–${RADIUS_LIMITS.max})`}
            value={value} onChange={event => setValue(event.target.value)} />
          km
        </span>
      </label>
      <div className="radius-prompt-buttons">
        <button type="submit" className="btn">Show radius</button>
        <button type="button" className="btn ghost" onClick={() => onAnswer(null)}>No radius</button>
      </div>
    </form>
  )
}
