import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SlaService } from './sla.service';
import { ShiftsModule } from '../shifts/shifts.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { EmailReplyService } from '../tickets/email-reply.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [PrismaModule, ShiftsModule, WhatsappModule, AuthModule],
  providers: [SlaService],
  exports: [SlaService],
})
export class SlaModule {}
