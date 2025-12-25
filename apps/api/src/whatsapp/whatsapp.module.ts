import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { WhatsappService } from './whatsapp.service';
import {
  WhatsappController,
  WhatsappTicketController,
} from './whatsapp.controller';
import { AuthModule } from '../auth/auth.module';
import { RealtimeGateway } from '../realtime.gateway';
import { WhatsappUpdateProcessor } from './whatsapp-update.processor';

@Module({
  imports: [ConfigModule, PrismaModule, AuthModule],
  providers: [WhatsappService, RealtimeGateway, WhatsappUpdateProcessor],
  controllers: [WhatsappController, WhatsappTicketController],
  exports: [WhatsappService, WhatsappUpdateProcessor],
})
export class WhatsappModule {}
