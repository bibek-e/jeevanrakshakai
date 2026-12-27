
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Team = {
  id: number;
  team_name: string;
  base_location: string;
  status: string;
};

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

export default function SearchZonesPage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [zoneName, setZoneName] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [teamId, setTeamId] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("All");

  async function loadData() {
    setLoading(true);
    setMessage("");

    const [zoneResult, teamResult] = await Promise.all([
      supabase
        .from("search_zones")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("rescue_teams")
        .select("id, team_name, base_location, status")
        .order("created_at", { ascending: false }),
    ]);

    if (zoneResult.error || teamResult.error) {
      setMessage(
        zoneResult.error?.message ||
        teamResult.error?.message ||
        "Unable to load data."
      );
    } else {
      setZones((zoneResult.data || []) as Zone[]);
      setTeams((teamResult.data || []) as Team[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function createZone(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const lat = latitude.trim() === "" ? null : Number(latitude);
    const lng = longitude.trim() === "" ? null : Number(longitude);

    if (
      (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) ||
      (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180))
    ) {
      setMessage("Please enter valid GPS coordinates.");
      setLoading(false);
      return;
    }

    if ((lat === null) !== (lng === null)) {
      setMessage("Enter both latitude and longitude, or leave both empty.");
      setLoading(false);
      return;
    }

    const { data: userData } = await supabase.auth.getUser();

    const { error } = await supabase.from("search_zones").insert({
      zone_name: zoneName.trim(),
      location: location.trim(),
      description: description.trim() || null,
      latitude: lat,
      longitude: lng,
      team_id: teamId ? Number(teamId) : null,
      assigned_by: userData.user?.id || null,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Search zone created successfully!");

      setZoneName("");
      setLocation("");
      setDescription("");
      setLatitude("");
      setLongitude("");
      setTeamId("");

      await loadData();
    }

    setLoading(false);
  }

  async function updateZoneStatus(id: number, status: string) {
    const { error } = await supabase
      .from("search_zones")
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Zone status updated successfully!");
      await loadData();
    }
  }

  async function assignTeam(id: number, selectedTeam: string) {
    const { error } = await supabase
      .from("search_zones")
      .update({
        team_id: selectedTeam ? Number(selectedTeam) : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Rescue team assignment updated!");
      await loadData();
    }
  }

  async function deleteZone(id: number) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this search zone?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("search_zones")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Search zone deleted.");
      await loadData();
    }
  }

  function getTeamName(id: number | null) {
    if (!id) return "Not assigned";

    return (
      teams.find((team) => team.id === id)?.team_name ||
      "Unknown team"
    );
  }

  const filteredZones =
    filter === "All"
      ? zones
      : zones.filter((zone) => zone.status === filter);

  const pendingCount = zones.filter(
    (zone) => zone.status === "Pending"
  ).length;

  const progressCount = zones.filter(
    (zone) => zone.status === "In Progress"
  ).length;

  const completedCount = zones.filter(
    (zone) => zone.status === "Completed"
  ).length;

  return (
    <main className="min-h-screen bg-slate-950 text-white p-5 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-8">

        <header>
          <p className="text-sm font-bold uppercase tracking-widest text-red-400">
            JeevanRakshak AI
          </p>

          <h1 className="text-3xl font-bold mt-2">
            Search Zone Management
          </h1>

          <p className="text-slate-400 mt-2">
            Create search zones and coordinate rescue team coverage.
          </p>
        </header>

        {message && (
          <div className="rounded-lg border border-slate-700 bg-slate-900 p-4 text-sm">
            {message}
          </div>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-yellow-900 bg-slate-900 p-5">
            <p className="text-slate-400">Pending Zones</p>
            <p className="text-3xl font-bold text-yellow-400 mt-2">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-xl border border-blue-900 bg-slate-900 p-5">
            <p className="text-slate-400">In Progress</p>
            <p className="text-3xl font-bold text-blue-400 mt-2">
              {progressCount}
            </p>
          </div>

          <div className="rounded-xl border border-green-900 bg-slate-900 p-5">
            <p className="text-slate-400">Completed Zones</p>
            <p className="text-3xl font-bold text-green-400 mt-2">
              {completedCount}
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="text-xl font-bold mb-5">
            Create Search Zone
          </h2>

          <form onSubmit={createZone} className="space-y-4">
            <div>
              <label className="block text-sm mb-2">Zone Name</label>
              <input
                required
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder="Example: Kathmandu Zone A"
                className="w-full rounded-lg bg-slate-950 border border-slate-700 p-3"
              />
            </div>

            <div>
              <label className="block text-sm mb-2">Location</label>
              <input
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Enter affected area"
                className="w-full rounded-lg bg-slate-950 border border-slate-700 p-3"
              />
            </div>

            <div>
              <label className="block text-sm mb-2">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the search area..."
                rows={3}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 p-3"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm mb-2">
                  Latitude (Optional)
                </label>
                <input
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="27.7172"
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 p-3"
                />
              </div>

              <div>
                <label className="block text-sm mb-2">
                  Longitude (Optional)
                </label>
                <input
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="85.3240"
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 p-3"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm mb-2">
                Assign Rescue Team (Optional)
              </label>

              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 p-3"
              >
                <option value="">No team assigned</option>

                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.team_name} - {team.base_location}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto rounded-lg bg-red-600 hover:bg-red-700 px-6 py-3 font-bold disabled:opacity-50"
            >
              {loading ? "Please wait..." : "Create Search Zone"}
            </button>
          </form>
        </section>

        <section>
          <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
            <h2 className="text-xl font-bold">
              Search Zones ({zones.length})
            </h2>

            <div className="flex gap-2 flex-wrap">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-lg p-2"
              >
                <option value="All">All Zones</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Unverified">Unverified</option>
              </select>

              <button
                onClick={loadData}
                className="rounded-lg border border-slate-700 px-4 py-2 hover:bg-slate-800"
              >
                Refresh
              </button>
            </div>
          </div>

          {loading && (
            <p className="text-slate-400 mb-4">Loading search zones...</p>
          )}

          <div className="space-y-4">
            {filteredZones.map((zone) => (
              <article
                key={zone.id}
                className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4"
              >
                <div className="flex justify-between flex-wrap gap-3">
                  <div>
                    <h3 className="text-lg font-bold">
                      {zone.zone_name}
                    </h3>
                    <p className="text-slate-400 text-sm mt-1">
                      {zone.location}
                    </p>
                  </div>

                  <span className="text-sm rounded-lg bg-slate-800 px-3 py-2">
                    {zone.status}
                  </span>
                </div>

                {zone.description && (
                  <p className="text-slate-300 text-sm">
                    {zone.description}
                  </p>
                )}

                {zone.latitude !== null &&
                  zone.longitude !== null && (
                    <p className="text-green-400 text-sm">
                      GPS: {zone.latitude}, {zone.longitude}
                    </p>
                  )}

                <div>
                  <label className="block text-sm text-slate-400 mb-2">
                    Assigned Rescue Team
                  </label>

                  <select
                    value={zone.team_id?.toString() || ""}
                    onChange={(e) =>
                      assignTeam(zone.id, e.target.value)
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3"
                  >
                    <option value="">No team assigned</option>

                    {teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.team_name} - {team.base_location}
                      </option>
                    ))}
                  </select>

                  <p className="text-xs text-slate-500 mt-2">
                    Current team: {getTeamName(zone.team_id)}
                  </p>
                </div>

                <div>
                  <label className="block text-sm text-slate-400 mb-2">
                    Search Status
                  </label>

                  <select
                    value={zone.status}
                    onChange={(e) =>
                      updateZoneStatus(zone.id, e.target.value)
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Unverified">Unverified</option>
                  </select>
                </div>

                <button
                  onClick={() => deleteZone(zone.id)}
                  className="rounded-lg border border-red-800 text-red-400 px-4 py-2 hover:bg-red-950"
                >
                  Delete Zone
                </button>

                <p className="text-xs text-slate-500">
                  Created: {new Date(zone.created_at).toLocaleString()}
                </p>
              </article>
            ))}

            {!loading && filteredZones.length === 0 && (
              <p className="text-slate-400 rounded-lg bg-slate-900 p-5">
                No search zones found.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
