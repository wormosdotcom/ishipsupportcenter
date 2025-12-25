"use client";

import { useEffect, useMemo, useState } from "react";
import { GlassCard, PageShell, Pill, Button } from "@wormos/ui";
import { navItems } from "../nav";
import {
  fetchAgentAnalytics,
  fetchKpis,
  fetchSentimentTrends,
  fetchTicketVolume,
  downloadTicketsCsv,
} from "../../lib/api";
import { type AnalyticsKpis, type AgentAnalytics, type SentimentTrendPoint, type TicketVolumePoint } from "@wormos/shared";
import {
  ActivitySquare,
  ArrowRight,
  Clock3,
  Download,
  GaugeCircle,
  Mail,
  MessageCircle,
  ShieldAlert,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function DashboardPage() {
  const [kpis, setKpis] = useState<AnalyticsKpis | null>(null);
  const [agents, setAgents] = useState<AgentAnalytics[]>([]);
  const [sentiment, setSentiment] = useState<SentimentTrendPoint[]>([]);
  const [volume, setVolume] = useState<TicketVolumePoint[]>([]);

  useEffect(() => {
    Promise.all([fetchKpis(), fetchAgentAnalytics(), fetchSentimentTrends("7d"), fetchTicketVolume("7d")]).then(
      ([k, a, s, v]) => {
        setKpis(k);
        setAgents(a);
        setSentiment(s);
        setVolume(v);
      }
    );
  }, []);

  const channelPills = useMemo(() => {
    if (!kpis) return [];
    return Object.entries(kpis.ticketsCreatedByChannel).map(([channel, value]) => ({
      channel,
      value,
    }));
  }, [kpis]);

  const downloadCsv = async () => {
    const blob = await downloadTicketsCsv("7d", "all");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tickets.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageShell
      title="KPI dashboard"
      description="Shift-aware SLA guardrails, sentiment trends, and agent throughput."
      navItems={navItems}
      actions={
        <Button size="sm" onClick={downloadCsv}>
          <Download className="mr-2 h-4 w-4" />
          Export CSV
        </Button>
      }
    >
      <div className="grid gap-4 lg:grid-cols-4">
        {[
          { label: "Open tickets", value: kpis?.totalOpenTickets ?? 0, icon: ActivitySquare, tone: "blue" },
          { label: "Closed (7d)", value: kpis?.totalClosed7d ?? 0, icon: ShieldAlert, tone: "emerald" },
          {
            label: "Avg response",
            value: formatDuration(kpis?.avgFirstResponseTime ?? 0),
            icon: Mail,
            tone: "amber",
          },
          {
            label: "SLA compliance",
            value: `${kpis?.slaCompliancePercent ?? 0}%`,
            icon: GaugeCircle,
            tone: "emerald",
          },
        ].map((card) => (
          <GlassCard key={card.label} className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{card.label}</p>
              <card.icon className="h-5 w-5 text-slate-400" />
            </div>
            <p className="text-2xl font-semibold text-slate-900">{card.value}</p>
            <Pill tone={card.tone as any}>Live</Pill>
          </GlassCard>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <GlassCard className="h-[320px]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Ticket volume</p>
              <p className="text-lg font-semibold text-slate-900">Created vs closed</p>
            </div>
            <Pill tone="blue">7d</Pill>
          </div>
          <ResponsiveContainer width="100%" height="85%">
            <AreaChart data={volume}>
              <defs>
                <linearGradient id="colorCreate" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorClose" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Area type="monotone" dataKey="created" stroke="#0ea5e9" fill="url(#colorCreate)" />
              <Area type="monotone" dataKey="closed" stroke="#22c55e" fill="url(#colorClose)" />
            </AreaChart>
          </ResponsiveContainer>
        </GlassCard>

        <GlassCard className="h-[320px] space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Channel distribution</p>
              <p className="text-lg font-semibold text-slate-900">Email vs WhatsApp vs Manual</p>
            </div>
            <Pill tone="slate">Live</Pill>
          </div>
          <div className="flex flex-wrap gap-2">
            {channelPills.map((c) => (
              <Pill key={c.channel} tone="blue">
                {c.channel}: {c.value}
              </Pill>
            ))}
          </div>
          <div className="rounded-2xl bg-white/80 p-3 text-xs text-slate-600 shadow-inner shadow-slate-200/70">
            <p>Email tickets auto-thread with SMTP replies; WhatsApp updates sync via the bridge.</p>
          </div>
        </GlassCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <GlassCard className="h-[320px]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Sentiment trend</p>
              <p className="text-lg font-semibold text-slate-900">Inbound tone per day</p>
            </div>
            <Pill tone="amber">AI</Pill>
          </div>
          <ResponsiveContainer width="100%" height="85%">
            <LineChart data={sentiment}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="CALM" stroke="#22c55e" />
              <Line type="monotone" dataKey="NEUTRAL" stroke="#94a3b8" />
              <Line type="monotone" dataKey="FRUSTRATED" stroke="#f59e0b" />
              <Line type="monotone" dataKey="ANGRY" stroke="#ef4444" />
              <Line type="monotone" dataKey="URGENT" stroke="#7c3aed" />
            </LineChart>
          </ResponsiveContainer>
        </GlassCard>

        <GlassCard className="h-[320px] space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Agent leaderboard</p>
              <p className="text-lg font-semibold text-slate-900">Load + SLA</p>
            </div>
            <Clock3 className="h-5 w-5 text-slate-400" />
          </div>
          <div className="space-y-2 overflow-auto pr-1">
            {agents.map((agent) => (
              <div
                key={agent.agentId}
                className="flex items-center justify-between rounded-2xl bg-white/80 px-3 py-2 text-sm text-slate-700 shadow-inner shadow-slate-200/70"
              >
                <div>
                  <p className="font-semibold text-slate-900">{agent.name}</p>
                  <p className="text-[11px] text-slate-500">
                    Open {agent.ticketsAssignedOpen} • Closed 7d {agent.ticketsClosedLast7d}
                  </p>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <p>FRT {formatDuration(agent.avgFirstResponseTime)}</p>
                  <p>Resolution {formatDuration(agent.avgResolutionTime)}</p>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      <GlassCard className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-slate-500" />
            <p className="text-lg font-semibold text-slate-900">Overdue + escalated</p>
          </div>
          <a
            href="/tickets"
            className="inline-flex items-center gap-2 rounded-xl bg-white/70 px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm"
          >
            View inbox <ArrowRight className="h-4 w-4" />
          </a>
        </div>
        <div className="flex flex-wrap gap-2 text-xs text-slate-600">
          <Pill tone={kpis?.overdueTicketsCount ? "red" : "emerald"}>Overdue {kpis?.overdueTicketsCount ?? 0}</Pill>
          <Pill tone={kpis?.escalatedTicketsCount ? "amber" : "emerald"}>
            Escalated {kpis?.escalatedTicketsCount ?? 0}
          </Pill>
          <Pill tone="blue">Priority high: {kpis?.ticketsByPriority?.HIGH ?? 0}</Pill>
          <Pill tone="red">Severity critical: {kpis?.ticketsBySeverity?.CRITICAL ?? 0}</Pill>
        </div>
        <div className="rounded-2xl bg-white/70 p-3 text-sm text-slate-700 shadow-inner shadow-slate-200/70">
          Auto-forwarded tickets inherit a fresh 8h SLA. Admin notifications trigger after 24h with email + WhatsApp.
        </div>
      </GlassCard>
    </PageShell>
  );
}

function formatDuration(ms: number) {
  if (!ms || Number.isNaN(ms)) return "–";
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
}
