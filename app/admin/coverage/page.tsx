
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Zone = {
  id: number;
  zone_name: string;
  location: string;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  team_id: number | null;
  status: string;
  created_at: string;
};

type Team = {
  id: number;
  team_name: string;
  base_location: string;
};

export default function CoverageTrackingPage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("All");

  async function loadData() {
    setLoading(true);

    const { data: zoneData, error: zoneError } = await supabase
      .from("search_zones")
      .select("*")
      .order("created_at", { ascending: false });

    const { data: teamData, error: teamError } = await supabase
      .from("rescue_teams")
      .select("id, team_name, base_location");

    if (zoneError || teamError) {
      setMessage(zoneError?.message || teamError?.message || "Unable to load data.");
    } else {
      setZones((zoneData || []) as Zone[]);
      setTeams((teamData || []) as Team[]);
      setMessage("");
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function updateStatus(id: number, status: string) {
    setMessage("");

    const { error } = await supabase
      .from("search_zones")
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Zone status updated successfully!");
    await loadData();
  }

  function getTeamName(teamId: number | null) {
    if (!teamId) return "Not Assigned";

    const team = teams.find((item) => item.id === teamId);
    return team?.team_name || "Unknown Team";
  }

  const pending = zones.filter((z) => z.status === "Pending").length;
  const inProgress = zones.filter((z) => z.status === "In Progress").length;
  const completed = zones.filter((z) => z.status === "Completed").length;
  const unverified = zones.filter((z) => z.status === "Unverified").length;

  const total = zones.length;
  const coverage = total > 0 ? Math.round((completed / total) * 100) : 0;

  const filteredZones =
    filter === "All"
      ? zones
      : zones.filter((zone) => zone.status === filter);

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white sm:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">
              Search Zone Coverage Tracking
            </h1>
            <p className="mt-2 text-slate-400">
              Monitor rescue team search progress and zone coverage.
            </p>
          </div>

          <button
            onClick={loadData}
            className="rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500"
          >
            Refresh
          </button>
        </div>

        {message && (
          <div className="mb-5 rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-blue-300">
            {message}
          </div>
        )}

        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Total Zones</p>
            <h2 className="mt-2 text-3xl font-bold">{total}</h2>
          </div>

          <div className="rounded-xl border border-yellow-500/20 bg-slate-900 p-5">
            <p className="text-sm text-yellow-400">Pending Zones</p>
            <h2 className="mt-2 text-3xl font-bold">{pending}</h2>
          </div>

          <div className="rounded-xl border border-blue-500/20 bg-slate-900 p-5">
            <p className="text-sm text-blue-400">In Progress</p>
            <h2 className="mt-2 text-3xl font-bold">{inProgress}</h2>
          </div>

          <div className="rounded-xl border border-green-500/20 bg-slate-900 p-5">
            <p className="text-sm text-green-400">Completed Zones</p>
            <h2 className="mt-2 text-3xl font-bold">{completed}</h2>
          </div>
        </div>

        <section className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Overall Search Coverage</h2>
              <p className="mt-1 text-sm text-slate-400">
                Percentage of zones marked as completed.
              </p>
            </div>

            <span className="text-3xl font-bold text-green-400">
              {coverage}%
            </span>
          </div>

          <div className="h-4 overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full rounded-full bg-green-500 transition-all duration-500"
              style={{ width: `${coverage}%` }}
            />
          </div>

          <div className="mt-3 flex justify-between text-sm text-slate-400">
            <span>{completed} completed</span>
            <span>{total} total zones</span>
          </div>
        </section>

        <section className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="mb-4 text-xl font-bold">Rescue Team Coverage</h2>

          {teams.length === 0 ? (
            <p className="text-slate-400">No rescue teams registered.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {teams.map((team) => {
                const teamZones = zones.filter(
                  (zone) => zone.team_id === team.id
                );

                const teamCompleted = teamZones.filter(
                  (zone) => zone.status === "Completed"
                ).length;

                const teamCoverage =
                  teamZones.length > 0
                    ? Math.round((teamCompleted / teamZones.length) * 100)
                    : 0;

                return (
                  <div
                    key={team.id}
                    className="rounded-lg border border-slate-700 bg-slate-950 p-4"
                  >
                    <h3 className="font-bold">{team.team_name}</h3>
                    <p className="mt-1 text-sm text-slate-400">
                      Base: {team.base_location}
                    </p>

                    <div className="mt-4 flex justify-between text-sm">
                      <span className="text-slate-400">
                        Assigned zones: {teamZones.length}
                      </span>
                      <span className="font-semibold text-green-400">
                        {teamCoverage}%
                      </span>
                    </div>

                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-700">
                      <div
                        className="h-full rounded-full bg-green-500"
                        style={{ width: `${teamCoverage}%` }}
                      />
                    </div>

                    <p className="mt-2 text-xs text-slate-400">
                      {teamCompleted} of {teamZones.length} zones completed
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Zone Progress Details</h2>
              <p className="mt-1 text-sm text-slate-400">
                Update the search progress of each zone.
              </p>
            </div>

            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-white"
            >
              <option value="All">All Zones</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Unverified">Unverified</option>
            </select>
          </div>

          {loading ? (
            <p className="py-8 text-center text-slate-400">
              Loading search zones...
            </p>
          ) : filteredZones.length === 0 ? (
            <p className="py-8 text-center text-slate-400">
              No search zones found.
            </p>
          ) : (
            <div className="space-y-4">
              {filteredZones.map((zone) => (
                <div
                  key={zone.id}
                  className="rounded-xl border border-slate-700 bg-slate-950 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold">{zone.zone_name}</h3>
                      <p className="mt-1 text-sm text-slate-400">
                        Location: {zone.location}
                      </p>
                      {zone.description && (
                        <p className="mt-2 text-sm text-slate-300">
                          {zone.description}
                        </p>
                      )}
                    </div>

                    <span className="rounded-full bg-slate-800 px-3 py-1 text-sm">
                      {zone.status}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <p className="text-slate-400">
                      Rescue Team:{" "}
                      <span className="font-semibold text-white">
                        {getTeamName(zone.team_id)}
                      </span>
                    </p>

                    <p className="text-slate-400">
                      GPS:{" "}
                      <span className="text-white">
                        {zone.latitude !== null && zone.longitude !== null
                          ? `${zone.latitude}, ${zone.longitude}`
                          : "Not available"}
                      </span>
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <label className="text-sm text-slate-400">
                      Update Search Status
                    </label>

                    <select
                      value={zone.status}
                      onChange={(e) =>
                        updateStatus(zone.id, e.target.value)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white"
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                      <option value="Unverified">Unverified</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
