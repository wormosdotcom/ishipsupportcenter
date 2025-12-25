import {
  PrismaClient,
  ChannelType,
  Direction,
  MessageType,
  NotificationType,
  Priority,
  Sentiment,
  Severity,
  TicketStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { normalizeSubject } from '../src/email-ingestion/subject-normalizer';
import crypto from 'crypto';

const prisma = new PrismaClient();

async function resetOrgData(orgId: string) {
  await prisma.notification.deleteMany({ where: { orgId } });
  await prisma.kBChunk.deleteMany({ where: { orgId } });
  await prisma.knowledgeBaseFile.deleteMany({ where: { orgId } });
  await prisma.aILog.deleteMany({ where: { orgId } });
  await prisma.escalationRecord.deleteMany({ where: { orgId } });
  await prisma.sLARecord.deleteMany({ where: { orgId } });
  await prisma.assignment.deleteMany({ where: { orgId } });
  await prisma.ticketStatusHistory.deleteMany({ where: { orgId } });
  await prisma.ticketMessage.deleteMany({ where: { orgId } });
  await prisma.emailMessage.deleteMany({ where: { orgId } });
  await prisma.whatsappMessage.deleteMany({ where: { orgId } });
  await prisma.ticketThread.deleteMany({ where: { orgId } });
  await prisma.ticket.deleteMany({ where: { orgId } });
  await prisma.agentAvailability.deleteMany({ where: { orgId } });
  await prisma.shiftSlot.deleteMany({ where: { orgId } });
  await prisma.shift.deleteMany({ where: { orgId } });
  await prisma.customerContact.deleteMany({ where: { orgId } });
  await prisma.customerOrgMap.deleteMany({ where: { orgId } });
  await prisma.customer.deleteMany({ where: { orgId } });
  await prisma.teamMember.deleteMany({ where: { orgId } });
  await prisma.team.deleteMany({ where: { orgId } });
  await prisma.userRole.deleteMany({ where: { orgId } });
  await prisma.rolePermission.deleteMany({ where: { orgId } });
  await prisma.permission.deleteMany({ where: { orgId } });
  await prisma.role.deleteMany({ where: { orgId } });
  await prisma.channel.deleteMany({ where: { orgId } });
  await prisma.user.deleteMany({ where: { orgId } });
}

async function main() {
  const existingOrg = await prisma.org.findUnique({ where: { slug: 'iship-support' } });
  if (existingOrg) {
    await resetOrgData(existingOrg.id);
  }

  const org = await prisma.org.upsert({
    where: { slug: 'iship-support' },
    update: { name: 'iShip Support Center' },
    create: { name: 'iShip Support Center', slug: 'iship-support' },
  });

  const [adminHash, agentHash] = await Promise.all([
    bcrypt.hash('Admin123!', 10),
    bcrypt.hash('Agent123!', 10),
  ]);

  const adminRole = await prisma.role.upsert({
    where: { orgId_name: { orgId: org.id, name: 'Admin' } },
    update: {},
    create: { orgId: org.id, name: 'Admin', description: 'Full access' },
  });

  const agentRole = await prisma.role.upsert({
    where: { orgId_name: { orgId: org.id, name: 'Agent' } },
    update: {},
    create: { orgId: org.id, name: 'Agent', description: 'Tier 1 agent' },
  });

  const viewPermission = await prisma.permission.upsert({
    where: { orgId_key: { orgId: org.id, key: 'ticket.view' } },
    update: {},
    create: { orgId: org.id, key: 'ticket.view', description: 'View tickets' },
  });

  const managePermission = await prisma.permission.upsert({
    where: { orgId_key: { orgId: org.id, key: 'ticket.manage' } },
    update: {},
    create: { orgId: org.id, key: 'ticket.manage', description: 'Manage tickets' },
  });

  await prisma.rolePermission.createMany({
    data: [
      { orgId: org.id, roleId: adminRole.id, permissionId: viewPermission.id },
      { orgId: org.id, roleId: adminRole.id, permissionId: managePermission.id },
      { orgId: org.id, roleId: agentRole.id, permissionId: viewPermission.id },
    ],
    skipDuplicates: true,
  });

  const admin = await prisma.user.upsert({
    where: { orgId_email: { orgId: org.id, email: 'admin@iship.com' } },
    update: { passwordHash: adminHash },
    create: {
      orgId: org.id,
      email: 'admin@iship.com',
      name: 'Support Admin',
      passwordHash: adminHash,
      title: 'Administrator',
    },
  });

  const agentOne = await prisma.user.upsert({
    where: { orgId_email: { orgId: org.id, email: 'nora@iship.com' } },
    update: { passwordHash: agentHash },
    create: {
      orgId: org.id,
      email: 'nora@iship.com',
      name: 'Nora Agent',
      passwordHash: agentHash,
      title: 'Support Analyst',
    },
  });

  const agentTwo = await prisma.user.upsert({
    where: { orgId_email: { orgId: org.id, email: 'ken@iship.com' } },
    update: { passwordHash: agentHash },
    create: {
      orgId: org.id,
      email: 'ken@iship.com',
      name: 'Ken Agent',
      passwordHash: agentHash,
      title: 'Support Analyst',
    },
  });

  await prisma.userRole.createMany({
    data: [
      { orgId: org.id, userId: admin.id, roleId: adminRole.id },
      { orgId: org.id, userId: agentOne.id, roleId: agentRole.id },
      { orgId: org.id, userId: agentTwo.id, roleId: agentRole.id },
    ],
    skipDuplicates: true,
  });

  const customer = await prisma.customer.create({
    data: {
      orgId: org.id,
      name: 'Acme Corp',
      notes: 'Demo support customer',
    },
  });

  await prisma.customerContact.createMany({
    data: [
      {
        orgId: org.id,
        customerId: customer.id,
        contactType: ChannelType.EMAIL,
        email: 'security@acme.test',
        isPrimary: true,
      },
      {
        orgId: org.id,
        customerId: customer.id,
        contactType: ChannelType.WHATSAPP,
        phone: '+12025550143',
        whatsappNumber: '+12025550143',
        label: 'Security lead',
      },
    ],
    skipDuplicates: true,
  });

  await prisma.customerOrgMap.create({
    data: {
      orgId: org.id,
      customerId: customer.id,
      externalOrg: 'Acme-Parent',
      label: 'Linked enterprise account',
    },
  });

  const emailChannel = await prisma.channel.create({
    data: {
      orgId: org.id,
      type: ChannelType.EMAIL,
      name: 'Primary IMAP inbox',
      config: { host: 'imap.example.com' },
    },
  });

  const whatsappChannel = await prisma.channel.create({
    data: {
      orgId: org.id,
      type: ChannelType.WHATSAPP,
      name: 'WhatsApp connector',
      config: { provider: 'twilio' },
    },
  });

  await prisma.channel.create({
    data: {
      orgId: org.id,
      type: ChannelType.MANUAL,
      name: 'Internal tasks',
      config: {},
    },
  });

  const emailTicket = await prisma.ticket.create({
    data: {
      orgId: org.id,
      customerId: customer.id,
      channelType: ChannelType.EMAIL,
      subject: 'Phishing email reported',
      subjectNormalized: normalizeSubject('Phishing email reported'),
      status: TicketStatus.IN_PROGRESS,
      priority: Priority.HIGH,
      severity: Severity.HIGH,
      sentiment: Sentiment.URGENT,
      assignedToId: agentOne.id,
      createdById: admin.id,
      dueAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
      lastActivityAt: new Date(),
    },
  });

  const emailThread = await prisma.ticketThread.create({
    data: {
      orgId: org.id,
      ticketId: emailTicket.id,
      channelType: ChannelType.EMAIL,
      title: 'Email thread',
    },
  });

  const inboundEmail = await prisma.emailMessage.create({
    data: {
      orgId: org.id,
      ticketId: emailTicket.id,
      threadId: emailThread.id,
      direction: Direction.INBOUND,
      messageId: 'acme-msg-1',
      from: 'security@acme.test',
      to: 'support@iship.com',
      subject: 'Potential phishing attachment',
      subjectNormalized: normalizeSubject('Potential phishing attachment'),
      bodyText: 'User forwarded a suspicious attachment for review.',
      rawHeaders: { 'x-demo': 'header' },
      receivedAt: new Date(),
    },
  });

  const inboundMessage = await prisma.ticketMessage.create({
    data: {
      orgId: org.id,
      ticketId: emailTicket.id,
      threadId: emailThread.id,
      type: MessageType.EMAIL,
      direction: Direction.INBOUND,
      bodyText: inboundEmail.bodyText,
      emailMessageId: inboundEmail.id,
    },
  });

  const outboundEmail = await prisma.emailMessage.create({
    data: {
      orgId: org.id,
      ticketId: emailTicket.id,
      threadId: emailThread.id,
      direction: Direction.OUTBOUND,
      messageId: 'iship-reply-1',
      inReplyTo: inboundEmail.messageId,
      references: inboundEmail.messageId,
      from: 'nora@iship.com',
      to: inboundEmail.from,
      cc: 'admin@iship.com',
      subject: 'Re: Potential phishing attachment',
      subjectNormalized: normalizeSubject('Re: Potential phishing attachment'),
      bodyText: 'We are analyzing the attachment and will revert shortly.',
      bodyHtml: '<p>We are analyzing the attachment and will revert shortly.</p>',
      rawHeaders: { 'x-demo': 'reply' },
      receivedAt: new Date(),
    },
  });

  await prisma.ticketMessage.create({
    data: {
      orgId: org.id,
      ticketId: emailTicket.id,
      threadId: emailThread.id,
      type: MessageType.EMAIL,
      direction: Direction.OUTBOUND,
      bodyText: outboundEmail.bodyText,
      bodyHtml: outboundEmail.bodyHtml,
      emailMessageId: outboundEmail.id,
      createdById: agentOne.id,
    },
  });

  await prisma.ticketStatusHistory.createMany({
    data: [
      { orgId: org.id, ticketId: emailTicket.id, status: TicketStatus.NEW, note: 'Ticket created', createdAt: new Date(Date.now() - 30 * 60 * 1000) },
      { orgId: org.id, ticketId: emailTicket.id, status: TicketStatus.IN_PROGRESS, note: 'Assigned to Nora', createdAt: new Date(Date.now() - 15 * 60 * 1000), changedById: admin.id },
    ],
  });

  await prisma.assignment.create({
    data: {
      orgId: org.id,
      ticketId: emailTicket.id,
      userId: agentOne.id,
      assignedAt: new Date(Date.now() - 15 * 60 * 1000),
      reason: 'Auto-assign shift',
    },
  });

  await prisma.sLARecord.create({
    data: {
      orgId: org.id,
      ticketId: emailTicket.id,
      dueAt: emailTicket.dueAt!,
      statusAt: new Date(),
      breached: false,
      notes: '8h response window',
    },
  });

  const whatsappTicket = await prisma.ticket.create({
    data: {
      orgId: org.id,
      customerId: customer.id,
      channelType: ChannelType.WHATSAPP,
      subject: 'WhatsApp: Suspicious login alert',
      subjectNormalized: normalizeSubject('WhatsApp: Suspicious login alert'),
      status: TicketStatus.IN_PROGRESS,
      priority: Priority.MEDIUM,
      severity: Severity.MEDIUM,
      assignedToId: agentOne.id,
      createdById: admin.id,
      lastActivityAt: new Date(Date.now() - 5 * 60 * 1000),
    },
  });

  const whatsappThread = await prisma.ticketThread.create({
    data: {
      orgId: org.id,
      ticketId: whatsappTicket.id,
      channelType: ChannelType.WHATSAPP,
      title: 'WhatsApp chat',
    },
  });

  const waInbound = await prisma.whatsappMessage.create({
    data: {
      orgId: org.id,
      ticketId: whatsappTicket.id,
      threadId: whatsappThread.id,
      waMessageId: 'wa-demo-in-1',
      chatId: '12025550143@c.us',
      fromNumber: '+12025550143',
      toNumber: '+19995550100',
      direction: Direction.INBOUND,
      bodyText: 'We saw a suspicious login to VPN. Can you check?',
      timestamp: new Date(Date.now() - 10 * 60 * 1000),
      rawJson: { demo: true },
    },
  });

  await prisma.ticketMessage.create({
    data: {
      orgId: org.id,
      ticketId: whatsappTicket.id,
      threadId: whatsappThread.id,
      type: MessageType.WHATSAPP,
      direction: Direction.INBOUND,
      bodyText: waInbound.bodyText,
      whatsappMessageId: waInbound.id,
    },
  });

  const waOutbound = await prisma.whatsappMessage.create({
    data: {
      orgId: org.id,
      ticketId: whatsappTicket.id,
      threadId: whatsappThread.id,
      waMessageId: 'wa-demo-out-1',
      chatId: '12025550143@c.us',
      fromNumber: '+19995550100',
      toNumber: '+12025550143',
      direction: Direction.OUTBOUND,
      bodyText: 'Acknowledged, investigating the login now.',
      timestamp: new Date(Date.now() - 5 * 60 * 1000),
      rawJson: { demo: true },
    },
  });

  await prisma.ticketMessage.create({
    data: {
      orgId: org.id,
      ticketId: whatsappTicket.id,
      threadId: whatsappThread.id,
      type: MessageType.WHATSAPP,
      direction: Direction.OUTBOUND,
      bodyText: waOutbound.bodyText,
      whatsappMessageId: waOutbound.id,
      createdById: agentOne.id,
    },
  });

  await prisma.ticketStatusHistory.create({
    data: {
      orgId: org.id,
      ticketId: whatsappTicket.id,
      status: TicketStatus.IN_PROGRESS,
      changedById: agentOne.id,
      note: 'Handling WhatsApp alert',
    },
  });

  const manualTicket = await prisma.ticket.create({
    data: {
      orgId: org.id,
      channelType: ChannelType.MANUAL,
      subject: 'Rotate VPN keys',
      subjectNormalized: normalizeSubject('Rotate VPN keys'),
      status: TicketStatus.ASSIGNED,
      priority: Priority.MEDIUM,
      severity: Severity.MEDIUM,
      assignedToId: agentTwo.id,
      createdById: admin.id,
      dueAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
      lastActivityAt: new Date(),
    },
  });

  const manualThread = await prisma.ticketThread.create({
    data: {
      orgId: org.id,
      ticketId: manualTicket.id,
      channelType: ChannelType.MANUAL,
      title: 'Internal task',
    },
  });

  await prisma.ticketMessage.create({
    data: {
      orgId: org.id,
      ticketId: manualTicket.id,
      threadId: manualThread.id,
      type: MessageType.NOTE,
      direction: Direction.INTERNAL,
      bodyText: 'Rotate VPN keys and confirm with infra.',
      createdById: admin.id,
    },
  });

  await prisma.ticketStatusHistory.create({
    data: {
      orgId: org.id,
      ticketId: manualTicket.id,
      status: TicketStatus.ASSIGNED,
      changedById: admin.id,
      note: 'Assigned to Ken',
    },
  });

  await prisma.assignment.create({
    data: {
      orgId: org.id,
      ticketId: manualTicket.id,
      userId: agentTwo.id,
      reason: 'Manual assignment',
    },
  });

  await prisma.escalationRecord.create({
    data: {
      orgId: org.id,
      ticketId: manualTicket.id,
      escalatedToId: admin.id,
      reason: 'Follow-up required if not closed by end of shift',
    },
  });

  const shift = await prisma.shift.create({
    data: {
      orgId: org.id,
      name: 'Support Rotation',
    },
  });

  const weekdays = [1, 2, 3, 4, 5]; // Monday-Friday
  for (const day of weekdays) {
    await prisma.shiftSlot.createMany({
      data: [
        {
          orgId: org.id,
          shiftId: shift.id,
          agentId: agentOne.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '17:00',
          timezone: 'Asia/Kolkata',
        },
        {
          orgId: org.id,
          shiftId: shift.id,
          agentId: agentTwo.id,
          dayOfWeek: day,
          startTime: '17:00',
          endTime: '01:00',
          timezone: 'Asia/Kolkata',
        },
      ],
    });
  }

  await prisma.agentAvailability.createMany({
    data: [
      {
        orgId: org.id,
        userId: agentOne.id,
        status: 'AVAILABLE',
        startAt: new Date(),
        endAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
      },
      {
        orgId: org.id,
        userId: agentTwo.id,
        status: 'ON_CALL',
        startAt: new Date(),
        endAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
      },
    ],
  });

  const kbFile = await prisma.knowledgeBaseFile.create({
    data: {
      orgId: org.id,
      fileName: 'Phishing-playbook.md',
      originalName: 'Phishing-playbook.md',
      storagePath: '/kb/phishing-playbook.md',
      mimeType: 'text/markdown',
      fileSize: 2048,
      uploadedById: admin.id,
      status: 'READY',
    },
  });

  const kbChunkId = crypto.randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "KBChunk" ("id","orgId","fileId","chunkIndex","contentText","tokenCount","sourceLabel","embedding") VALUES ($1,$2,$3,$4,$5,$6,$7,$8::vector)`,
    kbChunkId,
    org.id,
    kbFile.id,
    0,
    'Verify sender domain, inspect headers, and isolate attachment.',
    10,
    `${kbFile.fileName}#0`,
    '[0]',
  );

  await prisma.aILog.create({
    data: {
      orgId: org.id,
      ticketId: emailTicket.id,
      action: 'rewrite_email',
      sentiment: Sentiment.CALM,
      inputJson: { text: 'We replied to your email regarding Ticket #123…' },
      outputJson: {
        text: 'We have received your report and are analyzing the attachment. We will update you shortly.',
      },
    },
  });

  await prisma.notification.createMany({
    data: [
      {
        orgId: org.id,
        userId: agentOne.id,
        ticketId: emailTicket.id,
        type: NotificationType.EMAIL,
        message: 'Email received: Potential phishing attachment',
      },
      {
        orgId: org.id,
        userId: agentTwo.id,
        ticketId: manualTicket.id,
        type: NotificationType.IN_APP,
        message: 'Manual task assigned: Rotate VPN keys',
      },
    ],
  });

  console.log('Seed complete', {
    orgId: org.id,
    users: [admin.email, agentOne.email, agentTwo.email],
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
