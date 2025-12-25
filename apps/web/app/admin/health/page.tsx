"use client";

import { useEffect, useState } from "react";
import { Button, GlassCard, PageShell, Pill } from "@wormos/ui";
import { navItems } from "../../nav";
import { fetchHealth, fetchJobs } from "../../../lib/api";
import { type QueueStats, type SystemHealth } from "@wormos/shared";
import { ActivitySquare, Server, WifiOff } from "lucide-react";

export default function HealthPage() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [jobs, setJobs] = useState<QueueStats[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [h, j] = await Promise.all([fetchHealth(), fetchJobs()]);
      setHealth(h);
      setJobs(j);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const statusTone = (val?: string) => {
    if (val === "ok") return "emerald";
    return "red";
  };

  return (
    <PageShell
      title="System health"
      description="Deep status of services, queues, IMAP and WhatsApp connectivity."
      navItems={navItems}
      actions={
        <Button size="sm" onClick={load}>
          Refresh
        </Button>
      }
    >
      <div className="grid gap-4 lg:grid-cols-3">
        <GlassCard>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Database</p>
              <p className="text-lg font-semibold text-slate-900">Postgres</p>
            </div>
            <Pill tone={statusTone(health?.db)}>{health?.db ?? "…"}</Pill>
          </div>
        </GlassCard>
        <GlassCard>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Redis</p>
              <p className="text-lg font-semibold text-slate-900">Queues</p>
            </div>
            <Pill tone={statusTone(health?.redis)}>{health?.redis ?? "…"}</Pill>
          </div>
        </GlassCard>
        <GlassCard>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">WhatsApp</p>
              <p className="text-lg font-semibold text-slate-900">{health?.whatsapp?.status ?? "Loading"}</p>
            </div>
            <Pill tone={health?.whatsapp?.status === "CONNECTED" ? "emerald" : "amber"}>
              {health?.whatsapp?.status ?? "…"}
            </Pill>
          </div>
          <p className="text-xs text-slate-500">
            Last change: {health?.whatsapp?.lastStatusAt ? new Date(health.whatsapp.lastStatusAt).toLocaleString() : "—"}
          </p>
        </GlassCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ActivitySquare className="h-5 w-5 text-slate-500" />
              <p className="text-lg font-semibold text-slate-900">Queues</p>
            </div>
          </div>
          {loading && <p className="text-sm text-slate-500">Loading…</p>}
          <div className="space-y-2">
            {jobs.map((q) => (
              <div
                key={q.name}
                className="flex items-center justify-between rounded-2xl bg-white/80 px-3 py-2 text-sm text-slate-700 shadow-inner shadow-slate-200/70"
              >
                <div>
                  <p className="font-semibold text-slate-900">{q.name}</p>
                  <p className="text-xs text-slate-500">
                    waiting {q.waiting} • active {q.active} • failed {q.failed}
                  </p>
                </div>
                <Pill tone={q.failed > 0 ? "red" : "emerald"}>{q.completed} done</Pill>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="space-y-2">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-slate-500" />
            <p className="text-lg font-semibold text-slate-900">Ingestion</p>
          </div>
          <div className="rounded-2xl bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70 text-sm text-slate-700">
            <p className="font-semibold">IMAP</p>
            <p className="text-xs text-slate-500">
              Last run: {health?.imap?.lastRunAt ? new Date(health.imap.lastRunAt).toLocaleString() : "—"}
            </p>
            <p className="text-xs text-red-500">{health?.imap?.lastError}</p>
          </div>
          <div className="rounded-2xl bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70 text-sm text-slate-700">
            <p className="font-semibold">SMTP</p>
            <p className="text-xs text-red-500">{health?.smtp?.lastError ?? "No recent errors"}</p>
          </div>
          <div className="rounded-2xl bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70 text-sm text-slate-700">
            <div className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 text-slate-400" />
              <span className="text-xs text-slate-500">Escalation errors will appear here</span>
            </div>
          </div>
        </GlassCard>
      </div>
    </PageShell>
  );
}
