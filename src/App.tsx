import { useCallback, useMemo, useState } from 'react'
import { sirenAdapter } from './sources/siren'
import { mapaAdapter, statusCounts } from './sources/mapa'
import { useAlertFeed } from './hooks/useAlertFeed'
import { usePersistentBoolean, usePersistentNumber } from './hooks/usePersistentState'
import { useDistanceRows, type SortMode } from './hooks/useDistanceRows'
import { useNow } from './hooks/useNow'
import { useLiveLocation } from './hooks/useLiveLocation'
import type { Point } from './lib/geodesic'
import { arrivalMinutes } from './lib/arrival'
import { aggregateOblastAlerts } from './lib/regionAlerts'
import type { TargetObservation } from './types'
import { AlertMap, type FitRequest, type FocusRequest } from './components/AlertMap'
import { PlaceSearch } from './components/PlaceSearch'
import { AirObjectTable } from './components/AirObjectTable'
import { MapControls } from './components/MapControls'
import { TargetsPanel } from './components/TargetsPanel'
import { StatusCard } from './components/StatusCard'
import { Legend } from './components/Legend'
import { AlertsChip } from './components/AlertsChip'
import { PointChip } from './components/PointChip'
import { LocateButton } from './components/LocateButton'
import { RadiusPrompt } from './components/RadiusPrompt'
import { Disclaimer } from './components/Disclaimer'
import { CATEGORY_NAMES } from './components/symbols'
import { formatUtc } from './components/format'
import { AIR_REFRESH_LIMITS, RADIUS_LIMITS, REFRESH_LIMITS, TRAJECTORY_LIMITS } from './config'

const EMPTY: never[] = []
type Category = NonNullable<TargetObservation['category']>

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
  const [showInactive, setShowInactive] = usePersistentBoolean('show-inactive-air-objects', true)
  const [showAir, setShowAir] = usePersistentBoolean('layer-air', true)
  const [showTrails, setShowTrails] = usePersistentBoolean('layer-trails', true)
  const [showTrajectories, setShowTrajectories] = usePersistentBoolean('layer-trajectories', true)
  const [showRegions, setShowRegions] = usePersistentBoolean('layer-regions', true)
  const [headerShown, setHeaderShown] = usePersistentBoolean('section-header', true)
  const [legendOpen, setLegendOpen] = usePersistentBoolean('section-legend', true)
  const [statusOpen, setStatusOpen] = usePersistentBoolean('section-status', true)
  const [tableOpen, setTableOpen] = usePersistentBoolean('section-air-table', true)
  const [radiusAsked, setRadiusAsked] = usePersistentBoolean('radius-asked', false)
  const [fixedPoint, setFixedPoint] = useState<Point | null>(null)
  const [fit, setFit] = useState<FitRequest | null>(null)
  const [sortMode, setSortMode] = useState<SortMode>('distance-asc')
  const [pointAnnouncement, setPointAnnouncement] = useState('')
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [focus, setFocus] = useState<FocusRequest | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const location = useLiveLocation(point => {
    setFit({ point, radiusKm: radiusEnabled ? radiusKm : null })
    setPointAnnouncement(`Following your location.${radiusAsked ? '' : ' Choose whether to show a radius around it.'}`)
  }, setFixedPoint)
  // While the device is followed, its position is the selected point.
  const selectedPoint = location.point ?? fixedPoint
  const askRadius = location.point !== null && !radiusAsked

  const regions = useAlertFeed(sirenAdapter, refreshSeconds, 'Regional alerts')
  const air = useAlertFeed(mapaAdapter, airRefreshSeconds, 'Air objects')
  const online = regions.online

  const allAirObjects = air.snapshot?.targets ?? EMPTY
  const airCounts = useMemo(() => statusCounts(allAirObjects), [allAirObjects])
  const activeByCategory = useMemo(() => {
    const counts: Partial<Record<Category, number>> = {}
    for (const object of allAirObjects) {
      if ((object.status ?? 'active') !== 'active') continue
      const category = object.category ?? 'unknown'
      counts[category] = (counts[category] ?? 0) + (object.amount ?? 1)
    }
    return counts
  }, [allAirObjects])
  const visibleAirObjects = useMemo(
    () => showInactive ? allAirObjects : allAirObjects.filter(object => (object.status ?? 'active') === 'active'),
    [allAirObjects, showInactive]
  )
  const inactiveHiddenCount = allAirObjects.length - visibleAirObjects.length
  const airRows = useDistanceRows(visibleAirObjects, air.snapshot?.receivedAt ?? '', selectedPoint, sortMode)
  // Ticks by itself, so an estimate also ages and disappears when updates stop (offline, source down).
  const now = useNow(5_000)
  const arrivals = useMemo(() => {
    const map = new Map<string, number>()
    for (const { target, distance } of airRows) {
      const minutes = arrivalMinutes(target, distance, selectedPoint, now)
      if (minutes !== null) map.set(target.id, minutes)
    }
    return map
  }, [airRows, selectedPoint, now])
  const oblastAlerts = useMemo(() => aggregateOblastAlerts(regions.snapshot?.targets ?? EMPTY), [regions.snapshot])
  const regionsAvailable = !!regions.snapshot?.receivedAt

  const { stop: stopLocation } = location
  const selectPoint = useCallback((point: Point, label?: string) => {
    stopLocation()
    setFixedPoint(point)
    setPointAnnouncement(`Selected point set to ${label ?? `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`}`)
  }, [stopLocation])

  /** Stops following; the last position stays as an ordinary selected point. */
  const stopFollowing = () => {
    if (location.point) setFixedPoint(location.point)
    stopLocation()
    setPointAnnouncement('Stopped following your location')
  }

  const answerRadius = (km: number | null) => {
    setRadiusAsked(true)
    setRadiusEnabled(km !== null)
    if (km === null) return
    setRadiusKm(km)
    if (location.point) setFit({ point: location.point, radiusKm: km })
  }

  const clearPoint = () => {
    stopLocation()
    setFixedPoint(null)
    setPointAnnouncement('Selected point cleared')
  }

  const focusTarget = useCallback((id: string) => {
    setHighlightId(id)
    setFocus(previous => ({ id, seq: (previous?.seq ?? 0) + 1 }))
  }, [])

  const { refresh: refreshRegions } = regions
  const { refresh: refreshAir } = air
  const refreshAll = useCallback(() => {
    void refreshRegions()
    void refreshAir()
  }, [refreshRegions, refreshAir])

  const legend = <Legend trajectoryKm={trajectoryKm} open={legendOpen} setOpen={setLegendOpen} />

  return (
    <main className={headerShown ? undefined : 'header-hidden'}>
      {/* The hidden header keeps its title for screen readers. */}
      <header id="app-header" className={headerShown ? 'app-header' : 'sr-only'}>
        <h1><span className="title-prefix">Ukraine </span>Air Alert Map</h1>
        {headerShown && air.snapshot?.receivedAt && (
          <p className="air-counters" title="Air objects reported by mapa.ua in the last hour (sum of reported amounts)">
            <span className="counter tone-fresh">Active {airCounts.active}</span>
            <span className="counter tone-eliminated">Shot down {airCounts.eliminated}</span>
            <span className="counter tone-lost">Lost {airCounts.lost}</span>
            <span className="counter tone-hit_target">Hit {airCounts.hit_target}</span>
            <span className="counter-note">
              last hour{(Object.keys(activeByCategory) as Category[]).map(category =>
                ` · ${CATEGORY_NAMES[category]} ${activeByCategory[category]}`).join('')}
            </span>
          </p>
        )}
        {headerShown && (
          <AlertsChip oblastAlerts={oblastAlerts} available={regionsAvailable} stale={regions.snapshot?.sourceStatus === 'stale'} />
        )}
      </header>

      <Disclaimer headerShown={headerShown} setHeaderShown={setHeaderShown} />

      {!online && (
        <p className="source-warning" role="alert">
          You are offline. Cached app files are available, but data cannot be refreshed; any data shown is not live.
        </p>
      )}

      <section className={`map-shell${legendOpen ? '' : ' legend-closed'}${statusOpen ? '' : ' status-closed'}`} aria-label="Map">
        <AlertMap
          oblastAlerts={oblastAlerts}
          regionsStale={regions.snapshot?.sourceStatus === 'stale'}
          airObjects={visibleAirObjects}
          arrivals={arrivals}
          selectedPoint={selectedPoint}
          onSelect={selectPoint}
          live={location.point !== null}
          radiusEnabled={radiusEnabled && !askRadius}
          radiusKm={radiusKm}
          scaleEnabled={scaleEnabled}
          trajectoryKm={trajectoryKm}
          layers={{ air: showAir, trails: showTrails, trajectories: showTrajectories, regions: showRegions }}
          highlightId={highlightId}
          onHighlight={setHighlightId}
          focus={focus}
          fit={fit}
        />

        <div className="overlay search-overlay">
          <PlaceSearch onSelect={selectPoint} onRefresh={refreshAll} refreshing={air.loading || regions.loading} />
        </div>

        <button type="button" className="overlay gear-button" aria-label="Layers, settings and legend"
          aria-expanded={drawerOpen} aria-controls="map-controls" onClick={() => setDrawerOpen(value => !value)}>⚙</button>

        {location.supported && <LocateButton status={location.status} onStart={location.start} onStop={stopFollowing} />}

        <div className={`overlay controls-overlay${drawerOpen ? ' open' : ''}`} id="map-controls">
          <div className="drawer-top">
            <strong>Layers &amp; settings</strong>
            <button type="button" className="icon-button" aria-label="Close layers and settings" onClick={() => setDrawerOpen(false)}>✕</button>
          </div>
          <MapControls
            air={{ value: showAir, set: setShowAir }}
            inactive={{ value: showInactive, set: setShowInactive }}
            trails={{ value: showTrails, set: setShowTrails }}
            trajectories={{ value: showTrajectories, set: setShowTrajectories }}
            regions={{ value: showRegions, set: setShowRegions }}
            radius={{ value: radiusEnabled, set: setRadiusEnabled }}
            scale={{ value: scaleEnabled, set: setScaleEnabled }}
            airRefreshSeconds={airRefreshSeconds} setAirRefreshSeconds={setAirRefreshSeconds}
            refreshSeconds={refreshSeconds} setRefreshSeconds={setRefreshSeconds}
            radiusKm={radiusKm} setRadiusKm={setRadiusKm}
            trajectoryKm={trajectoryKm} setTrajectoryKm={setTrajectoryKm}
          >
            <div className="drawer-legend">{legend}</div>
            <p className="drawer-deploy">Deployed {formatUtc(__BUILD_TIME__)} · code {__COMMIT_SHA__}</p>
          </MapControls>
        </div>

        <div className="overlay point-overlay">
          {location.error && (
            <p className="locate-error" role="alert">
              {location.error}
              <button type="button" className="icon-button" aria-label="Close location message" onClick={location.dismissError}>✕</button>
            </p>
          )}
          {askRadius && <RadiusPrompt radiusKm={radiusKm} onAnswer={answerRadius} />}
          {selectedPoint && !askRadius && (
            <PointChip point={selectedPoint} live={location.fix && { fix: location.fix, interrupted: location.interrupted }}
              radiusEnabled={radiusEnabled} setRadiusEnabled={setRadiusEnabled}
              radiusKm={radiusKm} setRadiusKm={setRadiusKm} onClear={clearPoint} />
          )}
        </div>

        <div className="overlay targets-overlay">
          <TargetsPanel rows={airRows} arrivals={arrivals} hasPoint={selectedPoint !== null} highlightId={highlightId}
            onHighlight={setHighlightId} onFocus={focusTarget} onOpenTable={() => setTableOpen(true)} />
        </div>

        <div className="overlay legend-overlay">{legend}</div>

        <div className="overlay status-overlay">
          <StatusCard air={air.snapshot} regions={regions.snapshot} online={online} open={statusOpen} setOpen={setStatusOpen} />
        </div>
        <div className="overlay status-line-overlay">
          <StatusCard air={air.snapshot} regions={regions.snapshot} online={online} compact />
        </div>
      </section>

      <AirObjectTable
        open={tableOpen}
        setOpen={setTableOpen}
        rows={airRows}
        arrivals={arrivals}
        snapshot={air.snapshot}
        hasPoint={selectedPoint !== null}
        sortMode={sortMode}
        setSortMode={setSortMode}
        counts={airCounts}
        showInactive={showInactive}
        inactiveHiddenCount={inactiveHiddenCount}
        highlightId={highlightId}
        onHighlight={setHighlightId}
        onFocus={focusTarget}
      />

      <footer>
        <p>
          Map tiles and oblast shapes: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL 1.0;
          shapes via geoBoundaries). Air objects: <a href="https://mapa.ua/">mapa.ua</a> (approximate, open-source analysis).
          Regional alerts: <a href="https://github.com/PaulAnnekov/uasiren">Siren</a> / UkraineAlarm.
          Settlements: KATOTTG register, centre points © OpenStreetMap contributors (ODbL 1.0) via
          {' '}<a href="https://github.com/alexbabintsev/ua-geo">ua-geo</a>. Suggestions are computed on your device;
          the search text is sent to OpenStreetMap Nominatim only when you press Find.
          Your location is requested only when you press My location; it stays in this browser and is not saved. The map
          loads OpenStreetMap tiles for the area it shows.
        </p>
        <p className="sr-only" aria-live="polite">{pointAnnouncement}</p>
        <p className="sr-only" aria-live="polite">{air.announcement}</p>
        <p className="sr-only" aria-live="polite">{regions.announcement}</p>
      </footer>
    </main>
  )
}

export default App
