"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, GlassCard, PageShell, Pill } from "@wormos/ui";
import { MessageCircle, RefreshCcw, Sparkles, Loader2, Plus } from "lucide-react";
import { createTicketFromChat, listWhatsappChats } from "../lib/api";
import type { WhatsappChatPreview, WhatsappChatsResponse } from "@wormos/shared";
import { navItems } from "../nav";
import { useRouter } from "next/navigation";

export default function WhatsappPage() {
  const router = useRouter();
  const [chats, setChats] = useState<WhatsappChatPreview[]>([]);
  const [selected, setSelected] = useState<WhatsappChatPreview | null>(null);
  const [status, setStatus] = useState<Pick<WhatsappChatsResponse, "ready" | "qr">>({
    ready: false,
    qr: null,
  });
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const loadChats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listWhatsappChats();
      setStatus({ ready: res.ready, qr: res.qr });
      setChats(res.chats);
      setSelected((prev) => prev ?? res.chats[0] ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChats();
    const interval = setInterval(loadChats, 15000);
    return () => clearInterval(interval);
  }, [loadChats]);

  const handleCreateTicket = async () => {
    if (!selected) return;
    setCreating(true);
    try {
      const result = await createTicketFromChat(selected.chatId);
      if (result.ticket?.id) {
        router.push(`/tickets/${result.ticket.id}`);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <PageShell
      title="WhatsApp Desk"
      description="Bridge chats into tickets with a glass inbox."
      navItems={navItems}
      actions={
        <Button variant="subtle" size="sm" onClick={loadChats} disabled={loading}>
          <RefreshCcw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      }
    >
      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <GlassCard className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-700">
              <MessageCircle className="h-4 w-4" />
              <p className="text-sm font-semibold">Chats</p>
            </div>
            <Pill tone={status.ready ? "emerald" : "amber"}>
              {status.ready ? "Connected" : "Scan QR in API logs"}
            </Pill>
          </div>
          {status.qr ? (
            <p className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-xs text-slate-500 shadow-inner shadow-slate-200/70">
              QR ready on API console. Scan with the WhatsApp account to start syncing.
            </p>
          ) : null}
          <div className="mt-4 space-y-2 rounded-2xl border border-white/60 bg-white/60 shadow-inner shadow-slate-200/70">
            {loading && (
              <div className="flex items-center gap-2 px-3 py-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading chats…
              </div>
            )}
            {!loading &&
              chats.map((chat) => (
                <button
                  key={chat.chatId}
                  onClick={() => setSelected(chat)}
                  className={`block w-full text-left transition ${
                    selected?.chatId === chat.chatId ? "bg-white" : "hover:bg-white/80"
                  }`}
                >
                  <div className="flex items-start gap-3 px-3 py-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 shadow-inner shadow-slate-200/70">
                      <Sparkles className="h-4 w-4 text-slate-500" />
                    </span>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {chat.name || chat.number || "Chat"}
                      </p>
                      <p className="text-xs text-slate-500">{chat.number}</p>
                      <p className="mt-1 line-clamp-2 text-[12px] text-slate-600">
                        {chat.lastMessage || "No preview"}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                        <span>
                          {chat.lastMessageAt
                            ? new Date(chat.lastMessageAt).toLocaleTimeString()
                            : "No activity"}
                        </span>
                        {chat.unreadCount ? (
                          <span className="rounded-full bg-slate-900/80 px-2 py-0.5 text-white">
                            {chat.unreadCount} unread
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            {!loading && chats.length === 0 && (
              <div className="px-4 py-6 text-center text-sm text-slate-500">No chats yet.</div>
            )}
          </div>
        </GlassCard>

        <GlassCard className="min-h-[520px] p-6">
          {selected ? (
            <div className="flex h-full flex-col justify-between">
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Selected chat</p>
                <h2 className="text-2xl font-semibold text-slate-900">
                  {selected.name || selected.number}
                </h2>
                <p className="text-sm text-slate-600">{selected.lastMessage}</p>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  onClick={handleCreateTicket}
                  disabled={creating}
                  className="inline-flex items-center gap-2"
                >
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Create Ticket
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              Select a chat to preview and convert.
            </div>
          )}
        </GlassCard>
      </div>
    </PageShell>
  );
}
