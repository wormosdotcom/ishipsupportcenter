"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, GlassCard, PageShell, Pill } from "@wormos/ui";
import { Loader2, RefreshCcw, Power, RotateCcw, QrCode } from "lucide-react";
import {
  getWhatsappStatus,
  getWhatsappQr,
  restartWhatsapp,
  logoutWhatsapp,
} from "../../lib/api";
import { navItems } from "../../nav";

export default function WhatsappSettingsPage() {
  const [status, setStatus] = useState<{ status?: string; ready?: boolean; qr?: string | null; lastStatusAt?: string | null }>({
    status: "DISCONNECTED",
    ready: false,
    qr: null,
    lastStatusAt: null,
  });
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await getWhatsappStatus();
      const qr = await getWhatsappQr();
      setStatus({ ...s, qr: qr.qr });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRestart = async () => {
    setActionLoading(true);
    try {
      await restartWhatsapp();
      await load();
    } finally {
      setActionLoading(false);
    }
  };

  const handleLogout = async () => {
    setActionLoading(true);
    try {
      await logoutWhatsapp();
      await load();
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <PageShell
      title="WhatsApp Status"
      description="Bridge health, QR, and controls."
      navItems={navItems}
      actions={
        <Button variant="subtle" size="sm" onClick={load} disabled={loading}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      }
    >
      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Status</p>
              <p className="text-2xl font-semibold text-slate-900">{status.status}</p>
              <p className="text-xs text-slate-500">
                Last update: {status.lastStatusAt ? new Date(status.lastStatusAt).toLocaleString() : "—"}
              </p>
            </div>
            <Pill tone={status.ready ? "emerald" : "amber"}>
              {status.ready ? "Connected" : "Not connected"}
            </Pill>
          </div>
          <div className="rounded-2xl bg-white/70 p-4 shadow-inner shadow-slate-200/70">
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">QR Code</p>
            {loading ? (
              <div className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </div>
            ) : status.qr ? (
              <div className="mt-2 space-y-2 text-sm text-slate-700">
                <p className="flex items-center gap-2 text-slate-600">
                  <QrCode className="h-4 w-4" /> Scan this QR in the API logs or copy below:
                </p>
                <code className="block rounded-xl bg-slate-900/90 px-3 py-2 text-xs text-white break-all">
                  {status.qr}
                </code>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No QR available. If not connected, try restart.</p>
            )}
          </div>
          <div className="flex gap-2">
            <Button onClick={handleRestart} disabled={actionLoading} className="flex-1">
              {actionLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
              Restart bridge
            </Button>
            <Button onClick={handleLogout} disabled={actionLoading} variant="secondary" className="flex-1">
              {actionLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Power className="mr-2 h-4 w-4" />}
              Logout
            </Button>
          </div>
        </GlassCard>

        <GlassCard className="p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-slate-500">How to connect</p>
          <ol className="mt-3 space-y-2 text-sm text-slate-700">
            <li>1) Run API (pnpm dev) and watch logs for QR generation.</li>
            <li>2) Open this page to confirm QR and status.</li>
            <li>3) Scan QR with the WhatsApp account to sync.</li>
            <li>4) Restart if status is stuck; logout to force new QR.</li>
          </ol>
        </GlassCard>
      </div>
    </PageShell>
  );
}
