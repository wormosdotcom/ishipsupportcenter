import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import IORedis from 'ioredis';
import { Queue } from 'bullmq';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';

@Controller('admin')
@UseGuards(JwtAuthGuard)
export class SystemController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private connection() {
    return new IORedis(this.config.get<string>('REDIS_URL') ?? 'redis://localhost:6379');
  }

  @Get('health')
  async health(@CurrentUser() user: RequestWithUser['user']) {
    const db = await this.prisma.$queryRaw`SELECT 1 as ok`;
    const redis = this.connection();
    const redisOk = await redis.ping().then(() => true).catch(() => false);
    const queues = await this.queueStats();
    const imapState = await this.prisma.emailIngestionState.findFirst({
      where: { orgId: user.orgId },
    });
    const whatsapp = await this.prisma.whatsappSessionState.findFirst({
      where: { orgId: user.orgId },
    });
    await redis.quit();
    return {
      db: db ? 'ok' : 'error',
      redis: redisOk ? 'ok' : 'error',
      queues,
      imap: {
        lastRunAt: imapState?.lastRunAt,
        lastError: imapState?.lastError,
      },
      smtp: { lastError: null },
      whatsapp: {
        status: whatsapp?.status,
        lastStatusAt: whatsapp?.statusAt,
        lastError: whatsapp?.lastError,
      },
    };
  }

  @Get('jobs')
  async jobs() {
    return this.queueStats();
  }

  private async queueStats() {
    const connection = this.connection();
    const queueNames = [
      'email-ingestion',
      'sla.checkTickets',
      'knowledge.processFile',
      'whatsapp.sendUpdate',
    ];
    const stats = [];
    for (const name of queueNames) {
      const queue = new Queue(name, { connection });
      const counts = await queue.getJobCounts(
        'waiting',
        'active',
        'failed',
        'completed',
        'delayed',
      );
      stats.push({ name, ...counts });
      await queue.close();
    }
    await connection.quit();
    return stats;
  }
}
