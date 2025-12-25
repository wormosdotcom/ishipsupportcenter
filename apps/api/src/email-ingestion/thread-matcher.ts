import { PrismaService } from '../prisma/prisma.service';
import { ParsedEmail } from './email-parser';
import { normalizeSubject } from './subject-normalizer';
import { TicketStatus } from '@prisma/client';

export class ThreadMatcher {
  constructor(private readonly prisma: PrismaService) {}

  async findTarget(orgId: string, parsed: ParsedEmail) {
    if (parsed.messageId) {
      const existing = await this.prisma.emailMessage.findFirst({
        where: { orgId, messageId: parsed.messageId },
      });
      if (existing?.ticketId && existing.threadId) {
        return { ticketId: existing.ticketId, threadId: existing.threadId };
      }
    }

    if (parsed.inReplyTo) {
      const match = await this.prisma.emailMessage.findFirst({
        where: { orgId, messageId: parsed.inReplyTo },
      });
      if (match?.ticketId && match.threadId)
        return { ticketId: match.ticketId, threadId: match.threadId };
    }

    if (parsed.references?.length) {
      const match = await this.prisma.emailMessage.findFirst({
        where: { orgId, messageId: { in: parsed.references } },
        orderBy: { createdAt: 'desc' },
      });
      if (match?.ticketId && match.threadId)
        return { ticketId: match.ticketId, threadId: match.threadId };
    }

    const sender = parsed.fromEmail;
    const subjectNorm = normalizeSubject(parsed.subject);
    if (sender && subjectNorm) {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const candidates = await this.prisma.ticket.findMany({
        where: {
          orgId,
          subjectNormalized: subjectNorm,
          lastActivityAt: { gte: sevenDaysAgo },
          customer: { contacts: { some: { email: sender } } },
        },
        orderBy: { lastActivityAt: 'desc' },
        include: { threads: true },
      });
      if (candidates.length > 0) {
        const ticket = candidates[0];
        return { ticketId: ticket.id, threadId: ticket.threads[0]?.id };
      }
    }

    return null;
  }

  async reopenIfClosed(ticketId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) return;
    if (
      ticket.status === TicketStatus.RESOLVED ||
      ticket.status === TicketStatus.CLOSED
    ) {
      await this.prisma.ticket.update({
        where: { id: ticketId },
        data: { status: TicketStatus.IN_PROGRESS },
      });
      await this.prisma.ticketStatusHistory.create({
        data: {
          orgId: ticket.orgId,
          ticketId,
          status: TicketStatus.IN_PROGRESS,
          note: 'Reopened by inbound email',
        },
      });
    }
  }
}
