"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

type Report = {
  id: number;
  emergency_type: string;
  location: string;
  description: string;
  status: string;
  created_at: string;
  ai_priority: string | null;
  verified_priority: string | null;
};

export default function TrackEmergencyPage() {
  const [trackingCode, setTrackingCode] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function trackReport(e: React.FormEvent) {
    e.preventDefault();

    setLoading(true);
    setError("");
    setReport(null);

    const token = trackingCode.trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)
    ) {
      setError("Please enter a valid Tracking Code.");
      setLoading(false);
      return;
    }

    const { data, error: fetchError } = await supabase.rpc(
      "track_emergency",
      {
        p_tracking_token: token,
      }
    );

    if (fetchError) {
      console.error(fetchError);
      setError("Unable to track report. Please try again.");
    } else if (!data || data.length === 0) {
      setError("No emergency report found. Please check your Tracking Code.");
    } else {
      setReport(data[0] as Report);
    }

    setLoading(false);
  }

  const statusSteps = [
    "Pending",
    "Verified",
    "Assigned",
    "On the Way",
    "On Site",
    "Resolved",
  ];

  const currentStep = report
    ? statusSteps.indexOf(report.status)
    : -1;

  return (
    <main className="min-h-screen bg-slate-950 text-white px-5 py-10">
      <div className="max-w-2xl mx-auto">
        <a href="/" className="text-red-400 hover:text-red-300 text-sm">
          ← Back to Home
        </a>

        <div className="text-center mt-10 mb-10">
          <div className="text-5xl mb-4">🚨</div>
          <h1 className="text-3xl font-bold">
            Track Emergency Report
          </h1>
          <p className="text-slate-400 mt-3">
            Enter your private Tracking Code to check emergency progress.
          </p>
        </div>

        <form
          onSubmit={trackReport}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6"
        >
          <label className="block text-sm font-medium mb-2">
            Private Tracking Code
          </label>

          <input
            type="text"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            placeholder="Paste your Tracking Code"
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-red-500"
            required
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-4 bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg py-3 font-semibold"
          >
            {loading ? "Tracking..." : "Track My Emergency"}
          </button>

          {error && (
            <p className="text-red-400 text-sm mt-4">{error}</p>
          )}
        </form>

        {report && (
          <section className="mt-8 bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <div className="flex justify-between items-center gap-3">
              <h2 className="text-xl font-bold">
                Emergency #{report.id}
              </h2>

              <span className="bg-red-500/20 text-red-300 px-3 py-1 rounded-full text-xs">
                {report.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-6">
              <div>
                <p className="text-slate-400 text-xs">Emergency Type</p>
                <p className="font-semibold mt-1">{report.emergency_type}</p>
              </div>

              <div>
                <p className="text-slate-400 text-xs">Location</p>
                <p className="font-semibold mt-1">{report.location}</p>
              </div>

              <div>
                <p className="text-slate-400 text-xs">AI Priority</p>
                <p className="font-semibold mt-1">
                  {report.ai_priority || "Not classified"}
                </p>
              </div>

              <div>
                <p className="text-slate-400 text-xs">Verified Priority</p>
                <p className="font-semibold mt-1">
                  {report.verified_priority || "Not verified"}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <p className="text-slate-400 text-xs">Description</p>
              <p className="mt-1">{report.description}</p>
            </div>

            <div className="mt-8">
              <h3 className="font-bold mb-5">Rescue Progress</h3>

              <div className="space-y-4">
                {statusSteps.map((step, index) => {
                  const completed = currentStep >= index;

                  return (
                    <div key={step} className="flex items-center gap-3">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                          completed
                            ? "bg-green-600 text-white"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {completed ? "✓" : index + 1}
                      </div>

                      <p
                        className={
                          completed
                            ? "text-green-400 font-semibold"
                            : "text-slate-400"
                        }
                      >
                        {step}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-6">
              Submitted: {new Date(report.created_at).toLocaleString()}
            </p>
          </section>
        )}
      </div>
    </main>
  );
}