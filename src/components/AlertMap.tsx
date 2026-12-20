import { useMemo } from 'react'
import { MapContainer, Marker, Polygon, Polyline, Popup, ScaleControl, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { TargetObservation } from '../types'
import { geodesicCircle, type Point } from '../lib/geodesic'
import { groupByLocation } from '../lib/grouping'
import { trajectoryLine } from '../lib/trajectory'
import { formatTime } from './format'
import { CATEGORY_SYMBOLS } from './symbols'

const selectedIcon = L.divIcon({
  className: 'selected-point-icon',
  html: '<span aria-hidden="true"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9]
})

const regionIcon = L.divIcon({
  className: 'target-icon',
  html: '<span aria-hidden="true">⚠</span>',
  iconSize: [34, 34],
  iconAnchor: [17, 17]
})

// Icon HTML contains only fixed strings from CATEGORY_SYMBOLS, never source text.
const airIcons = new Map<string, L.DivIcon>()
function airIcon(category: NonNullable<TargetObservation['category']>, stale: boolean): L.DivIcon {
  const key = `${category}|${stale}`
  let icon = airIcons.get(key)
  if (!icon) {
    icon = L.divIcon({
      className: `air-icon air-${category}${stale ? ' stale' : ''}`,
      html: `<span aria-hidden="true">${CATEGORY_SYMBOLS[category].letter}</span>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    })
    airIcons.set(key, icon)
  }
  return icon
}

function MapClickHandler({ onSelect }: { onSelect: (point: Point) => void }) {
  useMapEvents({
    click(event) {
      onSelect({ latitude: event.latlng.lat, longitude: event.latlng.lng })
    }
  })
  return null
}

interface Props {
  regions: TargetObservation[]
  airObjects: TargetObservation[]
  selectedPoint: Point | null
  onSelect: (point: Point) => void
  radiusEnabled: boolean
  radiusKm: number
  scaleEnabled: boolean
  trajectoryKm: number
}

export function AlertMap({ regions, airObjects, selectedPoint, onSelect, radiusEnabled, radiusKm, scaleEnabled, trajectoryKm }: Props) {
  const groups = useMemo(() => groupByLocation(regions), [regions])
  const circle = useMemo(
    () => selectedPoint && radiusEnabled ? geodesicCircle(selectedPoint, radiusKm) : null,
    [selectedPoint, radiusEnabled, radiusKm]
  )
  const placed = useMemo(() => airObjects
    .filter(object => object.latitude !== null && object.longitude !== null)
    .map(object => ({
      object,
      trajectory: trajectoryLine({ latitude: object.latitude!, longitude: object.longitude! }, object.headingDegrees, trajectoryKm)
    })), [airObjects, trajectoryKm])

  return (
    <MapContainer center={[49.0, 31.5]} zoom={6} minZoom={5} maxZoom={18} scrollWheelZoom aria-label="Map of Ukraine">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {scaleEnabled && <ScaleControl imperial={false} position="bottomleft" />}
      <MapClickHandler onSelect={onSelect} />
      {groups.map(group => {
        const label = `Air alert region reference: ${group.targets.map(target => target.displayName).join('; ')}`
        return (
          <Marker key={group.key} position={[group.latitude, group.longitude]} icon={regionIcon} title={label} alt={label} opacity={0.75}>
            <Popup>
              {group.targets.map(target => (
                <p key={target.id} className="popup-entry">
                  <strong>{target.displayName}</strong><br />
                  Type: {target.type ?? 'Unclassified'}<br />
                  Marker: {target.referenceName} — reference only, not a target position<br />
                  Source: {target.source}
                </p>
              ))}
            </Popup>
          </Marker>
        )
      })}
      {placed.map(({ object, trajectory }) => trajectory && (
        // className must be a creation-time prop: react-leaflet applies pathOptions via setStyle(), which ignores it.
        <Polyline key={`${object.id}-trajectory`} positions={trajectory} interactive={false} className="trajectory-line"
          pathOptions={{ color: '#7a1f1f', weight: 2, opacity: object.isStale ? 0.35 : 0.8, dashArray: '4 6' }} />
      ))}
      {placed.map(({ object }) => {
        const category = object.category ?? 'unknown'
        const label = `${object.type ?? 'Unclassified air object'}${object.isStale ? ' (stale)' : ''}: ${object.displayName}`
        return (
          <Marker key={object.id} position={[object.latitude!, object.longitude!]} icon={airIcon(category, object.isStale)}
            title={label} alt={label} zIndexOffset={500}>
            <Popup>
              <p className="popup-entry">
                <strong>{object.type ?? 'Unclassified air object'}</strong>{object.amount && object.amount > 1 ? ` × ${object.amount}` : ''}<br />
                Report: {object.displayName}<br />
                Heading: {object.headingDegrees !== null && object.headingDegrees !== undefined ? `${Math.round(object.headingDegrees)}°` : 'not provided'}
                {object.speedKmh ? ` · ${Math.round(object.speedKmh)} km/h` : ''}<br />
                {object.destination ? <>Destination (source): {object.destination}<br /></> : null}
                Last report: {formatTime(object.observedAt)} {object.isStale ? '— STALE' : ''}<br />
                Approximate position from {object.source}
              </p>
            </Popup>
          </Marker>
        )
      })}
      {selectedPoint && (
        <Marker position={[selectedPoint.latitude, selectedPoint.longitude]} icon={selectedIcon} title="Selected point" alt="Selected point" zIndexOffset={1000}>
          <Popup>Selected point</Popup>
        </Marker>
      )}
      {circle && (
        <Polygon positions={circle} pathOptions={{ color: '#1565c0', fillColor: '#64b5f6', fillOpacity: 0.12, weight: 3, dashArray: '6 4' }}>
          <Popup>{radiusKm} km radius around the selected point</Popup>
        </Polygon>
      )}
    </MapContainer>
  )
}
