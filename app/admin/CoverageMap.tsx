
"use client";

import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import { supabase } from "@/lib/supabase";

type Report = {
  id: number;
  emergency_type: string;
  location: string;
  description: string;
  status: string;
  latitude: number | null;
  longitude: number | null;
};

type Team = {
  id: number;
  team_name: string;
  base_location: string;
};

type Assignment = {
  id: number;
  report_id: number;
  team_id: number;
  status: string;
};

const createIcon = (color: string) =>
  L.divIcon({
    className: "",
    html: `<div style="background:${color};width:18px;height:18px;border:3px solid white;border-radius:50%;box-shadow:0 0 8px #000"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });

const pendingIcon = createIcon("#ef4444");
const assignedIcon = createIcon("#eab308");
const resolvedIcon = createIcon("#22c55e");

function MapView({ reports }: { reports: Report[] }) {
  const map = useMap();

  useEffect(() => {
    const validReports = reports.filter(
      (report) =>
        typeof report.latitude === "number" &&
        typeof report.longitude === "number"
    );

    if (validReports.length > 0) {
      const bounds = L.latLngBounds(
        validReports.map((report) => [
          report.latitude as number,
          report.longitude as number,
        ])
      );

      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
  }, [reports, map]);

  return null;
}

export default function CoverageMap() {
  const [reports, setReports] = useState<Report[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    const [reportResult, teamResult, assignmentResult] =
      await Promise.all([
        supabase.from("emergency_reports").select("*"),
        supabase.from("rescue_teams").select("*"),
        supabase.from("rescue_assignments").select("*"),
      ]);

    const requestError =
      reportResult.error ||
      teamResult.error ||
      assignmentResult.error;

    if (requestError) {
      setError(requestError.message);
    } else {
      setReports(reportResult.data || []);
      setTeams(teamResult.data || []);
      setAssignments(assignmentResult.data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  function getAssignment(reportId: number) {
    return assignments.find(
      (assignment) =>
        assignment.report_id === reportId &&
        assignment.status !== "Cancelled"
    );
  }

  function getTeam(teamId: number) {
    return teams.find((team) => team.id === teamId);
  }

  function getMarkerIcon(report: Report) {
    const assignment = getAssignment(report.id);

    if (
      assignment?.status === "Resolved" ||
      report.status === "Resolved"
    ) {
      return resolvedIcon;
    }

    if (assignment) {
      return assignedIcon;
    }

    return pendingIcon;
  }

  const gpsReports = reports.filter(
    (report) =>
      typeof report.latitude === "number" &&
      typeof report.longitude === "number"
  );

  const pendingCount = gpsReports.filter(
    (report) => !getAssignment(report.id)
  ).length;

  const assignedCount = gpsReports.filter(
    (report) => {
      const assignment = getAssignment(report.id);
      return assignment && assignment.status !== "Resolved";
    }
  ).length;

  const resolvedCount = gpsReports.filter(
    (report) =>
      getAssignment(report.id)?.status === "Resolved" ||
      report.status === "Resolved"
  ).length;

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-slate-400">
        Loading rescue coverage map...
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-red-400">
          JeevanRakshak AI
        </p>
        <h2 className="mt-2 text-2xl font-bold">
          Rescue Coverage Map
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Monitor emergency locations and rescue assignments.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800 bg-red-950 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-red-900 bg-slate-900 p-4">
          <p className="text-sm text-slate-400">Pending</p>
          <p className="mt-2 text-2xl font-bold text-red-400">
            {pendingCount}
          </p>
        </div>

        <div className="rounded-xl border border-yellow-900 bg-slate-900 p-4">
          <p className="text-sm text-slate-400">Assigned / Active</p>
          <p className="mt-2 text-2xl font-bold text-yellow-400">
            {assignedCount}
          </p>
        </div>

        <div className="rounded-xl border border-green-900 bg-slate-900 p-4">
          <p className="text-sm text-slate-400">Resolved</p>
          <p className="mt-2 text-2xl font-bold text-green-400">
            {resolvedCount}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 text-sm text-slate-300">
        <span>🔴 Pending</span>
        <span>🟡 Assigned / Active</span>
        <span>🟢 Resolved</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800">
        <MapContainer
          center={[28.3949, 84.124]}
          zoom={7}
          scrollWheelZoom={true}
          style={{ height: "500px", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapView reports={gpsReports} />

          {gpsReports.map((report) => {
            const assignment = getAssignment(report.id);
            const team = assignment
              ? getTeam(assignment.team_id)
              : null;

            return (
              <Marker
                key={report.id}
                position={[
                  report.latitude as number,
                  report.longitude as number,
                ]}
                icon={getMarkerIcon(report)}
              >
                <Popup>
                  <div style={{ minWidth: "180px" }}>
                    <strong>Report #{report.id}</strong>
                    <p>Emergency: {report.emergency_type}</p>
                    <p>Location: {report.location}</p>
                    <p>Status: {report.status}</p>
                    <p>
                      Rescue Team: {team?.team_name || "Not assigned"}
                    </p>
                    <p>
                      Assignment: {assignment?.status || "Pending"}
                    </p>
                    <p>Description: {report.description}</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <p className="font-semibold">
          GPS Coverage: {gpsReports.length} / {reports.length} reports
        </p>
        <p className="mt-2 text-sm text-slate-400">
          Only reports with recorded GPS coordinates appear on this map.
          Reports without GPS coordinates are not placed at guessed locations.
        </p>
      </div>

      <button
        onClick={loadData}
        className="rounded-lg border border-slate-700 px-5 py-3 hover:bg-slate-800"
      >
        Refresh Coverage Map
      </button>
    </section>
  );
}
