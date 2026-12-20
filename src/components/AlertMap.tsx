import { useMemo } from 'react'
import { MapContainer, Marker, Polygon, Popup, ScaleControl, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { TargetObservation } from '../types'
import { geodesicCircle, type Point } from '../lib/geodesic'
import { groupByLocation } from '../lib/grouping'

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

function MapClickHandler({ onSelect }: { onSelect: (point: Point) => void }) {
  useMapEvents({
    click(event) {
      onSelect({ latitude: event.latlng.lat, longitude: event.latlng.lng })
    }
  })
  return null
}

interface Props {
  targets: TargetObservation[]
  selectedPoint: Point | null
  onSelect: (point: Point) => void
  radiusEnabled: boolean
  radiusKm: number
  scaleEnabled: boolean
}

export function AlertMap({ targets, selectedPoint, onSelect, radiusEnabled, radiusKm, scaleEnabled }: Props) {
  const groups = useMemo(() => groupByLocation(targets), [targets])
  const circle = useMemo(
    () => selectedPoint && radiusEnabled ? geodesicCircle(selectedPoint, radiusKm) : null,
    [selectedPoint, radiusEnabled, radiusKm]
  )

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
          <Marker key={group.key} position={[group.latitude, group.longitude]} icon={regionIcon} title={label} alt={label}>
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
