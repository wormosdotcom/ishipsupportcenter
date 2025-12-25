import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { ImapFlow } from 'imapflow';
import { PrismaService } from '../prisma/prisma.service';
import { parseEmail } from './email-parser';
import { ThreadMatcher } from './thread-matcher';
import { normalizeSubject } from './subject-normalizer';
import {
  ChannelType,
  Direction,
  MessageType,
  TicketStatus,
} from '@prisma/client';
import { RealtimeGateway } from '../realtime.gateway';
import { AiService } from '../ai/ai.service';

const QUEUE_NAME = 'email-ingestion';

@Injectable()
export class EmailIngestionWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailIngestionWorker.name);
  private worker: Worker | null = null;
  private readonly enabled =
    process.env.ENABLE_WORKERS !== 'false' &&
    process.env.WORKER_MODE !== 'api';

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly realtime: RealtimeGateway,
    private readonly ai: AiService,
  ) {}

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.log('Email ingestion worker disabled (ENABLE_WORKERS=false)');
      return;
    }
    const redis = new IORedis(
      this.config.get<string>('REDIS_URL') ?? 'redis://localhost:6379',
    );
    this.worker = new Worker(QUEUE_NAME, (job) => this.processJob(job), {
      connection: redis,
    });
    this.worker.on('failed', (job, err) => {
      this.logger.error(`Job ${job?.id} failed`, err?.stack ?? err?.message);
    });
  }

  async onModuleDestroy() {
    await this.worker?.close();
  }

  private getImapConfig() {
    const host = this.config.get<string>('IMAP_HOST');
    const user = this.config.get<string>('IMAP_USER');
    const pass =
      this.config.get<string>('IMAP_PASS') ??
      this.config.get<string>('IMAP_PASSWORD');
    const port = parseInt(this.config.get<string>('IMAP_PORT') ?? '993', 10);
    const secure = (this.config.get<string>('IMAP_TLS') ?? 'true') === 'true';
    const mailbox = this.config.get<string>('IMAP_FOLDER') ?? 'INBOX';
    const allowlist = (this.config.get<string>('MAIL_DOMAIN_ALLOWLIST') ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return { host, user, pass, port, secure, mailbox, allowlist };
  }

  private async processJob(_job: Job) {
    const config = this.getImapConfig();
    if (!config.host || !config.user || !config.pass) {
      this.logger.warn('IMAP configuration incomplete, skipping ingestion');
      return;
    }

    const orgs = await this.prisma.org.findMany();
    for (const org of orgs) {
      await this.processOrgMailbox(org.id, config);
    }
  }

  private async processOrgMailbox(
    orgId: string,
    cfg: ReturnType<typeof this.getImapConfig>,
  ) {
    const state = await this.prisma.emailIngestionState.upsert({
      where: { orgId_mailbox: { orgId, mailbox: cfg.mailbox } },
      update: {},
      create: { orgId, mailbox: cfg.mailbox },
    });

    const client = new ImapFlow({
      host: cfg.host!,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user!, pass: cfg.pass! },
      logger: false,
    });

    const lastUid = state.lastUid ?? 0;
    let maxSeenUid = lastUid;
    try {
      await client.connect();
      await client.mailboxOpen(cfg.mailbox);
      const lock = await client.getMailboxLock(cfg.mailbox);
      try {
        for await (const message of client.fetch(
          { uid: `${lastUid + 1}:*` },
          { source: true, envelope: true, uid: true },
        )) {
          const uid = message.uid ?? 0;
          maxSeenUid = Math.max(maxSeenUid, uid);
          const parsed = await parseEmail(message.source as Buffer);
          if (!parsed.messageId) continue;

          const senderEmail = parsed.fromEmail?.toLowerCase();
          if (cfg.allowlist.length && senderEmail) {
            const domain = senderEmail.split('@')[1]?.toLowerCase();
            if (domain && !cfg.allowlist.includes(domain)) {
              this.logger.warn(
                `Skipping email from disallowed domain ${domain}`,
              );
              continue;
            }
          }

          const existing = await this.prisma.emailMessage.findFirst({
            where: { orgId, messageId: parsed.messageId },
          });
          if (existing) continue;

          await this.handleParsedEmail(orgId, parsed, uid);
        }
      } finally {
        lock.release();
      }
    } catch (err) {
      this.logger.error(
        `IMAP ingestion error for org ${orgId}`,
        (err as Error).stack ?? String(err),
      );
      await this.prisma.emailIngestionState.update({
        where: { orgId_mailbox: { orgId, mailbox: cfg.mailbox } },
        data: {
          lastError: (err as Error).message,
          lastRunAt: new Date(),
          lastUid: maxSeenUid,
        },
      });
      await client.logout().catch(() => {});
      return;
    }

    await client.logout().catch(() => {});
    await this.prisma.emailIngestionState.update({
      where: { orgId_mailbox: { orgId, mailbox: cfg.mailbox } },
      data: { lastUid: maxSeenUid, lastRunAt: new Date(), lastError: null },
    });
  }

  private async handleParsedEmail(
    orgId: string,
    parsed: Awaited<ReturnType<typeof parseEmail>>,
    uid: number,
  ) {
    const matcher = new ThreadMatcher(this.prisma);
    const target = await matcher.findTarget(orgId, parsed);

    if (target?.ticketId && target.threadId) {
      await matcher.reopenIfClosed(target.ticketId);
      await this.appendToTicket(
        orgId,
        target.ticketId,
        target.threadId,
        parsed,
      );
    } else {
      await this.createTicketFromEmail(orgId, parsed);
    }
  }

  private async ensureCustomer(
    orgId: string,
    parsed: Awaited<ReturnType<typeof parseEmail>>,
  ) {
    if (!parsed.fromEmail) return null;
    const existingContact = await this.prisma.customerContact.findFirst({
      where: { orgId, email: parsed.fromEmail.toLowerCase() },
      include: { customer: true },
    });
    if (existingContact) return existingContact.customer;

    const customer = await this.prisma.customer.create({
      data: {
        orgId,
        name: parsed.fromName || parsed.fromEmail,
        contacts: {
          create: [
            {
              orgId,
              contactType: ChannelType.EMAIL,
              email: parsed.fromEmail.toLowerCase(),
              isPrimary: true,
            },
          ],
        },
      },
    });
    return customer;
  }

  private async createTicketFromEmail(
    orgId: string,
    parsed: Awaited<ReturnType<typeof parseEmail>>,
  ) {
    const customer = await this.ensureCustomer(orgId, parsed);
    const subject = parsed.subject || 'No subject';
    const subjectNormalized = normalizeSubject(subject);

    const ticket = await this.prisma.ticket.create({
      data: {
        orgId,
        customerId: customer?.id,
        channelType: ChannelType.EMAIL,
        subject,
        subjectNormalized,
        status: TicketStatus.NEW,
        priority: 'MEDIUM',
        severity: 'MEDIUM',
        lastActivityAt: parsed.date ?? new Date(),
      },
    });

    const thread = await this.prisma.ticketThread.create({
      data: {
        orgId,
        ticketId: ticket.id,
        channelType: ChannelType.EMAIL,
        title: 'Email thread',
      },
    });

    await this.createEmailMessage(orgId, ticket.id, thread.id, parsed);
    await this.prisma.ticketStatusHistory.create({
      data: {
        orgId,
        ticketId: ticket.id,
        status: TicketStatus.NEW,
        note: 'Email created ticket',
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
  }

  private async appendToTicket(
    orgId: string,
    ticketId: string,
    threadId: string,
    parsed: Awaited<ReturnType<typeof parseEmail>>,
  ) {
    await this.createEmailMessage(orgId, ticketId, threadId, parsed);
    await this.prisma.ticket.update({
      where: { id: ticketId },
      data: {
        lastActivityAt: parsed.date ?? new Date(),
        status: TicketStatus.IN_PROGRESS,
      },
    });
    const full = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        customer: true,
        assignee: true,
        threads: { include: { messages: true } },
      },
    });
    this.realtime.emitTicketUpdated(full);
  }

  private async createEmailMessage(
    orgId: string,
    ticketId: string,
    threadId: string,
    parsed: Awaited<ReturnType<typeof parseEmail>>,
  ) {
    const email = await this.prisma.emailMessage.create({
      data: {
        orgId,
        ticketId,
        threadId,
        direction: Direction.INBOUND,
        messageId: parsed.messageId ?? `uid-${Date.now()}`,
        inReplyTo: parsed.inReplyTo ?? undefined,
        references: parsed.references?.join(', '),
        from: parsed.fromEmail ?? 'unknown',
        to: parsed.to ?? '',
        cc: parsed.cc ?? '',
        subject: parsed.subject ?? 'No subject',
        subjectNormalized: parsed.subjectNormalized,
        bodyText: parsed.bodyText,
        bodyHtml: parsed.bodyHtml,
        rawHeaders: parsed.rawHeaders ?? {},
        attachments: parsed.attachments ?? [],
        receivedAt: parsed.date ?? new Date(),
      },
    });

    await this.prisma.ticketMessage.create({
      data: {
        orgId,
        ticketId,
        threadId,
        type: MessageType.EMAIL,
        direction: Direction.INBOUND,
        bodyText: parsed.bodyText,
        bodyHtml: parsed.bodyHtml,
        emailMessageId: email.id,
      },
    });

    await this.prisma.ticket.update({
      where: { id: ticketId },
      data: {
        subjectNormalized: normalizeSubject(parsed.subject ?? undefined),
        lastActivityAt: parsed.date ?? new Date(),
      },
    });

    if (parsed.bodyText) {
      try {
        const sentiment = await this.ai.detectCustomerSentiment({
          orgId,
          ticketId,
          emailBodyText: parsed.bodyText,
          subject: parsed.subject ?? '',
        });
        await this.prisma.ticket.update({
          where: { id: ticketId },
          data: { sentiment: sentiment.sentiment },
        });
      } catch (err) {
        this.logger.warn(`Sentiment detection failed: ${(err as Error).message}`);
      }
    }

    this.realtime.emitTicketMessageCreated({ id: ticketId }, email);
  }
}
