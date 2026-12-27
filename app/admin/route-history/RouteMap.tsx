"use client";

import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";

type LocationPoint = {
  id: number;
  latitude: number;
  longitude: number;
  recorded_at: string;
};

function MapUpdater({
  points,
}: {
  points: LocationPoint[];
}) {
  const map = useMap();

  useEffect(() => {
    if (points.length > 0) {
      const bounds = points.map(
        (point) => [point.latitude, point.longitude] as [number, number]
      );

      map.fitBounds(bounds, { padding: [40, 40] });
    }
  }, [points, map]);

  return null;
}

export default function RouteMap({
  points,
}: {
  points: LocationPoint[];
}) {
  const positions = points.map(
    (point) => [point.latitude, point.longitude] as [number, number]
  );

  const defaultCenter: [number, number] =
    points.length > 0
      ? positions[0]
      : [27.7172, 85.324];

  return (
    <MapContainer
      center={defaultCenter}
      zoom={13}
      scrollWheelZoom
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {positions.length > 1 && (
        <Polyline
          positions={positions}
          pathOptions={{
            color: "#2563eb",
            weight: 5,
            opacity: 0.85,
          }}
        />
      )}

      {points.map((point, index) => (
        <CircleMarker
          key={point.id}
          center={[point.latitude, point.longitude]}
          radius={
            index === 0 || index === points.length - 1 ? 9 : 5
          }
          pathOptions={{
            color:
              index === 0
                ? "#16a34a"
                : index === points.length - 1
                ? "#dc2626"
                : "#2563eb",
            fillColor:
              index === 0
                ? "#16a34a"
                : index === points.length - 1
                ? "#dc2626"
                : "#60a5fa",
            fillOpacity: 1,
          }}
        >
          <Popup>
            <strong>GPS Point #{index + 1}</strong>
            <br />
            Latitude: {point.latitude}
            <br />
            Longitude: {point.longitude}
            <br />
            Time: {new Date(point.recorded_at).toLocaleString()}
          </Popup>
        </CircleMarker>
      ))}

      <MapUpdater points={points} />
    </MapContainer>
  );
}