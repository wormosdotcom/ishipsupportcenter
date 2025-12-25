import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import PDFDocument from 'pdfkit';
import { Response } from 'express';

@Controller()
@UseGuards(JwtAuthGuard)
export class ExportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('export/tickets.csv')
  async exportCsv(
    @CurrentUser() user: RequestWithUser['user'],
    @Query('range') range?: string,
    @Query('status') status?: string,
    @Res() res: Response,
  ) {
    const since = this.rangeWindow(range);
    const where: any = { orgId: user.orgId };
    if (status === 'open') where.status = { notIn: ['RESOLVED', 'CLOSED'] };
    if (status === 'closed') where.status = { in: ['RESOLVED', 'CLOSED'] };
    if (since) where.createdAt = { gte: since };
    const tickets = await this.prisma.ticket.findMany({
      where,
      include: {
        customer: { include: { contacts: true } },
        assignee: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    const headers = [
      'id',
      'subject',
      'status',
      'channel',
      'priority',
      'severity',
      'assignee',
      'createdAt',
      'lastActivityAt',
      'dueAt',
      'resolvedAt',
      'sentiment',
      'forwardedCount',
      'customer',
      'customerEmail',
      'whatsapp',
    ];
    const rows = tickets.map((t) => {
      const contact = t.customer?.contacts?.[0];
      return [
        t.id,
        `"${(t.subject ?? '').replace(/"/g, '""')}"`,
        t.status,
        t.channelType,
        t.priority,
        t.severity,
        t.assignee?.name ?? '',
        t.createdAt.toISOString(),
        t.lastActivityAt.toISOString(),
        t.dueAt ? t.dueAt.toISOString() : '',
        t.resolvedAt ? t.resolvedAt.toISOString() : '',
        t.sentiment ?? '',
        t.forwardedCount ?? 0,
        t.customer?.name ?? '',
        contact?.email ?? '',
        contact?.whatsappNumber ?? '',
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    res?.setHeader('Content-Type', 'text/csv');
    res?.setHeader('Content-Disposition', 'attachment; filename="tickets.csv"');
    res?.send(csv);
  }

  @Get('tickets/:id/report.pdf')
  async ticketPdf(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id, orgId: user.orgId },
      include: {
        customer: { include: { contacts: true } },
        assignee: true,
        threads: {
          include: {
            messages: {
              orderBy: { createdAt: 'asc' },
              include: { createdBy: true, email: true, whatsapp: true },
            },
          },
        },
      },
    });
    if (!ticket) {
      res.status(404).send('Not found');
      return;
    }
    const doc = new PDFDocument({ margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (d) => chunks.push(d));
    doc.on('end', () => {
      const buffer = Buffer.concat(chunks);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="ticket-${ticket.id}.pdf"`);
      res.send(buffer);
    });

    doc.fontSize(18).text(`Ticket ${ticket.id}`, { underline: true });
    doc.moveDown();
    doc.fontSize(12).text(`Subject: ${ticket.subject}`);
    doc.text(`Channel: ${ticket.channelType}`);
    doc.text(`Status: ${ticket.status}`);
    doc.text(`Priority/Severity: ${ticket.priority} / ${ticket.severity}`);
    doc.text(`Assignee: ${ticket.assignee?.name ?? 'Unassigned'}`);
    doc.text(`Customer: ${ticket.customer?.name ?? 'Internal'}`);
    const contact = ticket.customer?.contacts?.[0];
    if (contact?.email) doc.text(`Email: ${contact.email}`);
    if (contact?.whatsappNumber) doc.text(`WhatsApp: ${contact.whatsappNumber}`);
    doc.text(`Created: ${ticket.createdAt.toISOString()}`);
    doc.text(`Last Activity: ${ticket.lastActivityAt.toISOString()}`);
    if (ticket.closureSummaryCustomer) {
      doc.moveDown();
      doc.text('Closure Summary (customer):', { continued: false, underline: true });
      doc.text(ticket.closureSummaryCustomer);
    }
    if (ticket.closureSummaryInternal) {
      doc.moveDown();
      doc.text('Closure Summary (internal):', { underline: true });
      doc.text(ticket.closureSummaryInternal);
    }

    doc.moveDown();
    doc.fontSize(14).text('Timeline');
    ticket.threads.forEach((thread) => {
      doc.moveDown();
      doc.fontSize(12).text(thread.title ?? 'Thread');
      thread.messages.forEach((m) => {
        doc.moveDown(0.2);
        doc.fontSize(10).fillColor('#111').text(`${m.createdAt.toISOString()} • ${m.type} • ${m.direction}`);
        const author = m.createdBy?.name ?? 'System';
        doc.fontSize(10).fillColor('#555').text(`By ${author}`);
        const body =
          m.email?.bodyText ??
          m.email?.bodyHtml ??
          m.whatsapp?.bodyText ??
          m.bodyText ??
          '[no body]';
        doc.fontSize(10).fillColor('#222').text(body, { width: 500 });
      });
    });

    doc.end();
  }

  private rangeWindow(range?: string) {
    const now = new Date();
    const days = range === '30d' ? 30 : 7;
    return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  }
}
