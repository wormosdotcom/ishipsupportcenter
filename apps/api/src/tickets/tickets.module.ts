import { Module } from '@nestjs/common';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { RealtimeGateway } from '../realtime.gateway';
import { EmailReplyService } from './email-reply.service';
import { AiModule } from '../ai/ai.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';

@Module({
  imports: [PrismaModule, AuthModule, AiModule, WhatsappModule, KnowledgeModule],
  controllers: [TicketsController],
  providers: [TicketsService, RealtimeGateway, EmailReplyService],
})
export class TicketsModule {}
