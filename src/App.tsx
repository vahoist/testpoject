import { useCallback, useState } from 'react'
import { sirenAdapter } from './sources/siren'
import { useAlertFeed } from './hooks/useAlertFeed'
import { usePersistentBoolean, usePersistentNumber } from './hooks/usePersistentState'
import { useDistanceRows, type SortMode } from './hooks/useDistanceRows'
import type { Point } from './lib/geodesic'
import { AlertMap } from './components/AlertMap'
import { PlaceSearch } from './components/PlaceSearch'
import { AlertTable } from './components/AlertTable'
import { ControlsPanel } from './components/ControlsPanel'
import { RADIUS_LIMITS, REFRESH_LIMITS, TRAJECTORY_LIMITS } from './config'

const adapter = sirenAdapter

function App() {
  const [refreshSeconds, setRefreshSeconds] = usePersistentNumber(
    'refresh-seconds', REFRESH_LIMITS.default, Math.max(REFRESH_LIMITS.min, adapter.minRefreshSeconds), REFRESH_LIMITS.max)
  const [radiusKm, setRadiusKm] = usePersistentNumber('radius-km', RADIUS_LIMITS.default, RADIUS_LIMITS.min, RADIUS_LIMITS.max)
  const [trajectoryKm, setTrajectoryKm] = usePersistentNumber(
    'trajectory-km', TRAJECTORY_LIMITS.default, TRAJECTORY_LIMITS.min, TRAJECTORY_LIMITS.max)
  const [radiusEnabled, setRadiusEnabled] = usePersistentBoolean('radius-enabled', true)
  const [scaleEnabled, setScaleEnabled] = usePersistentBoolean('scale-enabled', false)
  const [selectedPoint, setSelectedPoint] = useState<Point | null>(null)
  const [sortMode, setSortMode] = useState<SortMode>('distance-asc')

  const { snapshot, loading, refresh, announcement, online, setAnnouncement } = useAlertFeed(adapter, refreshSeconds)
  const rows = useDistanceRows(snapshot?.targets ?? EMPTY, snapshot?.receivedAt ?? '', selectedPoint, sortMode)

  const selectPoint = useCallback((point: Point, label?: string) => {
    setSelectedPoint(point)
    setAnnouncement(`Selected point set to ${label ?? `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`}`)
  }, [setAnnouncement])

  const clearPoint = () => {
    setSelectedPoint(null)
    setAnnouncement('Selected point cleared')
  }

  const status = snapshot?.sourceStatus
  const statusText = !online ? 'Offline'
    : status === 'live' ? 'Live snapshot'
      : status === 'stale' ? 'Stale data'
        : status === 'unavailable' ? 'Source unavailable' : 'Checking source'

  return (
    <main>
      <header className="app-header">
        <div>
          <p className="eyebrow">Open information view</p>
          <h1>Ukraine Air Alert Map</h1>
        </div>
        <div className={`status-pill ${online ? status ?? 'unavailable' : 'unavailable'}`} role="status">
          <span className="status-dot" />
          {statusText}
        </div>
      </header>

      <section className="warning-banner" role="note">
        <strong>Regional alerts only — no individual air-target tracking.</strong> The selected public source reports
        regional air alerts; it does not provide verified aircraft positions, target identities, or trajectories.
        This app is informational only and is not a substitute for official alerts or emergency instructions.
      </section>

      {!online && (
        <p className="source-warning" role="alert">
          You are offline. Cached app files are available, but alert data cannot be refreshed; any data shown is not live.
        </p>
      )}

      <div className="app-grid">
        <section className="map-column" aria-label="Map">
          <PlaceSearch onSelect={selectPoint} />
          <div className="map-wrap">
            <AlertMap
              targets={snapshot?.targets ?? EMPTY}
              selectedPoint={selectedPoint}
              onSelect={selectPoint}
              radiusEnabled={radiusEnabled}
              radiusKm={radiusKm}
              scaleEnabled={scaleEnabled}
            />
            {selectedPoint && (
              <button className="clear-point" type="button" onClick={clearPoint}>Clear selected point</button>
            )}
          </div>
          {selectedPoint && (
            <p className="selected-point">
              Selected point: {selectedPoint.latitude.toFixed(4)}, {selectedPoint.longitude.toFixed(4)}
              {radiusEnabled ? ` · radius ${radiusKm} km` : ''}
            </p>
          )}
        </section>

        <ControlsPanel
          refreshSeconds={refreshSeconds} setRefreshSeconds={setRefreshSeconds}
          radiusKm={radiusKm} setRadiusKm={setRadiusKm}
          trajectoryKm={trajectoryKm} setTrajectoryKm={setTrajectoryKm}
          radiusEnabled={radiusEnabled} setRadiusEnabled={setRadiusEnabled}
          scaleEnabled={scaleEnabled} setScaleEnabled={setScaleEnabled}
          snapshot={snapshot} loading={loading} onRefresh={() => void refresh()}
        />
      </div>

      <AlertTable
        rows={rows}
        snapshot={snapshot}
        loading={loading}
        hasPoint={selectedPoint !== null}
        sortMode={sortMode}
        setSortMode={setSortMode}
      />

      <footer>
        <p>
          Map tiles and reference points: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL 1.0).
          Alert data: <a href="https://github.com/PaulAnnekov/uasiren">Siren</a> / UkraineAlarm.
        </p>
        <p className="sr-only" aria-live="polite">{announcement}</p>
      </footer>
    </main>
  )
}

const EMPTY: never[] = []

export default App
