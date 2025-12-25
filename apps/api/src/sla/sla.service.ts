import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { ShiftsService } from '../shifts/shifts.service';
import { TicketStatus } from '@prisma/client';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import nodemailer from 'nodemailer';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../common/audit.service';

const QUEUE_NAME = 'sla.checkTickets';

@Injectable()
export class SlaService {
  private readonly logger = new Logger(SlaService.name);
  private queue: Queue;
  private worker: Worker;
  private readonly enabled =
    process.env.ENABLE_WORKERS !== 'false' &&
    process.env.WORKER_MODE !== 'api';

  constructor(
    private readonly prisma: PrismaService,
    private readonly shifts: ShiftsService,
    private readonly whatsapp: WhatsappService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {
    const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379');
    this.queue = new Queue(QUEUE_NAME, { connection });
    this.worker = new Worker(
      QUEUE_NAME,
      async () => {
        if (!this.enabled) return;
        await this.process();
      },
      { connection },
    );
  }

  async schedule() {
    if (!this.enabled) {
      this.logger.log('SLA scheduler disabled (ENABLE_WORKERS=false)');
      return;
    }
    await this.queue.add(
      'tick',
      {},
      { repeat: { every: 5 * 60 * 1000 }, removeOnComplete: true, removeOnFail: true },
    );
  }

  private async process() {
    const now = new Date();
    // Forward overdue
    const overdue = await this.prisma.ticket.findMany({
      where: {
        status: { notIn: [TicketStatus.RESOLVED, TicketStatus.CLOSED] },
        assignedToId: { not: null },
        dueAt: { lt: now },
      },
    });
    for (const ticket of overdue) {
      await this.forwardTicket(ticket.id, ticket.orgId);
    }

    // 24h escalation
    const esc = await this.prisma.ticket.findMany({
      where: {
        status: { notIn: [TicketStatus.RESOLVED, TicketStatus.CLOSED] },
        createdAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
        OR: [{ lastEscalatedAt: null }, { lastEscalatedAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } }],
      },
      include: { customer: { include: { contacts: true } }, assignee: true },
    });
    for (const ticket of esc) {
      await this.notifyAdmin(ticket);
      await this.prisma.ticket.update({
        where: { id: ticket.id },
        data: { lastEscalatedAt: now },
      });
    }
  }

  private async forwardTicket(ticketId: string, orgId: string) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) return;
    const slots = await this.shifts.listSlots(orgId);
    const now = new Date();
    const tzNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const day = tzNow.getDay();
    const time = tzNow.toTimeString().slice(0, 5);
    const candidates = slots.filter(
      (s) =>
        s.isActive &&
        s.dayOfWeek === day &&
        ((s.startTime <= s.endTime && time >= s.startTime && time <= s.endTime) ||
          (s.startTime > s.endTime && (time >= s.startTime || time <= s.endTime))),
    );
    if (!candidates.length) return;
    const counts = await Promise.all(
      candidates.map(async (slot) => {
        const count = await this.prisma.ticket.count({
          where: {
            orgId,
            assignedToId: slot.agentId,
            status: { notIn: [TicketStatus.RESOLVED, TicketStatus.CLOSED] },
          },
        });
        return { agentId: slot.agentId, count };
      }),
    );
    counts.sort((a, b) => a.count - b.count);
    const agentId = counts[0]?.agentId;
    if (!agentId || agentId === ticket.assignedToId) return;
    await this.prisma.ticket.update({
      where: { id: ticketId },
      data: {
        assignedToId: agentId,
        forwardedCount: (ticket.forwardedCount ?? 0) + 1,
        dueAt: new Date(now.getTime() + 8 * 60 * 60 * 1000),
      },
    });
    await this.prisma.assignment.create({
      data: {
        orgId,
        ticketId,
        userId: agentId,
        reason: 'FORWARDED',
        assignedAt: now,
      },
    });
    await this.audit.log({
      orgId,
      entityType: 'TICKET',
      entityId: ticketId,
      action: 'FORWARDED',
      summary: `Forwarded to agent ${agentId}`,
    });
  }

  private createTransport() {
    const host = this.config.get<string>('SMTP_HOST');
    const port = Number(this.config.get<string>('SMTP_PORT') ?? '587');
    const secure = (this.config.get<string>('SMTP_SECURE') ?? 'false') === 'true';
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD') ?? this.config.get<string>('SMTP_PASS');
    if (!host || !user || !pass) return null;
    return nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
  }

  private async notifyAdmin(ticket: any) {
    const adminEmail = this.config.get<string>('ADMIN_ALERT_EMAIL') ?? 'admin@iship.com';
    const adminWa = this.config.get<string>('ADMIN_ALERT_WHATSAPP');
    const subject = `⚠️ Ticket ${ticket.id} overdue 24h`;
    const body = `Ticket: ${ticket.subject}\nChannel: ${ticket.channelType}\nCustomer: ${ticket.customer?.name ?? 'Internal'}\nAssigned: ${ticket.assignee?.name ?? 'Unassigned'}\nCreated: ${ticket.createdAt}\nStatus: ${ticket.status}`;
    const transport = this.createTransport();
    if (transport) {
      try {
        await transport.sendMail({
          to: adminEmail,
          subject,
          text: body,
        });
        await this.prisma.notification.create({
          data: {
            orgId: ticket.orgId,
            ticketId: ticket.id,
            userId: ticket.assignedToId ?? null,
            type: 'EMAIL',
            message: subject,
            payloadJson: { body },
          },
        });
      } catch (err) {
        this.logger.warn(`Admin email failed: ${(err as Error).message}`);
      }
    }
    if (adminWa) {
      try {
        if (this.whatsapp.isReady()) {
          await this.whatsapp.sendSystemUpdate(ticket.orgId, ticket.id, body);
        }
      } catch (err) {
        this.logger.warn(`Admin WA failed: ${(err as Error).message}`);
      }
    }
    await this.prisma.escalationRecord.create({
      data: {
        orgId: ticket.orgId,
        ticketId: ticket.id,
        reason: '24h escalation',
        escalatedToId: ticket.assignedToId ?? null,
      },
    });
    await this.audit.log({
      orgId: ticket.orgId,
      entityType: 'TICKET',
      entityId: ticket.id,
      action: 'ESCALATED',
      summary: '24h escalation triggered',
    });
  }
}
