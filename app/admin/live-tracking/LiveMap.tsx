
"use client";

import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";
import { useEffect } from "react";

type TeamLocation = {
  id: number;
  team_id: number;
  latitude: number;
  longitude: number;
  updated_at: string;
  team_name: string;
};

function MapUpdater({ locations }: { locations: TeamLocation[] }) {
  const map = useMap();

  useEffect(() => {
    if (locations.length === 1) {
      map.setView(
        [locations[0].latitude, locations[0].longitude],
        14
      );
    } else if (locations.length > 1) {
      const bounds = locations.map(
        (item) => [item.latitude, item.longitude] as [number, number]
      );
      map.fitBounds(bounds, { padding: [40, 40] });
    }
  }, [locations, map]);

  return null;
}

export default function LiveMap({
  locations,
}: {
  locations: TeamLocation[];
}) {
  return (
    <div className="h-[450px] overflow-hidden rounded-xl border border-slate-700">
      <MapContainer
        center={[27.7172, 85.324]}
        zoom={11}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapUpdater locations={locations} />

        {locations.map((location) => (
          <CircleMarker
            key={location.id}
            center={[location.latitude, location.longitude]}
            radius={10}
            pathOptions={{
              color: "#ffffff",
              fillColor: "#16a34a",
              fillOpacity: 1,
              weight: 2,
            }}
          >
            <Popup>
              <div>
                <strong>{location.team_name}</strong>
                <br />
                Latitude: {location.latitude}
                <br />
                Longitude: {location.longitude}
                <br />
                Last Update:{" "}
                {new Date(location.updated_at).toLocaleString()}
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
