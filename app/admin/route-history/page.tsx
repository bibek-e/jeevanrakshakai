
"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";

const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false,
  loading: () => (
    <p className="p-5 text-slate-400">Loading route map...</p>
  ),
});

type Team = {
  id: number;
  team_name: string;
};

type LocationPoint = {
  id: number;
  latitude: number;
  longitude: number;
  recorded_at: string;
};

export default function RouteHistoryPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState("");
  const [points, setPoints] = useState<LocationPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [lastRefresh, setLastRefresh] = useState("");

  useEffect(() => {
    async function loadTeams() {
      const { data, error } = await supabase
        .from("rescue_teams")
        .select("id, team_name")
        .order("team_name");

      if (error) {
        setMessage(error.message);
        return;
      }

      setTeams(data || []);

      if (data && data.length > 0) {
        setSelectedTeam(String(data[0].id));
      }
    }

    loadTeams();
  }, []);

  const loadHistory = useCallback(async (teamId: string) => {
    if (!teamId) return;

    setLoading(true);
    setMessage("");

    const { data, error } = await supabase
      .from("rescue_team_location_history")
      .select("id, latitude, longitude, recorded_at")
      .eq("team_id", Number(teamId))
      .order("recorded_at", { ascending: true });

    if (error) {
      setMessage(error.message);
    } else {
      setPoints(data || []);
      setLastRefresh(new Date().toLocaleTimeString());

      if (!data || data.length === 0) {
        setMessage("No GPS history found for this team.");
      }
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    if (!selectedTeam) return;

    loadHistory(selectedTeam);

    const interval = setInterval(() => {
      loadHistory(selectedTeam);
    }, 10000);

    return () => clearInterval(interval);
  }, [selectedTeam, loadHistory]);

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <a
            href="/admin"
            className="text-sm text-blue-400 hover:underline"
          >
            ← Back to Admin Dashboard
          </a>

          <h1 className="mt-4 text-3xl font-bold">
            Rescue Team Live Route Tracking
          </h1>

          <p className="mt-2 text-slate-400">
            Monitor recorded rescue team GPS movements.
          </p>
        </div>

        <section className="mb-6 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-green-500/10 px-3 py-1 text-sm text-green-400">
              ● AUTO REFRESH ACTIVE
            </span>
            <span className="text-sm text-slate-400">
              Updates every 10 seconds
            </span>
          </div>

          <label className="mb-2 block text-sm font-medium">
            Select Rescue Team
          </label>

          <select
            value={selectedTeam}
            onChange={(e) => setSelectedTeam(e.target.value)}
            className="w-full max-w-md rounded-lg border border-slate-700 bg-slate-950 p-3 text-white"
          >
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.team_name}
              </option>
            ))}
          </select>

          <button
            onClick={() => loadHistory(selectedTeam)}
            disabled={loading || !selectedTeam}
            className="ml-0 mt-3 rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500 disabled:opacity-50 sm:ml-3"
          >
            {loading ? "Refreshing..." : "Refresh Now"}
          </button>

          <p className="mt-3 text-xs text-slate-400">
            Last refresh: {lastRefresh || "Waiting..."}
          </p>
        </section>

        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Total GPS Points</p>
            <h2 className="mt-2 text-3xl font-bold">
              {points.length}
            </h2>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              First Recorded Location
            </p>
            <h2 className="mt-2 text-lg font-semibold">
              {points.length
                ? new Date(points[0].recorded_at).toLocaleTimeString()
                : "Not available"}
            </h2>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              Latest Recorded Location
            </p>
            <h2 className="mt-2 text-lg font-semibold">
              {points.length
                ? new Date(
                    points[points.length - 1].recorded_at
                  ).toLocaleTimeString()
                : "Not available"}
            </h2>
          </div>
        </section>

        {message && (
          <div className="mb-5 rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4 text-yellow-300">
            {message}
          </div>
        )}

        <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 p-5">
            <h2 className="text-xl font-bold">
              Team Movement Route Map
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Green: First point · Red: Latest point · Blue: Route
            </p>
          </div>

          <div className="h-[500px]">
            <RouteMap points={points} />
          </div>
        </section>

        <section className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-4 text-xl font-bold">
            GPS History Records
          </h2>

          <div className="space-y-3">
            {points.map((point, index) => (
              <div
                key={point.id}
                className="rounded-lg border border-slate-800 bg-slate-950 p-4"
              >
                <p className="font-semibold">
                  GPS Point #{index + 1}
                </p>

                <p className="mt-1 text-sm text-slate-400">
                  Latitude: {point.latitude}
                </p>

                <p className="text-sm text-slate-400">
                  Longitude: {point.longitude}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {new Date(point.recorded_at).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
