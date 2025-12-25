import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { Direction, MessageType, TicketStatus, ChannelType } from '@prisma/client';
import nodemailer from 'nodemailer';
import { normalizeSubject } from '../email-ingestion/subject-normalizer';
import { RealtimeGateway } from '../realtime.gateway';
import { AiService, RewriteTone } from '../ai/ai.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { WhatsappUpdateProcessor } from '../whatsapp/whatsapp-update.processor';

interface CurrentUserPayload {
  sub: string;
  orgId: string;
  email: string;
  name?: string;
}

interface EmailReplyPayload {
  bodyText?: string;
  bodyHtml?: string;
  sendWhatsappUpdate?: boolean;
}

@Injectable()
export class EmailReplyService {
  private readonly logger = new Logger(EmailReplyService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly realtime: RealtimeGateway,
    private readonly ai: AiService,
    private readonly whatsapp: WhatsappService,
    private readonly whatsappQueue: WhatsappUpdateProcessor,
  ) {}

  private createTransport() {
    const host = this.config.get<string>('SMTP_HOST');
    const port = Number(this.config.get<string>('SMTP_PORT') ?? '587');
    const secure = (this.config.get<string>('SMTP_SECURE') ?? 'false') === 'true';
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD') ?? this.config.get<string>('SMTP_PASS');

    if (!host || !user || !pass) {
      throw new BadRequestException('SMTP configuration missing');
    }

    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
  }

  async rewriteDraft(user: CurrentUserPayload, ticketId: string, draftText: string, tone: RewriteTone) {
    const ticket = await this.prisma.ticket.findFirst({ where: { id: ticketId, orgId: user.orgId } });
    if (!ticket) throw new NotFoundException('Ticket not found');
    return this.ai.rewriteEmailReply({
      orgId: user.orgId,
      ticketId,
      ticketContext: ticket.subject,
      customerContext: ticket.customerId ?? '',
      draftText,
      tone,
    });
  }

  async sendReply(user: CurrentUserPayload, ticketId: string, payload: EmailReplyPayload) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId, orgId: user.orgId },
      include: {
        threads: true,
        customer: { include: { contacts: true } },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    if (ticket.channelType !== ChannelType.EMAIL) {
      throw new BadRequestException('Ticket is not email channel');
    }

    const lastInbound = await this.prisma.emailMessage.findFirst({
      where: { ticketId, orgId: user.orgId, direction: Direction.INBOUND },
      orderBy: { receivedAt: 'desc' },
    });
    if (!lastInbound) throw new BadRequestException('No inbound email found to reply to');

    const subjectBase = lastInbound.subject?.startsWith('Re:') ? lastInbound.subject : `Re: ${lastInbound.subject}`;
    const subjectNormalized = normalizeSubject(subjectBase);
    const references = [lastInbound.references, lastInbound.messageId].filter(Boolean).join(' ').trim();
    const inReplyTo = lastInbound.messageId;

    const fromEmail = this.config.get<string>('SMTP_FROM_EMAIL') ?? this.config.get<string>('SMTP_USER')!;
    const fromName = this.config.get<string>('SMTP_FROM_NAME') ?? 'iShip Support Center';
    const to = lastInbound.from;

    const transporter = this.createTransport();
    try {
      await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to,
        subject: subjectBase,
        inReplyTo,
        references,
        html: payload.bodyHtml ?? undefined,
        text: payload.bodyText ?? undefined,
      });
    } catch (err) {
      throw new InternalServerErrorException(`SMTP send failed: ${(err as Error).message}`);
    }

    const thread =
      ticket.threads.find((t) => t.channelType === ChannelType.EMAIL) ??
      (await this.prisma.ticketThread.create({
        data: { orgId: user.orgId, ticketId: ticket.id, channelType: ChannelType.EMAIL, title: 'Email thread' },
      }));

    const messageId = `iship-${ticket.id}-${Date.now()}@${fromEmail.split('@')[1] ?? 'iship.local'}`;

    const emailRecord = await this.prisma.emailMessage.create({
      data: {
        orgId: user.orgId,
        ticketId: ticket.id,
        threadId: thread.id,
        direction: Direction.OUTBOUND,
        messageId,
        inReplyTo,
        references,
        from: fromEmail,
        to,
        cc: lastInbound.cc ?? undefined,
        subject: subjectBase,
        subjectNormalized,
        bodyText: payload.bodyText,
        bodyHtml: payload.bodyHtml,
        rawHeaders: {},
        receivedAt: new Date(),
      },
    });

    const ticketMessage = await this.prisma.ticketMessage.create({
      data: {
        orgId: user.orgId,
        ticketId: ticket.id,
        threadId: thread.id,
        type: MessageType.EMAIL,
        direction: Direction.OUTBOUND,
        bodyText: payload.bodyText ?? payload.bodyHtml ?? '',
        bodyHtml: payload.bodyHtml,
        emailMessageId: emailRecord.id,
        createdById: user.sub,
      },
    });

    const nextStatus =
      ticket.status === TicketStatus.NEW || ticket.status === TicketStatus.WAITING_ON_CUSTOMER
        ? TicketStatus.IN_PROGRESS
        : ticket.status;

    await this.prisma.ticket.update({
      where: { id: ticket.id },
      data: { lastActivityAt: new Date(), status: nextStatus },
    });

    if (nextStatus !== ticket.status) {
      await this.prisma.ticketStatusHistory.create({
        data: {
          orgId: user.orgId,
          ticketId: ticket.id,
          status: nextStatus,
          changedById: user.sub,
          note: 'Email reply sent',
        },
      });
    }

    const full = await this.prisma.ticket.findUnique({
      where: { id: ticket.id },
      include: {
        customer: { include: { contacts: true } },
        assignee: true,
        threads: { include: { messages: true } },
        statuses: true,
        assignments: true,
      },
    });

    this.realtime.emitTicketMessageCreated(full, ticketMessage);
    this.realtime.emitTicketUpdated(full);

    // WhatsApp short update (best-effort)
    if (payload.sendWhatsappUpdate !== false) {
      const number = ticket.customer?.contacts?.find((c) => c.whatsappNumber || c.contactType === 'WHATSAPP');
      if (number) {
        try {
          const update = await this.ai.generateWhatsappUpdate({
            orgId: user.orgId,
            ticketId,
            subject: ticket.subject,
            lastReplySummary: payload.bodyText ?? '',
          });
          if (this.whatsapp.isReady()) {
            await this.whatsapp.sendSystemUpdate(user.orgId, ticketId, update.text);
          } else {
            await this.whatsappQueue.enqueue({
              orgId: user.orgId,
              ticketId,
              bodyText: update.text,
            });
          }
        } catch (err) {
          this.logger.warn(`WhatsApp update failed: ${(err as Error).message}`);
        }
      }
    }

    return { email: emailRecord, ticketMessage };
  }
}
