import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { Point } from '../lib/geodesic'
import { anySignal, timeoutSignal } from '../lib/signals'
import { haversineKm } from '../lib/distance'
import { CATEGORY_LABEL, disambiguators, loadPlaceIndex, normalize, placeContext, placeLabel, type PlaceIndex } from '../lib/placeSearch'

interface Props {
  onSelect: (point: Point, label: string) => void
  onRefresh: () => void
  refreshing: boolean
}

interface SearchOption {
  id: string
  /** A bundled settlement, or a Nominatim (OpenStreetMap) result after Find. */
  source: 'local' | 'osm'
  title: string
  /** Latin form, shown after the title for settlements. */
  latin?: string
  detail: string
  /** Coordinates, only where another suggestion would look the same; kept on one line. */
  extra?: string
  label: string
  point: Point
}

const MAX_SUGGESTIONS = 8
const MAX_ADDRESS_RESULTS = 5
/** A Nominatim result with a settlement's name this close to it is the same place and is not listed twice. */
const SAME_PLACE_KM = 2

/** Drops Nominatim results that repeat a listed settlement (same name, within SAME_PLACE_KM). */
function withoutDuplicates(osm: SearchOption[], local: SearchOption[]): SearchOption[] {
  return osm.filter(result => !local.some(place =>
    normalize(place.title) === normalize(result.title) && haversineKm(place.point.latitude, place.point.longitude, result.point.latitude, result.point.longitude) < SAME_PLACE_KM))
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

type IndexState = 'idle' | 'loading' | 'ready' | 'error'

/**
 * Search, Find and Refresh in one bar on top of the map.
 * While typing, suggestions come from the bundled settlements list (nothing is sent anywhere). Find sends the text
 * to Nominatim once and lists up to five results; the public Nominatim server forbids autocomplete.
 * Keyboard and screen-reader behaviour follows the WAI-ARIA combobox pattern (list autocomplete, manual selection).
 */
export function PlaceSearch({ onSelect, onRefresh, refreshing }: Props) {
  const baseId = useId()
  const listboxId = `${baseId}-listbox`
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [index, setIndex] = useState<PlaceIndex | null>(null)
  const [indexState, setIndexState] = useState<IndexState>('idle')
  /** Settlements plus Nominatim results for the text Find was pressed with; cleared as soon as the text changes. */
  const [addressOptions, setAddressOptions] = useState<SearchOption[] | null>(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const controllerRef = useRef<AbortController | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const ensureIndex = () => {
    if (indexState === 'loading' || indexState === 'ready') return
    setIndexState('loading')
    loadPlaceIndex().then(loaded => {
      setIndex(loaded)
      setIndexState('ready')
    }, () => setIndexState('error'))
  }

  const { suggestions, moreCount, example } = useMemo(() => {
    if (!index) return { suggestions: [] as SearchOption[], moreCount: 0, example: '' }
    const { places, total } = index.match(query, MAX_SUGGESTIONS)
    // Same name, category, raion and hromada: only the coordinates tell them apart (#41).
    const extras = disambiguators(places)
    const options = places.map((place, position): SearchOption => ({
      id: `${baseId}-place-${position}`,
      source: 'local',
      title: place.name,
      latin: place.latin !== place.name ? place.latin : undefined,
      detail: `${CATEGORY_LABEL[place.category]} · ${placeContext(place)}`,
      extra: extras[position] ?? undefined,
      label: `${placeLabel(place)}${extras[position] ? `, ${extras[position]}` : ''}`,
      point: { latitude: place.latitude, longitude: place.longitude }
    }))
    // A narrowing example built from the first suggestion, e.g. "Білоусівка, Сумська".
    const first = places[0]
    return { suggestions: options, moreCount: total - places.length, example: first ? `${first.name}, ${first.oblast}` : '' }
  }, [index, query, baseId])

  const options = addressOptions ?? suggestions
  const expanded = open && options.length > 0
  const activeOption = expanded && activeIndex >= 0 ? options[activeIndex] : undefined

  useEffect(() => {
    if (activeOption) document.getElementById(activeOption.id)?.scrollIntoView?.({ block: 'nearest' })
  }, [activeOption])

  const typedEnough = query.trim().length >= 2
  const hint = (() => {
    if (status) return status
    if (!open || !typedEnough || addressOptions) return ''
    if (indexState === 'loading') return 'Loading the list of settlements…'
    if (indexState === 'error') return 'Suggestions are unavailable. Press Find to search.'
    if (index && suggestions.length === 0) return 'No settlement matches. Press Find to search addresses.'
    if (index && moreCount > 0) {
      return `${plural(moreCount, 'more settlement matches', 'more settlements match')}. Keep typing, or add the oblast after a comma (e.g. "${example}").`
    }
    return ''
  })()

  const close = () => {
    setOpen(false)
    setActiveIndex(-1)
  }

  const choose = (option: SearchOption) => {
    controllerRef.current?.abort()
    onSelect(option.point, option.label)
    setQuery(option.title)
    setAddressOptions(null)
    setStatus(`Selected ${option.label}`)
    close()
  }

  const onChange = (value: string) => {
    // A running Find belongs to the old text; its results must not replace the new suggestions.
    controllerRef.current?.abort()
    ensureIndex()
    setQuery(value)
    setAddressOptions(null)
    setStatus('')
    setOpen(true)
    setActiveIndex(-1)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const count = options.length
    switch (event.key) {
      case 'ArrowDown':
        if (!count) return
        event.preventDefault()
        setOpen(true)
        setActiveIndex(current => (expanded ? (current + 1) % count : 0))
        break
      case 'ArrowUp':
        if (!count) return
        event.preventDefault()
        setOpen(true)
        setActiveIndex(current => (expanded && current > 0 ? current - 1 : count - 1))
        break
      case 'Enter':
        // With a highlighted option, Enter picks it; otherwise the form submits (Find).
        if (activeOption) {
          event.preventDefault()
          choose(activeOption)
        }
        break
      case 'Escape':
        if (expanded) {
          event.preventDefault()
          close()
        } else if (query) {
          event.preventDefault()
          onChange('')
          setOpen(false)
        }
        break
      case 'Tab':
        close()
        break
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const text = query.trim()
    if (!text) return
    // Settlements already suggested for this text stay first; Find adds what OpenStreetMap knows (#41).
    const local = suggestions
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    close()
    setAddressOptions(null)
    setStatus('Searching…')
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search')
      url.searchParams.set('q', text)
      url.searchParams.set('format', 'jsonv2')
      url.searchParams.set('limit', String(MAX_ADDRESS_RESULTS))
      url.searchParams.set('countrycodes', 'ua')
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: anySignal([controller.signal, timeoutSignal(10_000)])
      })
      if (!response.ok) throw new Error(`search returned HTTP ${response.status}`)
      const results: unknown = await response.json()
      const found = (Array.isArray(results) ? results : []).flatMap((result, position): SearchOption[] => {
        const item = result as Record<string, unknown>
        const latitude = Number(item.lat)
        const longitude = Number(item.lon)
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return []
        const label = typeof item.display_name === 'string' && item.display_name ? item.display_name : text
        const [title, ...rest] = label.split(', ')
        return [{ id: `${baseId}-address-${position}`, source: 'osm', title, detail: rest.join(', '), label, point: { latitude, longitude } }]
      })
      if (controller.signal.aborted) return
      const osm = withoutDuplicates(found, local)
      if (!osm.length && !local.length) {
        setStatus('No place found. Use the map to select manually.')
        return
      }
      setAddressOptions([...local, ...osm])
      setOpen(true)
      setActiveIndex(0)
      // After a click or tap on Find, return focus so arrows/Enter work and blur closes the list.
      inputRef.current?.focus()
      const parts = [local.length ? plural(local.length, 'settlement', 'settlements') : '',
        osm.length ? `${plural(osm.length, 'result', 'results')} from OpenStreetMap` : 'nothing more from OpenStreetMap']
      setStatus(`${parts.filter(Boolean).join(' and ')}. Choose one.`.replace(/^./, first => first.toUpperCase()))
    } catch (error) {
      if (controller.signal.aborted) return
      const reason = `Place search unavailable${error instanceof Error ? `: ${error.message}` : ''}.`
      if (local.length) {
        // Keep the settlement suggestions usable when OpenStreetMap cannot be reached.
        setOpen(true)
        inputRef.current?.focus()
        setStatus(`${reason} Choose a settlement below or use the map.`)
      } else {
        setStatus(`${reason} Use the map to select manually.`)
      }
    }
  }

  return (
    <div className="search-bar">
      <form onSubmit={submit} role="search" className="search-row">
        <label htmlFor="place-search" className="sr-only">Find a place</label>
        <input
          id="place-search"
          ref={inputRef}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listboxId}
          aria-activedescendant={activeOption?.id}
          aria-describedby={`${baseId}-help`}
          value={query}
          onChange={event => onChange(event.target.value)}
          onFocus={ensureIndex}
          onKeyDown={onKeyDown}
          onBlur={close}
          placeholder="Search a settlement or address…"
          title="Suggestions come from a built-in list. Find sends the text to OpenStreetMap Nominatim."
          autoComplete="off"
          spellCheck={false}
        />
        <button type="submit" className="btn" disabled={!query.trim()}>Find</button>
        <button type="button" className="btn ghost" onClick={onRefresh} disabled={refreshing}
          aria-label="Refresh all sources now" title="Refresh all sources now">
          <span aria-hidden="true">⟳</span><span className="btn-text"> Refresh</span>
        </button>
      </form>
      <span id={`${baseId}-help`} className="sr-only">
        Settlement suggestions appear as you type. Use the up and down arrows to choose, Enter to select. Find searches addresses online.
      </span>
      <ul id={listboxId} role="listbox" className="place-listbox" hidden={!expanded}
        aria-label={addressOptions ? 'Search results' : 'Settlement suggestions'}>
        {expanded && options.map((option, position) => (
          <li
            key={option.id}
            id={option.id}
            role="option"
            aria-selected={position === activeIndex}
            className={`place-option${option.source === 'osm' && options[position - 1]?.source !== 'osm' ? ' osm-first' : ''}`}
            // Keep focus in the input so the list does not close before the click lands.
            onMouseDown={event => event.preventDefault()}
            onMouseEnter={() => setActiveIndex(position)}
            onClick={() => choose(option)}
          >
            <span className="place-title" lang={option.latin ? 'uk' : undefined}>
              {option.title}{option.latin && <span className="place-latin" lang="en"> · {option.latin}</span>}
            </span>
            {option.detail && (
              <span className="place-detail">
                {option.detail}{option.extra && <span className="place-coords"> · {option.extra}</span>}
              </span>
            )}
            {option.source === 'osm' && <span className="sr-only">, from OpenStreetMap</span>}
          </li>
        ))}
      </ul>
      <p className="sr-only" role="status" aria-live="polite">
        {expanded && !addressOptions ? `${options.length} ${options.length === 1 ? 'suggestion' : 'suggestions'}` : ''}
      </p>
      {hint && <p className="search-status" role="status">{hint}</p>}
    </div>
  )
}
