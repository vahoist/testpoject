import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, Marker, Polygon, Polyline, Popup, ScaleControl, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { TargetObservation } from '../types'
import type { OblastAlert } from '../lib/regionAlerts'
import { geodesicCircle, type Point } from '../lib/geodesic'
import { trajectoryLine } from '../lib/trajectory'
import { formatArrival, needsShelterNow } from '../lib/arrival'
import { minutesAgo } from '../lib/freshness'
import { MOBILE_QUERY, matchesQuery } from '../hooks/useMediaQuery'
import { formatTime } from './format'
import { airAppearance, airIconSvg, TONE_COLOURS, type AirAppearance } from './symbols'

export interface MapLayers {
  air: boolean
  trails: boolean
  trajectories: boolean
  regions: boolean
}

export interface FocusRequest {
  id: string
  seq: number
}

/** Shows a point with its radius circle, or the surrounding area when there is no radius. */
export interface FitRequest {
  point: Point
  radiusKm: number | null
}

const selectedIcon = L.divIcon({
  className: 'selected-point-icon',
  html: '<span aria-hidden="true"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9]
})

// Marker HTML is built only from fixed SVG strings and validated numbers (symbols.ts), never source text.
// Icons are cached so that re-renders reuse the same object and Leaflet does not replace the marker DOM.
const airIcons = new Map<string, L.DivIcon>()
function airIcon(appearance: AirAppearance, amount: number, highlighted: boolean): L.DivIcon {
  const key = `${appearance.tone}|${appearance.shape}|${appearance.status}|${appearance.rotation}|${amount}|${highlighted}`
  let icon = airIcons.get(key)
  if (!icon) {
    icon = L.divIcon({
      className: `air-icon tone-${appearance.tone}${highlighted ? ' hl' : ''}`,
      html: `<div class="air-marker">${airIconSvg(appearance, 34)}${amount > 1 ? `<b class="amount">×${amount}</b>` : ''}</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17]
    })
    airIcons.set(key, icon)
  }
  return icon
}

type Ring = [number, number][]
type Shape = Ring[][]

interface OblastFeature {
  properties: { stateId: string | null; name: string }
  geometry: { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] }
}

/** Loads the committed oblast shapes lazily (separate chunk) and indexes them by Siren State ID. */
function useOblastShapes(): Map<string, Shape> | null {
  const [shapes, setShapes] = useState<Map<string, Shape> | null>(null)
  useEffect(() => {
    let cancelled = false
    void import('../data/oblasts.geo.json').then(module => {
      if (cancelled) return
      const index = new Map<string, Shape>()
      const toRing = (ring: number[][]): Ring => ring.map(([lon, lat]) => [lat, lon])
      for (const feature of (module.default as unknown as { features: OblastFeature[] }).features) {
        const { stateId } = feature.properties
        if (!stateId) continue
        const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates
        index.set(stateId, polygons.map(polygon => polygon.map(toRing)))
      }
      setShapes(index)
    })
    return () => { cancelled = true }
  }, [])
  return shapes
}

function MapClickHandler({ onSelect }: { onSelect: (point: Point) => void }) {
  useMapEvents({
    click(event) {
      onSelect({ latitude: event.latlng.lat, longitude: event.latlng.lng })
    }
  })
  return null
}

/** Leaflet only notices window resizes; hiding the header or expanding the disclaimer resizes just the map (#44). */
function MapResizeHandler() {
  const map = useMap()
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}

/** Flies to an object when a list row asks for it (each request has a new sequence number). */
function FocusTarget({ focus, objects }: { focus: FocusRequest | null; objects: TargetObservation[] }) {
  const map = useMap()
  const objectsRef = useRef(objects)
  useEffect(() => { objectsRef.current = objects }, [objects])
  useEffect(() => {
    if (!focus) return
    const target = objectsRef.current.find(object => object.id === focus.id)
    if (target?.latitude == null || target.longitude == null) return
    map.flyTo([target.latitude, target.longitude], Math.max(map.getZoom(), 8), { duration: 0.6 })
  }, [focus, map])
  return null
}

/** Area shown around a point without a radius circle, km. */
const FIT_AREA_KM = 50

interface Insets { top: number; right: number; bottom: number }

/** Position of an overlay on the map, or undefined when it is not shown. */
function overlayBox(map: L.Map, selector: string): DOMRect | undefined {
  const box = map.getContainer().parentElement?.querySelector(selector)?.getBoundingClientRect()
  return box && box.height > 0 ? box : undefined
}

/**
 * Space taken by the target list (bottom sheet on portrait phones, right side elsewhere) and by the point chip or
 * radius question (at the top on portrait phones, at the bottom elsewhere).
 */
function overlayInsets(map: L.Map): Insets {
  const box = map.getContainer().getBoundingClientRect()
  const list = overlayBox(map, '.targets-panel')
  const chip = overlayBox(map, '.point-overlay')
  const status = overlayBox(map, '.status-line-overlay') // not shown on desktop
  let [top, right, bottom] = [status ? status.bottom - box.top : 60, 0, 0]
  if (list && list.width > box.width * 0.9) bottom = list.height
  else if (list) right = list.width
  if (chip) {
    if (chip.top - box.top < box.height / 3) top = chip.bottom - box.top
    else bottom = Math.max(bottom, box.bottom - chip.top)
  }
  return { top, right, bottom }
}

function FitPoint({ fit }: { fit: FitRequest | null }) {
  const map = useMap()
  useEffect(() => {
    if (!fit) return
    const { right, bottom, ...insets } = overlayInsets(map)
    const top = map.getSize().y - insets.top - bottom < 60 ? 0 : insets.top
    map.fitBounds(L.latLngBounds(geodesicCircle(fit.point, fit.radiusKm ?? FIT_AREA_KM)), {
      paddingTopLeft: [10, top + 10], paddingBottomRight: [right + 10, bottom + 10]
    })
  }, [fit, map])
  return null
}

/**
 * Moves the map once each time a popup opens, so that the overlays do not cover its first lines (the shelter message).
 * Replaces Leaflet's autoPan, which ignores the overlays and pulls the map back at every re-render of an open popup.
 */
function PanPopupIntoView() {
  const map = useMap()
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    const pan = () => {
      const popup = ref.current?.closest('.leaflet-popup')?.getBoundingClientRect()
      if (!popup) return
      const box = map.getContainer().getBoundingClientRect()
      const insets = overlayInsets(map)
      const buttons = overlayBox(map, '.locate-button')
      const portraitPhone = overlayBox(map, '.gear-button') !== undefined && insets.right === 0
      const top = box.top + 8 + (portraitPhone && buttons ? Math.max(insets.top, buttons.bottom - box.top) : insets.top)
      const left = box.left + 8 + (!portraitPhone && buttons ? buttons.right - box.left : 0)
      // When it does not fit, the top left corner wins: the text starts there.
      const shift = (start: number, end: number, min: number, max: number) =>
        start < min ? start - min : end > max ? Math.max(0, Math.min(end - max, start - min)) : 0
      const dx = shift(popup.left, popup.right, left, box.right - insets.right - 8)
      const dy = shift(popup.top, popup.bottom, top, box.bottom - insets.bottom - 8)
      if (dx || dy) map.panBy([dx, dy])
    }
    // The popup gets its final position right after this event or the first mount of its content.
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(pan)
    }
    // The content stays mounted when the popup closes, so later openings are only visible as events.
    const onOpen = (event: L.PopupEvent) => {
      if (ref.current && event.popup.getElement()?.contains(ref.current)) schedule()
    }
    schedule()
    map.on('popupopen', onOpen)
    return () => {
      cancelAnimationFrame(frame)
      map.off('popupopen', onOpen)
    }
  }, [map])
  return <span ref={ref} hidden />
}

/** Keeps a followed position in view, unless the user has moved the map away from it. */
function KeepInView({ point }: { point: Point | null }) {
  const map = useMap()
  const previous = useRef<Point | null>(null)
  useEffect(() => {
    const last = previous.current
    previous.current = point
    if (!point || !last) return
    const view = map.getBounds()
    if (view.contains([last.latitude, last.longitude]) && !view.contains([point.latitude, point.longitude])) {
      map.panTo([point.latitude, point.longitude])
    }
  }, [point, map])
  return null
}

/** Whole Ukraine fits at zoom 6 on desktop; narrow or short screens (the mobile layout) start one level further out. */
const INITIAL_ZOOM = matchesQuery(MOBILE_QUERY) ? 5 : 6

const REGION_STYLE = {
  whole: { color: '#c01048', fillColor: '#c01048', fillOpacity: 0.28, weight: 1.5 },
  part: { color: '#e8590c', fillColor: '#f38744', fillOpacity: 0.22, weight: 1.5, dashArray: '5 4' }
}

interface Props {
  oblastAlerts: OblastAlert[]
  regionsStale: boolean
  airObjects: TargetObservation[]
  /** Estimated minutes to the selected point by object id; only for objects that qualify. */
  arrivals: ReadonlyMap<string, number>
  selectedPoint: Point | null
  /** The selected point follows the device position. */
  live: boolean
  onSelect: (point: Point) => void
  radiusEnabled: boolean
  radiusKm: number
  scaleEnabled: boolean
  trajectoryKm: number
  layers: MapLayers
  highlightId: string | null
  onHighlight: (id: string | null) => void
  focus: FocusRequest | null
  fit: FitRequest | null
}

export function AlertMap(props: Props) {
  const { oblastAlerts, regionsStale, airObjects, arrivals, selectedPoint, live, onSelect, radiusEnabled, radiusKm, scaleEnabled, trajectoryKm, layers, highlightId, onHighlight, focus, fit } = props
  const shapes = useOblastShapes()
  const circle = useMemo(
    () => selectedPoint && radiusEnabled ? geodesicCircle(selectedPoint, radiusKm) : null,
    [selectedPoint, radiusEnabled, radiusKm]
  )
  const placed = useMemo(() => {
    const now = Date.now()
    return airObjects
      .filter(object => object.latitude !== null && object.longitude !== null)
      .map(object => {
        const appearance = airAppearance(object, now)
        return {
          object,
          appearance,
          // A heading is only meaningful while the object is still flying; a ballistic missile does not follow it.
          trajectory: appearance.status === 'active' && !object.ballistic
            ? trajectoryLine({ latitude: object.latitude!, longitude: object.longitude! }, object.headingDegrees, trajectoryKm)
            : null,
          trail: !object.ballistic && object.trail && object.trail.length > 1
            ? object.trail.map(point => [point.latitude, point.longitude] as [number, number])
            : null
        }
      })
  }, [airObjects, trajectoryKm])

  return (
    <MapContainer center={[48.6, 31.5]} zoom={INITIAL_ZOOM} minZoom={5} maxZoom={18} scrollWheelZoom zoomControl={false} aria-label="Map of Ukraine">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ZoomControl position="topleft" />
      {scaleEnabled && <ScaleControl imperial={false} position="bottomleft" />}
      <MapResizeHandler />
      <MapClickHandler onSelect={onSelect} />
      <FocusTarget focus={focus} objects={airObjects} />
      <FitPoint fit={fit} />
      <KeepInView point={live ? selectedPoint : null} />

      {layers.regions && shapes && oblastAlerts.map(alert => {
        const positions = shapes.get(alert.stateId)
        if (!positions) return null
        return (
          // key includes the style inputs: className is creation-time only in react-leaflet.
          <Polygon key={`${alert.stateId}-${alert.level}-${alert.air}-${regionsStale}`} positions={positions}
            className={`region-area region-${alert.level}${regionsStale ? ' region-stale' : ''}`}
            pathOptions={{
              ...REGION_STYLE[alert.level],
              ...(regionsStale ? { color: '#667085', fillColor: '#98a2b3' } : {}),
              ...(alert.air ? {} : { dashArray: '2 5', fillOpacity: 0.12 })
            }}>
            <Tooltip sticky>
              <strong>{alert.name}</strong>{regionsStale ? ' — STALE data' : ''}<br />
              {alert.level === 'whole' ? 'Alert in the whole oblast' : 'Alert in part of the oblast'}
              {alert.alerts.map(entry => (
                <span key={entry.id}><br />• {entry.displayName}: {entry.type ?? 'Unclassified alert'}</span>
              ))}
              <br />Last status change: {formatTime(alert.lastChange)}
            </Tooltip>
          </Polygon>
        )
      })}

      {layers.air && layers.trails && placed.map(({ object, appearance, trail }) => trail && (
        // className must be a creation-time prop: react-leaflet applies pathOptions via setStyle(), which ignores it.
        <Polyline key={`${object.id}-trail`} positions={trail} interactive={false} className="trail-line"
          pathOptions={{ color: appearance.status === 'lost' ? '#98a2b3' : TONE_COLOURS[appearance.tone].fill, weight: 2, opacity: 0.55, dashArray: '6 5' }} />
      ))}
      {layers.air && layers.trajectories && placed.map(({ object, appearance, trajectory }) => trajectory && (
        <Polyline key={`${object.id}-trajectory`} positions={trajectory} interactive={false} className="trajectory-line"
          pathOptions={{ color: '#7a1f1f', weight: 2, opacity: appearance.tone === 'old' ? 0.35 : 0.8, dashArray: '2 5' }} />
      ))}
      {layers.air && placed.map(({ object, appearance }) => {
        const label = `${object.type ?? 'Unclassified air object'} (${appearance.statusLabel.toLowerCase()}, ${minutesAgo(object.observedAt)}): ${object.displayName}`
        const highlighted = highlightId === object.id
        const arrival = arrivals.get(object.id)
        return (
          <Marker key={object.id} position={[object.latitude!, object.longitude!]}
            icon={airIcon(appearance, object.amount ?? 1, highlighted)}
            title={label} alt={label} zIndexOffset={highlighted ? 900 : appearance.status === 'active' ? 500 : 400}
            eventHandlers={{
              mouseover: () => onHighlight(object.id),
              mouseout: () => onHighlight(null),
              click: () => onHighlight(object.id)
            }}>
            <Popup autoPan={false}>
              <PanPopupIntoView />
              <p className="popup-entry">
                {needsShelterNow(object) && (
                  <span className="shelter-now popup-shelter">Ballistic missile: go to shelter now. It can arrive within minutes.</span>
                )}
                <strong>{object.type ?? 'Unclassified air object'}</strong>{object.amount && object.amount > 1 ? ` × ${object.amount}` : ''}<br />
                {arrival !== undefined && <>Time to {live ? 'your position' : 'the selected point'}: <strong>{formatArrival(arrival)}</strong> (rough estimate; ignores air defence and turns)<br /></>}
                Status (source): {appearance.statusLabel}<br />
                Report: {object.displayName}<br />
                Launch zone (source): {object.launchZone ?? 'not provided'}<br />
                Heading: {object.headingDegrees !== null && object.headingDegrees !== undefined ? `${Math.round(object.headingDegrees)}°` : 'not provided'}
                {object.speedKmh ? ` · ${Math.round(object.speedKmh)} km/h` : ''}<br />
                {object.destination ? <>Destination (source): {object.destination}<br /></> : null}
                Last report: {formatTime(object.observedAt)} ({minutesAgo(object.observedAt)})<br />
                Approximate position from {object.source}
              </p>
            </Popup>
          </Marker>
        )
      })}
      {selectedPoint && (
        <Marker key={live ? 'live' : 'fixed'} position={[selectedPoint.latitude, selectedPoint.longitude]} icon={selectedIcon}
          title={live ? 'Your position' : 'Selected point'} alt={live ? 'Your position' : 'Selected point'} zIndexOffset={1000}>
          <Popup autoPan={false}><PanPopupIntoView />{live ? 'Your position' : 'Selected point'}</Popup>
        </Marker>
      )}
      {circle && (
        <Polygon positions={circle} interactive={false} className="radius-circle"
          pathOptions={{ color: '#1565c0', fillColor: '#64b5f6', fillOpacity: 0.1, weight: 2, dashArray: '6 4' }} />
      )}
    </MapContainer>
  )
}
