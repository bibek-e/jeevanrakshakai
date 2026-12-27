
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Report = {
  id: number;
  emergency_type: string;
  location: string;
  status: string;
  latitude: number | null;
  longitude: number | null;
};

type Team = {
  id: number;
  team_name: string;
  base_location: string;
};

type TeamLocation = {
  team_id: number;
  latitude: number;
  longitude: number;
  updated_at: string;
};

type DispatchResult = {
  team: Team;
  distance: number;
  eta: number;
  updatedAt: string;
};

function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
) {
  const R = 6371;
  const toRad = (value: number) => (value * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function DispatchPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [locations, setLocations] = useState<TeamLocation[]>([]);
  const [selectedReport, setSelectedReport] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [lastRefresh, setLastRefresh] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage("");

    const [reportResult, teamResult, locationResult] = await Promise.all([
      supabase
        .from("emergency_reports")
        .select("id, emergency_type, location, status, latitude, longitude")
        .not("latitude", "is", null)
        .not("longitude", "is", null)
        .order("created_at", { ascending: false }),

      supabase
        .from("rescue_teams")
        .select("id, team_name, base_location")
        .order("team_name"),

      supabase
        .from("rescue_team_locations")
        .select("team_id, latitude, longitude, updated_at"),
    ]);

    if (reportResult.error) {
      setMessage("Emergency reports: " + reportResult.error.message);
    } else {
      const data = reportResult.data || [];
      setReports(data);

      if (
        data.length > 0 &&
        !data.some((report) => String(report.id) === selectedReport)
      ) {
        setSelectedReport(String(data[0].id));
      }
    }

    if (teamResult.error) {
      setMessage("Rescue teams: " + teamResult.error.message);
    } else {
      setTeams(teamResult.data || []);
    }

    if (locationResult.error) {
      setMessage("Team locations: " + locationResult.error.message);
    } else {
      setLocations(locationResult.data || []);
    }

    setLastRefresh(new Date().toLocaleTimeString());
    setLoading(false);
  }, [selectedReport]);

  useEffect(() => {
    loadData();

    const interval = setInterval(loadData, 10000);

    return () => clearInterval(interval);
  }, [loadData]);

  const report = reports.find(
    (item) => String(item.id) === selectedReport
  );

  const results: DispatchResult[] =
    report &&
    report.latitude !== null &&
    report.longitude !== null
      ? teams
          .map((team) => {
            const gps = locations.find(
              (location) => location.team_id === team.id
            );

            if (!gps) return null;

            const distance = calculateDistance(
              report.latitude!,
              report.longitude!,
              gps.latitude,
              gps.longitude
            );

            // Illustrative estimate: assumes average speed of 25 km/h.
            const eta = Math.max(1, Math.ceil((distance / 25) * 60));

            return {
              team,
              distance,
              eta,
              updatedAt: gps.updated_at,
            };
          })
          .filter((item): item is DispatchResult => item !== null)
          .sort((a, b) => a.distance - b.distance)
      : [];

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-6xl">
        <a
          href="/admin"
          className="text-sm text-blue-400 hover:underline"
        >
          ← Back to Admin Dashboard
        </a>

        <h1 className="mt-5 text-3xl font-bold">
          Emergency Distance & ETA
        </h1>

        <p className="mt-2 text-slate-400">
          Compare emergency locations with the latest GPS position of rescue teams.
        </p>

        <div className="mt-5 rounded-xl border border-green-500/30 bg-green-500/10 p-4">
          <p className="font-semibold text-green-400">
            ● Automatic Data Refresh
          </p>
          <p className="mt-1 text-sm text-slate-300">
            Refreshes every 10 seconds.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Last refresh: {lastRefresh || "Waiting..."}
          </p>
        </div>

        <section className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <label className="mb-2 block font-semibold">
            Select Emergency Report
          </label>

          <select
            value={selectedReport}
            onChange={(e) => setSelectedReport(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-white"
          >
            <option value="">Select emergency</option>
            {reports.map((item) => (
              <option key={item.id} value={item.id}>
                #{item.id} - {item.emergency_type} - {item.location}
              </option>
            ))}
          </select>

          {report && (
            <div className="mt-4 rounded-lg bg-slate-950 p-4">
              <p className="font-semibold">
                {report.emergency_type} Emergency
              </p>
              <p className="mt-1 text-sm text-slate-400">
                Location: {report.location}
              </p>
              <p className="text-sm text-slate-400">
                Status: {report.status}
              </p>
              <p className="text-sm text-slate-400">
                GPS: {report.latitude}, {report.longitude}
              </p>
            </div>
          )}
        </section>

        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">GPS Emergencies</p>
            <h2 className="mt-2 text-3xl font-bold">{reports.length}</h2>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Tracked Teams</p>
            <h2 className="mt-2 text-3xl font-bold">{locations.length}</h2>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Available GPS Matches</p>
            <h2 className="mt-2 text-3xl font-bold">{results.length}</h2>
          </div>
        </section>

        {message && (
          <div className="mt-5 rounded-lg bg-red-500/10 p-4 text-red-300">
            {message}
          </div>
        )}

        <section className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-xl font-bold">
            Rescue Team Distance & ETA
          </h2>

          {loading ? (
            <p className="mt-4 text-slate-400">Loading data...</p>
          ) : !report ? (
            <p className="mt-4 text-slate-400">
              Select an emergency report with GPS coordinates.
            </p>
          ) : results.length === 0 ? (
            <p className="mt-4 text-slate-400">
              No rescue team GPS locations available yet.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {results.map((item, index) => (
                <div
                  key={item.team.id}
                  className="rounded-xl border border-slate-700 bg-slate-950 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold">
                      {index + 1}. {item.team.team_name}
                    </h3>

                    {index === 0 && (
                      <span className="rounded-full bg-green-500/10 px-3 py-1 text-xs text-green-400">
                        Nearest by GPS distance
                      </span>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-slate-400">
                        Straight-line distance
                      </p>
                      <p className="mt-1 text-2xl font-bold">
                        {item.distance.toFixed(2)} km
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">
                        Illustrative ETA
                      </p>
                      <p className="mt-1 text-2xl font-bold">
                        {item.eta} min
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-slate-500">
                    Last GPS update:{" "}
                    {new Date(item.updatedAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="mt-5 text-xs leading-6 text-slate-500">
          Important: Distance is calculated as a straight line, not a road route.
          ETA assumes an illustrative average speed of 25 km/h and does not use
          live traffic or road conditions. Confirm actual routes and safety
          before dispatch. This tool does not dispatch teams automatically.
        </p>

        <button
          onClick={loadData}
          disabled={loading}
          className="mt-5 rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500 disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh Data"}
        </button>
      </div>
    </main>
  );
}
