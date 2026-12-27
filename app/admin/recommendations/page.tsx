
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Report = {
  id: number;
  emergency_type: string;
  location: string;
  description: string;
  status: string;
  latitude: number;
  longitude: number;
};

type Team = {
  id: number;
  team_name: string;
  base_location: string;
  skills: string[];
  capacity: number;
  status: string;
};

type TeamLocation = {
  team_id: number;
  latitude: number;
  longitude: number;
  updated_at: string;
};

type Assignment = {
  id: number;
  report_id: number;
  team_id: number;
  status: string;
};

type Recommendation = {
  team: Team;
  distance: number;
  skillMatch: number;
  activeMissions: number;
  score: number;
  available: boolean;
  reasons: string[];
};

const ACTIVE_STATUSES = ["Assigned", "On the Way", "On Site"];

function getDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getRequiredSkills(type: string): string[] {
  const value = type.toLowerCase();

  if (value.includes("flood")) {
    return ["flood rescue", "first aid"];
  }

  if (value.includes("fire")) {
    return ["fire rescue", "first aid"];
  }

  if (value.includes("landslide")) {
    return ["search and rescue", "first aid"];
  }

  if (value.includes("earthquake")) {
    return ["search and rescue", "first aid"];
  }

  if (value.includes("accident")) {
    return ["first aid", "medical"];
  }

  return ["first aid"];
}

export default function RecommendationsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [locations, setLocations] = useState<TeamLocation[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedReport, setSelectedReport] = useState("");
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [assigningTeam, setAssigningTeam] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [lastRefresh, setLastRefresh] = useState("");

  const loadData = useCallback(async () => {
    const [
      reportResult,
      teamResult,
      locationResult,
      assignmentResult,
    ] = await Promise.all([
      supabase
        .from("emergency_reports")
        .select("id, emergency_type, location, description, status, latitude, longitude")
        .not("latitude", "is", null)
        .not("longitude", "is", null)
        .order("created_at", { ascending: false }),

      supabase
        .from("rescue_teams")
        .select("id, team_name, base_location, skills, capacity, status"),

      supabase
        .from("rescue_team_locations")
        .select("team_id, latitude, longitude, updated_at"),

      supabase
        .from("rescue_assignments")
        .select("id, report_id, team_id, status"),
    ]);

    const error =
      reportResult.error ||
      teamResult.error ||
      locationResult.error ||
      assignmentResult.error;

    if (error) {
      setMessage("Could not load data: " + error.message);
      setLoading(false);
      return;
    }

    setReports((reportResult.data || []) as Report[]);
    setTeams((teamResult.data || []) as Team[]);
    setLocations((locationResult.data || []) as TeamLocation[]);
    setAssignments((assignmentResult.data || []) as Assignment[]);
    setLastRefresh(new Date().toLocaleTimeString());
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();

    const interval = setInterval(loadData, 10000);

    return () => clearInterval(interval);
  }, [loadData]);

  useEffect(() => {
    if (!selectedReport && reports.length > 0) {
      setSelectedReport(String(reports[0].id));
    }
  }, [reports, selectedReport]);

  useEffect(() => {
    const report = reports.find(
      (item) => String(item.id) === selectedReport
    );

    if (!report) {
      setRecommendations([]);
      return;
    }

    const requiredSkills = getRequiredSkills(report.emergency_type);

    const results = teams.map((team) => {
      const gps = locations.find(
        (item) => item.team_id === team.id
      );

      const activeMissions = assignments.filter(
        (item) =>
          item.team_id === team.id &&
          ACTIVE_STATUSES.includes(item.status)
      ).length;

      const capacity = Math.max(team.capacity || 1, 1);
      const available =
        team.status?.toLowerCase() === "available" &&
        activeMissions < capacity &&
        Boolean(gps);

      const distance = gps
        ? getDistance(
            report.latitude,
            report.longitude,
            gps.latitude,
            gps.longitude
          )
        : Infinity;

      const teamSkills = (team.skills || []).map((skill) =>
        skill.toLowerCase().trim()
      );

      const matchedSkills = requiredSkills.filter((skill) =>
        teamSkills.some(
          (teamSkill) =>
            teamSkill.includes(skill) ||
            skill.includes(teamSkill)
        )
      );

      const skillMatch =
        requiredSkills.length > 0
          ? (matchedSkills.length / requiredSkills.length) * 100
          : 0;

      const distanceScore = Number.isFinite(distance)
        ? Math.max(0, 100 - distance * 5)
        : 0;

      const capacityScore = Math.max(
        0,
        ((capacity - activeMissions) / capacity) * 100
      );

      const score = Math.round(
        distanceScore * 0.5 +
        skillMatch * 0.4 +
        capacityScore * 0.1
      );

      const reasons = [
        gps
          ? `${distance.toFixed(2)} km GPS distance`
          : "No GPS location available",
        `${matchedSkills.length}/${requiredSkills.length} required skills matched`,
        `${activeMissions}/${capacity} active missions`,
        `Team status: ${team.status}`,
      ];

      return {
        team,
        distance,
        skillMatch,
        activeMissions,
        score,
        available,
        reasons,
      };
    });

    results.sort((a, b) => {
      if (a.available !== b.available) {
        return a.available ? -1 : 1;
      }

      return b.score - a.score;
    });

    setRecommendations(results);
  }, [selectedReport, reports, teams, locations, assignments]);

  async function approveRecommendation(teamId: number) {
    const reportId = Number(selectedReport);

    if (!reportId) return;

    const existingAssignment = assignments.find(
      (item) =>
        item.report_id === reportId &&
        ACTIVE_STATUSES.includes(item.status)
    );

    if (existingAssignment) {
      setMessage(
        "This emergency already has an active rescue assignment."
      );
      return;
    }

    const recommendation = recommendations.find(
      (item) => item.team.id === teamId
    );

    if (!recommendation?.available) {
      setMessage("This team is not currently available for assignment.");
      return;
    }

    setAssigningTeam(teamId);
    setMessage("");

    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      setMessage("Admin login required.");
      setAssigningTeam(null);
      return;
    }

    const { error } = await supabase
      .from("rescue_assignments")
      .insert({
        report_id: reportId,
        team_id: teamId,
        volunteer_id: null,
        assigned_by: userData.user.id,
        status: "Assigned",
      });

    if (error) {
      setMessage("Assignment failed: " + error.message);
    } else {
      setMessage("Rescue team assigned successfully!");
      await loadData();
    }

    setAssigningTeam(null);
  }

  const selectedEmergency = reports.find(
    (item) => String(item.id) === selectedReport
  );

  const activeAssignment = assignments.find(
    (item) =>
      item.report_id === Number(selectedReport) &&
      ACTIVE_STATUSES.includes(item.status)
  );

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <p className="text-sm font-semibold text-red-400">
            JEEVANRAKSHAK AI
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            AI-based Rescue Team Recommendation
          </h1>

          <p className="mt-2 text-slate-400">
            Find suitable rescue teams using GPS, skills and availability.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-full bg-green-500/10 px-3 py-1 text-green-400">
              ● Automatic Data Refresh
            </span>
            <span className="text-slate-400">
              Every 10 seconds
            </span>
            <span className="text-slate-500">
              Last refresh: {lastRefresh || "Loading..."}
            </span>
          </div>
        </div>

        {message && (
          <div className="mb-5 rounded-lg border border-slate-700 bg-slate-900 p-4 text-sm">
            {message}
          </div>
        )}

        <section className="mb-6 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-4 text-xl font-semibold">
            Select Emergency Report
          </h2>

          <select
            value={selectedReport}
            onChange={(e) => setSelectedReport(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-white"
          >
            {reports.length === 0 && (
              <option value="">No GPS emergencies found</option>
            )}

            {reports.map((report) => (
              <option key={report.id} value={report.id}>
                #{report.id} - {report.emergency_type} - {report.location}
              </option>
            ))}
          </select>

          {selectedEmergency && (
            <div className="mt-4 rounded-lg bg-slate-950 p-4">
              <h3 className="font-semibold text-red-400">
                {selectedEmergency.emergency_type} Emergency
              </h3>
              <p className="mt-2 text-sm text-slate-300">
                Location: {selectedEmergency.location}
              </p>
              <p className="text-sm text-slate-300">
                Status: {selectedEmergency.status}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                GPS: {selectedEmergency.latitude},{" "}
                {selectedEmergency.longitude}
              </p>
              <p className="mt-2 text-sm text-slate-400">
                Required skills:{" "}
                {getRequiredSkills(selectedEmergency.emergency_type).join(", ")}
              </p>
            </div>
          )}
        </section>

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">GPS Emergencies</p>
            <p className="mt-2 text-3xl font-bold">{reports.length}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Rescue Teams</p>
            <p className="mt-2 text-3xl font-bold">{teams.length}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">GPS Tracked Teams</p>
            <p className="mt-2 text-3xl font-bold">
              {locations.length}
            </p>
          </div>
        </div>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-2 text-xl font-semibold">
            Recommended Rescue Teams
          </h2>

          <p className="mb-5 text-sm text-slate-400">
            Ranked using distance (50%), required skills (40%) and
            remaining capacity (10%).
          </p>

          {loading ? (
            <p className="text-slate-400">Loading recommendations...</p>
          ) : recommendations.length === 0 ? (
            <p className="text-slate-400">
              No rescue teams found.
            </p>
          ) : (
            <div className="space-y-4">
              {recommendations.map((item, index) => (
                <div
                  key={item.team.id}
                  className="rounded-xl border border-slate-700 bg-slate-950 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        RANK #{index + 1}
                      </p>

                      <h3 className="mt-1 text-lg font-bold">
                        {item.team.team_name}
                      </h3>

                      <p className="text-sm text-slate-400">
                        {item.team.base_location}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-2xl font-bold text-blue-400">
                        {item.score}/100
                      </p>
                      <p className="text-xs text-slate-500">
                        Recommendation score
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                    <div>
                      <p className="text-slate-500">Distance</p>
                      <p className="mt-1 font-semibold">
                        {Number.isFinite(item.distance)
                          ? `${item.distance.toFixed(2)} km`
                          : "No GPS"}
                      </p>
                    </div>

                    <div>
                      <p className="text-slate-500">Skill Match</p>
                      <p className="mt-1 font-semibold">
                        {Math.round(item.skillMatch)}%
                      </p>
                    </div>

                    <div>
                      <p className="text-slate-500">Active Missions</p>
                      <p className="mt-1 font-semibold">
                        {item.activeMissions}/{item.team.capacity}
                      </p>
                    </div>

                    <div>
                      <p className="text-slate-500">Availability</p>
                      <p className={`mt-1 font-semibold ${
                        item.available ? "text-green-400" : "text-red-400"
                      }`}>
                        {item.available ? "Available" : "Unavailable"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-800 pt-3">
                    <p className="mb-2 text-xs font-semibold text-slate-400">
                      RECOMMENDATION REASONS
                    </p>

                    {item.reasons.map((reason, i) => (
                      <p
                        key={i}
                        className="mb-1 text-xs text-slate-400"
                      >
                        • {reason}
                      </p>
                    ))}
                  </div>

                  <button
                    onClick={() => approveRecommendation(item.team.id)}
                    disabled={
                      !item.available ||
                      Boolean(activeAssignment) ||
                      assigningTeam !== null
                    }
                    className="mt-4 w-full rounded-lg bg-red-600 px-4 py-3 font-semibold hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {assigningTeam === item.team.id
                      ? "Assigning..."
                      : activeAssignment
                      ? "Emergency Already Assigned"
                      : item.available
                      ? "Approve & Assign This Team"
                      : "Team Not Available"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="mt-6 rounded-xl border border-yellow-700/40 bg-yellow-950/20 p-4 text-sm text-yellow-200">
          Important: This is a transparent rule-based recommendation
          system, not a trained AI model. GPS distance is straight-line,
          not road distance. Team availability and skills must be kept
          accurate by administrators. Human approval is required before
          assignment.
        </div>

        <button
          onClick={loadData}
          className="mt-5 rounded-lg border border-slate-700 px-5 py-3 text-sm hover:bg-slate-800"
        >
          Refresh Data
        </button>
      </div>
    </main>
  );
}
