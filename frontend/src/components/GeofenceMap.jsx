import { useEffect } from 'react';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';

function MapCenter({ center }) {
  const map = useMap();

  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);

  return null;
}

function MapClickHandler({ enabled, onPick }) {
  useMapEvents({
    click: (event) => {
      if (enabled && onPick) {
        onPick({ latitude: event.latlng.lat, longitude: event.latlng.lng });
      }
    },
  });

  return null;
}

function validCoordinates(latitude, longitude) {
  return latitude !== null
    && latitude !== undefined
    && latitude !== ''
    && longitude !== null
    && longitude !== undefined
    && longitude !== ''
    && Number.isFinite(Number(latitude))
    && Number.isFinite(Number(longitude));
}

export default function GeofenceMap({
  zones = [],
  checkIns = [],
  editableSlot,
  onLocationChange,
}) {
  const slotHasCoordinates = editableSlot
    && validCoordinates(editableSlot.latitude, editableSlot.longitude);
  const firstZone = zones.find((zone) => validCoordinates(zone.latitude, zone.longitude));
  const firstCheckIn = checkIns.find((checkIn) => validCoordinates(checkIn.latitude, checkIn.longitude));
  const center = slotHasCoordinates
    ? [Number(editableSlot.latitude), Number(editableSlot.longitude)]
    : firstCheckIn
      ? [Number(firstCheckIn.latitude), Number(firstCheckIn.longitude)]
      : firstZone
        ? [Number(firstZone.latitude), Number(firstZone.longitude)]
        : [3.139, 101.6869];

  return (
    <MapContainer center={center} zoom={14} style={{ height: 360, width: '100%' }}>
      <MapCenter center={center} />
      <MapClickHandler
        enabled={Boolean(editableSlot && onLocationChange && !slotHasCoordinates)}
        onPick={onLocationChange}
      />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {zones.filter((zone) => validCoordinates(zone.latitude, zone.longitude)).map((zone) => (
        <Circle
          key={zone.id}
          center={[Number(zone.latitude), Number(zone.longitude)]}
          radius={zone.radiusMeters}
          pathOptions={{ color: '#1d5fa8', fillColor: '#1d5fa8', fillOpacity: 0.1, weight: 1.5 }}
        >
          <Popup>
            {zone.activityTitle} — {zone.venueName} ({zone.radiusMeters} m)
          </Popup>
        </Circle>
      ))}
      {slotHasCoordinates && (
        <>
          <Circle
            center={center}
            radius={Number(editableSlot.radiusMeters) || 1000}
            pathOptions={{ color: '#1c3d6e', fillColor: '#1c3d6e', fillOpacity: 0.14, weight: 2 }}
          />
          <Marker
            position={center}
            draggable={Boolean(onLocationChange)}
            eventHandlers={{
              dragend: (event) => {
                const position = event.target.getLatLng();
                onLocationChange?.({ latitude: position.lat, longitude: position.lng });
              },
            }}
          >
            <Popup>{editableSlot.venueName || 'Tentative venue'}</Popup>
          </Marker>
        </>
      )}
      {checkIns.filter((checkIn) => validCoordinates(checkIn.latitude, checkIn.longitude)).map((checkIn) => (
        <CircleMarker
          key={checkIn.id}
          center={[Number(checkIn.latitude), Number(checkIn.longitude)]}
          radius={8}
          pathOptions={{
            color: checkIn.isOutOfBounds ? '#b42318' : '#1f7a4d',
            fillColor: checkIn.isOutOfBounds ? '#b42318' : '#1f7a4d',
            fillOpacity: 0.9,
          }}
        >
          <Popup>
            {checkIn.studentName || 'Student'} — {checkIn.isOutOfBounds ? 'Out of bounds' : 'In bounds'}
            {checkIn.expectedVenueName ? ` · ${checkIn.expectedVenueName}` : ''}
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
