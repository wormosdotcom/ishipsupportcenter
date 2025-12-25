import { Module } from '@nestjs/common';
import { EmailIngestionService } from './email-ingestion.service';
import { EmailIngestionWorker } from './email-ingestion.worker';
import { PrismaModule } from '../prisma/prisma.module';
import { RealtimeGateway } from '../realtime.gateway';
import { ConfigModule } from '@nestjs/config';
import { EmailAdminController } from '../admin/email-admin.controller';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [ConfigModule, PrismaModule, AiModule],
  providers: [EmailIngestionService, EmailIngestionWorker, RealtimeGateway],
  controllers: [EmailAdminController],
  exports: [EmailIngestionService],
})
export class EmailIngestionModule {}
