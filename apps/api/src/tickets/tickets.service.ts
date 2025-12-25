import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { CreateMessageDto } from './dto/create-message.dto';
import {
  ChannelType,
  Direction,
  MessageType,
  Priority,
  Severity,
  TicketStatus,
} from '@prisma/client';
import { RealtimeGateway } from '../realtime.gateway';
import { normalizeSubject } from '../email-ingestion/subject-normalizer';
import { AiService } from '../ai/ai.service';
import { ShiftsService } from '../shifts/shifts.service';
import { AuditService } from '../common/audit.service';

interface CurrentUserPayload {
  sub: string;
  orgId: string;
  email: string;
  name?: string;
}

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly ai: AiService,
    private readonly shiftsService: ShiftsService,
    private readonly audit: AuditService,
  ) {}

  async createTicket(user: CurrentUserPayload, dto: CreateTicketDto) {
    const channelType = dto.channelType ?? ChannelType.MANUAL;
    const priority = dto.priority ?? Priority.MEDIUM;
    const severity = dto.severity ?? Severity.MEDIUM;

    const ticket = await this.prisma.ticket.create({
      data: {
        orgId: user.orgId,
        subject: dto.subject,
        subjectNormalized: normalizeSubject(dto.subject),
        channelType,
        priority,
        severity,
        customerId: dto.customerId,
        createdById: user.sub,
      },
    });

    const thread = await this.prisma.ticketThread.create({
      data: {
        orgId: user.orgId,
        ticketId: ticket.id,
        channelType,
        title: `${channelType.toLowerCase()} thread`,
      },
    });

    if (dto.description) {
      await this.prisma.ticketMessage.create({
        data: {
          orgId: user.orgId,
          ticketId: ticket.id,
          threadId: thread.id,
          type: MessageType.NOTE,
          direction: Direction.INTERNAL,
          bodyText: dto.description,
          createdById: user.sub,
        },
      });
    }

    await this.prisma.ticketStatusHistory.create({
      data: {
        orgId: user.orgId,
        ticketId: ticket.id,
        status: TicketStatus.NEW,
        note: 'Ticket created',
        changedById: user.sub,
      },
    });

    await this.prisma.ticket.update({
      where: { id: ticket.id },
      data: { lastActivityAt: new Date() },
    });

    await this.autoAssign(ticket.id, user.orgId);
    await this.audit.log({
      orgId: user.orgId,
      actorId: user.sub,
      entityType: 'TICKET',
      entityId: ticket.id,
      action: 'TICKET_CREATED',
      summary: `Ticket created with subject "${dto.subject}"`,
    });

    const full = await this.getTicket(user, ticket.id);
    this.realtime.emitTicketCreated(full);
    return full;
  }

  async listTickets(user: CurrentUserPayload, query: any) {
    const { page = 1, pageSize = 20, search, ...filters } = query;
    const where: any = { orgId: user.orgId };

    if (filters.status) where.status = filters.status;
    if (filters.priority) where.priority = filters.priority;
    if (filters.severity) where.severity = filters.severity;
    if (filters.channelType) where.channelType = filters.channelType;
    if (filters.assignedToId) where.assignedToId = filters.assignedToId;

    if (search) {
      where.OR = [
        { subject: { contains: search, mode: 'insensitive' } },
        { customer: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const tickets = await this.prisma.ticket.findMany({
      where,
      include: {
        customer: true,
        assignee: { select: { id: true, name: true, email: true } },
      },
      orderBy: { lastActivityAt: 'desc' },
      skip: (Number(page) - 1) * Number(pageSize),
      take: Number(pageSize),
    });

    const total = await this.prisma.ticket.count({ where });

    const enriched = await Promise.all(
      tickets.map(async (t) => {
        const lastMessage = await this.prisma.ticketMessage.findFirst({
          where: { ticketId: t.id },
          orderBy: { createdAt: 'desc' },
        });
        return {
          ...t,
          lastMessageSnippet: lastMessage?.bodyText?.slice(0, 120) ?? null,
        };
      }),
    );

    return {
      tickets: enriched,
      total,
      page: Number(page),
      pageSize: Number(pageSize),
    };
  }

  async getTicket(user: CurrentUserPayload, id: string) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id, orgId: user.orgId },
      include: {
        customer: { include: { contacts: true } },
        assignee: { select: { id: true, name: true, email: true } },
        creator: { select: { id: true, name: true, email: true } },
        threads: {
          orderBy: { createdAt: 'asc' },
          include: {
            messages: {
              orderBy: { createdAt: 'asc' },
              include: {
                createdBy: { select: { id: true, name: true, email: true } },
                email: true,
                whatsapp: true,
              },
            },
          },
        },
        statuses: {
          orderBy: { createdAt: 'desc' },
          include: { changedBy: true },
        },
        assignments: {
          orderBy: { assignedAt: 'desc' },
          include: { user: true },
        },
      },
    });

    if (!ticket) throw new NotFoundException('Ticket not found');
    const auditLog = await this.prisma.auditLog.findMany({
      where: { orgId: user.orgId, entityId: id },
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { id: true, name: true, email: true } } },
      take: 200,
    });
    return { ...ticket, auditLog };
  }

  private async autoAssign(ticketId: string, orgId: string) {
    const now = new Date();
    const slots = await this.shiftsService.listSlots(orgId);
    const tzNow = new Date(
      now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }),
    );
    const day = tzNow.getDay();
    const time = tzNow.toTimeString().slice(0, 5);
    const active = slots.filter(
      (s) =>
        s.isActive &&
        s.dayOfWeek === day &&
        ((s.startTime <= s.endTime && time >= s.startTime && time <= s.endTime) ||
          (s.startTime > s.endTime && (time >= s.startTime || time <= s.endTime))),
    );
    let targetAgent: string | null = null;
    if (active.length) {
      const counts = await Promise.all(
        active.map(async (slot) => {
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
      targetAgent = counts[0]?.agentId ?? null;
    }
    if (!targetAgent) {
      const admin = await this.prisma.user.findFirst({
        where: { orgId },
        orderBy: { createdAt: 'asc' },
      });
      targetAgent = admin?.id ?? null;
    }
    if (targetAgent) {
      await this.prisma.ticket.update({
        where: { id: ticketId },
        data: {
          assignedToId: targetAgent,
          firstAssignedAt: now,
          dueAt: new Date(now.getTime() + 8 * 60 * 60 * 1000),
        },
      });
      await this.prisma.assignment.create({
        data: {
          orgId,
          ticketId,
          userId: targetAgent,
          reason: 'AUTO_SHIFT',
          assignedAt: now,
        },
      });
      await this.audit.log({
        orgId,
        entityType: 'TICKET',
        entityId: ticketId,
        action: 'AUTO_ASSIGNED',
        summary: `Auto-assigned to ${targetAgent}`,
      });
    }
  }

  async updateTicket(
    user: CurrentUserPayload,
    id: string,
    dto: UpdateTicketDto,
  ) {
    const existing = await this.prisma.ticket.findFirst({
      where: { id, orgId: user.orgId },
    });
    if (!existing) throw new NotFoundException('Ticket not found');

    const now = new Date();
    const ticket = await this.prisma.ticket.update({
      where: { id },
      data: {
        priority: dto.priority ?? existing.priority,
        severity: dto.severity ?? existing.severity,
        status: dto.status ?? existing.status,
        lastActivityAt: now,
        resolvedAt:
          dto.status && dto.status === TicketStatus.RESOLVED
            ? now
            : existing.resolvedAt,
        closedAt:
          dto.status && dto.status === TicketStatus.CLOSED
            ? now
            : existing.closedAt,
      },
    });

    if (dto.status) {
      await this.prisma.ticketStatusHistory.create({
        data: {
          orgId: user.orgId,
          ticketId: id,
          status: dto.status,
          changedById: user.sub,
          note: 'Status update',
        },
      });

      if (dto.status === TicketStatus.RESOLVED || dto.status === TicketStatus.CLOSED) {
        await this.generateClosureSummary(user, id);
      }
      await this.audit.log({
        orgId: user.orgId,
        actorId: user.sub,
        entityType: 'TICKET',
        entityId: id,
        action: 'STATUS_CHANGED',
        summary: `Status -> ${dto.status}`,
      });
    }

    const full = await this.getTicket(user, id);
    this.realtime.emitTicketUpdated(full);
    return ticket;
  }

  async assignTicket(
    user: CurrentUserPayload,
    id: string,
    dto: AssignTicketDto,
  ) {
    const existing = await this.prisma.ticket.findFirst({
      where: { id, orgId: user.orgId },
    });
    if (!existing) throw new NotFoundException('Ticket not found');

    const ticket = await this.prisma.ticket.update({
      where: { id },
      data: {
        assignedToId: dto.userId ?? null,
        lastActivityAt: new Date(),
        firstAssignedAt: existing.firstAssignedAt ?? (dto.userId ? new Date() : existing.firstAssignedAt),
        dueAt: dto.userId ? new Date(Date.now() + 8 * 60 * 60 * 1000) : existing.dueAt,
      },
    });

    if (dto.userId) {
      await this.prisma.assignment.create({
        data: {
          orgId: user.orgId,
          ticketId: id,
          userId: dto.userId,
          reason: 'Assigned via API',
        },
      });
    }
    await this.audit.log({
      orgId: user.orgId,
      actorId: user.sub,
      entityType: 'TICKET',
      entityId: id,
      action: dto.userId ? 'ASSIGNED' : 'UNASSIGNED',
      summary: dto.userId
        ? `Assigned to ${dto.userId}`
        : 'Ticket unassigned',
    });

    const full = await this.getTicket(user, id);
    this.realtime.emitTicketAssigned(full);
    return ticket;
  }

  async addMessage(
    user: CurrentUserPayload,
    id: string,
    dto: CreateMessageDto,
  ) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id, orgId: user.orgId },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');

    const thread = await this.prisma.ticketThread.findFirst({
      where: { id: dto.threadId, ticketId: id, orgId: user.orgId },
    });
    if (!thread) throw new NotFoundException('Thread not found');

    const direction =
      dto.type === MessageType.NOTE ? Direction.INTERNAL : Direction.OUTBOUND;

    const message = await this.prisma.ticketMessage.create({
      data: {
        orgId: user.orgId,
        ticketId: id,
        threadId: thread.id,
        type: dto.type,
        direction,
        bodyText: dto.bodyText,
        bodyHtml: dto.bodyHtml,
        createdById: user.sub,
      },
    });

    await this.prisma.ticket.update({
      where: { id },
      data: { lastActivityAt: new Date() },
    });
    await this.audit.log({
      orgId: user.orgId,
      actorId: user.sub,
      entityType: 'TICKET',
      entityId: id,
      action: 'MESSAGE_ADDED',
      summary: `${dto.type} ${direction} message added`,
    });

    const full = await this.getTicket(user, id);
    this.realtime.emitTicketMessageCreated(full, message);
    return message;
  }

  async generateClosureSummary(user: CurrentUserPayload, ticketId: string) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId, orgId: user.orgId },
      include: {
        threads: { include: { messages: true } },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');

    const summary = await this.ai.generateClosureSummary({
      orgId: user.orgId,
      ticket,
      timelineMessages: ticket.threads.flatMap((t) => t.messages),
    });

    await this.prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        closureSummaryInternal: summary.internalSummary,
        closureSummaryCustomer: summary.customerSummary,
        closureSummaryGeneratedAt: new Date(),
      },
    });
    return summary;
  }
}
