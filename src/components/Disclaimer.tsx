import { useState } from 'react'

/**
 * "Approximate data" note above the map. Desktop shows it in full; phones show the first sentence and a Details
 * button, so the map is not pushed down by four lines of text (#33). The first sentence is always visible.
 */
export function Disclaimer() {
  const [expanded, setExpanded] = useState(false)
  return (
    <div className={`warning-banner${expanded ? ' expanded' : ''}`} role="note">
      <p>
        <strong>Approximate data — not official.</strong>{' '}
        <span id="disclaimer-more" className="banner-more">
          Positions come from open-source reports (mapa.ua), not radar, and may be up to an hour old. Regional alerts:
          UkraineAlarm via Siren. Not a substitute for official alerts.
        </span>
      </p>
      <button type="button" className="banner-toggle" aria-expanded={expanded} aria-controls="disclaimer-more"
        onClick={() => setExpanded(value => !value)}>
        {expanded ? 'Less' : 'Details'}
      </button>
    </div>
  )
}
