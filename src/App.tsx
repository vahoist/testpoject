import { useCallback, useMemo, useState } from 'react'
import { sirenAdapter } from './sources/siren'
import { mapaAdapter } from './sources/mapa'
import { useAlertFeed } from './hooks/useAlertFeed'
import { usePersistentBoolean, usePersistentNumber } from './hooks/usePersistentState'
import { useDistanceRows, type SortMode } from './hooks/useDistanceRows'
import type { Point } from './lib/geodesic'
import type { SourceSnapshot } from './types'
import { AlertMap } from './components/AlertMap'
import { PlaceSearch } from './components/PlaceSearch'
import { AlertTable } from './components/AlertTable'
import { AirObjectTable } from './components/AirObjectTable'
import { ControlsPanel } from './components/ControlsPanel'
import { CATEGORY_SYMBOLS } from './components/symbols'
import { AIR_REFRESH_LIMITS, RADIUS_LIMITS, REFRESH_LIMITS, TRAJECTORY_LIMITS } from './config'

const EMPTY: never[] = []

function statusText(snapshot: SourceSnapshot | null, online: boolean): string {
  if (!online) return 'Offline'
  switch (snapshot?.sourceStatus) {
    case 'live': return 'Live'
    case 'stale': return 'Stale'
    case 'unavailable': return 'Unavailable'
    default: return 'Checking'
  }
}

function App() {
  const [airRefreshSeconds, setAirRefreshSeconds] = usePersistentNumber(
    'air-refresh-seconds', AIR_REFRESH_LIMITS.default, Math.max(AIR_REFRESH_LIMITS.min, mapaAdapter.minRefreshSeconds), AIR_REFRESH_LIMITS.max)
  const [refreshSeconds, setRefreshSeconds] = usePersistentNumber(
    'refresh-seconds', REFRESH_LIMITS.default, Math.max(REFRESH_LIMITS.min, sirenAdapter.minRefreshSeconds), REFRESH_LIMITS.max)
  const [radiusKm, setRadiusKm] = usePersistentNumber('radius-km', RADIUS_LIMITS.default, RADIUS_LIMITS.min, RADIUS_LIMITS.max)
  const [trajectoryKm, setTrajectoryKm] = usePersistentNumber(
    'trajectory-km', TRAJECTORY_LIMITS.default, TRAJECTORY_LIMITS.min, TRAJECTORY_LIMITS.max)
  const [radiusEnabled, setRadiusEnabled] = usePersistentBoolean('radius-enabled', true)
  const [scaleEnabled, setScaleEnabled] = usePersistentBoolean('scale-enabled', false)
  const [showStale, setShowStale] = usePersistentBoolean('show-stale-air-objects', false)
  const [selectedPoint, setSelectedPoint] = useState<Point | null>(null)
  const [sortMode, setSortMode] = useState<SortMode>('distance-asc')
  const [pointAnnouncement, setPointAnnouncement] = useState('')

  const regions = useAlertFeed(sirenAdapter, refreshSeconds, 'Regional alerts')
  const air = useAlertFeed(mapaAdapter, airRefreshSeconds, 'Air objects')
  const online = regions.online

  const allAirObjects = air.snapshot?.targets ?? EMPTY
  const visibleAirObjects = useMemo(
    () => showStale ? allAirObjects : allAirObjects.filter(object => !object.isStale),
    [allAirObjects, showStale]
  )
  const staleHiddenCount = allAirObjects.length - visibleAirObjects.length

  const regionRows = useDistanceRows(regions.snapshot?.targets ?? EMPTY, regions.snapshot?.receivedAt ?? '', selectedPoint, sortMode)
  const airRows = useDistanceRows(visibleAirObjects, air.snapshot?.receivedAt ?? '', selectedPoint, sortMode)

  const selectPoint = useCallback((point: Point, label?: string) => {
    setSelectedPoint(point)
    setPointAnnouncement(`Selected point set to ${label ?? `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`}`)
  }, [])

  const clearPoint = () => {
    setSelectedPoint(null)
    setPointAnnouncement('Selected point cleared')
  }

  const { refresh: refreshRegions } = regions
  const { refresh: refreshAir } = air
  const refreshAll = useCallback(() => {
    void refreshRegions()
    void refreshAir()
  }, [refreshRegions, refreshAir])

  return (
    <main>
      <header className="app-header">
        <div>
          <p className="eyebrow">Open information view</p>
          <h1>Ukraine Air Alert Map</h1>
        </div>
        <div className="status-pills">
          <div className={`status-pill ${online ? air.snapshot?.sourceStatus ?? 'unavailable' : 'unavailable'}`} role="status">
            <span className="status-dot" />Air objects: {statusText(air.snapshot, online)}
          </div>
          <div className={`status-pill ${online ? regions.snapshot?.sourceStatus ?? 'unavailable' : 'unavailable'}`} role="status">
            <span className="status-dot" />Regional alerts: {statusText(regions.snapshot, online)}
          </div>
        </div>
      </header>

      <section className="warning-banner" role="note">
        <strong>Approximate data — not official.</strong> Air-object positions come from mapa.ua's analysis of open-source
        monitoring reports, not from radar, and may be minutes to hours old. Regional alerts come from UkraineAlarm via Siren.
        This app is informational only and is not a substitute for official alerts or emergency instructions.
      </section>

      {!online && (
        <p className="source-warning" role="alert">
          You are offline. Cached app files are available, but data cannot be refreshed; any data shown is not live.
        </p>
      )}

      <div className="app-grid">
        <section className="map-column" aria-label="Map">
          <PlaceSearch onSelect={selectPoint} />
          <div className="map-wrap">
            <AlertMap
              regions={regions.snapshot?.targets ?? EMPTY}
              airObjects={visibleAirObjects}
              selectedPoint={selectedPoint}
              onSelect={selectPoint}
              radiusEnabled={radiusEnabled}
              radiusKm={radiusKm}
              scaleEnabled={scaleEnabled}
              trajectoryKm={trajectoryKm}
            />
            {selectedPoint && (
              <button className="clear-point" type="button" onClick={clearPoint}>Clear selected point</button>
            )}
          </div>
          <p className="map-legend" aria-label="Map legend">
            {Object.entries(CATEGORY_SYMBOLS).map(([category, symbol]) => (
              <span key={category}><span className={`type-badge air-${category}`} aria-hidden="true">{symbol.letter}</span> {symbol.name}</span>
            ))}
            <span><span className="type-badge region" aria-hidden="true">⚠</span> Alert region (oblast-centre reference)</span>
            <span><span className="legend-line" aria-hidden="true" /> Trajectory ({trajectoryKm} km along source heading)</span>
          </p>
          {selectedPoint && (
            <p className="selected-point">
              Selected point: {selectedPoint.latitude.toFixed(4)}, {selectedPoint.longitude.toFixed(4)}
              {radiusEnabled ? ` · radius ${radiusKm} km` : ''}
            </p>
          )}
        </section>

        <ControlsPanel
          airRefreshSeconds={airRefreshSeconds} setAirRefreshSeconds={setAirRefreshSeconds}
          refreshSeconds={refreshSeconds} setRefreshSeconds={setRefreshSeconds}
          radiusKm={radiusKm} setRadiusKm={setRadiusKm}
          trajectoryKm={trajectoryKm} setTrajectoryKm={setTrajectoryKm}
          radiusEnabled={radiusEnabled} setRadiusEnabled={setRadiusEnabled}
          scaleEnabled={scaleEnabled} setScaleEnabled={setScaleEnabled}
          showStale={showStale} setShowStale={setShowStale}
          sources={[
            { title: 'Air objects — mapa.ua', snapshot: air.snapshot, note: 'Fetched directly by your browser. The feed is approximate; each object keeps the time of its last report.' },
            { title: 'Regional alerts — Siren', snapshot: regions.snapshot, note: 'Copied from Siren by a scheduled GitHub Actions job. It is requested every 5 minutes, but GitHub often runs it much less often, so check the fetch time above. Polling slows down automatically after errors.' }
          ]}
          loading={air.loading || regions.loading}
          onRefresh={refreshAll}
        />
      </div>

      <AirObjectTable
        rows={airRows}
        snapshot={air.snapshot}
        hasPoint={selectedPoint !== null}
        sortMode={sortMode}
        setSortMode={setSortMode}
        showStale={showStale}
        staleHiddenCount={staleHiddenCount}
      />

      <AlertTable
        rows={regionRows}
        snapshot={regions.snapshot}
        loading={regions.loading}
        hasPoint={selectedPoint !== null}
        sortMode={sortMode}
        setSortMode={setSortMode}
      />

      <footer>
        <p>
          Map tiles and reference points: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL 1.0).
          Air objects: <a href="https://mapa.ua/">mapa.ua</a> (approximate, open-source analysis).
          Regional alerts: <a href="https://github.com/PaulAnnekov/uasiren">Siren</a> / UkraineAlarm.
        </p>
        <p className="sr-only" aria-live="polite">{pointAnnouncement}</p>
        <p className="sr-only" aria-live="polite">{air.announcement}</p>
        <p className="sr-only" aria-live="polite">{regions.announcement}</p>
      </footer>
    </main>
  )
}

export default App
