import type { LiveLocation } from '../hooks/useLiveLocation'

interface Props {
  status: LiveLocation['status']
  onStart: () => void
  onStop: () => void
}

/** Turns following the device position on and off. */
export function LocateButton({ status, onStart, onStop }: Props) {
  const on = status !== 'off'
  const title = status === 'locating' ? 'Finding your location… (press to cancel)' : on ? 'Stop following my location' : 'Follow my location'
  return (
    <button type="button" className={`overlay locate-button ${status}`} aria-label="My location" aria-pressed={on}
      aria-busy={status === 'locating'} title={title} onClick={on ? onStop : onStart}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="6.5" />
        <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
        <path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" />
      </svg>
    </button>
  )
}
