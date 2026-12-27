
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";

import {
  saveOfflineReport,
  getOfflineReports,
  deleteOfflineReport,
  type OfflineReport,
} from "@/lib/offline-db";

type LocationSample = {
  token: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recordedAt: string;
};

const LOCATION_QUEUE_KEY = "jr_victim_location_queue_v1";

export default function Home() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [type, setType] = useState("Flood");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");

  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Hydration-safe connection status
  const [mounted, setMounted] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean | null>(null);

  const [pendingCount, setPendingCount] = useState(0);
  const [trackingCode, setTrackingCode] = useState("");
  const [copyMessage, setCopyMessage] = useState("");

  const [shareConsent, setShareConsent] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [locationStatus, setLocationStatus] = useState("");
  const [lastLiveLocation, setLastLiveLocation] = useState("");

  const syncing = useRef(false);
  const watchId = useRef<number | null>(null);
  const lastLocationSentAt = useRef(0);

  async function updatePendingCount() {
    const reports = await getOfflineReports();
    setPendingCount(reports.length);
  }

  function getLocationQueue(): LocationSample[] {
    try {
      const saved = localStorage.getItem(LOCATION_QUEUE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }

  function saveLocationQueue(queue: LocationSample[]) {
    try {
      localStorage.setItem(
        LOCATION_QUEUE_KEY,
        JSON.stringify(queue)
      );
    } catch (error) {
      console.error("Could not save location queue:", error);
    }
  }

  async function sendLocationToServer(sample: LocationSample) {
    try {
      const { data, error } = await supabase.rpc(
        "update_emergency_live_location",
        {
          p_tracking_token: sample.token,
          p_latitude: sample.latitude,
          p_longitude: sample.longitude,
          p_accuracy: sample.accuracy,
        }
      );

      if (error) {
        console.error(
          "Live location update failed:",
          error.message
        );

        setLocationStatus(
          `GPS sync failed: ${error.message}`
        );

        return false;
      }

      // Do not report success unless the RPC returns TRUE.
      if (data !== true) {
        console.error(
          "Live location RPC did not return TRUE:",
          data
        );

        setLocationStatus(
          "GPS update was not confirmed by the server."
        );

        return false;
      }

      return true;
    } catch (error) {
      console.error("GPS server request failed:", error);

      setLocationStatus(
        "Could not contact the server. Location is saved locally."
      );

      return false;
    }
  }

  async function storeLocationSample(sample: LocationSample) {
    const queue = getLocationQueue();

    queue.push(sample);
    saveLocationQueue(queue.slice(-100));

    setLastLiveLocation(
      `${sample.latitude.toFixed(5)}, ${sample.longitude.toFixed(5)}`
    );

    if (navigator.onLine) {
      await flushLocationQueue();
    } else {
      setLocationStatus(
        "Offline: location saved on this device. It will sync when internet returns."
      );
    }
  }

  async function flushLocationQueue() {
    if (!navigator.onLine) return;

    const queue = getLocationQueue();

    if (queue.length === 0) return;

    const remaining: LocationSample[] = [];

    for (let i = 0; i < queue.length; i++) {
      const success = await sendLocationToServer(queue[i]);

      if (!success) {
        remaining.push(...queue.slice(i));
        break;
      }
    }

    saveLocationQueue(remaining);

    if (remaining.length === 0) {
      setLocationStatus(
        "Live location synced successfully."
      );
    } else {
      setLocationStatus(
        `${remaining.length} location update(s) are waiting to sync.`
      );
    }
  }

  async function sendEmailAlert(
    report: OfflineReport,
    reportId?: number
  ) {
    try {
      const response = await fetch("/api/notifications/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reportId,
          fullName: report.full_name,
          phone: report.phone,
          emergencyType: report.emergency_type,
          location: report.location,
          description: report.description,
          latitude: report.latitude,
          longitude: report.longitude,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        console.error("Email alert failed:", result.error);
        return false;
      }

      console.log("Emergency email alert sent:", result.id);
      return true;
    } catch (error) {
      console.error("Email alert error:", error);
      return false;
    }
  }

  async function syncReports() {
    if (!navigator.onLine || syncing.current) return;

    syncing.current = true;

    try {
      const reports: OfflineReport[] =
        await getOfflineReports();

      for (const report of reports) {
        const token =
          report.tracking_token || crypto.randomUUID();

        const { data, error } = await supabase.rpc(
          "submit_emergency_with_tracking",
          {
            p_full_name: report.full_name,
            p_phone: report.phone,
            p_emergency_type: report.emergency_type,
            p_location: report.location,
            p_description: report.description,
            p_latitude: report.latitude,
            p_longitude: report.longitude,
            p_tracking_token: token,
          }
        );

        if (error) {
          console.error("Sync failed:", error.message);
          break;
        }

        const reportId = Array.isArray(data)
          ? data[0]?.report_id
          : undefined;

        await sendEmailAlert(report, reportId);

        if (report.id !== undefined) {
          await deleteOfflineReport(report.id);
        }
      }

      await updatePendingCount();
    } catch (error) {
      console.error("Offline sync error:", error);
    } finally {
      syncing.current = false;
    }

    await flushLocationQueue();
  }

  useEffect(() => {
    // Initial browser state is read only after hydration.
    setMounted(true);
    setIsOnline(navigator.onLine);

    void updatePendingCount();

    const updateConnection = () => {
      const online = navigator.onLine;

      setIsOnline(online);

      if (online) {
        setMessage(
          "Internet connected. Syncing pending data..."
        );

        void syncReports();
      } else {
        setMessage(
          "You are offline. Reports and location updates will be saved on this device."
        );
      }
    };

    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);

    if (navigator.onLine) {
      void syncReports();
    }

    return () => {
      window.removeEventListener(
        "online",
        updateConnection
      );

      window.removeEventListener(
        "offline",
        updateConnection
      );

      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(
          watchId.current
        );

        watchId.current = null;
      }
    };
  }, []);

  function getLocation() {
    if (!navigator.geolocation) {
      setMessage(
        "GPS is not supported by this browser."
      );
      return;
    }

    setMessage("Getting your location...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);

        setMessage(
          "GPS location captured successfully!"
        );
      },
      () => {
        setMessage(
          "Location permission denied. You can still submit manually."
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 10000,
      }
    );
  }

  function startLiveSharing() {
    if (!trackingCode) {
      setLocationStatus(
        "Submit an emergency report first."
      );
      return;
    }

    if (!shareConsent) {
      setLocationStatus(
        "Please confirm your consent before sharing your live location."
      );
      return;
    }

    if (!navigator.geolocation) {
      setLocationStatus(
        "GPS is not supported by this browser."
      );
      return;
    }

    if (watchId.current !== null) return;

    setSharing(true);

    setLocationStatus(
      "Requesting GPS permission..."
    );

    watchId.current = navigator.geolocation.watchPosition(
      async (position) => {
        const now = Date.now();

        if (
          lastLocationSentAt.current !== 0 &&
          now - lastLocationSentAt.current < 15000
        ) {
          return;
        }

        lastLocationSentAt.current = now;

        const sample: LocationSample = {
          token: trackingCode,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy ?? null,
          recordedAt: new Date().toISOString(),
        };

        setLatitude(sample.latitude);
        setLongitude(sample.longitude);

        await storeLocationSample(sample);
      },
      (error) => {
        console.error(
          "GPS tracking error:",
          error.message
        );

        setLocationStatus(
          "Could not access GPS. Check browser location permission and try again."
        );

        if (
          error.code === error.PERMISSION_DENIED ||
          error.code === error.POSITION_UNAVAILABLE
        ) {
          stopLiveSharing();
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 20000,
      }
    );

    setLocationStatus(
      "Live location sharing started. Keep this page open."
    );
  }

  function stopLiveSharing() {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(
        watchId.current
      );

      watchId.current = null;
    }

    setSharing(false);

    setLocationStatus(
      "Live location sharing stopped. Previously saved locations remain available."
    );
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setLoading(true);
    setMessage("");
    setTrackingCode("");
    setCopyMessage("");
    setLocationStatus("");

    const token = crypto.randomUUID();

    const report: OfflineReport = {
      full_name: name,
      phone: phone,
      emergency_type: type,
      location: location,
      description: description,
      latitude: latitude,
      longitude: longitude,
      created_at: new Date().toISOString(),
      tracking_token: token,
    };

    try {
      if (!navigator.onLine) {
        await saveOfflineReport(report);
        await updatePendingCount();

        setTrackingCode(token);

        setMessage(
          "Saved offline! Your tracking code is ready. The report will sync when internet returns."
        );
      } else {
        const { data, error } = await supabase.rpc(
          "submit_emergency_with_tracking",
          {
            p_full_name: report.full_name,
            p_phone: report.phone,
            p_emergency_type: report.emergency_type,
            p_location: report.location,
            p_description: report.description,
            p_latitude: report.latitude,
            p_longitude: report.longitude,
            p_tracking_token: token,
          }
        );

        if (error) {
          console.error(
            "Submission failed:",
            error.message
          );

          await saveOfflineReport(report);
          await updatePendingCount();

          setTrackingCode(token);

          setMessage(
            "Online submission failed. Your report is saved on this device for retry."
          );
        } else {
          const reportId = Array.isArray(data)
            ? data[0]?.report_id
            : undefined;

          setTrackingCode(token);

          setMessage(
            "Emergency report submitted successfully!"
          );

          const emailSent = await sendEmailAlert(
            report,
            reportId
          );

          if (emailSent) {
            setMessage(
              "Emergency report submitted! Admin email alert sent successfully."
            );
          } else {
            setMessage(
              "Report submitted successfully, but email alert could not be sent."
            );
          }
        }
      }

      setName("");
      setPhone("");
      setType("Flood");
      setLocation("");
      setDescription("");
      setLatitude(null);
      setLongitude(null);
    } catch (error) {
      console.error(error);

      setMessage(
        "Could not save report. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function copyTrackingCode() {
    if (!trackingCode) return;

    try {
      await navigator.clipboard.writeText(
        trackingCode
      );

      setCopyMessage("Tracking code copied!");
    } catch {
      setCopyMessage(
        "Copy failed. Please select and copy the code manually."
      );
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <nav className="flex items-center justify-between border-b border-slate-800 px-6 py-5">
        <h1 className="text-2xl font-bold text-red-500">
          JeevanRakshak AI
        </h1>

        <span className="text-sm text-slate-400">
          Nepal Rescue Platform
        </span>
      </nav>

      <section className="mx-auto max-w-3xl px-6 py-16">
        <div className="mb-6 rounded-xl border border-slate-700 bg-slate-900 p-4">
          {!mounted || isOnline === null ? (
            <p className="font-semibold text-slate-400">
              Checking connection...
            </p>
          ) : (
            <p
              className={
                isOnline
                  ? "font-semibold text-green-400"
                  : "font-semibold text-yellow-400"
              }
            >
              {isOnline
                ? "● Online"
                : "● Offline Mode"}
            </p>
          )}

          <p className="mt-2 text-sm text-slate-300">
            Pending Reports: {pendingCount}
          </p>

          {pendingCount > 0 && (
            <button
              type="button"
              onClick={syncReports}
              disabled={isOnline !== true}
              className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              Sync Pending Reports
            </button>
          )}
        </div>

        <p className="font-semibold text-red-400">
          EMERGENCY RESPONSE
        </p>

        <h2 className="mt-3 text-4xl font-bold">
          Report an Emergency
        </h2>

        <p className="mt-3 text-slate-400">
          Share emergency information to help rescue teams respond.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-10 space-y-6 rounded-2xl border border-slate-800 bg-slate-900 p-7"
        >
          <div>
            <label className="mb-2 block">
              Full Name
            </label>

            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
              placeholder="Enter your name"
            />
          </div>

          <div>
            <label className="mb-2 block">
              Phone Number
            </label>

            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
              placeholder="Enter your phone number"
            />
          </div>

          <div>
            <label className="mb-2 block">
              Emergency Type
            </label>

            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
            >
              <option>Flood</option>
              <option>Landslide</option>
              <option>Earthquake</option>
              <option>Fire</option>
              <option>Other</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block">
              Incident Location
            </label>

            <input
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
              placeholder="District, Municipality, Ward"
            />
          </div>

          <div className="rounded-xl border border-slate-700 p-4">
            <h3 className="font-semibold">
              GPS Location
            </h3>

            <p className="mt-1 text-sm text-slate-400">
              Share your current location only if it is safe to do so.
            </p>

            <button
              type="button"
              onClick={getLocation}
              className="mt-3 rounded-lg bg-blue-600 px-4 py-3 font-semibold hover:bg-blue-700"
            >
              Use My Current Location
            </button>

            {latitude !== null &&
              longitude !== null && (
                <p className="mt-3 text-sm text-green-400">
                  GPS captured: {latitude.toFixed(5)},{" "}
                  {longitude.toFixed(5)}
                </p>
              )}
          </div>

          <div>
            <label className="mb-2 block">
              Emergency Description
            </label>

            <textarea
              required
              value={description}
              onChange={(e) =>
                setDescription(e.target.value)
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
              rows={5}
              placeholder="Describe what happened and how many people need help..."
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-red-600 py-4 font-bold hover:bg-red-700 disabled:opacity-50"
          >
            {loading
              ? "Saving..."
              : "Submit Emergency Report"}
          </button>

          {message && (
            <p className="text-center text-sm text-slate-300">
              {message}
            </p>
          )}

          {trackingCode && (
            <div className="mt-5 space-y-4 rounded-xl border border-green-700 bg-green-950/40 p-5">
              <div>
                <h3 className="text-lg font-bold text-green-400">
                  Your Emergency Tracking Code
                </h3>

                <p className="mt-2 text-xs text-slate-300">
                  Save this private code. You will need it to check your emergency status.
                </p>

                <div className="mt-4 break-all rounded-lg bg-slate-950 p-3 font-mono text-sm text-white">
                  {trackingCode}
                </div>

                <button
                  type="button"
                  onClick={copyTrackingCode}
                  className="mt-3 w-full rounded-lg bg-green-700 px-4 py-3 font-semibold hover:bg-green-600"
                >
                  Copy Tracking Code
                </button>

                {copyMessage && (
                  <p className="mt-2 text-center text-sm text-green-300">
                    {copyMessage}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-blue-800 bg-slate-900 p-4">
                <h3 className="font-bold text-blue-300">
                  Live Victim Location Sharing
                </h3>

                <p className="mt-2 text-sm text-slate-300">
                  Allow the assigned rescue team to receive your updated GPS location.
                  Keep this page open while sharing.
                </p>

                <label className="mt-4 flex items-start gap-3 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={shareConsent}
                    onChange={(e) =>
                      setShareConsent(e.target.checked)
                    }
                    disabled={sharing}
                    className="mt-1 h-4 w-4"
                  />

                  <span>
                    I consent to sharing my live location with the rescue team
                    assigned to this emergency.
                  </span>
                </label>

                {!sharing ? (
                  <button
                    type="button"
                    onClick={startLiveSharing}
                    disabled={!shareConsent}
                    className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Start Live Location Sharing
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLiveSharing}
                    className="mt-4 w-full rounded-lg bg-red-700 px-4 py-3 font-semibold hover:bg-red-600"
                  >
                    Stop Sharing
                  </button>
                )}

                {locationStatus && (
                  <p className="mt-3 text-sm text-blue-200">
                    {locationStatus}
                  </p>
                )}

                {sharing && (
                  <p className="mt-2 text-sm font-semibold text-green-400">
                    ● Live sharing active
                  </p>
                )}

                {lastLiveLocation && (
                  <p className="mt-2 break-all text-xs text-slate-400">
                    Latest GPS: {lastLiveLocation}
                  </p>
                )}

                <p className="mt-3 text-xs text-slate-400">
                  When offline, updates stay on this device until internet returns.
                  Remote rescue teams can only see the last location received by the server.
                </p>
              </div>

              <a
                href="/track"
                className="block text-center font-semibold text-blue-400 underline"
              >
                Track Your Emergency Status →
              </a>
            </div>
          )}
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          For immediate danger, contact official emergency services.
          GPS sharing is optional.
        </p>
      </section>
    </main>
  );
}
