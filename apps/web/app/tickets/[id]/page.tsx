"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  type TicketDetail,
  type TicketStatus,
  type Priority,
  type Severity,
  type UserSummary,
  type WhatsappHistory,
  type WhatsappMessage,
  type RewriteTone,
  type KnowledgeSearchResult,
} from "@wormos/shared";
import { Button, GlassCard, PageShell, Pill } from "@wormos/ui";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPenLine,
  Loader2,
  MessageCircle,
  NotebookText,
  TimerReset,
  Send,
  Sparkles,
  Download,
} from "lucide-react";
import Link from "next/link";
import DOMPurify from "isomorphic-dompurify";
import {
  addTicketNote,
  assignTicket,
  fetchTicket,
  listAgents,
  updateTicketStatus,
  fetchWhatsappHistory,
  sendWhatsappMessage,
  linkWhatsappNumber,
  sendEmailReply,
  rewriteEmailReply,
  regenerateClosureSummary,
  suggestForTicket,
  downloadTicketPdf,
} from "../../../lib/api";
import { navItems } from "../../nav";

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

export default function TicketDetailPage() {
  const params = useParams();
  const ticketId = params?.id as string;
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [agents, setAgents] = useState<UserSummary[]>([]);
  const [activeTab, setActiveTab] = useState<"conversation" | "notes" | "activity" | "whatsapp" | "assistant">("conversation");
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [loading, setLoading] = useState(true);
  const [whatsappHistory, setWhatsappHistory] = useState<WhatsappHistory | null>(null);
  const [waMessage, setWaMessage] = useState("");
  const [waLoading, setWaLoading] = useState(false);
  const [linkNumber, setLinkNumber] = useState("");
  const [linking, setLinking] = useState(false);
  const [emailBody, setEmailBody] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [rewriteTone, setRewriteTone] = useState<RewriteTone>("SOC_PROFESSIONAL");
  const [rewritePreview, setRewritePreview] = useState<{ rewrittenText: string } | null>(null);
  const [rewriting, setRewriting] = useState(false);
  const [assistantText, setAssistantText] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantMode, setAssistantMode] = useState<"SOLUTION" | "DRAFT_REPLY">("SOLUTION");
  const [assistantCitations, setAssistantCitations] = useState<KnowledgeSearchResult[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchTicket(ticketId);
      setTicket(res);
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  const loadWhatsapp = useCallback(async () => {
    if (!ticketId) return;
    setWaLoading(true);
    try {
      const history = await fetchWhatsappHistory(ticketId);
      setWhatsappHistory(history);
    } catch (err) {
      console.error(err);
    } finally {
      setWaLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    if (!ticketId) return;
    load();
    loadWhatsapp();
    listAgents().then(setAgents).catch(() => {});
  }, [ticketId, load, loadWhatsapp]);

  const conversationMessages = useMemo(() => {
    const msgs = ticket?.threads.flatMap((t) => t.messages || []) ?? [];
    return [...msgs].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [ticket]);

  const whatsappContact = useMemo(
    () => ticket?.customer?.contacts?.find((c) => c.whatsappNumber || c.contactType === "WHATSAPP"),
    [ticket]
  );

  const fallbackWhatsapp = useMemo(
    () =>
      ticket?.threads
        .flatMap((t) =>
          (t.messages || [])
            .filter((m) => m.type === "WHATSAPP")
            .map(
              (m): WhatsappMessage => ({
                id: m.whatsapp?.id ?? m.id,
                waMessageId: m.whatsapp?.waMessageId ?? m.id,
                chatId: m.whatsapp?.chatId ?? t.id,
                fromNumber: m.whatsapp?.fromNumber ?? m.createdBy?.name ?? "",
                toNumber: m.whatsapp?.toNumber ?? null,
                direction: m.direction,
                bodyText: m.bodyText,
                mediaType: m.whatsapp?.mediaType,
                mediaUrl: m.whatsapp?.mediaUrl,
                timestamp: m.whatsapp?.timestamp ?? m.createdAt,
                createdAt: m.createdAt,
              })
            )
        )
        .flat() ?? [],
    [ticket]
  );

  const whatsappMessages = useMemo(() => {
    const source = whatsappHistory?.messages ?? fallbackWhatsapp;
    return [...source].sort(
      (a, b) =>
        new Date(a.timestamp ?? a.createdAt ?? "").getTime() -
        new Date(b.timestamp ?? b.createdAt ?? "").getTime()
    );
  }, [whatsappHistory, fallbackWhatsapp]);
  const noteMessages = useMemo(
    () => conversationMessages.filter((m) => m.type === "NOTE"),
    [conversationMessages]
  );

  const activityItems = useMemo(() => {
    if (!ticket) return [];
    if (ticket.auditLog?.length) {
      return ticket.auditLog.map((log) => ({
        type: log.action,
        at: log.createdAt,
        label: log.summary ?? log.action,
        by: log.actor?.name ?? "System",
        note: log.metaJson ? JSON.stringify(log.metaJson) : undefined,
      }));
    }
    const statusFallback = ticket.statuses.map((s) => ({
      type: "status",
      at: s.createdAt,
      label: `Status changed to ${s.status}`,
      by: s.changedBy?.name ?? "System",
      note: s.note,
    }));
    return statusFallback.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [ticket]);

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

  const handleNote = async () => {
    if (!ticket || !note.trim()) return;
    setSavingNote(true);
    try {
      const firstThread = ticket.threads[0];
      await addTicketNote(ticket.id, firstThread.id, note.trim());
      setNote("");
      await load();
    } finally {
      setSavingNote(false);
    }
  };

  const handleSendWhatsapp = async () => {
    if (!waMessage.trim()) return;
    setWaLoading(true);
    try {
      await sendWhatsappMessage(ticketId, waMessage.trim());
      setWaMessage("");
      await Promise.all([load(), loadWhatsapp()]);
    } catch (err) {
      console.error(err);
    } finally {
      setWaLoading(false);
    }
  };

  const handleSendEmail = async () => {
    if (!emailBody.trim()) return;
    setSendingEmail(true);
    setEmailError(null);
    try {
      await sendEmailReply(ticketId, { bodyText: emailBody });
      setEmailBody("");
      await load();
    } catch (err) {
      setEmailError("Failed to send email reply");
    } finally {
      setSendingEmail(false);
    }
  };

  const handleRewrite = async () => {
    if (!emailBody.trim()) return;
    setRewriting(true);
    try {
      const res = await rewriteEmailReply(ticketId, { draftText: emailBody, tone: rewriteTone });
      setRewritePreview(res as any);
    } catch (err) {
      setRewritePreview({ rewrittenText: "AI rewrite unavailable." });
    } finally {
      setRewriting(false);
    }
  };

  const handleAssistant = async (mode: "SOLUTION" | "DRAFT_REPLY") => {
    setAssistantLoading(true);
    setAssistantMode(mode);
    try {
      const res = await suggestForTicket(ticketId, mode);
      setAssistantText(res.suggestionText);
      setAssistantCitations(res.citations ?? []);
    } finally {
      setAssistantLoading(false);
    }
  };

  const handleDownloadReport = async () => {
    const blob = await downloadTicketPdf(ticketId);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ticket-${ticketId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLinkWhatsapp = async () => {
    if (!ticket?.customer?.id || !linkNumber.trim()) return;
    setLinking(true);
    try {
      await linkWhatsappNumber(ticket.customer.id, linkNumber.trim());
      setLinkNumber("");
      await Promise.all([load(), loadWhatsapp()]);
    } catch (err) {
      console.error(err);
    } finally {
      setLinking(false);
    }
  };

  return (
    <PageShell
      title="Ticket detail"
      description="Conversation, notes, and activity for this ticket."
      navItems={navItems}
      actions={
        <Link
          href="/tickets"
          className="inline-flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" /> Back to inbox
        </Link>
      }
    >
      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <GlassCard className="min-h-[520px]">
          {loading && (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading ticket…
            </div>
          )}
          {!loading && ticket && (
            <div className="flex h-full flex-col gap-4">
              <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.22em] text-slate-500">
                    {ticket.channelType} • {ticket.customer?.name ?? "Internal"}
                  </p>
                  <h1 className="text-2xl font-semibold text-slate-900">{ticket.subject}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <Pill tone={statusTones[ticket.status]}>{ticket.status}</Pill>
                    <Pill tone={priorityTones[ticket.priority]}>Priority: {ticket.priority}</Pill>
                    <Pill tone={priorityTones[ticket.severity === "CRITICAL" ? "URGENT" : "HIGH"]}>
                      Severity: {ticket.severity}
                    </Pill>
                    <Pill tone={slaTone(ticket.dueAt)}>SLA {slaLabel(ticket.dueAt)}</Pill>
                    {ticket.sentiment ? (
                      <Pill tone={sentimentTone[ticket.sentiment] ?? "slate"}>Sentiment: {ticket.sentiment}</Pill>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Button variant="ghost" size="sm" onClick={handleDownloadReport}>
                    <Download className="mr-2 h-4 w-4" />
                    PDF
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={async () => {
                      await updateTicketStatus(ticket.id, {
                        status: ticket.status === "RESOLVED" ? "IN_PROGRESS" : "RESOLVED",
                      });
                      load();
                    }}
                  >
                    {ticket.status === "RESOLVED" ? "Reopen" : "Resolve"}
                  </Button>
                  <Link
                    href={`mailto:${ticket.customer?.contacts?.[0]?.email ?? ""}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/60 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-sm"
                  >
                    Email customer <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </header>

              <div className="flex gap-2 rounded-2xl border border-white/60 bg-white/80 p-2 text-sm text-slate-700 shadow-inner shadow-slate-200/70">
                {[
                  { key: "conversation", label: "Conversation", icon: MessageCircle },
                  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle },
                  { key: "notes", label: "Internal Notes", icon: NotebookText },
                  { key: "activity", label: "Activity", icon: TimerReset },
                  { key: "assistant", label: "AI Assistant", icon: Sparkles },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key as any)}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 transition ${
                      activeTab === tab.key ? "bg-white shadow" : "hover:bg-white/60"
                    }`}
                  >
                    <tab.icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-hidden rounded-2xl border border-white/60 bg-white/70 p-4 shadow-inner shadow-slate-200/70">
                {activeTab === "conversation" && (
                  <div className="flex h-full flex-col gap-3">
                    <div className="max-h-[320px] flex-1 space-y-3 overflow-y-auto pr-1">
                      {conversationMessages.map((msg) => (
                        <div key={msg.id} className="rounded-2xl bg-white px-4 py-3 shadow-sm shadow-slate-200/70">
                          <div className="flex items-center gap-2 text-[11px] text-slate-500">
                            <Pill tone={msg.direction === "INTERNAL" ? "slate" : "blue"}>
                              {msg.type} • {msg.direction}
                            </Pill>
                            <span>{msg.createdBy?.name ?? "System"}</span>
                            <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                          </div>
                          {msg.email ? (
                            <div className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-xs text-slate-600 shadow-inner shadow-slate-200/70">
                              <p className="font-semibold text-slate-900">From: {msg.email.from}</p>
                              <p>To: {msg.email.to}</p>
                              {msg.email.cc ? <p>CC: {msg.email.cc}</p> : null}
                              <p>Date: {new Date(msg.email.receivedAt).toLocaleString()}</p>
                            </div>
                          ) : null}
                          {msg.whatsapp ? (
                            <div className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-xs text-slate-600 shadow-inner shadow-slate-200/70">
                              <p className="font-semibold text-slate-900">From: {msg.whatsapp.fromNumber}</p>
                              {msg.whatsapp.toNumber ? <p>To: {msg.whatsapp.toNumber}</p> : null}
                              <p>Date: {new Date(msg.whatsapp.timestamp ?? msg.createdAt).toLocaleString()}</p>
                            </div>
                          ) : null}
                          {msg.email?.bodyHtml ? (
                            <div
                              className="prose prose-sm mt-2 text-slate-800"
                              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(msg.email.bodyHtml) }}
                            />
                          ) : (
                            <p className="mt-2 text-sm text-slate-800 leading-relaxed">{msg.bodyText}</p>
                          )}
                          {msg.email?.attachments?.length ? (
                            <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
                              {msg.email.attachments.map((a, idx) => (
                                <span
                                  key={idx}
                                  className="rounded-full bg-slate-100 px-2 py-1 shadow-inner shadow-slate-200/70"
                                >
                                  {a.filename ?? "attachment"} ({a.contentType ?? "file"})
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))}
                      {conversationMessages.length === 0 && (
                        <p className="text-sm text-slate-500">No messages yet.</p>
                      )}
                    </div>

                    {ticket?.channelType === "EMAIL" && (
                      <div className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-inner shadow-slate-200/70">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>Email reply</span>
                          {emailError ? <span className="text-red-500">{emailError}</span> : null}
                        </div>
                        <div className="mt-2 flex flex-col gap-3 lg:flex-row">
                          <div className="flex-1 space-y-2">
                            <label className="text-[11px] uppercase tracking-[0.16em] text-slate-500">Draft</label>
                            <textarea
                              value={emailBody}
                              onChange={(e) => setEmailBody(e.target.value)}
                              placeholder="Compose reply to customer…"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                              rows={4}
                            />
                            <div className="flex items-center gap-2 text-xs text-slate-600">
                              <span>Tone</span>
                              <select
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 outline-none"
                                value={rewriteTone}
                                onChange={(e) => setRewriteTone(e.target.value as RewriteTone)}
                              >
                                {[
                                  { value: "SOC_PROFESSIONAL", label: "Professional" },
                                  { value: "FORMAL", label: "Formal" },
                                  { value: "FRIENDLY", label: "Friendly" },
                                  { value: "CONCISE", label: "Concise" },
                                  { value: "VERY_SHORT", label: "Very short" },
                                ].map((t) => (
                                  <option key={t.value} value={t.value}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                              <Button size="sm" variant="ghost" onClick={handleRewrite} disabled={rewriting || !emailBody.trim()}>
                                {rewriting ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
                                AI Rewrite
                              </Button>
                            </div>
                          </div>
                          <div className="flex-1 space-y-2">
                            <label className="text-[11px] uppercase tracking-[0.16em] text-slate-500">Rewritten preview</label>
                            <div className="min-h-[120px] rounded-xl border border-white/60 bg-white/70 p-3 text-sm text-slate-800 shadow-inner shadow-slate-200/70">
                              {rewritePreview ? rewritePreview.rewrittenText : "Run AI Rewrite to preview"}
                            </div>
                            {rewritePreview ? (
                              <Button
                                size="sm"
                                variant="subtle"
                                onClick={() => setEmailBody(rewritePreview?.rewrittenText ?? "")}
                              >
                                Use rewritten
                              </Button>
                            ) : null}
                          </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                          <span>Will send via SMTP and keep thread intact. WhatsApp update will be sent when possible.</span>
                          <Button size="sm" onClick={handleSendEmail} disabled={sendingEmail || !emailBody.trim()}>
                            {sendingEmail ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                            Send reply
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "whatsapp" && (
                  <div className="flex h-full flex-col gap-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>WhatsApp chat preview</span>
                      <span className="text-[11px]">
                        {whatsappHistory?.contactNumber ||
                        whatsappContact?.whatsappNumber ||
                        whatsappContact?.phone
                          ? `Linked: ${
                              whatsappHistory?.contactNumber ??
                              whatsappContact?.whatsappNumber ??
                              whatsappContact?.phone
                            }`
                          : "No WhatsApp number linked"}
                      </span>
                    </div>
                    <div className="flex-1 space-y-3 overflow-y-auto rounded-xl bg-white/70 p-3 shadow-inner shadow-slate-200/70">
                      {waLoading && (
                        <div className="flex items-center gap-2 text-sm text-slate-500">
                          <Loader2 className="h-4 w-4 animate-spin" /> Syncing chat…
                        </div>
                      )}
                      {!waLoading && whatsappMessages.length === 0 && (
                        <p className="text-sm text-slate-500">No WhatsApp messages yet.</p>
                      )}
                      {!waLoading &&
                        whatsappMessages.map((msg) => {
                          const outbound = msg.direction === "OUTBOUND";
                          return (
                            <div
                              key={`${msg.id}-${msg.timestamp}`}
                              className={`flex ${outbound ? "justify-end" : "justify-start"}`}
                            >
                              <div
                                className={`max-w-[78%] rounded-2xl px-4 py-3 shadow-sm shadow-slate-200/70 ${
                                  outbound ? "bg-blue-50 text-slate-800" : "bg-white text-slate-800"
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                  <span className="font-semibold text-slate-700">
                                    {outbound ? "You" : "Customer"}
                                  </span>
                                  <span className="text-slate-500">
                                    {msg.fromNumber || msg.toNumber}
                                  </span>
                                  <span>
                                    {new Date(msg.timestamp ?? msg.createdAt ?? "").toLocaleTimeString()}
                                  </span>
                                </div>
                                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
                                  {msg.bodyText || "Media message"}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    <div className="rounded-xl border border-white/60 bg-white/80 p-4 shadow-inner shadow-slate-200/70">
                      {!ticket?.customer ? (
                        <p className="text-sm text-slate-500">Link a customer to enable WhatsApp replies.</p>
                      ) : !whatsappContact ? (
                        <div className="space-y-2">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                            Link WhatsApp number
                          </p>
                          <div className="flex gap-2">
                            <input
                              value={linkNumber}
                              onChange={(e) => setLinkNumber(e.target.value)}
                              placeholder="+12025550143"
                              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                            />
                            <Button size="sm" onClick={handleLinkWhatsapp} disabled={linking || !linkNumber.trim()}>
                              {linking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                              Link
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Send WhatsApp</p>
                          <textarea
                            value={waMessage}
                            onChange={(e) => setWaMessage(e.target.value)}
                            placeholder="Type an update for the customer…"
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                            rows={3}
                          />
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span>Messages sync to the WhatsApp chat.</span>
                            <Button size="sm" onClick={handleSendWhatsapp} disabled={waLoading || !waMessage.trim()}>
                              {waLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                              Send
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "notes" && (
                  <div className="max-h-[360px] space-y-3 overflow-y-auto pr-1">
                    {noteMessages.map((msg) => (
                      <div key={msg.id} className="rounded-2xl bg-white px-4 py-3 shadow-sm shadow-slate-200/70">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <Pill tone="slate">Note</Pill>
                          <span>{msg.createdBy?.name ?? "System"}</span>
                          <span>{new Date(msg.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="mt-2 text-sm text-slate-800 leading-relaxed">{msg.bodyText}</p>
                      </div>
                    ))}
                    {noteMessages.length === 0 && (
                      <p className="text-sm text-slate-500">No internal notes yet.</p>
                    )}
                  </div>
                )}

                {activeTab === "activity" && (
                  <div className="max-h-[360px] space-y-3 overflow-y-auto pr-1 text-sm text-slate-700">
                    {activityItems.map((item, idx) => (
                      <div key={idx} className="rounded-2xl bg-white px-4 py-3 shadow-sm shadow-slate-200/70">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <Pill
                            tone={
                              item.type.toLowerCase().includes("escalat")
                                ? "red"
                                : item.type.toLowerCase().includes("assign")
                                  ? "emerald"
                                  : "blue"
                            }
                          >
                            {item.type}
                          </Pill>
                          <span>{new Date(item.at).toLocaleString()}</span>
                        </div>
                        <p className="mt-1 font-semibold text-slate-900">{item.label}</p>
                        <p className="text-xs text-slate-500">{item.by}</p>
                        {item.note ? <p className="mt-1 text-sm text-slate-700">{item.note}</p> : null}
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === "assistant" && (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => handleAssistant("SOLUTION")} disabled={assistantLoading}>
                        {assistantLoading && assistantMode === "SOLUTION" ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="mr-2 h-4 w-4" />
                        )}
                        Suggest Solution
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => handleAssistant("DRAFT_REPLY")} disabled={assistantLoading}>
                        {assistantLoading && assistantMode === "DRAFT_REPLY" ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="mr-2 h-4 w-4" />
                        )}
                        Draft Reply
                      </Button>
                    </div>
                    <div className="rounded-2xl bg-white/80 p-4 shadow-inner shadow-slate-200/70">
                      <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
                        {assistantMode === "SOLUTION" ? "Resolution plan" : "Draft reply"}
                      </p>
                      {assistantLoading ? (
                        <div className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                          <Loader2 className="h-4 w-4 animate-spin" /> Thinking…
                        </div>
                      ) : (
                        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">
                          {assistantText || "Run assistant to get a suggestion with citations."}
                        </p>
                      )}
                      {assistantCitations.length ? (
                        <div className="mt-3 space-y-2 text-xs text-slate-600">
                          <p className="font-semibold text-slate-800">Citations</p>
                          {assistantCitations.map((c) => (
                            <div key={c.id} className="rounded-xl bg-white/70 px-3 py-2 shadow-inner shadow-slate-200/70">
                              <p className="text-slate-900">{c.fileName}</p>
                              <p className="text-[11px] text-slate-500">{c.sourceLabel}</p>
                              <p className="text-sm text-slate-700">{c.excerpt}</p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-inner shadow-slate-200/70">
                <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Add internal note</p>
                <div className="mt-2 flex flex-col gap-3">
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Document investigations, customer comms, or next steps"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none"
                    rows={3}
                  />
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Internal only • not sent to customer</span>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setNote("")}>Clear</Button>
                      <Button size="sm" onClick={handleNote} disabled={!note.trim() || savingNote}>
                        {savingNote ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ClipboardPenLine className="mr-2 h-4 w-4" />}
                        Add Note
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </GlassCard>

        <div className="space-y-4">
          <GlassCard>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Assignment</p>
                <p className="text-lg font-semibold text-slate-900">Route owner</p>
              </div>
            </div>
            <div className="mt-3 space-y-3 text-sm text-slate-700">
              <div className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70">
                <span>Assignee</span>
                <select
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 outline-none"
                  value={ticket?.assignee?.id ?? ""}
                  onChange={async (e) => {
                    await assignTicket(ticketId, e.target.value || undefined);
                    load();
                  }}
                >
                  <option value="">Unassigned</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70">
                <span>Status</span>
                <select
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 outline-none"
                  value={ticket?.status}
                  onChange={async (e) => {
                    await updateTicketStatus(ticketId, { status: e.target.value as TicketStatus });
                    load();
                  }}
                >
                  {[
                    "NEW",
                    "ASSIGNED",
                    "IN_PROGRESS",
                    "WAITING_ON_CUSTOMER",
                    "RESOLVED",
                    "CLOSED",
                  ].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded-xl bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70 text-xs text-slate-500">
                <p>Created: {ticket ? new Date(ticket.createdAt).toLocaleString() : "-"}</p>
                <p>Last activity: {ticket ? new Date(ticket.lastActivityAt).toLocaleString() : "-"}</p>
                <p>Due: {ticket?.dueAt ? `${new Date(ticket.dueAt).toLocaleString()} (${slaLabel(ticket.dueAt)})` : "Not set"}</p>
                <p>Forwarded: {ticket?.forwardedCount ?? 0} time(s)</p>
                {ticket?.lastEscalatedAt ? <p>Escalated: {new Date(ticket.lastEscalatedAt).toLocaleString()}</p> : null}
              </div>
            </div>
          </GlassCard>

          <GlassCard>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Customer</p>
                <p className="text-lg font-semibold text-slate-900">Profile</p>
              </div>
            </div>
            {ticket?.customer ? (
              <div className="mt-3 space-y-2 text-sm text-slate-700">
                <p className="font-semibold text-slate-900">{ticket.customer.name}</p>
                {(ticket.customer.contacts ?? []).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2 shadow-inner shadow-slate-200/70 text-xs"
                  >
                    <span>{c.contactType}</span>
                    <span className="text-slate-500">{c.email || c.phone}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Internal ticket</p>
            )}
          </GlassCard>

          {(ticket?.status === "RESOLVED" || ticket?.status === "CLOSED") && (
            <GlassCard>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Closure summary</p>
                  <p className="text-lg font-semibold text-slate-900">
                    Generated {ticket?.closureSummaryGeneratedAt ? new Date(ticket.closureSummaryGeneratedAt).toLocaleString() : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="subtle"
                  onClick={async () => {
                    await regenerateClosureSummary(ticketId);
                    await load();
                  }}
                >
                  Regenerate
                </Button>
              </div>
              <div className="mt-3 space-y-3 text-sm text-slate-700">
                <div className="rounded-xl bg-white/80 p-3 shadow-inner shadow-slate-200/70">
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Internal</p>
                  <p className="mt-1">{ticket?.closureSummaryInternal ?? "Not generated"}</p>
                </div>
                <div className="rounded-xl bg-white/80 p-3 shadow-inner shadow-slate-200/70">
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Customer</p>
                  <p className="mt-1">{ticket?.closureSummaryCustomer ?? "Not generated"}</p>
                </div>
              </div>
            </GlassCard>
          )}
        </div>
      </div>
    </PageShell>
  );
}
