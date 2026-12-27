
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Team = {
  id: number;
  team_name: string;
  base_location: string;
};

type Assignment = {
  id: number;
  report_id: number;
  status: string;
  assigned_at: string;
};

type Report = {
  id: number;
  emergency_type: string;
  location: string;
  description: string;
  status: string;
  latitude: number | null;
  longitude: number | null;
};

type Zone = {
  id: number;
  zone_name: string;
  location: string;
  description: string | null;
  status: string;
};

export default function TeamDashboard() {
  const router = useRouter();

  const [team, setTeam] = useState<Team | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState<number | null>(null);

  async function loadDashboard() {
    setLoading(true);
    setMessage("");

    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      router.replace("/team/login");
      return;
    }

    const { data: teamData, error: teamError } = await supabase
      .from("rescue_teams")
      .select("id, team_name, base_location")
      .eq("auth_user_id", userData.user.id)
      .maybeSingle();

    if (teamError || !teamData) {
      setMessage("No rescue team is linked to this account.");
      setLoading(false);
      return;
    }

    setTeam(teamData);

    const { data: assignmentData, error: assignmentError } =
      await supabase
        .from("rescue_assignments")
        .select("*")
        .eq("team_id", teamData.id)
        .order("assigned_at", { ascending: false });

    if (assignmentError) {
      setMessage("Could not load assignments: " + assignmentError.message);
      setLoading(false);
      return;
    }

    const currentAssignments = assignmentData || [];
    setAssignments(currentAssignments);

    const reportIds = currentAssignments
      .map((item: Assignment) => item.report_id)
      .filter((id: number) => id !== null);

    if (reportIds.length > 0) {
      const { data: reportData, error: reportError } = await supabase
        .from("emergency_reports")
        .select("*")
        .in("id", reportIds);

      if (reportError) {
        setMessage("Could not load emergency reports: " + reportError.message);
      } else {
        setReports(reportData || []);
      }
    } else {
      setReports([]);
    }

    const { data: zoneData, error: zoneError } = await supabase
      .from("search_zones")
      .select("*")
      .eq("team_id", teamData.id)
      .order("created_at", { ascending: false });

    if (zoneError) {
      setMessage("Could not load search zones: " + zoneError.message);
    } else {
      setZones(zoneData || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function updateAssignment(id: number, status: string) {
    setUpdating(id);
    setMessage("");

    const { error } = await supabase
      .from("rescue_assignments")
      .update({ status })
      .eq("id", id);

    if (error) {
      setMessage("Status update failed: " + error.message);
    } else {
      setMessage("Rescue operation status updated successfully!");
      await loadDashboard();
    }

    setUpdating(null);
  }

  async function updateZone(id: number, status: string) {
    setUpdating(id);
    setMessage("");

    const { error } = await supabase
      .from("search_zones")
      .update({ status })
      .eq("id", id);

    if (error) {
      setMessage("Zone update failed: " + error.message);
    } else {
      setMessage("Search zone status updated successfully!");
      await loadDashboard();
    }

    setUpdating(null);
  }

  async function updateLocation() {
    if (!team) return;

    if (!navigator.geolocation) {
      setMessage("GPS is not supported by this device.");
      return;
    }

    setMessage("Getting your GPS location...");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;

        const { error } = await supabase
          .from("rescue_team_locations")
          .upsert(
            {
              team_id: team.id,
              latitude,
              longitude,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "team_id" }
          );

        if (error) {
          setMessage("GPS update failed: " + error.message);
        } else {
          setMessage(
            `Location updated! GPS: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
          );
        }
      },
      (error) => {
        setMessage("GPS error: " + error.message);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/team/login");
    router.refresh();
  }

  function getReport(reportId: number) {
    return reports.find((report) => report.id === reportId);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        Loading rescue team dashboard...
      </main>
    );
  }

  if (!team) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-5 text-white">
        <div className="max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 text-center">
          <h1 className="text-xl font-bold">Team Account Error</h1>
          <p className="mt-3 text-sm text-red-300">{message}</p>
          <button
            onClick={logout}
            className="mt-5 rounded-lg bg-red-600 px-5 py-2"
          >
            Logout
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-red-400">
              JEEVANRAKSHAK AI 🇳🇵
            </p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
              Rescue Team Dashboard
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {team.team_name} · {team.base_location}
            </p>
          </div>

          <button
            onClick={logout}
            className="rounded-lg border border-red-500 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10"
          >
            Logout
          </button>
        </header>

        {message && (
          <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-200">
            {message}
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Assigned Missions</p>
            <p className="mt-2 text-3xl font-bold">{assignments.length}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Search Zones</p>
            <p className="mt-2 text-3xl font-bold">{zones.length}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Active Missions</p>
            <p className="mt-2 text-3xl font-bold text-yellow-400">
              {assignments.filter((a) =>
                ["Assigned", "On the Way", "On Site"].includes(a.status)
              ).length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Completed Missions</p>
            <p className="mt-2 text-3xl font-bold text-green-400">
              {assignments.filter((a) => a.status === "Resolved").length}
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-lg font-bold">Live GPS Location</h2>
          <p className="mt-1 text-sm text-slate-400">
            Send this device's current GPS location to the command center.
          </p>

          <button
            onClick={updateLocation}
            className="mt-4 w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500 sm:w-auto"
          >
            Update My GPS Location
          </button>
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">Assigned Emergency Missions</h2>
            <p className="text-sm text-slate-400">
              Emergencies assigned to your rescue team.
            </p>
          </div>

          {assignments.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center text-slate-400">
              No emergency missions assigned yet.
            </div>
          )}

          {assignments.map((assignment) => {
            const report = getReport(assignment.report_id);

            return (
              <div
                key={assignment.id}
                className="rounded-xl border border-slate-800 bg-slate-900 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-red-300">
                    Mission #{assignment.id}
                  </h3>
                  <span className="rounded-full bg-slate-800 px-3 py-1 text-xs">
                    {assignment.status}
                  </span>
                </div>

                {report ? (
                  <div className="mt-4 space-y-2 text-sm">
                    <p>
                      <span className="text-slate-400">Emergency:</span>{" "}
                      {report.emergency_type}
                    </p>
                    <p>
                      <span className="text-slate-400">Location:</span>{" "}
                      {report.location}
                    </p>
                    <p>
                      <span className="text-slate-400">Description:</span>{" "}
                      {report.description}
                    </p>
                    <p>
                      <span className="text-slate-400">Report status:</span>{" "}
                      {report.status}
                    </p>
                    {report.latitude !== null &&
                      report.longitude !== null && (
                        <p className="text-xs text-slate-400">
                          GPS: {report.latitude}, {report.longitude}
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-400">
                    Emergency report details are unavailable.
                  </p>
                )}

                <div className="mt-5">
                  <label className="mb-2 block text-sm text-slate-400">
                    Update Mission Status
                  </label>
                  <select
                    value={assignment.status}
                    disabled={updating === assignment.id}
                    onChange={(e) =>
                      updateAssignment(assignment.id, e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-white sm:max-w-xs"
                  >
                    <option value="Assigned">Assigned</option>
                    <option value="On the Way">On the Way</option>
                    <option value="On Site">On Site</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
            );
          })}
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">Assigned Search Zones</h2>
            <p className="text-sm text-slate-400">
              Monitor and update your assigned search areas.
            </p>
          </div>

          {zones.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center text-slate-400">
              No search zones assigned yet.
            </div>
          )}

          {zones.map((zone) => (
            <div
              key={zone.id}
              className="rounded-xl border border-slate-800 bg-slate-900 p-5"
            >
              <h3 className="font-bold text-blue-300">{zone.zone_name}</h3>
              <p className="mt-2 text-sm text-slate-300">
                Location: {zone.location}
              </p>
              {zone.description && (
                <p className="mt-2 text-sm text-slate-400">
                  {zone.description}
                </p>
              )}

              <label className="mb-2 mt-4 block text-sm text-slate-400">
                Search Zone Progress
              </label>
              <select
                value={zone.status}
                disabled={updating === zone.id}
                onChange={(e) => updateZone(zone.id, e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-white sm:max-w-xs"
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Unverified">Unverified</option>
              </select>
            </div>
          ))}
        </section>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={loadDashboard}
            className="rounded-lg bg-slate-800 px-5 py-3 font-semibold hover:bg-slate-700"
          >
            Refresh Dashboard
          </button>
        </div>

        <footer className="border-t border-slate-800 py-5 text-center text-xs text-slate-500">
          JeevanRakshak AI · Rescue Coordination Platform · Nepal
        </footer>
      </div>
    </main>
  );
}
