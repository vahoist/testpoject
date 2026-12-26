import { MOBILE_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import { usePersistentChoice } from '../hooks/usePersistentState'

interface Props {
  headerShown: boolean
  setHeaderShown: (shown: boolean) => void
}

/**
 * "Approximate data" bar above the map. It collapses to its first sentence but never disappears (data rule), so it
 * also holds the button that hides the site header and brings it back (#44). Phones start collapsed (#33).
 */
export function Disclaimer({ headerShown, setHeaderShown }: Props) {
  const [expanded, setExpanded] = usePersistentChoice('section-disclaimer', !useMediaQuery(MOBILE_QUERY))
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
        aria-label={expanded ? 'Hide disclaimer details' : 'Details about approximate data'}
        onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Hide' : 'Details'}
      </button>
      <button type="button" className="banner-toggle" aria-expanded={headerShown} aria-controls="app-header"
        aria-label={headerShown ? 'Hide header' : 'Show header'} onClick={() => setHeaderShown(!headerShown)}>
        <span className="chip-long">{headerShown ? 'Hide header' : 'Show header'}</span>
        <span className="chip-short">Header</span> {headerShown ? '▴' : '▾'}
      </button>
    </div>
  )
}
