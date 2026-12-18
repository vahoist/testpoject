import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Circle, MapContainer, Marker, Popup, ScaleControl, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { fetchSirenSnapshot } from './sources/siren'
import { haversineKm } from './lib/distance'
import { getTrend, type Trend } from './lib/trends'
import { isObservationStale } from './lib/freshness'

type SortMode = 'distance-asc' | 'distance-desc' | 'type'

const DEFAULT_REFRESH = 300
const MIN_REFRESH = 60
const MAX_REFRESH = 900
const DEFAULT_RADIUS = 100
const MIN_RADIUS = 10
const MAX_RADIUS = 1000
const DEFAULT_TRAJECTORY = 25
const MIN_TRAJECTORY = 5
const MAX_TRAJECTORY = 500

const selectedIcon = L.divIcon({
  className: 'selected-point-icon',
  html: '<span aria-hidden="true"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9]
})

const targetIcon = L.divIcon({
  className: 'target-icon',
  html: '<span aria-label="Air alert region" title="Air alert region">⚠</span>',
  iconSize: [34, 34],
  iconAnchor: [17, 17]
})

interface Point { latitude: number; longitude: number }

function MapClickHandler({ onSelect }: { onSelect: (point: Point) => void }) {
  useMapEvents({
    click(event) {
      onSelect({ latitude: event.latlng.lat, longitude: event.latlng.lng })
    }
  })
  return null
}

function readStoredNumber(key: string, fallback: number, minimum: number, maximum: number): number {
  const value = Number(localStorage.getItem(key))
  return Number.isFinite(value) && value >= minimum && value <= maximum ? value : fallback
}

function formatTime(value: string | null): string {
  if (!value) return 'Unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleString()
}

function App() {
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof fetchSirenSnapshot>> | null>(null)
  const [selectedPoint, setSelectedPoint] = useState<Point | null>(null)
  const [search, setSearch] = useState('')
  const [searchStatus, setSearchStatus] = useState('')
  const [refreshSeconds, setRefreshSeconds] = useState(() =>
    readStoredNumber('refresh-seconds', DEFAULT_REFRESH, MIN_REFRESH, MAX_REFRESH)
  )
  const [radiusKm, setRadiusKm] = useState(() =>
    readStoredNumber('radius-km', DEFAULT_RADIUS, MIN_RADIUS, MAX_RADIUS)
  )
  const [trajectoryKm, setTrajectoryKm] = useState(() =>
    readStoredNumber('trajectory-km', DEFAULT_TRAJECTORY, MIN_TRAJECTORY, MAX_TRAJECTORY)
  )
  const [radiusEnabled, setRadiusEnabled] = useState(() => localStorage.getItem('radius-enabled') !== 'false')
  const [scaleEnabled, setScaleEnabled] = useState(() => localStorage.getItem('scale-enabled') === 'true')
  const [sortMode, setSortMode] = useState<SortMode>('distance-asc')
  const [loading, setLoading] = useState(false)
  const [liveUpdate, setLiveUpdate] = useState('')
  const previousDistances = useRef<Map<string, number>>(new Map())
  const requestInFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (requestInFlight.current) return
    requestInFlight.current = true
    setLoading(true)
    try {
      const result = await fetchSirenSnapshot(new AbortController().signal)
      setSnapshot(previous => {
        if (result.sourceStatus === 'unavailable') {
          setLiveUpdate('Source refresh failed')
          return previous ? { ...previous, sourceStatus: 'unavailable', sourceError: result.sourceError } : result
        }
        setLiveUpdate(result.receivedAt
          ? `Source refreshed at ${new Date(result.receivedAt).toLocaleTimeString()}`
          : 'Source refreshed')
        return result
      })
    } finally {
      requestInFlight.current = false
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    let interval: number | undefined
    const start = () => {
      if (document.visibilityState === 'visible') {
        interval = window.setInterval(() => void refresh(), refreshSeconds * 1000)
      }
    }
    const stop = () => {
      if (interval) window.clearInterval(interval)
    }
    const handleVisibility = () => {
      stop()
      if (document.visibilityState === 'visible') void refresh()
      start()
    }
    start()
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [refresh, refreshSeconds])

  useEffect(() => {
    localStorage.setItem('refresh-seconds', String(refreshSeconds))
  }, [refreshSeconds])
  useEffect(() => {
    localStorage.setItem('radius-km', String(radiusKm))
  }, [radiusKm])
  useEffect(() => {
    localStorage.setItem('trajectory-km', String(trajectoryKm))
  }, [trajectoryKm])
  useEffect(() => {
    localStorage.setItem('radius-enabled', String(radiusEnabled))
  }, [radiusEnabled])
  useEffect(() => {
    localStorage.setItem('scale-enabled', String(scaleEnabled))
  }, [scaleEnabled])

  const selectPoint = useCallback((point: Point) => {
    setSelectedPoint(point)
    setLiveUpdate(`Selected point set to ${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`
    )
  }, [])

  const clearPoint = () => {
    setSelectedPoint(null)
    setLiveUpdate('Selected point cleared')
  }

  const searchPlace = async (event: FormEvent) => {
    event.preventDefault()
    const query = search.trim()
    if (!query) return
    setSearchStatus('Searching…')
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search')
      url.searchParams.set('q', `${query}, Ukraine`)
      url.searchParams.set('format', 'jsonv2')
      url.searchParams.set('limit', '1')
      url.searchParams.set('countrycodes', 'ua')
      const response = await fetch(url, {
        headers: { Accept: 'application/json' }
      })
      if (!response.ok) throw new Error(`Search returned HTTP ${response.status}`)
      const results = await response.json() as Array<{ lat: string; lon: string; display_name: string }>
      if (!results.length) {
        setSearchStatus('No place found. Use the map to select manually.')
        return
      }
      const result = results[0]
      const latitude = Number(result.lat)
      const longitude = Number(result.lon)
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        setSearchStatus('The search result did not contain valid coordinates.')
        return
      }
      selectPoint({ latitude, longitude })
      setSearchStatus(`Selected ${result.display_name}`)
    } catch (error) {
      setSearchStatus(error instanceof Error
        ? `Place search unavailable: ${error.message}`
        : 'Place search unavailable. Use the map to select manually.')
    }
  }

  const rows = useMemo(() => {
    const targets = snapshot?.targets ?? []
    const snapshotIsStale = snapshot?.receivedAt ? isObservationStale(snapshot.receivedAt) : false
    const next = targets.map(target => {
      const distance = selectedPoint && target.latitude !== null && target.longitude !== null
        ? haversineKm(selectedPoint.latitude, selectedPoint.longitude, target.latitude, target.longitude)
        : null
      const previous = target.id ? previousDistances.current.get(target.id) : undefined
      let trend: Trend = 'none'
      if (distance !== null && target.locationKind === 'target') {
        trend = getTrend(distance, previous)
        previousDistances.current.set(target.id, distance)
      }
      return { target, distance, trend, isStale: target.isStale || snapshotIsStale }
    })
    return next.sort((a, b) => {
      if (sortMode === 'type') return (a.target.type ?? '').localeCompare(b.target.type ?? '')
      if (a.distance === null) return 1
      if (b.distance === null) return -1
      return sortMode === 'distance-asc' ? a.distance - b.distance : b.distance - a.distance
    })
  }, [snapshot, selectedPoint, sortMode])

  return (
    <main>
      <header className="app-header">
        <div>
          <p className="eyebrow">Open information view</p>
          <h1>Ukraine Air Alert Map</h1>
        </div>
        <div className={`status-pill ${snapshot?.sourceStatus ?? 'unavailable'}`} role="status">
          <span className="status-dot" />
          {snapshot?.sourceStatus === 'live' ? 'Source reachable' :
            snapshot?.sourceStatus === 'stale' ? 'Stale data' :
              snapshot?.sourceStatus === 'unavailable' ? 'Source unavailable' : 'Checking source'}
        </div>
      </header>

      <section className="warning-banner" role="note">
        <strong>Regional alerts only — no individual air-target tracking.</strong> The selected public source reports
        regional air alerts; it does not provide verified aircraft positions, target identities, or trajectories.
        This app is informational only and is not a substitute for official alerts or emergency instructions.
      </section>

      <div className="app-grid">
        <section className="map-column" aria-label="Map">
          <div className="search-bar">
            <form onSubmit={searchPlace} role="search">
              <label htmlFor="place-search">Find a place</label>
              <div className="search-row">
                <input
                  id="place-search"
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="City or place in Ukraine"
                />
                <button type="submit" disabled={!search.trim()}>Search</button>
              </div>
            </form>
            {searchStatus && <p className="search-status" role="status">{searchStatus}</p>}
          </div>

          <div className="map-wrap">
            <MapContainer
              center={[49.0, 31.5]}
              zoom={6}
              minZoom={5}
              maxZoom={18}
              scrollWheelZoom
              aria-label="Map of Ukraine"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {scaleEnabled && <ScaleControl imperial={false} position="bottomleft" />}
              <MapClickHandler onSelect={selectPoint} />
              {selectedPoint && (
                <>
                  <Marker position={[selectedPoint.latitude, selectedPoint.longitude]} icon={selectedIcon}>
                    <Popup>Selected point</Popup>
                  </Marker>
                  {radiusEnabled && (
                    <Circle
                      center={[selectedPoint.latitude, selectedPoint.longitude]}
                      radius={radiusKm * 1000}
                      pathOptions={{ color: '#1565c0', fillColor: '#64b5f6', fillOpacity: 0.12, weight: 3 }}
                    >
                      <Popup>{radiusKm} km selected-point radius</Popup>
                    </Circle>
                  )}
                </>
              )}
              {snapshot?.targets.map(target =>
                target.latitude !== null && target.longitude !== null ? (
                  <Marker key={target.id} position={[target.latitude, target.longitude]} icon={targetIcon}>
                    <Popup>
                      <strong>{target.displayName}</strong><br />
                      Type: {target.type}<br />
                      Administrative alert-region reference only<br />
                      Source: {target.source}<br />
                      Observed: {formatTime(target.observedAt)}
                    </Popup>
                  </Marker>
                ) : null
              )}
            </MapContainer>
            {selectedPoint && (
              <button className="clear-point" type="button" onClick={clearPoint}>Clear selected point</button>
            )}
          </div>
        </section>

        <aside className="controls" aria-label="Map and refresh settings">
          <details open>
            <summary>Controls</summary>
            <div className="control-grid">
              <label>
                Refresh interval
                <input type="range" min={MIN_REFRESH} max={MAX_REFRESH} step={5}
                  value={refreshSeconds}
                  onChange={event => setRefreshSeconds(Number(event.target.value))} />
                <span>{refreshSeconds} seconds</span>
              </label>
              <label>
                Radius circle
                <input type="range" min={MIN_RADIUS} max={MAX_RADIUS} step={10}
                  value={radiusKm}
                  disabled={!radiusEnabled}
                  onChange={event => setRadiusKm(Number(event.target.value))} />
                <span>{radiusKm} km</span>
              </label>
              <label>
                Trajectory length
                <input type="range" min={MIN_TRAJECTORY} max={MAX_TRAJECTORY} step={5}
                  value={trajectoryKm}
                  onChange={event => setTrajectoryKm(Number(event.target.value))} />
                <span>{trajectoryKm} km (unavailable: no target direction)</span>
              </label>
              <label className="check-row">
                <input type="checkbox" checked={radiusEnabled}
                  onChange={event => setRadiusEnabled(event.target.checked)} />
                Show radius circle
              </label>
              <label className="check-row">
                <input type="checkbox" checked={scaleEnabled}
                  onChange={event => setScaleEnabled(event.target.checked)} />
                Show map scale in kilometers
              </label>
            </div>
          </details>
          <div className="source-info">
            <strong>Source status</strong>
            <p>{snapshot?.sourceError ?? (snapshot ? 'No source error' : 'Connecting')}</p>
            <dl>
              <dt>Last source observation</dt>
              <dd>{formatTime(snapshot?.sourceObservedAt ?? null)}</dd>
              <dt>Last successful update</dt>
              <dd>{formatTime(snapshot?.receivedAt ?? null)}</dd>
            </dl>
            <p className="source-rate-note">The public feed is fetched by GitHub Actions about every 5 minutes. This setting controls how often this page checks its published snapshot; it does not increase upstream update frequency.</p>
            <button type="button" onClick={() => void refresh()} disabled={loading}>
              {loading ? 'Refreshing…' : 'Refresh now'}
            </button>
          </div>
        </aside>
      </div>

      <section className="distance-section" aria-labelledby="distance-heading">
        <div className="table-heading">
          <div>
            <h2 id="distance-heading">Active air-alert regions</h2>
            <p className="alert-count">
              {snapshot?.sourceStatus === 'live' ? `${rows.length} active region alert${rows.length === 1 ? '' : 's'} reported` : 'Alert count unavailable'}
            </p>
            <p>
              This source reports regional alert status only, not individual air targets. Map points and distances
              refer to administrative region centers, never aircraft positions.
            </p>
          </div>
          <label>
            <span>Distance to source</span>
            <select value={sortMode} onChange={event => setSortMode(event.target.value as SortMode)}
              disabled={!selectedPoint}>
              <option value="distance-asc">Ascending</option>
              <option value="distance-desc">Descending</option>
              <option value="type">Target type</option>
            </select>
          </label>
        </div>

        {loading && <p className="loading" role="status">Refreshing source…</p>}
        {(snapshot?.sourceStatus === 'stale' || (snapshot?.receivedAt && isObservationStale(snapshot.receivedAt))) && (
          <p className="stale-warning" role="alert">Stale data: the last successful source update or observation timestamp exceeds the 15-minute freshness threshold.</p>
        )}
        {snapshot?.sourceStatus === 'unavailable' && (
          <p className="source-warning" role="alert">
            Source unavailable. The last valid data remains visible if available; no substitute data is shown.
          </p>
        )}

        {rows.length === 0 ? (
          <p className="empty-state">
            {snapshot?.sourceStatus === 'unavailable'
              ? 'No current regional alert data is available from the source. This source does not provide individual target positions.'
              : snapshot?.sourceStatus === 'live'
                ? 'The source currently lists no active regional alerts. It does not provide individual target positions.'
                : 'Waiting for regional alert data from the source.'}
          </p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Region / name</th>
                  <th>Source</th>
                  <th>Observation</th>
                  <th>Freshness</th>
                  <th>Distance</th>
                  <th>Trend</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ target, distance, trend, isStale }) => (
                  <tr key={target.id} className={trend}>
                    <td><span aria-hidden="true">⚠</span> {target.type ?? 'Unknown'}</td>
                    <td>{target.displayName}</td>
                    <td><a href={target.sourceUrl} target="_blank" rel="noreferrer">Siren wrapper</a></td>
                    <td>{formatTime(target.observedAt)}</td>
                    <td>{isStale ? 'Stale' : target.observedAt ? 'Timestamp available' : 'Time unavailable'}</td>
                    <td>{distance !== null ? `${distance.toFixed(1)} km` : 'Unavailable'}</td>
                    <td>{target.locationKind === 'target'
                      ? trend === 'decreased' ? '↓ Decreased' :
                        trend === 'increased' ? '↑ Increased' :
                          trend === 'unchanged' ? '— Unchanged' : '— No previous observation'
                      : '— Not provided by source'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer>
        <p>
          Map tiles: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.
          Region reference locations: ua-geo/KATOTTG and OSM-derived points; ODbL 1.0.
        </p>
        <p className="sr-only" aria-live="polite">{liveUpdate}</p>
      </footer>
    </main>
  )
}

export default App
