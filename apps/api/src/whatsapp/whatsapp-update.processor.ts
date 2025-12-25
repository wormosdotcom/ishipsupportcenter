import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { WhatsappService } from './whatsapp.service';
import { ConfigService } from '@nestjs/config';

const QUEUE_NAME = 'whatsapp.sendUpdate';

@Injectable()
export class WhatsappUpdateProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsappUpdateProcessor.name);
  private queue: Queue;
  private worker: Worker;
  private readonly enabled =
    process.env.ENABLE_WORKERS !== 'false' &&
    process.env.WORKER_MODE !== 'api';

  constructor(
    private readonly whatsapp: WhatsappService,
    private readonly config: ConfigService,
  ) {
    const connection = new IORedis(WhatsappUpdateProcessor.configUrl(config));
    this.queue = new Queue(QUEUE_NAME, { connection });
    if (this.enabled) {
      this.worker = new Worker(
        QUEUE_NAME,
        async (job) => {
          const { orgId, ticketId, bodyText } = job.data as { orgId: string; ticketId: string; bodyText: string };
          await this.whatsapp.sendSystemUpdate(orgId, ticketId, bodyText);
        },
        { connection },
      );
      this.worker.on('failed', (job, err) => {
        this.logger.error(`WhatsApp update job failed ${job?.id}: ${err?.message}`);
      });
    } else {
      this.logger.log('WhatsApp update worker disabled (ENABLE_WORKERS=false)');
    }
  }

  private static configUrl(config: ConfigService) {
    return config.get<string>('REDIS_URL') ?? 'redis://localhost:6379';
  }

  async onModuleInit() {}

  async onModuleDestroy() {
    await this.queue.close();
    if (this.worker) {
      await this.worker.close();
    }
  }

  async enqueue(data: { orgId: string; ticketId: string; bodyText: string }) {
    await this.queue.add('send', data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: true,
    });
  }
}
