import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { KnowledgeService } from './knowledge.service';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeIngestionWorker } from './knowledge.worker';
import { ConfigModule } from '@nestjs/config';
import { EmbeddingService } from './embedding.service';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [ConfigModule, PrismaModule, AiModule],
  providers: [KnowledgeService, KnowledgeIngestionWorker, EmbeddingService],
  controllers: [KnowledgeController],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
