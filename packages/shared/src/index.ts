export type Channel = "EMAIL" | "WHATSAPP" | "MANUAL";
export type Sentiment = "CALM" | "NEUTRAL" | "FRUSTRATED" | "ANGRY" | "URGENT";
export type TicketStatus =
  | "NEW"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "WAITING_ON_CUSTOMER"
  | "RESOLVED"
  | "CLOSED";
export type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type Direction = "INBOUND" | "OUTBOUND" | "INTERNAL";
export type MessageType = "EMAIL" | "WHATSAPP" | "NOTE" | "SYSTEM";

export interface UserSummary {
  id: string;
  name: string;
  email: string;
}

export interface CustomerContact {
  id: string;
  contactType: Channel;
  email?: string | null;
  phone?: string | null;
  whatsappNumber?: string | null;
  label?: string | null;
  isPrimary?: boolean;
}

export interface Customer {
  id: string;
  name: string;
  notes?: string | null;
  contacts?: CustomerContact[];
}

export interface TicketMessage {
  id: string;
  type: MessageType;
  direction: Direction;
  bodyText?: string | null;
  bodyHtml?: string | null;
  createdAt: string;
  createdBy?: UserSummary | null;
  email?: EmailMessage | null;
  whatsapp?: WhatsappMessage | null;
}

export interface TicketThread {
  id: string;
  channelType: Channel;
  title?: string | null;
  messages?: TicketMessage[];
}

export interface TicketStatusHistory {
  id: string;
  status: TicketStatus;
  note?: string | null;
  createdAt: string;
  changedBy?: UserSummary | null;
}

export interface AssignmentHistory {
  id: string;
  user?: UserSummary;
  assignedAt: string;
  releasedAt?: string | null;
  reason?: string | null;
}

export interface TicketSummary {
  id: string;
  subject: string;
  subjectNormalized?: string | null;
  channelType: Channel;
  status: TicketStatus;
  priority: Priority;
  severity: Severity;
  sentiment?: Sentiment | null;
  lastActivityAt: string;
  dueAt?: string | null;
  forwardedCount?: number;
  customer?: Customer | null;
  assignee?: UserSummary | null;
  lastMessageSnippet?: string | null;
}

export interface TicketDetail extends TicketSummary {
  createdAt: string;
  dueAt?: string | null;
  closedAt?: string | null;
  resolvedAt?: string | null;
  closureSummaryInternal?: string | null;
  closureSummaryCustomer?: string | null;
  closureSummaryGeneratedAt?: string | null;
  threads: TicketThread[];
  statuses: TicketStatusHistory[];
  assignments: AssignmentHistory[];
  auditLog?: AuditLogEntry[];
  creator?: UserSummary | null;
}

export interface EmailAttachment {
  filename?: string | null;
  contentType?: string | null;
  size?: number | null;
}

export interface EmailMessage {
  id: string;
  subject: string;
  subjectNormalized?: string | null;
  from: string;
  to: string;
  cc?: string | null;
  bodyText?: string | null;
  bodyHtml?: string | null;
  receivedAt: string;
  attachments?: EmailAttachment[];
}

export interface WhatsappMessage {
  id: string;
  waMessageId: string;
  chatId: string;
  fromNumber: string;
  toNumber?: string | null;
  direction: Direction;
  bodyText?: string | null;
  mediaType?: string | null;
  mediaUrl?: string | null;
  timestamp: string;
  createdAt?: string;
}

export interface WhatsappHistory {
  ticketId: string;
  contactNumber?: string | null;
  messages: WhatsappMessage[];
}

export interface WhatsappChatPreview {
  chatId: string;
  number?: string;
  name?: string;
  lastMessage?: string | null;
  lastMessageAt?: string | null;
  unreadCount?: number;
}

export interface WhatsappChatsResponse {
  ready: boolean;
  qr: string | null;
  chats: WhatsappChatPreview[];
  status?: string;
  lastStatusAt?: string | null;
}

export interface WhatsappStatusState {
  status: string;
  lastQr?: string | null;
  statusAt?: string | null;
  connectedAt?: string | null;
  restartedAt?: string | null;
  lastError?: string | null;
}

export type RewriteTone = "SOC_PROFESSIONAL" | "FORMAL" | "FRIENDLY" | "CONCISE" | "VERY_SHORT";

export interface KpiDatum {
  label: string;
  value: string;
  delta?: string;
}

export interface KnowledgeBaseFile {
  id: string;
  fileName: string;
  originalName: string;
  mimeType?: string | null;
  fileSize?: number | null;
  status: "UPLOADED" | "PROCESSING" | "READY" | "FAILED";
  createdAt: string;
  updatedAt?: string | null;
  uploadedById?: string | null;
}

export interface KnowledgeSearchResult {
  id: string;
  fileId: string;
  fileName: string;
  chunkIndex: number;
  excerpt: string;
  similarity: number;
  sourceLabel?: string | null;
}

export interface KnowledgeAskResponse {
  answerText: string;
  citations: KnowledgeSearchResult[];
}

export interface TicketSuggestionResponse {
  suggestionText: string;
  citations: KnowledgeSearchResult[];
}

export interface ShiftSlot {
  id: string;
  orgId: string;
  agentId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  timezone: string;
  isActive: boolean;
}

export interface AuditLogEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  summary?: string | null;
  metaJson?: Record<string, any>;
  createdAt: string;
  actor?: UserSummary | null;
}

export interface AnalyticsKpis {
  totalOpenTickets: number;
  totalClosed7d: number;
  totalClosed30d: number;
  avgFirstResponseTime: number;
  avgResolutionTime: number;
  slaCompliancePercent: number;
  overdueTicketsCount: number;
  escalatedTicketsCount: number;
  ticketsCreatedByChannel: Record<string, number>;
  ticketsBySeverity: Record<string, number>;
  ticketsByPriority: Record<string, number>;
}

export interface AgentAnalytics {
  agentId: string;
  name: string;
  ticketsAssignedOpen: number;
  ticketsClosedLast7d: number;
  avgResolutionTime: number;
  avgFirstResponseTime: number;
  slaBreachesCount: number;
  forwardedCount: number;
  currentLoad: number;
}

export interface SentimentTrendPoint {
  date: string;
  CALM: number;
  NEUTRAL: number;
  FRUSTRATED: number;
  ANGRY: number;
  URGENT: number;
}

export interface TicketVolumePoint {
  date: string;
  created: number;
  closed: number;
}

export interface NotificationItem {
  id: string;
  type: "EMAIL" | "WHATSAPP" | "IN_APP";
  message: string;
  status?: string | null;
  sentAt: string;
  readAt?: string | null;
  ticketId?: string | null;
}

export interface QueueStats {
  name: string;
  waiting: number;
  active: number;
  failed: number;
  completed: number;
  delayed: number;
}

export interface SystemHealth {
  db: string;
  redis: string;
  queues: QueueStats[];
  imap?: { lastRunAt?: string | null; lastError?: string | null };
  smtp?: { lastError?: string | null };
  whatsapp?: { status?: string | null; lastStatusAt?: string | null };
}
