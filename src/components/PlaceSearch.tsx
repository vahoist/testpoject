import { useRef, useState, type FormEvent } from 'react'
import type { Point } from '../lib/geodesic'
import { anySignal, timeoutSignal } from '../lib/signals'

interface Props {
  onSelect: (point: Point, label: string) => void
}

export function PlaceSearch({ onSelect }: Props) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const controllerRef = useRef<AbortController | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const text = query.trim()
    if (!text) return
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setStatus('Searching…')
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search')
      url.searchParams.set('q', text)
      url.searchParams.set('format', 'jsonv2')
      url.searchParams.set('limit', '1')
      url.searchParams.set('countrycodes', 'ua')
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: anySignal([controller.signal, timeoutSignal(10_000)])
      })
      if (!response.ok) throw new Error(`search returned HTTP ${response.status}`)
      const results: unknown = await response.json()
      const first = Array.isArray(results) ? results[0] as Record<string, unknown> | undefined : undefined
      if (!first) {
        setStatus('No place found. Use the map to select manually.')
        return
      }
      const latitude = Number(first.lat)
      const longitude = Number(first.lon)
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        setStatus('The search result did not contain valid coordinates.')
        return
      }
      const label = typeof first.display_name === 'string' ? first.display_name : text
      onSelect({ latitude, longitude }, label)
      setStatus(`Selected ${label}`)
    } catch (error) {
      if (controller.signal.aborted) return
      setStatus(`Place search unavailable${error instanceof Error ? `: ${error.message}` : ''}. Use the map to select manually.`)
    }
  }

  return (
    <div className="search-bar">
      <form onSubmit={submit} role="search">
        <label htmlFor="place-search">Find a place</label>
        <div className="search-row">
          <input
            id="place-search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="City or place in Ukraine"
            autoComplete="off"
          />
          <button type="submit" disabled={!query.trim()}>Search</button>
        </div>
      </form>
      {status && <p className="search-status" role="status">{status}</p>}
      <p className="search-note">Search text is sent to OpenStreetMap Nominatim.</p>
    </div>
  )
}
