
"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";

const LiveMap = dynamic(() => import("./LiveMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[450px] items-center justify-center rounded-xl bg-slate-900 text-slate-400">
      Loading map...
    </div>
  ),
});

type Team = {
  id: number;
  team_name: string;
  base_location: string;
};

type TeamLocation = {
  id: number;
  team_id: number;
  latitude: number;
  longitude: number;
  updated_at: string;
  team_name: string;
};

export default function LiveTrackingPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [locations, setLocations] = useState<TeamLocation[]>([]);
  const [selectedTeam, setSelectedTeam] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadData() {
    const { data: teamData, error: teamError } = await supabase
      .from("rescue_teams")
      .select("id, team_name, base_location")
      .order("team_name");

    const { data: locationData, error: locationError } = await supabase
      .from("rescue_team_locations")
      .select("*")
      .order("updated_at", { ascending: false });

    if (teamError || locationError) {
      setMessage(
        teamError?.message ||
        locationError?.message ||
        "Unable to load tracking data."
      );
      setLoading(false);
      return;
    }

    const availableTeams = (teamData || []) as Team[];
    const savedLocations = locationData || [];

    setTeams(availableTeams);

    const mappedLocations: TeamLocation[] = savedLocations.map(
      (item: any) => ({
        id: item.id,
        team_id: item.team_id,
        latitude: item.latitude,
        longitude: item.longitude,
        updated_at: item.updated_at,
        team_name:
          availableTeams.find((team) => team.id === item.team_id)
            ?.team_name || "Unknown Team",
      })
    );

    setLocations(mappedLocations);
    setLoading(false);
  }

  useEffect(() => {
    loadData();

    const interval = setInterval(() => {
      loadData();
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  async function updateMyLocation() {
    if (!selectedTeam) {
      setMessage("Please select a rescue team first.");
      return;
    }

    if (!navigator.geolocation) {
      setMessage("GPS is not supported by this browser.");
      return;
    }

    setSaving(true);
    setMessage("Getting GPS location...");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        const { error } = await supabase
          .from("rescue_team_locations")
          .upsert(
            {
              team_id: Number(selectedTeam),
              latitude,
              longitude,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "team_id" }
          );

        if (error) {
          setMessage("Location save failed: " + error.message);
        } else {
          setMessage(
            `Location updated successfully! GPS: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
          );
          await loadData();
        }

        setSaving(false);
      },
      (error) => {
        setMessage("GPS error: " + error.message);
        setSaving(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }

  const totalTeams = teams.length;
  const trackedTeams = locations.length;
  const untrackedTeams = Math.max(0, totalTeams - trackedTeams);

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white sm:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">
              Rescue Team Live Location
            </h1>
            <p className="mt-2 text-slate-400">
              Monitor and update rescue team GPS locations.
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
          <div className="mb-5 rounded-lg border border-blue-500/30 bg-blue-500/10 p-4 text-sm text-blue-300">
            {message}
          </div>
        )}

        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Total Rescue Teams</p>
            <h2 className="mt-2 text-3xl font-bold">{totalTeams}</h2>
          </div>

          <div className="rounded-xl border border-green-500/20 bg-slate-900 p-5">
            <p className="text-sm text-green-400">Tracked Teams</p>
            <h2 className="mt-2 text-3xl font-bold">{trackedTeams}</h2>
          </div>

          <div className="rounded-xl border border-yellow-500/20 bg-slate-900 p-5">
            <p className="text-sm text-yellow-400">Not Yet Tracked</p>
            <h2 className="mt-2 text-3xl font-bold">{untrackedTeams}</h2>
          </div>
        </div>

        <section className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="mb-4 text-xl font-bold">
            Update Rescue Team Location
          </h2>

          <p className="mb-4 text-sm text-slate-400">
            Select a team and allow GPS permission to save the current
            device location for that team.
          </p>

          <div className="flex flex-col gap-4 sm:flex-row">
            <select
              value={selectedTeam}
              onChange={(e) => setSelectedTeam(e.target.value)}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white"
            >
              <option value="">Select Rescue Team</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.team_name} - {team.base_location}
                </option>
              ))}
            </select>

            <button
              onClick={updateMyLocation}
              disabled={saving || !selectedTeam}
              className="rounded-lg bg-green-600 px-6 py-3 font-semibold hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Updating GPS..." : "Update My GPS Location"}
            </button>
          </div>
        </section>

        <section className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div className="mb-4">
            <h2 className="text-xl font-bold">
              Live Rescue Team Map
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Map refreshes automatically every 10 seconds.
            </p>
          </div>

          <LiveMap locations={locations} />
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="mb-5 text-xl font-bold">
            Team Location Details
          </h2>

          {loading ? (
            <p className="text-slate-400">Loading locations...</p>
          ) : locations.length === 0 ? (
            <p className="text-slate-400">
              No team GPS locations available yet.
            </p>
          ) : (
            <div className="space-y-4">
              {locations.map((location) => (
                <div
                  key={location.id}
                  className="rounded-lg border border-slate-700 bg-slate-950 p-4"
                >
                  <h3 className="font-bold text-green-400">
                    {location.team_name}
                  </h3>

                  <p className="mt-2 text-sm text-slate-300">
                    Latitude: {location.latitude}
                  </p>

                  <p className="text-sm text-slate-300">
                    Longitude: {location.longitude}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    Last update:{" "}
                    {new Date(location.updated_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="mt-6 text-xs text-slate-500">
          Note: This version saves the current browser device GPS
          location for the selected team. It does not yet track a
          separate rescue team phone continuously.
        </p>
      </div>
    </main>
  );
}
