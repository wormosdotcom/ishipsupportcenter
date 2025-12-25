import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface CurrentUser {
  sub: string;
  orgId: string;
  email: string;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  private rangeWindow(range?: string) {
    const now = new Date();
    const days = range === '30d' ? 30 : 7;
    return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  }

  async getKpis(user: CurrentUser) {
    const orgId = user.orgId;
    const now = new Date();
    const sevenAgo = this.rangeWindow('7d');
    const thirtyAgo = this.rangeWindow('30d');

    const [open, closed7, closed30, overdue, escalated, channelAgg, severityAgg, priorityAgg] =
      await Promise.all([
        this.prisma.ticket.count({
          where: { orgId, status: { notIn: ['RESOLVED', 'CLOSED'] } },
        }),
        this.prisma.ticket.count({
          where: { orgId, status: { in: ['RESOLVED', 'CLOSED'] }, createdAt: { gte: sevenAgo } },
        }),
        this.prisma.ticket.count({
          where: { orgId, status: { in: ['RESOLVED', 'CLOSED'] }, createdAt: { gte: thirtyAgo } },
        }),
        this.prisma.ticket.count({
          where: { orgId, status: { notIn: ['RESOLVED', 'CLOSED'] }, dueAt: { lt: now } },
        }),
        this.prisma.ticket.count({
          where: { orgId, lastEscalatedAt: { gte: sevenAgo } },
        }),
        this.prisma.ticket.groupBy({
          by: ['channelType'],
          _count: { _all: true },
          where: { orgId },
        }),
        this.prisma.ticket.groupBy({
          by: ['severity'],
          _count: { _all: true },
          where: { orgId },
        }),
        this.prisma.ticket.groupBy({
          by: ['priority'],
          _count: { _all: true },
          where: { orgId },
        }),
      ]);

    const firstResponse = await this.prisma.$queryRaw<Array<{ avg: number | null }>>`
      SELECT AVG(EXTRACT(EPOCH FROM (m."createdAt" - t."createdAt"))) as avg
      FROM "Ticket" t
      JOIN LATERAL (
        SELECT "createdAt" FROM "TicketMessage" m
        WHERE m."ticketId" = t."id" AND m."direction" = 'OUTBOUND'
        ORDER BY m."createdAt" ASC LIMIT 1
      ) m ON TRUE
      WHERE t."orgId" = ${orgId} AND t."createdAt" >= ${sevenAgo}
    `;

    const resolution = await this.prisma.$queryRaw<Array<{ avg: number | null }>>`
      SELECT AVG(EXTRACT(EPOCH FROM (COALESCE(t."resolvedAt", t."closedAt") - t."createdAt"))) as avg
      FROM "Ticket" t
      WHERE t."orgId" = ${orgId} AND COALESCE(t."resolvedAt", t."closedAt") IS NOT NULL AND t."createdAt" >= ${sevenAgo}
    `;

    const sla = await this.prisma.$queryRaw<Array<{ compliant: bigint; total: bigint }>>`
      SELECT
        COUNT(*) FILTER (WHERE COALESCE(t."resolvedAt", t."closedAt") <= t."dueAt") AS compliant,
        COUNT(*) AS total
      FROM "Ticket" t
      WHERE t."orgId" = ${orgId} AND t."dueAt" IS NOT NULL AND t."createdAt" >= ${sevenAgo}
    `;

    const slaTotal = Number(sla[0]?.total ?? 0);
    const slaCompliancePercent =
      slaTotal > 0 ? Math.round((Number(sla[0]?.compliant ?? 0) / slaTotal) * 100) : 100;

    return {
      totalOpenTickets: open,
      totalClosed7d: closed7,
      totalClosed30d: closed30,
      avgFirstResponseTime: Math.round((firstResponse[0]?.avg ?? 0) * 1000),
      avgResolutionTime: Math.round((resolution[0]?.avg ?? 0) * 1000),
      slaCompliancePercent,
      overdueTicketsCount: overdue,
      escalatedTicketsCount: escalated,
      ticketsCreatedByChannel: channelAgg.reduce<Record<string, number>>((acc, cur) => {
        acc[cur.channelType] = cur._count._all;
        return acc;
      }, {}),
      ticketsBySeverity: severityAgg.reduce<Record<string, number>>((acc, cur) => {
        acc[cur.severity] = cur._count._all;
        return acc;
      }, {}),
      ticketsByPriority: priorityAgg.reduce<Record<string, number>>((acc, cur) => {
        acc[cur.priority] = cur._count._all;
        return acc;
      }, {}),
    };
  }

  async getAgentMetrics(user: CurrentUser) {
    const orgId = user.orgId;
    const sevenAgo = this.rangeWindow('7d');
    const agents = await this.prisma.user.findMany({
      where: { orgId },
      select: { id: true, name: true },
    });
    const results = [];
    for (const agent of agents) {
      const [open, closed7, forwarded] = await Promise.all([
        this.prisma.ticket.count({
          where: { orgId, assignedToId: agent.id, status: { notIn: ['RESOLVED', 'CLOSED'] } },
        }),
        this.prisma.ticket.count({
          where: {
            orgId,
            assignedToId: agent.id,
            status: { in: ['RESOLVED', 'CLOSED'] },
            updatedAt: { gte: sevenAgo },
          },
        }),
        this.prisma.assignment.count({
          where: { orgId, userId: agent.id, reason: 'FORWARDED', assignedAt: { gte: sevenAgo } },
        }),
      ]);

      const resolution = await this.prisma.$queryRaw<Array<{ avg: number | null }>>`
        SELECT AVG(EXTRACT(EPOCH FROM (COALESCE(t."resolvedAt", t."closedAt") - t."createdAt"))) as avg
        FROM "Ticket" t
        WHERE t."orgId" = ${orgId} AND t."assignedToId" = ${agent.id} AND COALESCE(t."resolvedAt", t."closedAt") IS NOT NULL
          AND t."createdAt" >= ${sevenAgo}
      `;

      const firstResponse = await this.prisma.$queryRaw<Array<{ avg: number | null }>>`
        SELECT AVG(EXTRACT(EPOCH FROM (m."createdAt" - t."createdAt"))) as avg
        FROM "Ticket" t
        JOIN LATERAL (
          SELECT "createdAt" FROM "TicketMessage" m
          WHERE m."ticketId" = t."id" AND m."direction" = 'OUTBOUND'
          ORDER BY m."createdAt" ASC LIMIT 1
        ) m ON TRUE
        WHERE t."orgId" = ${orgId} AND t."assignedToId" = ${agent.id} AND t."createdAt" >= ${sevenAgo}
      `;

      const slaBreaches = await this.prisma.ticket.count({
        where: {
          orgId,
          assignedToId: agent.id,
          dueAt: { not: null },
          status: { notIn: ['RESOLVED', 'CLOSED'] },
          dueAt: { lt: new Date() },
        },
      });

      results.push({
        agentId: agent.id,
        name: agent.name,
        ticketsAssignedOpen: open,
        ticketsClosedLast7d: closed7,
        avgResolutionTime: Math.round((resolution[0]?.avg ?? 0) * 1000),
        avgFirstResponseTime: Math.round((firstResponse[0]?.avg ?? 0) * 1000),
        slaBreachesCount: slaBreaches,
        forwardedCount: forwarded,
        currentLoad: open,
      });
    }
    return results;
  }

  async sentimentTrends(user: CurrentUser, range?: string) {
    const since = this.rangeWindow(range);
    const orgId = user.orgId;
    const rows = await this.prisma.$queryRaw<Array<{ date: string; sentiment: string; count: number }>>`
      SELECT DATE("createdAt") as date, "sentiment" as sentiment, COUNT(*)::int as count
      FROM "Ticket"
      WHERE "orgId" = ${orgId} AND "createdAt" >= ${since} AND "sentiment" IS NOT NULL
      GROUP BY DATE("createdAt"), "sentiment"
      ORDER BY DATE("createdAt") ASC
    `;
    const grouped: Record<string, Record<string, number>> = {};
    for (const row of rows) {
      grouped[row.date] = grouped[row.date] ?? {
        CALM: 0,
        NEUTRAL: 0,
        FRUSTRATED: 0,
        ANGRY: 0,
        URGENT: 0,
      };
      grouped[row.date][row.sentiment] = row.count;
    }
    return Object.entries(grouped).map(([date, sentiments]) => ({
      date,
      ...sentiments,
    }));
  }

  async ticketVolume(user: CurrentUser, range?: string) {
    const since = this.rangeWindow(range);
    const orgId = user.orgId;
    const created = await this.prisma.$queryRaw<Array<{ date: string; count: number }>>`
      SELECT DATE("createdAt") as date, COUNT(*)::int as count
      FROM "Ticket"
      WHERE "orgId" = ${orgId} AND "createdAt" >= ${since}
      GROUP BY DATE("createdAt")
      ORDER BY DATE("createdAt") ASC
    `;
    const closed = await this.prisma.$queryRaw<Array<{ date: string; count: number }>>`
      SELECT DATE(COALESCE("resolvedAt","closedAt")) as date, COUNT(*)::int as count
      FROM "Ticket"
      WHERE "orgId" = ${orgId} AND COALESCE("resolvedAt","closedAt") IS NOT NULL AND COALESCE("resolvedAt","closedAt") >= ${since}
      GROUP BY DATE(COALESCE("resolvedAt","closedAt"))
      ORDER BY DATE(COALESCE("resolvedAt","closedAt")) ASC
    `;
    const map: Record<string, { created: number; closed: number }> = {};
    created.forEach((row) => {
      map[row.date] = map[row.date] ?? { created: 0, closed: 0 };
      map[row.date].created = row.count;
    });
    closed.forEach((row) => {
      map[row.date] = map[row.date] ?? { created: 0, closed: 0 };
      map[row.date].closed = row.count;
    });
    return Object.entries(map).map(([date, data]) => ({ date, ...data }));
  }
}
