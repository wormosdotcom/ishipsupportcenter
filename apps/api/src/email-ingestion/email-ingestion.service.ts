import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, QueueScheduler } from 'bullmq';
import IORedis from 'ioredis';

const QUEUE_NAME = 'email-ingestion';

@Injectable()
export class EmailIngestionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailIngestionService.name);
  private queue: Queue;
  private scheduler: QueueScheduler;
  private readonly enabled =
    process.env.ENABLE_WORKERS !== 'false' &&
    process.env.WORKER_MODE !== 'api';

  constructor(private readonly config: ConfigService) {
    const connection = new IORedis(
      config.get<string>('REDIS_URL') ?? 'redis://localhost:6379',
    );
    this.queue = new Queue(QUEUE_NAME, { connection });
    this.scheduler = new QueueScheduler(QUEUE_NAME, { connection });
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.log('Email ingestion scheduling disabled (ENABLE_WORKERS=false)');
      return;
    }
    const every = parseInt(
      this.config.get<string>('IMAP_POLL_INTERVAL_MS') ?? '60000',
      10,
    );
    await this.queue.add(
      'ingest-repeat',
      {},
      { repeat: { every }, removeOnComplete: true, removeOnFail: true },
    );
    this.logger.log(`Scheduled IMAP polling every ${every}ms`);
  }

  async triggerRun() {
    await this.queue.add(
      'ingest-manual',
      {},
      { removeOnComplete: true, removeOnFail: true },
    );
    this.logger.log('Manual ingestion job enqueued');
  }

  async onModuleDestroy() {
    await this.queue.close();
    await this.scheduler.close();
  }
}
