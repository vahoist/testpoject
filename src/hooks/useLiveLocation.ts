import { useCallback, useEffect, useRef, useState } from 'react'
import { followPoint, locationErrorText, type LocationFix } from '../lib/liveLocation'
import type { Point } from '../lib/geodesic'
import { LIVE_LOCATION } from '../config'

export interface LiveLocation {
  /** Browsers do not say whether there is a GPS chip, only whether they can be asked for a position (HTTPS only). */
  supported: boolean
  status: 'off' | 'locating' | 'live'
  fix: LocationFix | null
  /** The fix without GPS noise: changes only after a real move. */
  point: Point | null
  /** Live, but the browser reported an error after the last fix. */
  interrupted: boolean
  error: string | null
  start: () => void
  stop: () => void
  dismissError: () => void
}

interface State {
  status: LiveLocation['status']
  fix: LocationFix | null
  point: Point | null
  interrupted: boolean
  error: string | null
}

const OFF: State = { status: 'off', fix: null, point: null, interrupted: false, error: null }

/**
 * Follows the device position while switched on. The browser asks for permission on the first start().
 * `onLost` gets the last position when the browser ends the watch (permission withdrawn), not after stop().
 */
export function useLiveLocation(onFirstFix: (point: Point) => void, onLost: (last: Point) => void): LiveLocation {
  const supported = 'geolocation' in navigator && window.isSecureContext
  const [state, setState] = useState<State>(OFF)
  const watchId = useRef<number | null>(null)
  const firstFix = useRef(onFirstFix)
  const lost = useRef(onLost)
  useEffect(() => {
    firstFix.current = onFirstFix
    lost.current = onLost
  }, [onFirstFix, onLost])

  const clear = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current)
    watchId.current = null
  }, [])
  useEffect(() => clear, [clear])

  const stop = useCallback(() => {
    clear()
    setState(OFF)
  }, [clear])

  const start = useCallback(() => {
    clear()
    setState({ ...OFF, status: 'locating' })
    let last: Point | null = null
    const id = navigator.geolocation.watchPosition(position => {
      if (watchId.current !== id) return
      const { latitude, longitude, accuracy } = position.coords
      const fix = { latitude, longitude, accuracyM: accuracy, at: position.timestamp }
      const first = last === null
      const point = followPoint(last, fix)
      last = point
      setState({ status: 'live', fix, point, interrupted: false, error: null })
      if (first) {
        firstFix.current({ latitude, longitude })
      }
    }, error => {
      if (watchId.current !== id) return
      // A lost signal keeps the last position (its age is shown) and the watch goes on; anything else ends it.
      if (last && error.code !== error.PERMISSION_DENIED) {
        setState(previous => ({ ...previous, interrupted: true }))
        return
      }
      clear()
      setState({ ...OFF, error: locationErrorText(error.code) })
      if (last) lost.current(last)
    }, { enableHighAccuracy: true, timeout: LIVE_LOCATION.timeoutMs, maximumAge: 0 })
    watchId.current = id
  }, [clear])

  const dismissError = useCallback(() => setState(previous => ({ ...previous, error: null })), [])

  return { supported, ...state, start, stop, dismissError }
}
