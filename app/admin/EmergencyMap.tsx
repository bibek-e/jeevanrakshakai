
"use client";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
} from "react-leaflet";
import L from "leaflet";

type Report = {
  id: number;
  full_name: string;
  emergency_type: string;
  location: string;
  description: string;
  status: string;
  latitude: number | null;
  longitude: number | null;
};

const emergencyIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

export default function EmergencyMap({
  reports,
}: {
  reports: Report[];
}) {
  const mappedReports = reports.filter(
    (report) =>
      typeof report.latitude === "number" &&
      typeof report.longitude === "number"
  );

  return (
    <div className="overflow-hidden rounded-xl border border-slate-700">
      <MapContainer
        center={[28.3949, 84.124]}
        zoom={7}
        scrollWheelZoom={true}
        style={{ height: "450px", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {mappedReports.map((report) => (
          <Marker
            key={report.id}
            position={[
              report.latitude as number,
              report.longitude as number,
            ]}
            icon={emergencyIcon}
          >
            <Popup>
              <strong>{report.emergency_type}</strong>
              <br />
              Location: {report.location}
              <br />
              Status: {report.status}
              <br />
              Description: {report.description}
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      <div className="bg-slate-900 p-3 text-sm text-white">
        Total GPS Reports: {mappedReports.length}
      </div>
    </div>
  );
}
