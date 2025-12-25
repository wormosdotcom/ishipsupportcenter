import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { extractText } from './document-parser';
import { chunkText } from './chunker';
import { EmbeddingService } from './embedding.service';
import { v4 as uuid } from 'uuid';
import { KnowledgeFileStatus } from '@prisma/client';

const QUEUE_NAME = 'knowledge.processFile';

@Injectable()
export class KnowledgeIngestionWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KnowledgeIngestionWorker.name);
  private queue: Queue;
  private worker: Worker | null = null;
  private readonly enabled =
    process.env.ENABLE_WORKERS !== 'false' &&
    process.env.WORKER_MODE !== 'api';

  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: EmbeddingService,
  ) {
    const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379');
    this.queue = new Queue(QUEUE_NAME, { connection });
    if (this.enabled) {
      this.worker = new Worker(
        QUEUE_NAME,
        async (job) => {
          const { fileId, orgId, path, mimeType } = job.data as {
            fileId: string;
            orgId: string;
            path: string;
            mimeType?: string;
          };
          await this.processFile(orgId, fileId, path, mimeType);
        },
        { connection },
      );
      this.worker.on('failed', (job, err) => {
        this.logger.error(`Knowledge job failed ${job?.id}: ${err?.message}`);
      });
    } else {
      this.logger.log('Knowledge worker disabled (ENABLE_WORKERS=false)');
    }
  }

  async onModuleInit() {}
  async onModuleDestroy() {
    await this.queue.close();
    if (this.worker) {
      await this.worker.close();
    }
  }

  async enqueue(data: { fileId: string; orgId: string; path: string; mimeType?: string }) {
    await this.queue.add('process', data, { removeOnComplete: true, attempts: 3 });
  }

  private vectorLiteral(values: number[]) {
    return `[${values.join(',')}]`;
  }

  private async processFile(orgId: string, fileId: string, storagePath: string, mimeType?: string) {
    await this.prisma.knowledgeBaseFile.update({
      where: { id: fileId },
      data: { status: KnowledgeFileStatus.PROCESSING },
    });
    try {
      const text = await extractText(storagePath, mimeType);
      const chunks = chunkText(text, 1000, 150);
      let idx = 0;
      for (const chunk of chunks) {
        if (!chunk.content) continue;
        const embedding = await this.embeddings.embed(chunk.content);
        const id = uuid();
        await this.prisma.$executeRawUnsafe(
          `INSERT INTO "KBChunk" ("id","orgId","fileId","chunkIndex","contentText","tokenCount","sourceLabel","embedding") VALUES ($1,$2,$3,$4,$5,$6,$7,$8::vector)`,
          id,
          orgId,
          fileId,
          idx,
          chunk.content,
          chunk.content.length,
          `${fileId}#${idx}`,
          this.vectorLiteral(embedding),
        );
        idx += 1;
      }
      await this.prisma.knowledgeBaseFile.update({
        where: { id: fileId },
        data: { status: KnowledgeFileStatus.READY },
      });
    } catch (err) {
      await this.prisma.knowledgeBaseFile.update({
        where: { id: fileId },
        data: { status: KnowledgeFileStatus.FAILED },
      });
      this.logger.error(`Processing failed for file ${fileId}`, err as Error);
    }
  }
}
