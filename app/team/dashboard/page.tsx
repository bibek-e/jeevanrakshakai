
"use client";

import { useEffect, useRef, useState } from "react";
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

type VictimLocation = {
  report_id: number;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recorded_at: string;
};

type Zone = {
  id: number;
  zone_name: string;
  location: string;
  description: string | null;
  status: string;
};

type Notification = {
  id: number;
  recipient_user_id: string;
  title: string;
  message: string;
  notification_type: string;
  priority: string;
  is_read: boolean;
  report_id: number | null;
  assignment_id: number | null;
  created_at: string;
};

type OfflineAction = {
  id: string;
  type: "assignment" | "zone";
  recordId: number;
  status: string;
  createdAt: string;
};

const CACHE_KEY = "jr_team_dashboard_cache_v1";
const QUEUE_KEY = "jr_team_offline_queue_v1";

type DashboardCache = {
  team: Team;
  assignments: Assignment[];
  reports: Report[];
  zones: Zone[];
};

function readCache(): DashboardCache | null {
  try {
    const saved = localStorage.getItem(CACHE_KEY);
    return saved ? (JSON.parse(saved) as DashboardCache) : null;
  } catch {
    return null;
  }
}

function saveCache(cache: DashboardCache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.error("Could not save dashboard cache:", error);
  }
}

function readQueue(): OfflineAction[] {
  try {
    const saved = localStorage.getItem(QUEUE_KEY);
    return saved ? (JSON.parse(saved) as OfflineAction[]) : [];
  } catch {
    return [];
  }
}

function saveQueue(queue: OfflineAction[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch (error) {
    console.error("Could not save offline queue:", error);
  }
}

export default function TeamDashboard() {
  const router = useRouter();

  const [team, setTeam] = useState<Team | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [victimLocations, setVictimLocations] = useState<
    Record<number, VictimLocation>
  >({});
  const [zones, setZones] = useState<Zone[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState<number | null>(null);

  const [gpsTracking, setGpsTracking] = useState(false);
  const [gpsUpdating, setGpsUpdating] = useState(false);
  const [lastGpsUpdate, setLastGpsUpdate] = useState("");

  const [soundEnabled, setSoundEnabled] = useState(false);
  const [newAlert, setNewAlert] = useState<Notification | null>(null);

  const [isOnline, setIsOnline] = useState(true);
  const [pendingOfflineActions, setPendingOfflineActions] =
    useState<OfflineAction[]>([]);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState("");

  const trackingInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const gpsRequestInProgress = useRef(false);
  const trackingActive = useRef(false);

  const seenNotificationIds = useRef<Set<number>>(new Set());
  const notificationInitialLoad = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const syncInProgress = useRef(false);

  function updateQueue(nextQueue: OfflineAction[]) {
    setPendingOfflineActions(nextQueue);
    saveQueue(nextQueue);
  }

  function saveCurrentDashboard(
    currentTeam: Team,
    currentAssignments: Assignment[],
    currentReports: Report[],
    currentZones: Zone[]
  ) {
    saveCache({
      team: currentTeam,
      assignments: currentAssignments,
      reports: currentReports,
      zones: currentZones,
    });
  }

  function applyCachedDashboard() {
    const cached = readCache();

    if (!cached) return false;

    setTeam(cached.team);
    setAssignments(cached.assignments || []);
    setReports(cached.reports || []);
    setZones(cached.zones || []);

    return true;
  }

  function addOfflineAction(
    type: "assignment" | "zone",
    recordId: number,
    status: string
  ) {
    const currentQueue = readQueue();

    const filteredQueue = currentQueue.filter(
      (item) => !(item.type === type && item.recordId === recordId)
    );

    const newAction: OfflineAction = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type,
      recordId,
      status,
      createdAt: new Date().toISOString(),
    };

    updateQueue([...filteredQueue, newAction]);
  }

  async function enableSoundAlerts() {
    try {
      const AudioContextClass = window.AudioContext;

      if (!AudioContextClass) {
        setMessage("Audio alerts are not supported by this browser.");
        return;
      }

      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContextClass();
      }

      if (audioContextRef.current.state === "suspended") {
        await audioContextRef.current.resume();
      }

      setSoundEnabled(true);
      setMessage("Sound alerts enabled successfully!");
      playAlertSound();
    } catch (error) {
      console.error("Audio setup failed:", error);
      setMessage("Could not enable sound alerts. Check browser settings.");
    }
  }

  function playAlertSound() {
    const audioContext = audioContextRef.current;

    if (!audioContext || audioContext.state !== "running") return;

    try {
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();

      oscillator.type = "sine";
      oscillator.connect(gain);
      gain.connect(audioContext.destination);

      for (let i = 0; i < 16; i++) {
        const startTime = now + i * 0.5;

        oscillator.frequency.setValueAtTime(
          i % 2 === 0 ? 880 : 660,
          startTime
        );

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(0.18, startTime + 0.05);
        gain.gain.setValueAtTime(0.18, startTime + 0.3);
        gain.gain.linearRampToValueAtTime(0.0001, startTime + 0.48);
      }

      oscillator.start(now);
      oscillator.stop(now + 8);
    } catch (error) {
      console.error("Could not play emergency siren:", error);
    }
  }

  async function loadNotifications(userId?: string) {
    if (!navigator.onLine) return;

    setNotificationLoading(true);

    let activeUserId = userId || currentUserId;

    if (!activeUserId) {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        setNotificationLoading(false);
        return;
      }

      activeUserId = data.user.id;
      setCurrentUserId(activeUserId);
    }

    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("recipient_user_id", activeUserId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Notification loading failed:", error.message);
      setNotificationLoading(false);
      return;
    }

    const latestNotifications = (data || []) as Notification[];

    if (!notificationInitialLoad.current) {
      latestNotifications.forEach((item) => {
        seenNotificationIds.current.add(item.id);
      });

      notificationInitialLoad.current = true;
    } else {
      const newItems = latestNotifications.filter(
        (item) => !seenNotificationIds.current.has(item.id)
      );

      if (newItems.length > 0) {
        newItems.forEach((item) => {
          seenNotificationIds.current.add(item.id);
        });

        setNewAlert(newItems[0]);

        const needsSound = newItems.some((item) =>
          ["emergency", "assignment"].includes(
            item.notification_type?.toLowerCase()
          )
        );

        if (needsSound && soundEnabled) {
          playAlertSound();
        }
      }
    }

    setNotifications(latestNotifications);
    setNotificationLoading(false);
  }

  async function markNotificationAsRead(id: number) {
    if (!currentUserId || !navigator.onLine) {
      setMessage("Internet connection is required for this action.");
      return;
    }

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("recipient_user_id", currentUserId);

    if (error) {
      setMessage("Could not update notification: " + error.message);
      return;
    }

    await loadNotifications();
  }

  async function markAllNotificationsAsRead() {
    if (!currentUserId || !navigator.onLine) {
      setMessage("Internet connection is required for this action.");
      return;
    }

    const unreadIds = notifications
      .filter((item) => !item.is_read)
      .map((item) => item.id);

    if (unreadIds.length === 0) return;

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .in("id", unreadIds)
      .eq("recipient_user_id", currentUserId);

    if (error) {
      setMessage("Could not update notifications: " + error.message);
      return;
    }

    setMessage("All notifications marked as read.");
    await loadNotifications();
  }

  async function loadDashboard(silent = false) {
    if (!navigator.onLine) {
      applyCachedDashboard();
      setPendingOfflineActions(readQueue());
      setLoading(false);

      if (!silent) {
        setMessage("You are offline. Showing saved dashboard data.");
      }

      return;
    }

    if (!silent) {
      setLoading(true);
      setMessage("");
    }

    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      const hasCache = applyCachedDashboard();

      if (!navigator.onLine && hasCache) {
        setLoading(false);
        setMessage("Offline mode: showing previously saved dashboard.");
        return;
      }

      router.replace("/team/login");
      return;
    }

    setCurrentUserId(userData.user.id);
    await loadNotifications(userData.user.id);

    const { data: teamData, error: teamError } = await supabase
      .from("rescue_teams")
      .select("id, team_name, base_location")
      .eq("auth_user_id", userData.user.id)
      .maybeSingle();

    if (teamError || !teamData) {
      const hasCache = applyCachedDashboard();

      if (!navigator.onLine && hasCache) {
        setLoading(false);
        setMessage("Offline mode: showing previously saved dashboard.");
        return;
      }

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
      applyCachedDashboard();
      setMessage("Could not load assignments: " + assignmentError.message);
      setLoading(false);
      return;
    }

    const currentAssignments = (assignmentData || []) as Assignment[];
    setAssignments(currentAssignments);

    const reportIds = currentAssignments.map((item) => item.report_id);
    let currentReports: Report[] = [];

    if (reportIds.length > 0) {
      const { data: reportData, error: reportError } = await supabase
        .from("emergency_reports")
        .select("*")
        .in("id", reportIds);

      if (reportError) {
        setMessage("Could not load reports: " + reportError.message);
        applyCachedDashboard();
        setLoading(false);
        return;
      }

      currentReports = (reportData || []) as Report[];
      setReports(currentReports);

      // Load latest victim GPS locations for assigned emergencies.
      const { data: locationData, error: locationError } = await supabase
        .from("emergency_report_location_history")
        .select("report_id, latitude, longitude, accuracy, recorded_at")
        .in("report_id", reportIds)
        .order("recorded_at", { ascending: false });

      if (locationError) {
        console.error(
          "Victim location loading failed:",
          locationError.message
        );
      } else {
        const latestLocations: Record<number, VictimLocation> = {};

        for (const item of locationData || []) {
          if (!latestLocations[item.report_id]) {
            latestLocations[item.report_id] = item as VictimLocation;
          }
        }

        setVictimLocations(latestLocations);
      }
    } else {
      setReports([]);
      setVictimLocations({});
    }

    const { data: zoneData, error: zoneError } = await supabase
      .from("search_zones")
      .select("*")
      .eq("team_id", teamData.id)
      .order("created_at", { ascending: false });

    if (zoneError) {
      setMessage("Could not load zones: " + zoneError.message);
      applyCachedDashboard();
      setLoading(false);
      return;
    }

    const currentZones = (zoneData || []) as Zone[];
    setZones(currentZones);

    saveCurrentDashboard(
      teamData,
      currentAssignments,
      currentReports,
      currentZones
    );

    setPendingOfflineActions(readQueue());
    setLoading(false);
  }

  async function syncOfflineActions() {
    if (!navigator.onLine || syncInProgress.current) return;

    const queue = readQueue();

    if (queue.length === 0) {
      setPendingOfflineActions([]);
      return;
    }

    syncInProgress.current = true;
    setSyncingOffline(true);
    setMessage("Syncing saved offline updates...");

    const remaining: OfflineAction[] = [];

    for (let index = 0; index < queue.length; index++) {
      const action = queue[index];

      if (!navigator.onLine) {
        remaining.push(...queue.slice(index));
        break;
      }

      let errorMessage: string | null = null;

      if (action.type === "assignment") {
        const { error } = await supabase
          .from("rescue_assignments")
          .update({ status: action.status })
          .eq("id", action.recordId);

        if (error) errorMessage = error.message;
      } else {
        const { error } = await supabase
          .from("search_zones")
          .update({ status: action.status })
          .eq("id", action.recordId);

        if (error) errorMessage = error.message;
      }

      if (errorMessage) {
        console.error("Offline sync failed:", errorMessage);
        remaining.push(...queue.slice(index));
        break;
      }
    }

    updateQueue(remaining);

    if (remaining.length === 0) {
      setLastSyncTime(new Date().toLocaleTimeString());
      setMessage("All offline updates synced successfully!");
      await loadDashboard();
    } else {
      setMessage(
        `${remaining.length} offline update(s) still waiting to sync.`
      );
    }

    setSyncingOffline(false);
    syncInProgress.current = false;
  }

  useEffect(() => {
    setIsOnline(navigator.onLine);
    setPendingOfflineActions(readQueue());

    const cached = readCache();

    if (cached) {
      setTeam(cached.team);
      setAssignments(cached.assignments || []);
      setReports(cached.reports || []);
      setZones(cached.zones || []);
    }

    loadDashboard();

    function handleOnline() {
      setIsOnline(true);
      setMessage("Internet restored. Syncing offline updates...");
      window.setTimeout(() => {
        syncOfflineActions();
        loadDashboard();
      }, 1000);
    }

    function handleOffline() {
      setIsOnline(false);
      setMessage("Internet disconnected. Offline mode is active.");
      setPendingOfflineActions(readQueue());
      applyCachedDashboard();
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);

      trackingActive.current = false;

      if (trackingInterval.current) {
        clearInterval(trackingInterval.current);
        trackingInterval.current = null;
      }

      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOnline) return;

    const interval = setInterval(() => {
      loadNotifications();
    }, 10000);

    return () => clearInterval(interval);
  }, [currentUserId, soundEnabled, isOnline]);

  // Automatically refresh victim locations and dashboard data.
  useEffect(() => {
    if (!isOnline || !team) return;

    const interval = setInterval(() => {
      loadDashboard(true);
    }, 15000);

    return () => clearInterval(interval);
  }, [isOnline, team?.id]);

  useEffect(() => {
    if (!isOnline || pendingOfflineActions.length === 0) return;

    syncOfflineActions();
  }, [isOnline]);

  async function updateAssignment(id: number, status: string) {
    setUpdating(id);
    setMessage("");

    if (!navigator.onLine) {
      const updatedAssignments = assignments.map((item) =>
        item.id === id ? { ...item, status } : item
      );

      setAssignments(updatedAssignments);

      if (team) {
        saveCurrentDashboard(team, updatedAssignments, reports, zones);
      }

      addOfflineAction("assignment", id, status);
      setMessage(
        "Mission update saved offline. It will sync when internet returns."
      );
      setUpdating(null);
      return;
    }

    const { error } = await supabase
      .from("rescue_assignments")
      .update({ status })
      .eq("id", id);

    if (error) {
      setMessage("Status update failed: " + error.message);
    } else {
      setMessage("Mission status updated successfully!");
      await loadDashboard();
    }

    setUpdating(null);
  }

  async function updateZone(id: number, status: string) {
    setUpdating(id);
    setMessage("");

    if (!navigator.onLine) {
      const updatedZones = zones.map((item) =>
        item.id === id ? { ...item, status } : item
      );

      setZones(updatedZones);

      if (team) {
        saveCurrentDashboard(team, assignments, reports, updatedZones);
      }

      addOfflineAction("zone", id, status);
      setMessage(
        "Search zone update saved offline. It will sync when internet returns."
      );
      setUpdating(null);
      return;
    }

    const { error } = await supabase
      .from("search_zones")
      .update({ status })
      .eq("id", id);

    if (error) {
      setMessage("Zone update failed: " + error.message);
    } else {
      setMessage("Search zone updated successfully!");
      await loadDashboard();
    }

    setUpdating(null);
  }

  function updateLocation(showMessage = true) {
    if (!team) return;

    if (!navigator.geolocation) {
      if (showMessage) {
        setMessage("GPS is not supported by this device.");
      }
      return;
    }

    if (!navigator.onLine) {
      if (showMessage) {
        setMessage(
          "GPS history cannot sync while offline. Reconnect to internet."
        );
      }
      return;
    }

    if (gpsRequestInProgress.current) return;

    gpsRequestInProgress.current = true;
    setGpsUpdating(true);

    if (showMessage) setMessage("Getting GPS location...");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const recordedAt = new Date().toISOString();

          const { error: locationError } = await supabase
            .from("rescue_team_locations")
            .upsert(
              {
                team_id: team.id,
                latitude,
                longitude,
                updated_at: recordedAt,
              },
              { onConflict: "team_id" }
            );

          if (locationError) throw new Error(locationError.message);

          const { error: historyError } = await supabase
            .from("rescue_team_location_history")
            .insert({
              team_id: team.id,
              latitude,
              longitude,
              recorded_at: recordedAt,
            });

          if (historyError) {
            throw new Error(
              "Current location saved, but GPS history failed: " +
                historyError.message
            );
          }

          const updateTime = new Date().toLocaleTimeString();
          setLastGpsUpdate(updateTime);

          if (showMessage || trackingActive.current) {
            setMessage(
              `GPS and history saved! Location: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
            );
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error
              ? error.message
              : "Could not save GPS location.";

          setMessage(errorMessage);
        } finally {
          gpsRequestInProgress.current = false;
          setGpsUpdating(false);
        }
      },
      (error) => {
        gpsRequestInProgress.current = false;
        setGpsUpdating(false);

        if (showMessage || trackingActive.current) {
          setMessage("GPS error: " + error.message);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }

  function startLiveTracking() {
    if (!team || trackingActive.current) return;

    if (!navigator.geolocation) {
      setMessage("GPS is not supported by this device.");
      return;
    }

    if (!navigator.onLine) {
      setMessage("Connect to internet before starting live GPS tracking.");
      return;
    }

    trackingActive.current = true;
    setGpsTracking(true);
    setMessage("Live GPS tracking and history recording started!");

    updateLocation();

    trackingInterval.current = setInterval(() => {
      if (trackingActive.current) updateLocation(false);
    }, 10000);
  }

  function stopLiveTracking() {
    trackingActive.current = false;

    if (trackingInterval.current) {
      clearInterval(trackingInterval.current);
      trackingInterval.current = null;
    }

    setGpsTracking(false);
    setMessage("Live GPS tracking and history recording stopped.");
  }

  async function logout() {
    stopLiveTracking();

    if (audioContextRef.current) {
      await audioContextRef.current.close();
      audioContextRef.current = null;
    }

    await supabase.auth.signOut();
    router.replace("/team/login");
    router.refresh();
  }

  function getReport(reportId: number) {
    return reports.find((report) => report.id === reportId);
  }

  function getNotificationIcon(type: string) {
    switch (type?.toLowerCase()) {
      case "emergency":
        return "🚨";
      case "assignment":
        return "🚑";
      case "status":
        return "📍";
      default:
        return "🔔";
    }
  }

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length;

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
            className="rounded-lg border border-red-500 px-4 py-2 text-sm text-red-300"
          >
            Logout
          </button>
        </header>

        {/* OFFLINE SYNC STATUS */}
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Offline Sync Center</h2>
              <p className="mt-1 text-sm text-slate-400">
                Your saved mission and search zone updates.
              </p>
            </div>

            <span
              className={`rounded-full px-3 py-2 text-xs font-bold ${
                isOnline
                  ? "bg-green-500/10 text-green-400"
                  : "bg-red-500/10 text-red-400"
              }`}
            >
              {isOnline ? "● ONLINE" : "● OFFLINE"}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-950 p-4">
              <p className="text-sm text-slate-400">Pending Updates</p>
              <p className="mt-2 text-3xl font-bold text-yellow-400">
                {pendingOfflineActions.length}
              </p>
            </div>

            <div className="rounded-lg bg-slate-950 p-4">
              <p className="text-sm text-slate-400">Last Successful Sync</p>
              <p className="mt-2 text-sm font-semibold text-green-400">
                {lastSyncTime || "Not synced this session"}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={syncOfflineActions}
              disabled={
                !isOnline ||
                syncingOffline ||
                pendingOfflineActions.length === 0
              }
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {syncingOffline ? "Syncing..." : "Sync Now"}
            </button>

            <span className="text-xs text-slate-400">
              {pendingOfflineActions.length === 0
                ? "All saved updates are synced."
                : "Pending updates are stored in this browser."}
            </span>
          </div>
        </section>

        {message && (
          <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-200">
            {message}
          </div>
        )}

        {newAlert && (
          <div
            role="alert"
            className="animate-pulse rounded-xl border-2 border-red-500 bg-red-950 p-5 shadow-lg shadow-red-950/40"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold uppercase tracking-wider text-red-300">
                  🚨 New Notification Received
                </p>
                <h2 className="mt-2 text-xl font-bold">
                  {newAlert.title}
                </h2>
                <p className="mt-2 text-sm text-red-100">
                  {newAlert.message}
                </p>
                <p className="mt-2 text-xs text-red-300">
                  {new Date(newAlert.created_at).toLocaleString()}
                </p>
              </div>

              <button
                onClick={() => setNewAlert(null)}
                className="rounded-lg border border-red-400 px-3 py-2 text-sm hover:bg-red-900"
              >
                Dismiss
              </button>
            </div>

            {!soundEnabled && (
              <p className="mt-3 text-xs text-yellow-300">
                Enable Sound Alerts below to hear future emergency alerts.
              </p>
            )}
          </div>
        )}

        {/* NOTIFICATION CENTER */}
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">
                🔔 Team Notifications
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Rescue assignments and mission updates.
              </p>
            </div>

            <button
              onClick={markAllNotificationsAsRead}
              disabled={unreadCount === 0 || !isOnline}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500 disabled:opacity-40"
            >
              Mark All as Read
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950 p-4">
            <div>
              <p className="font-semibold">🔊 Emergency Sound Alerts</p>
              <p className="mt-1 text-xs text-slate-400">
                Play an 8-second siren when a new emergency or rescue assignment arrives.
              </p>
              <p className="mt-2 text-xs">
                Sound status:{" "}
                <span className={soundEnabled ? "text-green-400" : "text-yellow-400"}>
                  {soundEnabled ? "Enabled" : "Disabled"}
                </span>
              </p>
            </div>

            <button
              onClick={enableSoundAlerts}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                soundEnabled
                  ? "bg-green-700 text-white"
                  : "bg-red-600 hover:bg-red-500"
              }`}
            >
              {soundEnabled ? "Test Sound Again" : "Enable Sound Alerts"}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-950 p-4">
              <p className="text-sm text-slate-400">Total Notifications</p>
              <p className="mt-2 text-2xl font-bold">
                {notifications.length}
              </p>
            </div>

            <div className="rounded-lg bg-slate-950 p-4">
              <p className="text-sm text-slate-400">Unread Notifications</p>
              <p className="mt-2 text-2xl font-bold text-red-400">
                {unreadCount}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="rounded-full bg-green-500/10 px-3 py-1 text-green-400">
              ● AUTO REFRESH ACTIVE
            </span>
            <span>Every 10 seconds</span>
            <button
              onClick={() => loadNotifications()}
              disabled={!isOnline}
              className="rounded-lg border border-slate-700 px-3 py-1 hover:bg-slate-800 disabled:opacity-40"
            >
              Refresh
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {notificationLoading && notifications.length === 0 ? (
              <p className="py-5 text-center text-sm text-slate-400">
                Loading notifications...
              </p>
            ) : notifications.length === 0 ? (
              <div className="rounded-lg bg-slate-950 p-6 text-center">
                <div className="text-3xl">🔔</div>
                <p className="mt-3 font-semibold">No notifications yet</p>
                <p className="mt-1 text-sm text-slate-500">
                  New rescue assignments and mission updates will appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 ${
                    item.is_read
                      ? "border-slate-800 bg-slate-950"
                      : "border-red-500/30 bg-red-500/5"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="text-2xl">
                        {getNotificationIcon(item.notification_type)}
                      </span>

                      <div>
                        <h3 className="font-semibold">{item.title}</h3>
                        <p className="mt-1 text-sm text-slate-300">
                          {item.message}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">
                            {item.notification_type}
                          </span>

                          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">
                            {item.priority} Priority
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-xs ${
                              item.is_read
                                ? "bg-green-500/10 text-green-400"
                                : "bg-red-500/10 text-red-400"
                            }`}
                          >
                            {item.is_read ? "Read" : "Unread"}
                          </span>
                        </div>

                        <p className="mt-3 text-xs text-slate-500">
                          {new Date(item.created_at).toLocaleString()}
                        </p>

                        {(item.report_id || item.assignment_id) && (
                          <p className="mt-1 text-xs text-slate-500">
                            {item.report_id
                              ? `Emergency Report #${item.report_id}`
                              : ""}
                            {item.report_id && item.assignment_id ? " · " : ""}
                            {item.assignment_id
                              ? `Assignment #${item.assignment_id}`
                              : ""}
                          </p>
                        )}
                      </div>
                    </div>

                    {!item.is_read && (
                      <button
                        onClick={() => markNotificationAsRead(item.id)}
                        disabled={!isOnline}
                        className="rounded-lg border border-green-700 px-3 py-2 text-xs font-semibold text-green-400 hover:bg-green-500/10 disabled:opacity-40"
                      >
                        Mark as Read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* SUMMARY CARDS */}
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

        {/* GPS TRACKING */}
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">
                Automatic Live GPS Tracking
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Save current GPS and location history every 10 seconds.
              </p>
            </div>

            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                gpsTracking
                  ? "bg-green-500/20 text-green-400"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {gpsTracking ? "● LIVE TRACKING" : "● TRACKING STOPPED"}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {!gpsTracking ? (
              <button
                onClick={startLiveTracking}
                className="w-full rounded-lg bg-green-600 px-5 py-3 font-semibold hover:bg-green-500 sm:w-auto"
              >
                Start Live Tracking
              </button>
            ) : (
              <button
                onClick={stopLiveTracking}
                className="w-full rounded-lg bg-red-600 px-5 py-3 font-semibold hover:bg-red-500 sm:w-auto"
              >
                Stop Tracking
              </button>
            )}

            <button
              onClick={() => updateLocation()}
              disabled={gpsUpdating || !isOnline}
              className="w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500 disabled:opacity-50 sm:w-auto"
            >
              {gpsUpdating ? "Updating GPS..." : "Update GPS Manually"}
            </button>
          </div>

          <div className="mt-4 space-y-1 text-xs text-slate-400">
            <p>Tracking status: {gpsTracking ? "Active" : "Stopped"}</p>
            <p>Update interval: Every 10 seconds.</p>
            <p>
              Last successful GPS update: {lastGpsUpdate || "Not updated yet"}
            </p>
            <p className="mt-2 text-yellow-400">
              Keep this dashboard open and allow location permission. Tracking
              stops when this page is closed or the browser suspends it.
            </p>
          </div>
        </section>

        {/* ASSIGNED MISSIONS */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Assigned Emergency Missions</h2>

          {assignments.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center text-slate-400">
              No emergency missions assigned yet.
            </div>
          )}

          {assignments.map((assignment) => {
            const report = getReport(assignment.report_id);
            const victimLocation = victimLocations[assignment.report_id];

            return (
              <div
                key={assignment.id}
                className="rounded-xl border border-slate-800 bg-slate-900 p-5"
              >
                <h3 className="font-bold text-red-300">
                  Mission #{assignment.id}
                </h3>

                {report ? (
                  <div className="mt-4 space-y-2 text-sm">
                    <p>Emergency: {report.emergency_type}</p>
                    <p>Location: {report.location}</p>
                    <p>Description: {report.description}</p>
                    <p>Report status: {report.status}</p>
                    {report.latitude !== null &&
                      report.longitude !== null && (
                        <p className="text-xs text-slate-400">
                          Original report GPS: {report.latitude}, {report.longitude}
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-400">
                    Emergency report details are unavailable.
                  </p>
                )}

                {/* VICTIM LIVE LOCATION */}
                <div className="mt-5 rounded-xl border border-green-700 bg-green-950/30 p-4">
                  <h4 className="font-bold text-green-400">
                    📍 Victim Live Location
                  </h4>

                  {victimLocation ? (
                    <>
                      <p className="mt-3 text-sm text-slate-300">
                        Latitude: {victimLocation.latitude}
                      </p>

                      <p className="text-sm text-slate-300">
                        Longitude: {victimLocation.longitude}
                      </p>

                      {victimLocation.accuracy !== null && (
                        <p className="mt-1 text-xs text-slate-400">
                          GPS accuracy: ±{Math.round(victimLocation.accuracy)} metres
                        </p>
                      )}

                      <p className="mt-2 text-xs text-slate-400">
                        Last updated:{" "}
                        {new Date(victimLocation.recorded_at).toLocaleString()}
                      </p>

                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${victimLocation.latitude},${victimLocation.longitude}&travelmode=driving`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 block rounded-lg bg-green-700 px-4 py-3 text-center font-semibold text-white hover:bg-green-600"
                      >
                        🧭 Navigate to Victim
                      </a>
                    </>
                  ) : (
                    <div className="mt-3">
                      <p className="text-sm text-yellow-300">
                        No live location received yet.
                      </p>

                      {report?.latitude !== null &&
                        report?.latitude !== undefined &&
                        report?.longitude !== null &&
                        report?.longitude !== undefined && (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${report.latitude},${report.longitude}&travelmode=driving`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3 block rounded-lg bg-slate-700 px-4 py-3 text-center font-semibold text-white hover:bg-slate-600"
                          >
                            🗺️ Navigate to Original Report Location
                          </a>
                        )}
                    </div>
                  )}

                  <p className="mt-3 text-xs text-slate-500">
                    Location refreshes automatically every 15 seconds while online.
                  </p>
                </div>

                <label className="mb-2 mt-5 block text-sm text-slate-400">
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
            );
          })}
        </section>

        {/* SEARCH ZONES */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Assigned Search Zones</h2>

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

        <button
          onClick={() => loadDashboard()}
          className="rounded-lg bg-slate-800 px-5 py-3 font-semibold hover:bg-slate-700"
        >
          Refresh Dashboard
        </button>

        <footer className="border-t border-slate-800 py-5 text-center text-xs text-slate-500">
          JeevanRakshak AI · Rescue Coordination Platform · Nepal
        </footer>
      </div>
    </main>
  );
}
