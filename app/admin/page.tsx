
"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";

type Report = {
  id: number;
  full_name: string;
  phone: string;
  emergency_type: string;
  location: string;
  description: string;
  status: string;
  created_at: string;
  latitude: number | null;
  longitude: number | null;
  ai_priority: string | null;
  ai_summary: string | null;
  ai_recommendation: string | null;
  ai_classified_at: string | null;
  verified_priority: string | null;
  verified_by: string | null;
  verified_at: string | null;
  verification_status: string | null;
};

type DuplicatePair = {
  first: Report;
  second: Report;
  score: number;
};

const EmergencyMap = dynamic(
  () => import("./EmergencyMap"),
  {
    ssr: false,
    loading: () => (
      <p className="p-5 text-slate-400">
        Loading emergency map...
      </p>
    ),
  }
);

const CoverageMap = dynamic(
  () => import("./CoverageMap"),
  {
    ssr: false,
    loading: () => (
      <p className="p-5 text-slate-400">
        Loading rescue coverage map...
      </p>
    ),
  }
);

const priorities = ["Critical", "High", "Medium", "Low"];

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function calculateTextSimilarity(a: string, b: string) {
  const wordsA = new Set(
    normalizeText(a).split(" ").filter(Boolean)
  );

  const wordsB = new Set(
    normalizeText(b).split(" ").filter(Boolean)
  );

  if (wordsA.size === 0 || wordsB.size === 0) {
    return 0;
  }

  const common = [...wordsA].filter((word) =>
    wordsB.has(word)
  ).length;

  const total = new Set([...wordsA, ...wordsB]).size;

  return total === 0 ? 0 : (common / total) * 100;
}

function calculateDuplicateScore(
  first: Report,
  second: Report
) {
  const typeA = normalizeText(first.emergency_type);
  const typeB = normalizeText(second.emergency_type);

  if (typeA !== typeB) {
    return 0;
  }

  const locationA = normalizeText(first.location);
  const locationB = normalizeText(second.location);

  const locationScore =
    locationA === locationB
      ? 100
      : calculateTextSimilarity(locationA, locationB);

  const descriptionScore = calculateTextSimilarity(
    first.description,
    second.description
  );

  const timeA = new Date(first.created_at).getTime();
  const timeB = new Date(second.created_at).getTime();

  const hoursApart =
    Math.abs(timeA - timeB) / (1000 * 60 * 60);

  if (
    !Number.isFinite(hoursApart) ||
    hoursApart > 48
  ) {
    return 0;
  }

  const timeScore = Math.max(
    0,
    100 - (hoursApart / 48) * 100
  );

  return Math.round(
    locationScore * 0.45 +
    descriptionScore * 0.40 +
    timeScore * 0.15
  );
}

function findDuplicatePairs(reports: Report[]): DuplicatePair[] {
  const matches: DuplicatePair[] = [];

  for (let i = 0; i < reports.length; i++) {
    for (let j = i + 1; j < reports.length; j++) {
      const first = reports[i];
      const second = reports[j];

      const score = calculateDuplicateScore(
        first,
        second
      );

      if (score >= 60) {
        matches.push({
          first,
          second,
          score,
        });
      }
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}

export default function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [classifyingId, setClassifyingId] = useState<number | null>(null);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);

  const [prioritySelections, setPrioritySelections] = useState<
    Record<number, string>
  >({});

  const [analyticsPeriod, setAnalyticsPeriod] = useState("all");

  // UPDATED: Admin session and report fetching diagnostics
  async function loadReports() {
    setLoading(true);
    setMessage("");

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      console.log("CURRENT ADMIN USER:", userData.user?.id);
      console.log("USER EMAIL:", userData.user?.email);
      console.log("USER ERROR:", userError);

      if (userError || !userData.user) {
        setMessage("Admin session not found. Please login again.");
        setReports([]);
        return;
      }

      const { data, error, count } = await supabase
        .from("emergency_reports")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false });

      console.log("ADMIN REPORT COUNT:", data?.length);
      console.log("SUPABASE EXACT COUNT:", count);
      console.log("ADMIN REPORT DATA:", data);
      console.log("ADMIN REPORT ERROR:", error);

      if (error) {
        console.error("REPORT FETCH ERROR:", error);
        setMessage("Could not load reports: " + error.message);
        setReports([]);
        return;
      }

      setReports((data || []) as Report[]);
      setMessage("");

    } catch (error) {
      console.error("LOAD REPORTS ERROR:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while loading reports."
      );

      setReports([]);
    } finally {
      setLoading(false);
    }
  }

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("Logging in...");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMessage(error.message);
      setLoading(false);
      return;
    }

    setLoggedIn(true);
    await loadReports();
  }

  async function classifyEmergency(report: Report) {
    setClassifyingId(report.id);
    setMessage("");

    try {
      const response = await fetch("/api/classify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          emergencyType: report.emergency_type,
          location: report.location,
          description: report.description,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "AI classification failed."
        );
      }

      const { error } = await supabase
        .from("emergency_reports")
        .update({
          ai_priority: result.priority,
          ai_summary: result.summary,
          ai_recommendation: result.recommendation,
          ai_classified_at: new Date().toISOString(),
          verified_priority: null,
          verified_by: null,
          verified_at: null,
          verification_status: "Unverified",
        })
        .eq("id", report.id);

      if (error) {
        throw new Error(error.message);
      }

      setPrioritySelections((previous) => ({
        ...previous,
        [report.id]: result.priority,
      }));

      await loadReports();
      alert("AI classification completed and saved!");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "AI classification failed."
      );
    } finally {
      setClassifyingId(null);
    }
  }

  async function verifyPriority(report: Report) {
    const selectedPriority =
      prioritySelections[report.id] ||
      report.verified_priority ||
      report.ai_priority;

    if (
      !selectedPriority ||
      !priorities.includes(selectedPriority)
    ) {
      alert("Please select a valid priority.");
      return;
    }

    setVerifyingId(report.id);
    setMessage("");

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        throw new Error(
          "Admin session not found. Please login again."
        );
      }

      const { error } = await supabase
        .from("emergency_reports")
        .update({
          verified_priority: selectedPriority,
          verified_by: userData.user.id,
          verified_at: new Date().toISOString(),
          verification_status: "Verified",
        })
        .eq("id", report.id);

      if (error) {
        throw new Error(error.message);
      }

      await loadReports();
      alert("Human priority verification completed!");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Priority verification failed."
      );
    } finally {
      setVerifyingId(null);
    }
  }

  async function updateStatus(id: number, newStatus: string) {
    const { error } = await supabase
      .from("emergency_reports")
      .update({ status: newStatus })
      .eq("id", id);

    if (error) {
      alert("Update failed: " + error.message);
      return;
    }

    alert("Emergency status updated!");
    await loadReports();
  }

  async function logout() {
    await supabase.auth.signOut();
    setLoggedIn(false);
    setReports([]);
  }

  function exportAnalyticsCSV() {
    const headers = [
      "Report ID",
      "Emergency Type",
      "Name",
      "Phone",
      "Location",
      "Status",
      "AI Priority",
      "Verified Priority",
      "Created At",
    ];

    const rows = filteredAnalyticsReports.map((r) => [
      r.id,
      r.emergency_type,
      r.full_name,
      r.phone,
      r.location,
      r.status,
      r.ai_priority || "",
      r.verified_priority || "",
      r.created_at,
    ]);

    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) =>
            `"${String(value).replace(/"/g, '""')}"`
          )
          .join(",")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "jeevanrakshak-emergency-analytics.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    async function checkLogin() {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        setMessage(error.message);
        return;
      }

      if (data.session) {
        setLoggedIn(true);
        await loadReports();
      }
    }

    void checkLogin();
  }, []);

  if (!loggedIn) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <form
          onSubmit={login}
          className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 space-y-5"
        >
          <h1 className="text-3xl font-bold text-red-500">
            JeevanRakshak AI
          </h1>

          <h2 className="text-xl font-semibold">
            Admin Login
          </h2>

          <input
            type="email"
            required
            placeholder="Admin Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full p-3 rounded-lg bg-slate-950 border border-slate-700"
          />

          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full p-3 rounded-lg bg-slate-950 border border-slate-700"
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-red-600 hover:bg-red-700 p-3 rounded-lg font-bold disabled:opacity-50"
          >
            {loading ? "Logging in..." : "Login"}
          </button>

          {message && (
            <p className="text-sm text-red-400">
              {message}
            </p>
          )}
        </form>
      </main>
    );
  }

  const gpsReports = reports.filter(
    (report) =>
      typeof report.latitude === "number" &&
      typeof report.longitude === "number"
  );

  const duplicatePairs = findDuplicatePairs(reports);

  const now = Date.now();

  const filteredAnalyticsReports = reports.filter((report) => {
    const created = new Date(report.created_at).getTime();
    const age = now - created;

    if (analyticsPeriod === "daily") {
      return age >= 0 && age <= 24 * 60 * 60 * 1000;
    }

    if (analyticsPeriod === "weekly") {
      return age >= 0 && age <= 7 * 24 * 60 * 60 * 1000;
    }

    if (analyticsPeriod === "monthly") {
      return age >= 0 && age <= 30 * 24 * 60 * 60 * 1000;
    }

    return true;
  });

  const analyticsTotal = filteredAnalyticsReports.length;

  const pendingCount = filteredAnalyticsReports.filter(
    (r) => r.status === "Pending"
  ).length;

  const activeCount = filteredAnalyticsReports.filter(
    (r) =>
      r.status === "Verified" ||
      r.status === "Rescue Dispatched"
  ).length;

  const resolvedCount = filteredAnalyticsReports.filter(
    (r) => r.status === "Resolved"
  ).length;

  const emergencyTypes = [
    "Flood",
    "Landslide",
    "Earthquake",
    "Fire",
    "Other",
  ];

  const typeStats = emergencyTypes.map((type) => ({
    name: type,
    count: filteredAnalyticsReports.filter(
      (r) =>
        r.emergency_type.toLowerCase() === type.toLowerCase()
    ).length,
  }));

  const priorityStats = priorities.map((priority) => ({
    name: priority,
    count: filteredAnalyticsReports.filter(
      (r) =>
        (r.verified_priority || r.ai_priority || "").toLowerCase() ===
        priority.toLowerCase()
    ).length,
  }));

  const resolutionPercentage =
    analyticsTotal > 0
      ? Math.round((resolvedCount / analyticsTotal) * 100)
      : 0;

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6">
      <div className="max-w-6xl mx-auto">

        <div className="flex justify-between items-center mb-8 gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-red-500">
              Rescue Admin Dashboard
            </h1>
            <p className="text-slate-400 mt-2">
              JeevanRakshak AI - Nepal
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={loadReports}
              disabled={loading}
              className="bg-blue-600 px-4 py-3 rounded-lg disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>

            <button
              onClick={logout}
              className="bg-slate-800 px-5 py-3 rounded-lg"
            >
              Logout
            </button>
          </div>
        </div>

        {message && (
          <p className="mb-5 rounded-lg border border-red-800 bg-red-950/40 p-4 text-red-300">
            {message}
          </p>
        )}

        <div className="grid grid-cols-2 gap-4 mb-8">
          <div className="bg-slate-900 p-6 rounded-xl border border-slate-800">
            <p className="text-slate-400">Total Reports</p>
            <h2 className="text-3xl font-bold">
              {reports.length}
            </h2>
          </div>

          <div className="bg-slate-900 p-6 rounded-xl border border-slate-800">
            <p className="text-slate-400">Pending Reports</p>
            <h2 className="text-3xl font-bold text-yellow-400">
              {reports.filter((r) => r.status === "Pending").length}
            </h2>
          </div>
        </div>

        <section className="mb-8">
          <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
            <div>
              <h2 className="text-2xl font-bold">
                Emergency Location Map
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                GPS locations of reported emergencies
              </p>
            </div>

            <span className="bg-blue-900 text-blue-300 px-3 py-2 rounded-lg text-sm">
              GPS Reports: {gpsReports.length}
            </span>
          </div>

          <EmergencyMap reports={reports} />

          {gpsReports.length === 0 && (
            <p className="text-yellow-400 text-sm mt-3">
              No GPS reports available yet.
            </p>
          )}
        </section>

        <section className="mb-10">
          <CoverageMap />
        </section>

        <section className="mb-10 rounded-2xl border border-blue-800 bg-slate-900 p-6">
          <div className="flex justify-between items-center gap-4 flex-wrap mb-6">
            <div>
              <h2 className="text-2xl font-bold text-blue-300">
                Advanced Rescue Analytics
              </h2>
              <p className="text-sm text-slate-400 mt-2">
                Emergency statistics and operational overview
              </p>
            </div>

            <button
              onClick={exportAnalyticsCSV}
              disabled={analyticsTotal === 0}
              className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-lg font-semibold disabled:opacity-50"
            >
              Download CSV Report
            </button>
          </div>

          <div className="flex flex-wrap gap-2 mb-6">
            {[
              { value: "all", label: "All Time" },
              { value: "daily", label: "Last 24 Hours" },
              { value: "weekly", label: "Last 7 Days" },
              { value: "monthly", label: "Last 30 Days" },
            ].map((period) => (
              <button
                key={period.value}
                onClick={() => setAnalyticsPeriod(period.value)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold ${
                  analyticsPeriod === period.value
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                {period.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-slate-950 rounded-xl p-4">
              <p className="text-sm text-slate-400">Total Reports</p>
              <h3 className="text-3xl font-bold mt-2">{analyticsTotal}</h3>
            </div>

            <div className="bg-slate-950 rounded-xl p-4">
              <p className="text-sm text-slate-400">Pending</p>
              <h3 className="text-3xl font-bold text-yellow-400 mt-2">
                {pendingCount}
              </h3>
            </div>

            <div className="bg-slate-950 rounded-xl p-4">
              <p className="text-sm text-slate-400">Assigned / Active</p>
              <h3 className="text-3xl font-bold text-blue-400 mt-2">
                {activeCount}
              </h3>
            </div>

            <div className="bg-slate-950 rounded-xl p-4">
              <p className="text-sm text-slate-400">Resolved</p>
              <h3 className="text-3xl font-bold text-green-400 mt-2">
                {resolvedCount}
              </h3>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-slate-950 rounded-xl p-5">
              <h3 className="font-bold text-lg mb-5">
                Emergency Type Distribution
              </h3>

              <div className="space-y-5">
                {typeStats.map((item) => {
                  const percentage =
                    analyticsTotal > 0
                      ? (item.count / analyticsTotal) * 100
                      : 0;

                  return (
                    <div key={item.name}>
                      <div className="flex justify-between text-sm mb-2">
                        <span>{item.name}</span>
                        <span className="text-slate-400">
                          {item.count} reports
                        </span>
                      </div>

                      <div className="h-3 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-500"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-slate-950 rounded-xl p-5">
              <h3 className="font-bold text-lg mb-5">
                Priority Distribution
              </h3>

              <div className="space-y-5">
                {priorityStats.map((item) => {
                  const percentage =
                    analyticsTotal > 0
                      ? (item.count / analyticsTotal) * 100
                      : 0;

                  return (
                    <div key={item.name}>
                      <div className="flex justify-between text-sm mb-2">
                        <span>{item.name}</span>
                        <span className="text-slate-400">
                          {item.count} reports
                        </span>
                      </div>

                      <div className="h-3 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-purple-500"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-slate-500 mt-5">
                Uses verified priority when available, otherwise AI priority.
                Unclassified reports are not included in priority counts.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-xl bg-slate-950 p-5">
            <h3 className="font-bold text-lg mb-4">
              Resolution Overview
            </h3>

            <div className="flex justify-between text-sm mb-2">
              <span>Resolved Reports</span>
              <span className="text-green-400">
                {resolutionPercentage}%
              </span>
            </div>

            <div className="h-4 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-green-500 rounded-full"
                style={{ width: `${resolutionPercentage}%` }}
              />
            </div>
          </div>

          <p className="text-xs text-slate-500 mt-5">
            Analytics are calculated from reports loaded from Supabase.
            Date filters use the last 24 hours, 7 days, or 30 days.
          </p>
        </section>

        <section className="mb-10 rounded-2xl border border-purple-800 bg-slate-900 p-6">
          <div className="mb-5">
            <h2 className="text-2xl font-bold text-purple-300">
              Possible Duplicate Emergency Detection
            </h2>

            <p className="mt-2 text-sm text-slate-400">
              Checks emergency type, location, description and
              submission time to find possibly related reports.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-5">
            <div className="rounded-xl bg-slate-950 p-4">
              <p className="text-sm text-slate-400">Reports Compared</p>
              <h3 className="mt-1 text-2xl font-bold">{reports.length}</h3>
            </div>

            <div className="rounded-xl bg-slate-950 p-4">
              <p className="text-sm text-slate-400">
                Possible Duplicate Pairs
              </p>
              <h3 className="mt-1 text-2xl font-bold text-yellow-400">
                {duplicatePairs.length}
              </h3>
            </div>
          </div>

          {duplicatePairs.length === 0 ? (
            <div className="rounded-xl border border-green-800 bg-green-950/30 p-4">
              <p className="font-semibold text-green-400">
                No likely duplicate pairs found.
              </p>
              <p className="mt-1 text-sm text-slate-400">
                This does not guarantee that all reports are unique.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {duplicatePairs.map((pair) => (
                <div
                  key={`${pair.first.id}-${pair.second.id}`}
                  className="rounded-xl border border-yellow-700 bg-slate-950 p-4"
                >
                  <div className="flex justify-between gap-3 flex-wrap">
                    <h3 className="font-bold text-yellow-300">
                      Possible Duplicate
                    </h3>

                    <span className="rounded-lg bg-yellow-950 px-3 py-1 text-sm font-bold text-yellow-300">
                      {pair.score}% similarity
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    {[pair.first, pair.second].map((report) => (
                      <div
                        key={report.id}
                        className="rounded-lg bg-slate-900 p-3"
                      >
                        <h4 className="font-bold">Report #{report.id}</h4>
                        <p className="mt-2 text-sm">
                          {report.emergency_type}
                        </p>
                        <p className="text-sm text-slate-400">
                          {report.location}
                        </p>
                        <p className="mt-2 text-sm text-slate-300">
                          {report.description}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                          {new Date(report.created_at).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 text-xs text-slate-500">
                    Admin review required. Neither report has been
                    deleted or rejected.
                  </p>
                </div>
              ))}
            </div>
          )}

          <p className="mt-5 border-t border-slate-700 pt-4 text-xs text-slate-500">
            Rule-based similarity estimate, not proof of a duplicate.
            Human review is required.
          </p>
        </section>

        <div className="flex justify-between items-center mb-5">
          <h2 className="text-xl font-bold">Emergency Reports</h2>

          <button
            onClick={loadReports}
            disabled={loading}
            className="bg-blue-600 px-4 py-2 rounded-lg disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {loading && <p className="mb-4">Loading reports...</p>}

        <div className="space-y-4">
          {reports.map((report) => (
            <div
              key={report.id}
              className="bg-slate-900 border border-slate-800 rounded-xl p-5"
            >
              <div className="flex justify-between gap-3 flex-wrap">
                <h3 className="text-lg font-bold">
                  {report.emergency_type}
                </h3>

                <select
                  value={report.status}
                  onChange={(e) =>
                    updateStatus(report.id, e.target.value)
                  }
                  className="bg-slate-800 border border-slate-600 rounded-lg p-2 text-white"
                >
                  <option value="Pending">Pending</option>
                  <option value="Verified">Verified</option>
                  <option value="Rescue Dispatched">
                    Rescue Dispatched
                  </option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>

              <p className="mt-3">Name: {report.full_name}</p>
              <p>Phone: {report.phone}</p>
              <p>Location: {report.location}</p>

              {report.latitude !== null &&
                report.longitude !== null && (
                  <p className="text-green-400 text-sm mt-2">
                    GPS: {report.latitude}, {report.longitude}
                  </p>
                )}

              <p className="mt-2 text-slate-300">
                {report.description}
              </p>

              <button
                onClick={() => classifyEmergency(report)}
                disabled={
                  classifyingId !== null ||
                  verifyingId !== null
                }
                className="mt-4 bg-purple-600 hover:bg-purple-700 px-4 py-2 rounded-lg font-semibold disabled:opacity-50"
              >
                {classifyingId === report.id
                  ? "AI Analyzing..."
                  : "AI Classify"}
              </button>

              {report.ai_priority && (
                <div className="mt-4 rounded-xl border border-purple-700 bg-slate-950 p-4 space-y-3">
                  <h4 className="font-bold text-purple-300">
                    AI Emergency Analysis
                  </h4>

                  <p>
                    AI Priority:{" "}
                    <strong className="text-yellow-300">
                      {report.ai_priority}
                    </strong>
                  </p>

                  <p>Summary: {report.ai_summary}</p>
                  <p>Recommendation: {report.ai_recommendation}</p>

                  <div className="border-t border-slate-700 pt-4 space-y-3">
                    <h4 className="font-bold text-blue-300">
                      Human Priority Verification
                    </h4>

                    <p className="text-sm text-slate-400">
                      Review the AI suggestion and select the final priority.
                    </p>

                    <select
                      value={
                        prioritySelections[report.id] ||
                        report.verified_priority ||
                        report.ai_priority
                      }
                      onChange={(e) =>
                        setPrioritySelections((previous) => ({
                          ...previous,
                          [report.id]: e.target.value,
                        }))
                      }
                      className="w-full bg-slate-800 border border-slate-600 rounded-lg p-3 text-white"
                    >
                      {priorities.map((priority) => (
                        <option key={priority} value={priority}>
                          {priority}
                        </option>
                      ))}
                    </select>

                    <button
                      onClick={() => verifyPriority(report)}
                      disabled={
                        verifyingId !== null ||
                        classifyingId !== null
                      }
                      className="w-full bg-blue-600 hover:bg-blue-700 p-3 rounded-lg font-bold disabled:opacity-50"
                    >
                      {verifyingId === report.id
                        ? "Verifying..."
                        : "Verify Human Priority"}
                    </button>

                    {report.verification_status === "Verified" && (
                      <div className="bg-green-950 border border-green-700 rounded-lg p-3">
                        <p className="text-green-400 font-bold">
                          Human Verified
                        </p>

                        <p>
                          Final Priority:{" "}
                          <strong>{report.verified_priority}</strong>
                        </p>

                        {report.verified_at && (
                          <p className="text-xs text-slate-400 mt-2">
                            Verified at:{" "}
                            {new Date(report.verified_at).toLocaleString()}
                          </p>
                        )}
                      </div>
                    )}

                    {report.verification_status !== "Verified" && (
                      <p className="text-yellow-400 text-sm">
                        Not yet human verified.
                      </p>
                    )}
                  </div>

                  <p className="text-xs text-slate-500">
                    AI suggestion only. Human verification required.
                  </p>
                </div>
              )}

              <p className="mt-3 text-xs text-slate-500">
                {new Date(report.created_at).toLocaleString()}
              </p>
            </div>
          ))}

          {!loading && reports.length === 0 && (
            <p className="text-slate-400">
              No emergency reports found.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
