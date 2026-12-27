
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Report = {
  id: number;
  full_name: string;
  emergency_type: string;
  location: string;
  description: string;
  status: string;
};

type Team = {
  id: number;
  team_name: string;
  base_location: string;
  status: string;
};

type Volunteer = {
  id: number;
  full_name: string;
  location: string;
  availability: string;
  team_id: number | null;
};

type Assignment = {
  id: number;
  report_id: number;
  team_id: number;
  volunteer_id: number | null;
  status: string;
  assigned_at: string;
};

export default function AssignmentsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  const [reportId, setReportId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [volunteerId, setVolunteerId] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadData() {
    setLoading(true);

    const [r, t, v, a] = await Promise.all([
      supabase.from("emergency_reports").select("*").order("created_at", {
        ascending: false,
      }),
      supabase.from("rescue_teams").select("*").order("created_at", {
        ascending: false,
      }),
      supabase.from("volunteers").select("*").order("created_at", {
        ascending: false,
      }),
      supabase.from("rescue_assignments").select("*").order("assigned_at", {
        ascending: false,
      }),
    ]);

    const error = r.error || t.error || v.error || a.error;

    if (error) {
      setMessage(error.message);
    } else {
      setReports(r.data || []);
      setTeams(t.data || []);
      setVolunteers(v.data || []);
      setAssignments(a.data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function createAssignment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!reportId || !teamId) {
      setMessage("Please select an emergency report and rescue team.");
      return;
    }

    const selectedTeam = teams.find((team) => team.id === Number(teamId));

    if (!selectedTeam || selectedTeam.status !== "Available") {
      setMessage("Selected rescue team is not available.");
      return;
    }

    if (volunteerId) {
      const selectedVolunteer = volunteers.find(
        (volunteer) => volunteer.id === Number(volunteerId)
      );

      if (
        !selectedVolunteer ||
        selectedVolunteer.availability !== "Available"
      ) {
        setMessage("Selected volunteer is not available.");
        return;
      }

      if (
        selectedVolunteer.team_id !== null &&
        selectedVolunteer.team_id !== Number(teamId)
      ) {
        setMessage("Selected volunteer belongs to another team.");
        return;
      }
    }

    const { error } = await supabase.from("rescue_assignments").insert({
      report_id: Number(reportId),
      team_id: Number(teamId),
      volunteer_id: volunteerId ? Number(volunteerId) : null,
      status: "Assigned",
    });

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Rescue team assigned successfully!");

    setReportId("");
    setTeamId("");
    setVolunteerId("");

    await loadData();
  }

  async function updateStatus(id: number, status: string) {
    const { error } = await supabase
      .from("rescue_assignments")
      .update({ status })
      .eq("id", id);

    setMessage(error ? error.message : "Assignment status updated!");
    await loadData();
  }

  async function deleteAssignment(id: number) {
    if (!confirm("Delete this assignment?")) return;

    const { error } = await supabase
      .from("rescue_assignments")
      .delete()
      .eq("id", id);

    setMessage(error ? error.message : "Assignment deleted.");
    await loadData();
  }

  function getReport(id: number) {
    return reports.find((report) => report.id === id);
  }

  function getTeam(id: number) {
    return teams.find((team) => team.id === id);
  }

  function getVolunteer(id: number | null) {
    return volunteers.find((volunteer) => volunteer.id === id);
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-6xl space-y-8">

        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-red-400">
            JeevanRakshak AI
          </p>
          <h1 className="mt-2 text-3xl font-bold">
            Rescue Assignment Center
          </h1>
          <p className="mt-2 text-slate-400">
            Assign rescue teams and volunteers to emergency reports.
          </p>
        </div>

        {message && (
          <div className="rounded-lg border border-slate-700 bg-slate-900 p-4 text-sm">
            {message}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Emergency Reports</p>
            <p className="mt-2 text-3xl font-bold">{reports.length}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Rescue Teams</p>
            <p className="mt-2 text-3xl font-bold">{teams.length}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Assignments</p>
            <p className="mt-2 text-3xl font-bold">{assignments.length}</p>
          </div>
        </div>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-5 text-xl font-bold">
            Create Rescue Assignment
          </h2>

          <form onSubmit={createAssignment} className="grid gap-4">

            <label className="text-sm text-slate-300">
              Select Emergency Report
            </label>

            <select
              required
              value={reportId}
              onChange={(e) => setReportId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 p-3"
            >
              <option value="">Choose emergency report</option>
              {reports.map((report) => (
                <option key={report.id} value={report.id}>
                  #{report.id} - {report.emergency_type} - {report.location}
                </option>
              ))}
            </select>

            <label className="text-sm text-slate-300">
              Select Rescue Team
            </label>

            <select
              required
              value={teamId}
              onChange={(e) => {
                setTeamId(e.target.value);
                setVolunteerId("");
              }}
              className="rounded-lg border border-slate-700 bg-slate-950 p-3"
            >
              <option value="">Choose rescue team</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.team_name} - {team.base_location} ({team.status})
                </option>
              ))}
            </select>

            <label className="text-sm text-slate-300">
              Select Volunteer (Optional)
            </label>

            <select
              value={volunteerId}
              onChange={(e) => setVolunteerId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 p-3"
            >
              <option value="">No individual volunteer</option>
              {volunteers
                .filter(
                  (volunteer) =>
                    volunteer.availability === "Available" &&
                    (volunteer.team_id === null ||
                      volunteer.team_id === Number(teamId))
                )
                .map((volunteer) => (
                  <option key={volunteer.id} value={volunteer.id}>
                    {volunteer.full_name} - {volunteer.location}
                  </option>
                ))}
            </select>

            <button
              type="submit"
              className="rounded-lg bg-red-600 p-3 font-semibold hover:bg-red-700"
            >
              Assign Rescue Team
            </button>
          </form>
        </section>

        <section>
          <h2 className="mb-4 text-xl font-bold">
            Current Rescue Assignments
          </h2>

          {loading ? (
            <p className="text-slate-400">Loading assignments...</p>
          ) : assignments.length === 0 ? (
            <p className="text-slate-400">
              No rescue assignments created yet.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {assignments.map((assignment) => {
                const report = getReport(assignment.report_id);
                const team = getTeam(assignment.team_id);
                const volunteer = getVolunteer(assignment.volunteer_id);

                return (
                  <div
                    key={assignment.id}
                    className="rounded-xl border border-slate-800 bg-slate-900 p-5"
                  >
                    <h3 className="text-lg font-bold">
                      Assignment #{assignment.id}
                    </h3>

                    <p className="mt-3 text-sm text-slate-400">
                      Emergency: {report?.emergency_type || `Report #${assignment.report_id}`}
                    </p>

                    <p className="mt-2 text-sm text-slate-400">
                      Location: {report?.location || "Unknown"}
                    </p>

                    <p className="mt-2 text-sm text-slate-400">
                      Rescue Team: {team?.team_name || "Unknown"}
                    </p>

                    <p className="mt-2 text-sm text-slate-400">
                      Volunteer: {volunteer?.full_name || "Not assigned"}
                    </p>

                    <p className="mt-2 text-sm text-slate-400">
                      Assigned: {new Date(assignment.assigned_at).toLocaleString()}
                    </p>

                    <label className="mt-4 block text-sm text-slate-300">
                      Assignment Status
                    </label>

                    <select
                      value={assignment.status}
                      onChange={(e) =>
                        updateStatus(assignment.id, e.target.value)
                      }
                      className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
                    >
                      <option value="Assigned">Assigned</option>
                      <option value="On the Way">On the Way</option>
                      <option value="On Site">On Site</option>
                      <option value="Resolved">Resolved</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>

                    <button
                      onClick={() => deleteAssignment(assignment.id)}
                      className="mt-4 rounded-lg border border-red-800 px-4 py-2 text-sm text-red-400 hover:bg-red-950"
                    >
                      Delete Assignment
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <button
          onClick={loadData}
          className="rounded-lg border border-slate-700 px-5 py-3 hover:bg-slate-800"
        >
          Refresh Data
        </button>

      </div>
    </main>
  );
}
