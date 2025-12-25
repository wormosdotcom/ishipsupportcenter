"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, GlassCard, Input, PageShell, Pill } from "@wormos/ui";
import { navItems } from "../../nav";
import {
  listShiftSlots,
  createShiftSlot,
  updateShiftSlot,
  deleteShiftSlot,
  listAgents,
} from "../../../lib/api";
import { type ShiftSlot, type UserSummary } from "@wormos/shared";
import { Clock3, Plus, Trash2 } from "lucide-react";

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function ShiftsPage() {
  const [slots, setSlots] = useState<ShiftSlot[]>([]);
  const [agents, setAgents] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    agentId: "",
    dayOfWeek: 1,
    startTime: "09:00",
    endTime: "17:00",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([listShiftSlots(), listAgents()])
      .then(([s, a]) => {
        setSlots(s);
        setAgents(a);
      })
      .finally(() => setLoading(false));
  }, []);

  const grouped = useMemo(() => {
    const map: Record<number, ShiftSlot[]> = {};
    slots.forEach((s) => {
      map[s.dayOfWeek] = map[s.dayOfWeek] ?? [];
      map[s.dayOfWeek].push(s);
    });
    return map;
  }, [slots]);

  const handleCreate = async () => {
    setSaving(true);
    try {
      const created = await createShiftSlot(form);
      setSlots((prev) => [...prev, created]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageShell
      title="Shift scheduler"
      description="Define weekly slots for auto-assignment and SLA handoffs."
      navItems={navItems}
      actions={
        <Button onClick={handleCreate} disabled={!form.agentId || saving} size="sm">
          <Plus className="mr-2 h-4 w-4" />
          Add slot
        </Button>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_0.55fr]">
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Week</p>
              <p className="text-lg font-semibold text-slate-900">Slots by day</p>
            </div>
            <Pill tone="blue">Auto assignment</Pill>
          </div>
          {loading && <p className="text-sm text-slate-500">Loading slots…</p>}
          {!loading && (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {days.map((label, idx) => (
                <div key={idx} className="rounded-2xl bg-white/80 p-3 shadow-inner shadow-slate-200/70">
                  <div className="flex items-center justify-between text-sm font-semibold text-slate-800">
                    <span>{label}</span>
                    <Pill tone="slate">{(grouped[idx] ?? []).length} slot(s)</Pill>
                  </div>
                  <div className="mt-2 space-y-2">
                    {(grouped[idx] ?? []).map((slot) => {
                      const agent = agents.find((a) => a.id === slot.agentId);
                      return (
                        <div
                          key={slot.id}
                          className="rounded-xl border border-white/70 bg-white px-3 py-2 text-xs text-slate-600 shadow-sm"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900">{agent?.name ?? "Agent"}</span>
                            <Pill tone={slot.isActive ? "emerald" : "slate"}>
                              {slot.startTime}–{slot.endTime}
                            </Pill>
                          </div>
                          <div className="mt-1 flex items-center justify-between">
                            <button
                              className="text-[11px] text-slate-500 underline"
                              onClick={async () => {
                                await updateShiftSlot(slot.id, { isActive: !slot.isActive });
                                setSlots((prev) =>
                                  prev.map((s) => (s.id === slot.id ? { ...s, isActive: !slot.isActive } : s))
                                );
                              }}
                            >
                              {slot.isActive ? "Pause" : "Activate"}
                            </button>
                            <button
                              className="text-slate-400 hover:text-red-500"
                              onClick={async () => {
                                await deleteShiftSlot(slot.id);
                                setSlots((prev) => prev.filter((s) => s.id !== slot.id));
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {(grouped[idx] ?? []).length === 0 && (
                      <p className="text-xs text-slate-400">No slots.</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Create slot</p>
              <p className="text-lg font-semibold text-slate-900">Assign shift owner</p>
            </div>
            <Clock3 className="h-5 w-5 text-slate-400" />
          </div>
          <div className="space-y-3 text-sm text-slate-700">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Agent</p>
              <select
                value={form.agentId}
                onChange={(e) => setForm((f) => ({ ...f, agentId: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
              >
                <option value="">Select agent</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Day</p>
                <select
                  value={form.dayOfWeek}
                  onChange={(e) => setForm((f) => ({ ...f, dayOfWeek: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                >
                  {days.map((d, idx) => (
                    <option key={d} value={idx}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end justify-end">
                <Pill tone="amber">Auto SLA 8h</Pill>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Start</p>
                <Input value={form.startTime} onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))} />
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">End</p>
                <Input value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} />
              </div>
            </div>
            <Button onClick={handleCreate} disabled={!form.agentId || saving} className="w-full">
              {saving ? "Saving…" : "Save slot"}
            </Button>
            <p className="text-xs text-slate-500">
              Tickets created during an active slot auto-assign to the on-shift agent. Overlaps are allowed but will
              prefer the lowest workload.
            </p>
          </div>
        </GlassCard>
      </div>
    </PageShell>
  );
}
