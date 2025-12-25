"use client";

import {
  type TicketDetail,
  type TicketSummary,
  type TicketStatus,
  type Priority,
  type Severity,
  type MessageType,
  type Customer,
  type UserSummary,
  type WhatsappHistory,
  type WhatsappChatPreview,
  type WhatsappChatsResponse,
  type RewriteTone,
  type KnowledgeBaseFile,
  type KnowledgeSearchResult,
  type KnowledgeAskResponse,
  type TicketSuggestionResponse,
  type ShiftSlot,
  type AnalyticsKpis,
  type AgentAnalytics,
  type SentimentTrendPoint,
  type TicketVolumePoint,
  type NotificationItem,
  type QueueStats,
  type SystemHealth,
} from "@wormos/shared";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const DEV_EMAIL = process.env.NEXT_PUBLIC_DEV_EMAIL ?? "admin@iship.com";
const DEV_PASSWORD = process.env.NEXT_PUBLIC_DEV_PASSWORD ?? "Admin123!";

export interface PaginatedTickets {
  tickets: TicketSummary[];
  total: number;
  page: number;
  pageSize: number;
}

async function getAuthToken(): Promise<string> {
  if (typeof window === "undefined") return "";
  const cached = localStorage.getItem("iship_token");
  if (cached) return cached;
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: DEV_EMAIL, password: DEV_PASSWORD }),
  });
  if (!res.ok) {
    throw new Error("Failed to authenticate against API");
  }
  const data = await res.json();
  localStorage.setItem("iship_token", data.accessToken);
  return data.accessToken as string;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getAuthToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: token ? `Bearer ${token}` : "",
      ...(options.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return res.json() as Promise<T>;
}

export async function fetchTickets(params: Record<string, string | number | undefined> = {}): Promise<PaginatedTickets> {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.append(key, String(value));
  });
  return apiFetch<PaginatedTickets>(`/tickets?${search.toString()}`);
}

export async function fetchTicket(id: string): Promise<TicketDetail> {
  return apiFetch<TicketDetail>(`/tickets/${id}`);
}

export async function createTicket(payload: {
  subject: string;
  description?: string;
  priority?: Priority;
  severity?: Severity;
  customerId?: string;
}): Promise<TicketDetail> {
  return apiFetch<TicketDetail>(`/tickets`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function addTicketNote(ticketId: string, threadId: string, bodyText: string) {
  return apiFetch(`/tickets/${ticketId}/messages`, {
    method: "POST",
    body: JSON.stringify({ threadId, type: "NOTE" satisfies MessageType, bodyText }),
  });
}

export async function updateTicketStatus(
  ticketId: string,
  payload: Partial<{ status: TicketStatus; priority: Priority; severity: Severity }>
) {
  return apiFetch(`/tickets/${ticketId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function assignTicket(ticketId: string, userId?: string) {
  return apiFetch(`/tickets/${ticketId}/assign`, {
    method: "PATCH",
    body: JSON.stringify({ userId }),
  });
}

export async function listCustomers(): Promise<Customer[]> {
  return apiFetch<Customer[]>(`/customers`);
}

export async function listAgents(): Promise<UserSummary[]> {
  return apiFetch<UserSummary[]>(`/users/agents`);
}

export async function fetchWhatsappHistory(ticketId: string): Promise<WhatsappHistory> {
  return apiFetch<WhatsappHistory>(`/tickets/${ticketId}/whatsapp-history`);
}

export async function sendWhatsappMessage(ticketId: string, bodyText: string) {
  return apiFetch(`/tickets/${ticketId}/whatsapp-send`, {
    method: "POST",
    body: JSON.stringify({ bodyText }),
  });
}

export async function linkWhatsappNumber(customerId: string, whatsappNumber: string) {
  return apiFetch(`/customers/${customerId}/contacts/whatsapp`, {
    method: "POST",
    body: JSON.stringify({ whatsappNumber }),
  });
}

export async function listWhatsappChats(): Promise<WhatsappChatsResponse> {
  return apiFetch<WhatsappChatsResponse>(`/whatsapp/chats`);
}

export async function createTicketFromChat(chatId: string) {
  return apiFetch<{ ticket: TicketDetail; imported: boolean }>(`/whatsapp/chats/${chatId}/create-ticket`, {
    method: "POST",
  });
}

export async function sendEmailReply(ticketId: string, payload: { bodyText?: string; bodyHtml?: string }) {
  return apiFetch(`/tickets/${ticketId}/email-reply`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function rewriteEmailReply(ticketId: string, payload: { draftText: string; tone: RewriteTone }) {
  return apiFetch(`/tickets/${ticketId}/email-reply/rewrite`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getWhatsappStatus(): Promise<WhatsappChatsResponse & { status?: string; lastStatusAt?: string | null }> {
  return apiFetch(`/whatsapp/status`);
}

export async function getWhatsappQr(): Promise<{ qr: string | null }> {
  return apiFetch(`/whatsapp/qr`);
}

export async function restartWhatsapp(): Promise<{ restarting: boolean }> {
  return apiFetch(`/whatsapp/restart`, { method: "POST" });
}

export async function logoutWhatsapp(): Promise<{ loggedOut: boolean }> {
  return apiFetch(`/whatsapp/logout`, { method: "POST" });
}

export async function getClosureSummary(ticketId: string) {
  return apiFetch(`/tickets/${ticketId}/closure-summary`);
}

export async function regenerateClosureSummary(ticketId: string) {
  return apiFetch(`/tickets/${ticketId}/closure-summary/regenerate`, { method: "POST" });
}

// Knowledge workspace
export async function uploadKnowledgeFile(file: File): Promise<{ id: string; status: string }> {
  const token = await getAuthToken();
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/knowledge/files/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function listKnowledgeFiles(): Promise<KnowledgeBaseFile[]> {
  return apiFetch(`/knowledge/files`);
}

export async function knowledgeSearch(queryText: string, topK = 6): Promise<KnowledgeSearchResult[]> {
  return apiFetch(`/knowledge/search`, {
    method: "POST",
    body: JSON.stringify({ queryText, topK }),
  });
}

export async function knowledgeAsk(queryText: string, optionalContext = ""): Promise<KnowledgeAskResponse> {
  return apiFetch(`/knowledge/ask`, {
    method: "POST",
    body: JSON.stringify({ queryText, optionalContext }),
  });
}

export async function suggestForTicket(
  ticketId: string,
  mode: "SOLUTION" | "DRAFT_REPLY"
): Promise<TicketSuggestionResponse> {
  return apiFetch(`/tickets/${ticketId}/ai/suggest`, {
    method: "POST",
    body: JSON.stringify({ mode }),
  });
}

// Shifts
export async function listShiftSlots(): Promise<ShiftSlot[]> {
  return apiFetch(`/shifts/slots`);
}

export async function createShiftSlot(payload: {
  agentId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}): Promise<ShiftSlot> {
  return apiFetch(`/shifts/slots`, { method: "POST", body: JSON.stringify(payload) });
}

export async function updateShiftSlot(
  id: string,
  payload: Partial<{ agentId: string; dayOfWeek: number; startTime: string; endTime: string; isActive: boolean }>
): Promise<ShiftSlot> {
  return apiFetch(`/shifts/slots/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export async function deleteShiftSlot(id: string) {
  return apiFetch(`/shifts/slots/${id}`, { method: "DELETE" });
}

// Analytics
export async function fetchKpis(): Promise<AnalyticsKpis> {
  return apiFetch(`/analytics/kpis`);
}

export async function fetchAgentAnalytics(): Promise<AgentAnalytics[]> {
  return apiFetch(`/analytics/agents`);
}

export async function fetchSentimentTrends(range: "7d" | "30d" = "7d"): Promise<SentimentTrendPoint[]> {
  return apiFetch(`/analytics/sentiment-trends?range=${range}`);
}

export async function fetchTicketVolume(range: "7d" | "30d" = "7d"): Promise<TicketVolumePoint[]> {
  return apiFetch(`/analytics/ticket-volume?range=${range}`);
}

// Notifications
export async function fetchNotifications(): Promise<NotificationItem[]> {
  return apiFetch(`/notifications`);
}

export async function markNotificationRead(id: string) {
  return apiFetch(`/notifications/${id}/mark-read`, { method: "PATCH" });
}

// Admin health + jobs
export async function fetchHealth(): Promise<SystemHealth> {
  return apiFetch(`/admin/health`);
}

export async function fetchJobs(): Promise<QueueStats[]> {
  return apiFetch(`/admin/jobs`);
}

export async function downloadTicketsCsv(range: "7d" | "30d" = "7d", status: "open" | "closed" | "all" = "all") {
  const token = await getAuthToken();
  const res = await fetch(`${API_BASE}/export/tickets.csv?range=${range}&status=${status === "all" ? "" : status}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.blob();
}

export async function downloadTicketPdf(id: string) {
  const token = await getAuthToken();
  const res = await fetch(`${API_BASE}/tickets/${id}/report.pdf`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.blob();
}
