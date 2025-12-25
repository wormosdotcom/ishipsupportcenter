import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChannelType,
  Direction,
  MessageType,
  Priority,
  Severity,
  TicketStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime.gateway';
import { Client, LocalAuth, Message as WaMessage } from 'whatsapp-web.js';
import path from 'path';
import * as qrcode from 'qrcode-terminal';
import { normalizeSubject } from '../email-ingestion/subject-normalizer';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const STATUS = {
  DISCONNECTED: 'DISCONNECTED',
  QR_REQUIRED: 'QR_REQUIRED',
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
};
const FORCED_RESTART_MS = 6 * 60 * 60 * 1000; // 6 hours
const RESTART_PAUSE_MS = 10 * 60 * 1000; // 10 minutes

@Injectable()
export class WhatsappService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsappService.name);
  private client: Client | null = null;
  private ready = false;
  private lastQr?: string;
  private cachedOrgId: string | null | undefined;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private forcedRestartTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async onModuleInit() {
    await this.bootstrapClient();
  }

  async onModuleDestroy() {
    await this.client?.destroy().catch(() => undefined);
  }

  private async bootstrapClient() {
    const sessionDir =
      this.config.get<string>('WHATSAPP_SESSION_DIR') ?? path.join(process.cwd(), '.wwebjs_auth');
    const reconnectMs = Number(this.config.get<string>('WHATSAPP_RECONNECT_MS') ?? '5000');
    const orgId = await this.resolveOrgId();
    await this.updateStatus(orgId ?? '', STATUS.CONNECTING, { lastQr: null });

    this.ready = false;

    this.client = new Client({
      authStrategy: new LocalAuth({ dataPath: sessionDir }),
      puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      },
    });

    this.client.on('qr', (qr) => {
      this.lastQr = qr;
      this.logger.log('WhatsApp QR generated. Scan in the terminal to connect.');
      qrcode.generate(qr, { small: true });
      if (orgId) this.updateStatus(orgId, STATUS.QR_REQUIRED, { lastQr: qr }).catch(() => undefined);
    });

    this.client.on('ready', () => {
      this.ready = true;
      this.logger.log('WhatsApp client ready');
      if (this.forcedRestartTimer) clearTimeout(this.forcedRestartTimer);
      this.forcedRestartTimer = setTimeout(() => {
        this.logger.log('Forcing WhatsApp reconnect after uptime window');
        this.restartClient(orgId ?? '', 'scheduled').catch(() => undefined);
      }, FORCED_RESTART_MS);
      if (orgId)
        this.updateStatus(orgId, STATUS.CONNECTED, { lastQr: null, connectedAt: new Date() }).catch(
          () => undefined,
        );
    });

    this.client.on('authenticated', () => {
      this.logger.log('WhatsApp authenticated');
    });

    this.client.on('auth_failure', (msg) => {
      this.ready = false;
      this.logger.error(`WhatsApp auth failure: ${msg}`);
      if (orgId)
        this.updateStatus(orgId, STATUS.DISCONNECTED, { lastError: msg, lastQr: null }).catch(
          () => undefined,
        );
    });

    this.client.on('disconnected', (reason) => {
      this.ready = false;
      this.logger.warn(`WhatsApp disconnected: ${reason}. Reconnecting…`);
      if (orgId)
        this.updateStatus(orgId, STATUS.DISCONNECTED, { lastError: reason, lastQr: null }).catch(
          () => undefined,
        );
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(
        () => this.client?.initialize().catch(() => undefined),
        reconnectMs,
      );
    });

    this.client.on('message', (msg) => {
      if (msg.fromMe || msg.isStatus) return;
      this.handleInboundMessage(msg).catch((err) =>
        this.logger.error(
          'Inbound WhatsApp handling failed',
          (err as Error)?.stack ?? String(err),
        ),
      );
    });

    this.client.on('message_create', (msg) => {
      if (!msg.fromMe || msg.isStatus) return;
      this.handleOutboundFromDevice(msg).catch((err) =>
        this.logger.error(
          'Outbound WhatsApp capture failed',
          (err as Error)?.stack ?? String(err),
        ),
      );
    });

    await this.client.initialize();
  }

  private normalizeNumber(raw?: string | null) {
    if (!raw) return '';
    const digits = raw.replace(/@.*$/, '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    return digits.startsWith('+') ? digits : `+${digits}`;
  }

  isReady() {
    return this.ready;
  }

  private toChatId(number: string) {
    const digits = number.replace(/[^0-9]/g, '');
    return `${digits}@c.us`;
  }

  private async resolveOrgId() {
    if (this.cachedOrgId !== undefined) return this.cachedOrgId;
    const envOrg = this.config.get<string>('WHATSAPP_ORG_ID');
    if (envOrg) {
      this.cachedOrgId = envOrg;
      return envOrg;
    }
    const org = await this.prisma.org.findFirst();
    this.cachedOrgId = org?.id ?? null;
    return this.cachedOrgId;
  }

  private async ensureCustomerForNumber(
    orgId: string,
    number: string,
    nameHint?: string,
  ) {
    const normalized = this.normalizeNumber(number);
    if (!normalized) throw new BadRequestException('Invalid WhatsApp number');

    const existing = await this.prisma.customerContact.findFirst({
      where: { orgId, whatsappNumber: normalized },
      include: { customer: true },
    });
    if (existing?.customer) return existing.customer;

    const customer = await this.prisma.customer.create({
      data: {
        orgId,
        name: nameHint || normalized,
        contacts: {
          create: [
            {
              orgId,
              contactType: ChannelType.WHATSAPP,
              phone: normalized,
              whatsappNumber: normalized,
              isPrimary: true,
              label: 'WhatsApp',
            },
          ],
        },
      },
    });

    return customer;
  }

  private async updateStatus(
    orgId: string,
    status: string,
    extra?: Partial<{
      lastQr: string | null;
      lastError: string | null;
      connectedAt: Date | null;
      restartedAt: Date | null;
    }>,
  ) {
    if (!orgId) return;
    await this.prisma.whatsappSessionState.upsert({
      where: { orgId },
      update: {
        status,
        statusAt: new Date(),
        lastQr: extra?.lastQr ?? undefined,
        lastError: extra?.lastError ?? undefined,
        connectedAt: extra?.connectedAt ?? undefined,
        restartedAt: extra?.restartedAt ?? undefined,
      },
      create: {
        orgId,
        status,
        statusAt: new Date(),
        lastQr: extra?.lastQr ?? null,
        lastError: extra?.lastError ?? null,
        connectedAt: extra?.connectedAt ?? undefined,
        restartedAt: extra?.restartedAt ?? undefined,
      },
    });
    this.realtime.emitWhatsappStatus({ status, orgId, lastQr: extra?.lastQr ?? null });
  }

  async getStatus(orgId: string) {
    return this.prisma.whatsappSessionState.findUnique({ where: { orgId } });
  }

  private async findTicketForCustomer(
    orgId: string,
    customerId: string,
    now: Date,
  ) {
    const open = await this.prisma.ticket.findFirst({
      where: {
        orgId,
        customerId,
        channelType: ChannelType.WHATSAPP,
        status: { notIn: [TicketStatus.CLOSED, TicketStatus.RESOLVED] },
        lastActivityAt: { gte: new Date(now.getTime() - SEVEN_DAYS_MS) },
      },
      orderBy: { lastActivityAt: 'desc' },
    });
    if (open) return open;

    return this.prisma.ticket.findFirst({
      where: {
        orgId,
        customerId,
        channelType: ChannelType.WHATSAPP,
        lastActivityAt: { gte: new Date(now.getTime() - SEVEN_DAYS_MS) },
      },
      orderBy: { lastActivityAt: 'desc' },
    });
  }

  private async ensureWhatsappThread(orgId: string, ticketId: string) {
    const existing = await this.prisma.ticketThread.findFirst({
      where: { orgId, ticketId, channelType: ChannelType.WHATSAPP },
    });
    if (existing) return existing;
    return this.prisma.ticketThread.create({
      data: {
        orgId,
        ticketId,
        channelType: ChannelType.WHATSAPP,
        title: 'WhatsApp thread',
      },
    });
  }

  private async createWhatsappTicket(
    orgId: string,
    customerId: string | undefined,
    subject: string,
    lastActivityAt: Date,
  ) {
    const ticket = await this.prisma.ticket.create({
      data: {
        orgId,
        customerId,
        channelType: ChannelType.WHATSAPP,
        subject,
        subjectNormalized: normalizeSubject(subject),
        status: TicketStatus.NEW,
        priority: Priority.MEDIUM,
        severity: Severity.MEDIUM,
        lastActivityAt,
      },
    });

    const thread = await this.ensureWhatsappThread(orgId, ticket.id);
    await this.prisma.ticketStatusHistory.create({
      data: {
        orgId,
        ticketId: ticket.id,
        status: TicketStatus.NEW,
        note: 'WhatsApp conversation started',
      },
    });

    const full = await this.prisma.ticket.findUnique({
      where: { id: ticket.id },
      include: {
        customer: true,
        assignee: true,
        threads: { include: { messages: true } },
      },
    });
    this.realtime.emitTicketCreated(full);
    return { ticket, thread };
  }

  private async persistWhatsappMessage(params: {
    orgId: string;
    ticketId: string;
    threadId: string;
    direction: Direction;
    waMessageId: string;
    chatId: string;
    fromNumber: string;
    toNumber?: string | null;
    bodyText?: string | null;
    mediaType?: string | null;
    mediaUrl?: string | null;
    timestamp: Date;
    createdById?: string;
    rawJson?: Prisma.JsonValue;
  }) {
    const whatsappMsg = await this.prisma.whatsappMessage.create({
      data: {
        orgId: params.orgId,
        ticketId: params.ticketId,
        threadId: params.threadId,
        waMessageId: params.waMessageId,
        chatId: params.chatId,
        fromNumber: params.fromNumber,
        toNumber: params.toNumber ?? null,
        direction: params.direction,
        bodyText: params.bodyText ?? null,
        mediaType: params.mediaType ?? null,
        mediaUrl: params.mediaUrl ?? null,
        timestamp: params.timestamp,
        rawJson: params.rawJson ?? {},
      },
    });

    const ticketMessage = await this.prisma.ticketMessage.create({
      data: {
        orgId: params.orgId,
        ticketId: params.ticketId,
        threadId: params.threadId,
        type: MessageType.WHATSAPP,
        direction: params.direction,
        bodyText: params.bodyText ?? '',
        whatsappMessageId: whatsappMsg.id,
        createdById: params.createdById,
      },
    });

    await this.prisma.ticket.update({
      where: { id: params.ticketId },
      data: { lastActivityAt: params.timestamp },
    });

    return { whatsappMsg, ticketMessage };
  }

  private async reopenIfClosed(
    ticketId: string,
    orgId: string,
    changedById?: string,
  ) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) return;
    if (
      ticket.status === TicketStatus.CLOSED ||
      ticket.status === TicketStatus.RESOLVED
    ) {
      await this.prisma.ticket.update({
        where: { id: ticketId },
        data: { status: TicketStatus.IN_PROGRESS },
      });
      await this.prisma.ticketStatusHistory.create({
        data: {
          orgId,
          ticketId,
          status: TicketStatus.IN_PROGRESS,
          note: 'Reopened via WhatsApp',
          changedById,
        },
      });
    }
  }

  async handleInboundMessage(msg: WaMessage) {
    const orgId = await this.resolveOrgId();
    if (!orgId) {
      this.logger.warn('No org configured for WhatsApp ingestion');
      return;
    }

    const waMessageId = msg.id?.id;
    if (!waMessageId) return;
    const exists = await this.prisma.whatsappMessage.findFirst({
      where: { orgId, waMessageId },
    });
    if (exists) return;

    const timestamp = msg.timestamp
      ? new Date(msg.timestamp * 1000)
      : new Date();
    const fromNumber = this.normalizeNumber(msg.from);
    if (!fromNumber) {
      this.logger.warn('WhatsApp message missing sender number, skipping');
      return;
    }
    const toNumber = this.normalizeNumber(msg.to ?? '');
    const bodyText = msg.body ?? '';
    const chatId = msg.from ?? msg.to ?? msg.id.remote ?? 'unknown';

    const customer = await this.ensureCustomerForNumber(
      orgId,
      fromNumber,
      msg._data?.notifyName,
    );
    const existingTicket = await this.findTicketForCustomer(
      orgId,
      customer.id,
      timestamp,
    );

    const ticketInfo =
      existingTicket && existingTicket.id
        ? {
            ticket: existingTicket,
            thread: await this.ensureWhatsappThread(orgId, existingTicket.id),
          }
        : await this.createWhatsappTicket(
            orgId,
            customer.id,
            `WhatsApp: ${customer.name ?? fromNumber}`,
            timestamp,
          );

    await this.reopenIfClosed(ticketInfo.ticket.id, orgId);

    const { whatsappMsg } = await this.persistWhatsappMessage({
      orgId,
      ticketId: ticketInfo.ticket.id,
      threadId: ticketInfo.thread.id,
      direction: Direction.INBOUND,
      waMessageId,
      chatId,
      fromNumber,
      toNumber,
      bodyText,
      mediaType: msg.type !== 'chat' ? msg.type : null,
      timestamp,
      rawJson: msg.rawData ?? {
        from: msg.from,
        to: msg.to,
        type: msg.type,
        timestamp: msg.timestamp,
      },
    });

    const full = await this.prisma.ticket.findUnique({
      where: { id: ticketInfo.ticket.id },
      include: {
        customer: { include: { contacts: true } },
        assignee: true,
        threads: { include: { messages: true } },
        statuses: true,
        assignments: true,
      },
    });

    this.realtime.emitTicketMessageCreated(full, whatsappMsg);
    this.realtime.emitTicketUpdated(full);
    this.realtime.emitWhatsappMessageReceived({
      ticketId: ticketInfo.ticket.id,
      message: whatsappMsg,
    });
  }

  private async handleOutboundFromDevice(msg: WaMessage) {
    const orgId = await this.resolveOrgId();
    if (!orgId) return;

    const waMessageId = msg.id?.id;
    if (!waMessageId) return;
    const exists = await this.prisma.whatsappMessage.findFirst({
      where: { orgId, waMessageId },
    });
    if (exists) return;

    const timestamp = msg.timestamp
      ? new Date(msg.timestamp * 1000)
      : new Date();
    const toNumber = this.normalizeNumber(msg.to ?? msg.from);
    if (!toNumber) return;
    const chatId = msg.to ?? msg.id.remote ?? 'unknown';

    const customer = await this.ensureCustomerForNumber(
      orgId,
      toNumber,
      msg._data?.notifyName,
    );
    const existingTicket = await this.findTicketForCustomer(
      orgId,
      customer.id,
      timestamp,
    );
    const ticketInfo =
      existingTicket && existingTicket.id
        ? {
            ticket: existingTicket,
            thread: await this.ensureWhatsappThread(orgId, existingTicket.id),
          }
        : await this.createWhatsappTicket(
            orgId,
            customer.id,
            `WhatsApp: ${customer.name ?? toNumber}`,
            timestamp,
          );

    await this.persistWhatsappMessage({
      orgId,
      ticketId: ticketInfo.ticket.id,
      threadId: ticketInfo.thread.id,
      direction: Direction.OUTBOUND,
      waMessageId,
      chatId,
      fromNumber: this.normalizeNumber(msg.from ?? ''),
      toNumber,
      bodyText: msg.body ?? '',
      mediaType: msg.type !== 'chat' ? msg.type : null,
      timestamp,
      rawJson: msg.rawData ?? {
        from: msg.from,
        to: msg.to,
        type: msg.type,
        timestamp: msg.timestamp,
      },
    });

    const full = await this.prisma.ticket.findUnique({
      where: { id: ticketInfo.ticket.id },
      include: {
        customer: { include: { contacts: true } },
        assignee: true,
        threads: { include: { messages: true } },
      },
    });
    this.realtime.emitTicketMessageCreated(full, { id: waMessageId });
    this.realtime.emitTicketUpdated(full);
    this.realtime.emitWhatsappMessageReceived({
      ticketId: ticketInfo.ticket.id,
      messageId: waMessageId,
    });
  }

  private ensureClientReady() {
    if (!this.client || !this.ready) {
      throw new ServiceUnavailableException(
        'WhatsApp client not connected. Scan QR to connect.',
      );
    }
  }

  private extractWhatsappNumber(
    contacts?: {
      whatsappNumber?: string | null;
      phone?: string | null;
      contactType?: string | null;
    }[],
  ) {
    const contactWithWa = contacts?.find((c) => c.whatsappNumber);
    if (contactWithWa?.whatsappNumber) return contactWithWa.whatsappNumber;
    const waContactType = contacts?.find(
      (c) =>
        c.contactType === ChannelType.WHATSAPP && (c.phone || c.whatsappNumber),
    );
    if (waContactType?.whatsappNumber) return waContactType.whatsappNumber;
    if (waContactType?.phone) return waContactType.phone;
    const fallback = contacts?.find((c) => c.phone);
    if (fallback?.phone) return fallback.phone;
    return '';
  }

  async sendFromPortal(
    user: { sub?: string; orgId: string },
    ticketId: string,
    bodyText: string,
  ) {
    this.ensureClientReady();
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId, orgId: user.orgId },
      include: { customer: { include: { contacts: true } } },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    if (!ticket.customer)
      throw new BadRequestException(
        'Ticket has no customer linked for WhatsApp',
      );

    const number = this.extractWhatsappNumber(ticket.customer.contacts);
    if (!number)
      throw new BadRequestException('No WhatsApp number linked to customer');

    const chatId = this.toChatId(number);
    const thread = await this.ensureWhatsappThread(ticket.orgId, ticket.id);
    const sent = await this.client!.sendMessage(chatId, bodyText);
    const waMessageId = sent.id?.id ?? `wa-${Date.now()}`;
    const timestamp = sent.timestamp
      ? new Date(sent.timestamp * 1000)
      : new Date();

    const { whatsappMsg } = await this.persistWhatsappMessage({
      orgId: ticket.orgId,
      ticketId,
      threadId: thread.id,
      direction: Direction.OUTBOUND,
      waMessageId,
      chatId,
      fromNumber: this.normalizeNumber(sent.from ?? ''),
      toNumber: number,
      bodyText,
      mediaType: sent.type !== 'chat' ? sent.type : null,
      timestamp,
      createdById: user.sub,
      rawJson: sent.rawData ?? {
        to: sent.to,
        from: sent.from,
        id: sent.id?._serialized,
        timestamp: sent.timestamp,
      },
    });

    await this.prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        lastActivityAt: timestamp,
        status:
          ticket.status === TicketStatus.NEW
            ? TicketStatus.IN_PROGRESS
            : ticket.status,
      },
    });

    const full = await this.prisma.ticket.findUnique({
      where: { id: ticket.id },
      include: {
        customer: { include: { contacts: true } },
        assignee: true,
        threads: { include: { messages: true } },
      },
    });
    this.realtime.emitTicketMessageCreated(full, whatsappMsg);
    this.realtime.emitTicketUpdated(full);
    this.realtime.emitWhatsappMessageReceived({
      ticketId,
      message: whatsappMsg,
    });
    return whatsappMsg;
  }

  async getTicketHistory(orgId: string, ticketId: string) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId, orgId },
      include: { customer: { include: { contacts: true } } },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');

    const number = this.extractWhatsappNumber(ticket.customer?.contacts);
    const messages = await this.prisma.whatsappMessage.findMany({
      where: number
        ? {
            orgId,
            OR: [{ ticketId }, { fromNumber: number }, { toNumber: number }],
          }
        : { orgId, ticketId },
      orderBy: { timestamp: 'asc' },
      take: 200,
    });

    return { ticketId, contactNumber: number || null, messages };
  }

  async listChats() {
    if (!this.client || !this.ready) {
      return { ready: false, qr: this.lastQr ?? null, chats: [] as any[] };
    }
    const chats = await this.client.getChats();
    return {
      ready: true,
      qr: null,
      chats: chats.map((chat) => {
        const lastTs =
          (chat as any).lastMessage?.timestamp ??
          (chat as any).timestamp ??
          null;
        return {
          chatId: chat.id._serialized,
          number: this.normalizeNumber(
            (chat as any).id?.user ?? chat.id._serialized,
          ),
          name: (chat as any).name ?? (chat as any).formattedTitle ?? 'Chat',
          lastMessage:
            (chat as any).lastMessage?.body ??
            (chat as any).lastMessage?.caption ??
            (chat as any).lastMessage?._data?.body ??
            '',
          lastMessageAt: lastTs
            ? new Date((Number(lastTs) || 0) * 1000).toISOString()
            : null,
          unreadCount: (chat as any).unreadCount ?? 0,
        };
      }),
    };
  }

  async createTicketFromChat(orgId: string, chatId: string) {
    this.ensureClientReady();
    const chat = await this.client!.getChatById(chatId);
    if (!chat) throw new NotFoundException('Chat not found');

    const number = this.normalizeNumber((chat as any).id?.user ?? chatId);
    if (!number) throw new BadRequestException('Chat has no WhatsApp number');
    const customer = await this.ensureCustomerForNumber(
      orgId,
      number,
      (chat as any).name ?? number,
    );

    const openTicket = await this.prisma.ticket.findFirst({
      where: {
        orgId,
        customerId: customer.id,
        channelType: ChannelType.WHATSAPP,
        status: { notIn: [TicketStatus.CLOSED, TicketStatus.RESOLVED] },
      },
      orderBy: { lastActivityAt: 'desc' },
    });
    if (openTicket) {
      const detailed = await this.prisma.ticket.findUnique({
        where: { id: openTicket.id },
        include: {
          customer: { include: { contacts: true } },
          assignee: true,
          threads: { include: { messages: true } },
          statuses: true,
          assignments: true,
        },
      });
      return { ticket: detailed, imported: false };
    }

    const timestamp = new Date();
    const { ticket, thread } = await this.createWhatsappTicket(
      orgId,
      customer.id,
      `WhatsApp: ${(chat as any).name ?? number}`,
      timestamp,
    );

    const history = await chat.fetchMessages({ limit: 20 });
    for (const message of history.reverse()) {
      const waMessageId =
        message.id?.id ?? `wa-${message.timestamp ?? Date.now()}`;
      const exists = await this.prisma.whatsappMessage.findFirst({
        where: { orgId, waMessageId },
      });
      if (exists) continue;

      const direction = message.fromMe ? Direction.OUTBOUND : Direction.INBOUND;
      const bodyText = message.body ?? '';
      const msgTimestamp = message.timestamp
        ? new Date(message.timestamp * 1000)
        : timestamp;
      const normalizedFrom = this.normalizeNumber(
        message.fromMe ? number : message.from,
      );
      if (!normalizedFrom) continue;
      await this.persistWhatsappMessage({
        orgId,
        ticketId: ticket.id,
        threadId: thread.id,
        direction,
        waMessageId,
        chatId: message.from ?? message.to ?? chatId,
        fromNumber: normalizedFrom,
        toNumber: this.normalizeNumber(message.to ?? number),
        bodyText,
        mediaType: message.type !== 'chat' ? message.type : null,
        timestamp: msgTimestamp,
        rawJson: message.rawData ?? {
          id: message.id?._serialized,
          type: message.type,
        },
      });
    }

    const detailed = await this.prisma.ticket.findUnique({
      where: { id: ticket.id },
      include: {
        customer: { include: { contacts: true } },
        assignee: true,
        threads: { include: { messages: true } },
        statuses: true,
        assignments: true,
      },
    });

    return { ticket: detailed, imported: true };
  }

  async restartClient(orgId: string, reason: string) {
    this.logger.warn(`Restarting WhatsApp client: ${reason}`);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.forcedRestartTimer) clearTimeout(this.forcedRestartTimer);
    await this.client?.destroy().catch(() => undefined);
    this.ready = false;
    await this.updateStatus(orgId, STATUS.DISCONNECTED, { restartedAt: new Date(), lastError: reason });
    setTimeout(() => {
      this.bootstrapClient().catch((err) =>
        this.logger.error('Failed to restart WhatsApp client', (err as Error)?.message),
      );
    }, RESTART_PAUSE_MS);
    return { restarting: true };
  }

  async logout(orgId: string) {
    try {
      await this.client?.logout();
    } catch (err) {
      this.logger.warn('Logout encountered an issue', err as Error);
    }
    await this.client?.destroy().catch(() => undefined);
    this.ready = false;
    await this.updateStatus(orgId, STATUS.DISCONNECTED, { lastError: 'Manual logout', lastQr: null });
    return { loggedOut: true };
  }

  async sendSystemUpdate(orgId: string, ticketId: string, bodyText: string) {
    if (this.ready) {
      return this.sendFromPortal({ orgId }, ticketId, bodyText);
    }
    throw new ServiceUnavailableException('WhatsApp client not connected');
  }
}
