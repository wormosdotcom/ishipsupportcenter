"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type TicketSummary,
  type TicketDetail,
  type TicketStatus,
  type Priority,
  type Severity,
  type Customer,
  type UserSummary,
} from "@wormos/shared";
import { Button, GlassCard, Input, PageShell, Pill } from "@wormos/ui";
import {
  ArrowRight,
  ChevronDown,
  Inbox,
  Loader2,
  MessageSquare,
  MessageCircle,
  Mail,
  NotebookText,
  PencilLine,
  Search,
  User,
  Download,
} from "lucide-react";
import { navItems } from "../nav";
import {
  addTicketNote,
  assignTicket,
  createTicket,
  fetchTicket,
  fetchTickets,
  listAgents,
  listCustomers,
  updateTicketStatus,
  downloadTicketsCsv,
} from "../../lib/api";
import Link from "next/link";
import { useRouter } from "next/navigation";

type FilterState = {
  status?: TicketStatus;
  priority?: Priority;
  severity?: Severity;
  channelType?: "EMAIL" | "WHATSAPP" | "MANUAL";
};

const statusTones: Record<TicketStatus, "slate" | "blue" | "amber" | "emerald" | "red"> = {
  NEW: "slate",
  ASSIGNED: "blue",
  IN_PROGRESS: "amber",
  WAITING_ON_CUSTOMER: "amber",
  RESOLVED: "emerald",
  CLOSED: "slate",
};

const priorityTones: Record<Priority, "emerald" | "amber" | "red" | "blue"> = {
  LOW: "emerald",
  MEDIUM: "blue",
  HIGH: "amber",
  URGENT: "red",
};

const sentimentTone: Record<string, "slate" | "emerald" | "amber" | "red" | "blue"> = {
  CALM: "emerald",
  NEUTRAL: "slate",
  FRUSTRATED: "amber",
  ANGRY: "red",
  URGENT: "red",
};

const channelIcons: Record<string, JSX.Element> = {
  EMAIL: <Mail className="h-3.5 w-3.5 text-slate-500" />,
  WHATSAPP: <MessageCircle className="h-3.5 w-3.5 text-slate-500" />,
  MANUAL: <NotebookText className="h-3.5 w-3.5 text-slate-500" />,
};

export default function TicketsPage() {
  const router = useRouter();
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [agents, setAgents] = useState<UserSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<FilterState>({});
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTicketForm, setNewTicketForm] = useState({
    customerId: "",
    subject: "",
    description: "",
    priority: "MEDIUM" as Priority,
    severity: "MEDIUM" as Severity,
  });

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchTickets({
        search,
        status: filters.status,
        priority: filters.priority,
        severity: filters.severity,
        channelType: filters.channelType,
      });
      setTickets(res.tickets);
      setSelectedId((prev) => prev ?? (res.tickets[0]?.id ?? null));
    } finally {
      setLoading(false);
    }
  }, [filters.channelType, filters.priority, filters.severity, filters.status, search]);

  const loadDetail = useCallback(async (id?: string) => {
    if (!id) return;
    const detail = await fetchTicket(id);
    setSelectedTicket(detail);
  }, []);

  useEffect(() => {
    loadTickets();
    listCustomers().then(setCustomers).catch(() => {});
    listAgents().then(setAgents).catch(() => {});
  }, [loadTickets]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    const id = selectedId;
    if (id) loadDetail(id);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    const interval = setInterval(() => loadTickets(), 12000);
    return () => clearInterval(interval);
  }, [loadTickets]);

  const handleCreateTicket = async () => {
    try {
      setCreating(true);
      const ticket = await createTicket({
        subject: newTicketForm.subject,
        description: newTicketForm.description,
        priority: newTicketForm.priority,
        severity: newTicketForm.severity,
        customerId: newTicketForm.customerId || undefined,
      });
      setShowNewTicket(false);
      setNewTicketForm({
        customerId: "",
        subject: "",
        description: "",
        priority: "MEDIUM",
        severity: "MEDIUM",
      });
      await loadTickets();
      setSelectedId(ticket.id);
      setSelectedTicket(ticket);
    } finally {
      setCreating(false);
    }
  };

  const handleExport = async () => {
    const blob = await downloadTicketsCsv("7d", "all");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tickets.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredTickets = useMemo(() => tickets, [tickets]);

  const slaTone = (dueAt?: string | null) => {
    if (!dueAt) return "slate";
    const diffMs = new Date(dueAt).getTime() - Date.now();
    if (diffMs < 0) return "red";
    if (diffMs < 2 * 60 * 60 * 1000) return "amber";
    return "emerald";
  };

  const slaLabel = (dueAt?: string | null) => {
    if (!dueAt) return "No SLA";
    const diffMs = new Date(dueAt).getTime() - Date.now();
    const sign = diffMs < 0 ? "-" : "";
    const minutes = Math.abs(Math.floor(diffMs / 60000));
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${sign}${hours}h ${mins}m`;
  };

  return (
    <PageShell
      title="Tickets"
      description="Omni-channel inbox with glass panels and iShip Support controls."
      navItems={navItems}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
          <Button onClick={() => setShowNewTicket(true)}>
            New Ticket <PencilLine className="ml-2 h-4 w-4" />
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 xl:grid-cols-[430px_1fr]">
        <GlassCard className="p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-600">
              <Inbox className="h-4 w-4" />
              <p className="text-sm font-semibold text-slate-900">Inbox</p>
            </div>
            <span className="text-xs text-slate-500">Live refresh</span>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-2xl border border-white/70 bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subject or customer"
              className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
            <SelectChip
              label="Status"
              value={filters.status}
              options={["NEW", "ASSIGNED", "IN_PROGRESS", "WAITING_ON_CUSTOMER", "RESOLVED", "CLOSED"]}
              onChange={(value) => setFilters((f) => ({ ...f, status: value as TicketStatus | undefined }))}
            />
            <SelectChip
              label="Priority"
              value={filters.priority}
              options={["LOW", "MEDIUM", "HIGH", "URGENT"]}
              onChange={(value) => setFilters((f) => ({ ...f, priority: value as Priority | undefined }))}
            />
            <SelectChip
              label="Severity"
              value={filters.severity}
              options={["LOW", "MEDIUM", "HIGH", "CRITICAL"]}
              onChange={(value) => setFilters((f) => ({ ...f, severity: value as Severity | undefined }))}
            />
            <SelectChip
              label="Channel"
              value={filters.channelType}
              options={["EMAIL", "WHATSAPP", "MANUAL"]}
              onChange={(value) => setFilters((f) => ({ ...f, channelType: value as any }))}
            />
          </div>

          <div className="mt-4 space-y-2 overflow-hidden rounded-2xl border border-white/60 bg-white/60 shadow-inner shadow-slate-200/70">
            {loading && (
              <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading tickets…
              </div>
            )}
            {!loading &&
              filteredTickets.map((ticket) => (
                <button
                  key={ticket.id}
                  onClick={() => setSelectedId(ticket.id)}
                  className={`group block w-full text-left transition ${selectedId === ticket.id ? "bg-white/90 shadow-[0_10px_50px_-40px_rgba(15,23,42,0.7)]" : "hover:bg-white/70"}`}
                >
                  <div className="flex items-start gap-3 px-4 py-3">
                    <div className="mt-0.5">
                      <Pill tone={statusTones[ticket.status]}>{ticket.status}</Pill>
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 shadow-inner shadow-slate-200/70">
                          {channelIcons[ticket.channelType] ?? channelIcons.MANUAL}
                        </span>
                        <span className="font-semibold text-slate-900">{ticket.subject}</span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {ticket.customer?.name ?? "Internal"} • {ticket.assignee?.name ?? "Unassigned"}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[12px] text-slate-600">
                        {ticket.lastMessageSnippet ?? "No recent message"}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <Pill tone={priorityTones[ticket.priority]}>{ticket.priority} priority</Pill>
                        {ticket.dueAt ? (
                          <Pill tone={slaTone(ticket.dueAt)}>SLA {slaLabel(ticket.dueAt)}</Pill>
                        ) : null}
                        {ticket.forwardedCount ? (
                          <Pill tone="amber">Forwarded {ticket.forwardedCount}x</Pill>
                        ) : null}
                        {ticket.sentiment ? (
                          <Pill tone={sentimentTone[ticket.sentiment] ?? "slate"}>
                            Sentiment: {ticket.sentiment}
                          </Pill>
                        ) : null}
                        <span>
                          Last activity:{" "}
                          {new Date(ticket.lastActivityAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            {!loading && filteredTickets.length === 0 && (
              <div className="px-4 py-6 text-center text-sm text-slate-500">No tickets found.</div>
            )}
          </div>
        </GlassCard>

        <GlassCard className="min-h-[540px]">
          {selectedTicket ? (
            <div className="flex h-full flex-col gap-4">
              <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.22em] text-slate-500">
                    {selectedTicket.channelType} • {selectedTicket.customer?.name ?? "Internal"}
                  </p>
                  <h2 className="text-2xl font-semibold text-slate-900">{selectedTicket.subject}</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <Pill tone={statusTones[selectedTicket.status]}>{selectedTicket.status}</Pill>
                    <Pill tone={priorityTones[selectedTicket.priority]}>Priority: {selectedTicket.priority}</Pill>
                    <Pill tone={priorityTones[selectedTicket.severity === "CRITICAL" ? "URGENT" : "HIGH"]}>
                      Severity: {selectedTicket.severity}
                    </Pill>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/tickets/${selectedTicket.id}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/60 bg-white/80 px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-white"
                  >
                    Open detail <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </header>

              <div className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-inner shadow-slate-200/70">
                <div className="flex items-center justify-between text-sm text-slate-700">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-slate-400" />
                    <span>Assignee:</span>
                    <select
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none"
                      value={selectedTicket.assignee?.id ?? ""}
                      onChange={async (e) => {
                        await assignTicket(selectedTicket.id, e.target.value || undefined);
                        loadDetail(selectedTicket.id);
                        loadTickets();
                      }}
                    >
                      <option value="">Unassigned</option>
                      {agents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <StatusPicker
                    value={selectedTicket.status}
                    onChange={async (status) => {
                      await updateTicketStatus(selectedTicket.id, { status });
                      loadDetail(selectedTicket.id);
                      loadTickets();
                    }}
                  />
                </div>
              </div>

              <div className="flex-1 overflow-hidden rounded-2xl border border-white/60 bg-white/70 p-4 shadow-inner shadow-slate-200/70">
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-slate-400" />
                    Conversation
                  </div>
                  <span className="text-xs text-slate-500">
                    Last activity {new Date(selectedTicket.lastActivityAt).toLocaleTimeString()}
                  </span>
                </div>
                <div className="mt-4 space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  {selectedTicket.threads.flatMap((thread) =>
                    thread.messages?.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-2xl bg-white px-4 py-3 shadow-sm shadow-slate-200/70"
                      >
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <Pill tone={msg.direction === "INTERNAL" ? "slate" : "blue"}>
                            {msg.type} • {msg.direction}
                          </Pill>
                          <span>{msg.createdBy?.name ?? "System"}</span>
                          <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                        </div>
                        <p className="mt-2 text-sm text-slate-800 leading-relaxed">{msg.bodyText}</p>
                      </div>
                    )) ?? []
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              Select a ticket to preview
            </div>
          )}
        </GlassCard>
      </div>

      {showNewTicket && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/20 backdrop-blur-sm">
          <GlassCard className="w-full max-w-xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">New Ticket</h3>
              <button onClick={() => setShowNewTicket(false)} className="text-slate-500 hover:text-slate-800">
                ✕
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <label className="block text-xs uppercase tracking-[0.2em] text-slate-500">Customer</label>
              <select
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                value={newTicketForm.customerId}
                onChange={(e) => setNewTicketForm((f) => ({ ...f, customerId: e.target.value }))}
              >
                <option value="">Internal</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <label className="block text-xs uppercase tracking-[0.2em] text-slate-500">Subject</label>
              <Input
                value={newTicketForm.subject}
                onChange={(e) => setNewTicketForm((f) => ({ ...f, subject: e.target.value }))}
                placeholder="Subject"
              />
              <label className="block text-xs uppercase tracking-[0.2em] text-slate-500">Description</label>
              <textarea
                value={newTicketForm.description}
                onChange={(e) => setNewTicketForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                rows={4}
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs uppercase tracking-[0.2em] text-slate-500">Priority</label>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                    value={newTicketForm.priority}
                    onChange={(e) => setNewTicketForm((f) => ({ ...f, priority: e.target.value as Priority }))}
                  >
                    {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-[0.2em] text-slate-500">Severity</label>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                    value={newTicketForm.severity}
                    onChange={(e) => setNewTicketForm((f) => ({ ...f, severity: e.target.value as Severity }))}
                  >
                    {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setShowNewTicket(false)} size="sm">
                  Cancel
                </Button>
                <Button onClick={handleCreateTicket} disabled={creating || !newTicketForm.subject} size="sm">
                  {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Create ticket
                </Button>
              </div>
            </div>
          </GlassCard>
        </div>
      )}
    </PageShell>
  );
}

function SelectChip({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value?: string;
  options: string[];
  onChange: (val?: string) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-white/70 bg-white/60 px-3 py-2 shadow-inner shadow-slate-200/70">
      <span className="text-[11px] uppercase tracking-[0.18em] text-slate-500">{label}</span>
      <div className="relative">
        <select
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || undefined)}
          className="appearance-none rounded-lg bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-800 outline-none"
        >
          <option value="">Any</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1 top-1.5 h-3 w-3 text-slate-400" />
      </div>
    </div>
  );
}

function StatusPicker({ value, onChange }: { value: TicketStatus; onChange: (v: TicketStatus) => void }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/60 bg-white/70 px-3 py-2 text-xs text-slate-700 shadow-inner shadow-slate-200/70">
      <span>Status</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as TicketStatus)}
        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 outline-none"
      >
        {["NEW", "ASSIGNED", "IN_PROGRESS", "WAITING_ON_CUSTOMER", "RESOLVED", "CLOSED"].map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </div>
  );
}
