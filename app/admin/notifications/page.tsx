
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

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

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [lastRefresh, setLastRefresh] = useState("");

  const loadNotifications = useCallback(async () => {
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Could not load notifications: " + error.message);
    } else {
      setNotifications((data || []) as Notification[]);
      setLastRefresh(new Date().toLocaleTimeString());
      setMessage("");
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadNotifications();

    const interval = setInterval(loadNotifications, 10000);

    return () => clearInterval(interval);
  }, [loadNotifications]);

  async function markAsRead(id: number) {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id);

    if (error) {
      setMessage("Could not update notification: " + error.message);
      return;
    }

    await loadNotifications();
  }

  async function markAllAsRead() {
    const unreadIds = notifications
      .filter((item) => !item.is_read)
      .map((item) => item.id);

    if (unreadIds.length === 0) return;

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .in("id", unreadIds);

    if (error) {
      setMessage("Could not update notifications: " + error.message);
      return;
    }

    setMessage("All notifications marked as read.");
    await loadNotifications();
  }

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length;

  const filteredNotifications = notifications.filter((item) => {
    if (filter === "Unread") return !item.is_read;
    if (filter === "Read") return item.is_read;
    return true;
  });

  function getPriorityStyle(priority: string) {
    switch (priority?.toLowerCase()) {
      case "critical":
        return "bg-red-500/20 text-red-300";
      case "high":
        return "bg-orange-500/20 text-orange-300";
      default:
        return "bg-blue-500/20 text-blue-300";
    }
  }

  function getTypeIcon(type: string) {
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

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8">
          <p className="text-sm font-semibold text-red-400">
            JEEVANRAKSHAK AI
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            Emergency Notifications
          </h1>

          <p className="mt-2 text-slate-400">
            Monitor emergency reports, rescue assignments and mission updates.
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
          <div className="mb-5 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-300">
            {message}
          </div>
        )}

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              Total Notifications
            </p>
            <p className="mt-2 text-3xl font-bold">
              {notifications.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              Unread Notifications
            </p>
            <p className="mt-2 text-3xl font-bold text-red-400">
              {unreadCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              Read Notifications
            </p>
            <p className="mt-2 text-3xl font-bold text-green-400">
              {notifications.length - unreadCount}
            </p>
          </div>
        </div>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">
              Notification Center
            </h2>

            <button
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500 disabled:opacity-40"
            >
              Mark All as Read
            </button>
          </div>

          <div className="mb-5 flex flex-wrap gap-2">
            {["All", "Unread", "Read"].map((item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`rounded-lg px-4 py-2 text-sm ${
                  filter === item
                    ? "bg-red-600 text-white"
                    : "border border-slate-700 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="py-8 text-center text-slate-400">
              Loading notifications...
            </p>
          ) : filteredNotifications.length === 0 ? (
            <div className="rounded-lg bg-slate-950 p-8 text-center">
              <div className="text-4xl">🔔</div>
              <p className="mt-3 font-semibold">
                No notifications found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                New emergency and rescue updates will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotifications.map((item) => (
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
                      <div className="text-2xl">
                        {getTypeIcon(item.notification_type)}
                      </div>

                      <div>
                        <h3 className="font-semibold">
                          {item.title}
                        </h3>

                        <p className="mt-1 text-sm text-slate-300">
                          {item.message}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">
                            {item.notification_type}
                          </span>

                          <span className={`rounded-full px-3 py-1 text-xs ${getPriorityStyle(item.priority)}`}>
                            {item.priority} Priority
                          </span>

                          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-400">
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
                            {item.report_id && item.assignment_id
                              ? " · "
                              : ""}
                            {item.assignment_id
                              ? `Assignment #${item.assignment_id}`
                              : ""}
                          </p>
                        )}
                      </div>
                    </div>

                    {!item.is_read && (
                      <button
                        onClick={() => markAsRead(item.id)}
                        className="rounded-lg border border-green-700 px-3 py-2 text-xs font-semibold text-green-400 hover:bg-green-500/10"
                      >
                        Mark as Read
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <button
          onClick={loadNotifications}
          className="mt-5 rounded-lg border border-slate-700 px-5 py-3 text-sm hover:bg-slate-800"
        >
          Refresh Notifications
        </button>
      </div>
    </main>
  );
}
