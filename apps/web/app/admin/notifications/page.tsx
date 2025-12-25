"use client";

import { useEffect, useState } from "react";
import { Button, GlassCard, PageShell, Pill } from "@wormos/ui";
import { navItems } from "../../nav";
import { fetchNotifications, markNotificationRead } from "../../../lib/api";
import { type NotificationItem } from "@wormos/shared";
import { Bell, Check } from "lucide-react";

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchNotifications();
      setItems(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <PageShell
      title="Notification center"
      description="Escalations, SLA alerts, WhatsApp failures, and ingestion errors."
      navItems={navItems}
    >
      <GlassCard className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-slate-500" />
            <p className="text-lg font-semibold text-slate-900">Alerts</p>
          </div>
          <Button size="sm" variant="ghost" onClick={load}>
            Refresh
          </Button>
        </div>
        {loading && <p className="text-sm text-slate-500">Loading…</p>}
        {!loading && items.length === 0 && <p className="text-sm text-slate-500">No notifications.</p>}
        <div className="space-y-2">
          {items.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between rounded-2xl bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Pill tone={n.type === "EMAIL" ? "blue" : n.type === "WHATSAPP" ? "emerald" : "slate"}>{n.type}</Pill>
                  <span>{new Date(n.sentAt).toLocaleString()}</span>
                  {n.status && <Pill tone={n.status === "FAILED" ? "red" : "emerald"}>{n.status}</Pill>}
                </div>
                <p className="text-sm font-semibold text-slate-900">{n.message}</p>
              </div>
              <Button
                size="sm"
                variant="subtle"
                onClick={async () => {
                  await markNotificationRead(n.id);
                  setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
                }}
              >
                <Check className="mr-1 h-4 w-4" /> Mark read
              </Button>
            </div>
          ))}
        </div>
      </GlassCard>
    </PageShell>
  );
}
